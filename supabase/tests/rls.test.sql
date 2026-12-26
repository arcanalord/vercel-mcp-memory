BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(10);

SELECT extensions.ok(
  (SELECT rolbypassrls = false AND rolsuper = false FROM pg_roles WHERE rolname = 'mcp_runtime'),
  'runtime role cannot bypass RLS'
);
SELECT extensions.ok(
  NOT has_column_privilege('mcp_runtime', 'mcp_private.memories', 'embedding', 'SELECT'),
  'runtime role cannot directly read embedding vectors'
);
SELECT extensions.ok(
  NOT has_schema_privilege('anon', 'mcp_private', 'USAGE')
  AND NOT has_schema_privilege('authenticated', 'mcp_private', 'USAGE'),
  'public API roles cannot access the private schema'
);
SELECT extensions.ok(
  NOT has_function_privilege('anon', 'mcp_private.search_memories(text,text,extensions.vector,text,double precision,integer)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'mcp_private.search_memories(text,text,extensions.vector,text,double precision,integer)', 'EXECUTE'),
  'public API roles cannot execute private search'
);

INSERT INTO mcp_private.memories (id, owner_id, scope_id, content, status)
VALUES
  ('00000000-0000-4000-8000-000000000101', 'owner-a', 'project-a', 'fixture a', 'active'),
  ('00000000-0000-4000-8000-000000000102', 'owner-a', 'project-b', 'fixture b', 'active'),
  ('00000000-0000-4000-8000-000000000103', 'owner-b', 'project-a', 'fixture c', 'active'),
  ('00000000-0000-4000-8000-000000000104', null, null, 'legacy fixture', 'quarantined');

SET LOCAL ROLE mcp_runtime;
SELECT set_config('app.owner_id', 'owner-a', true);
SELECT set_config('app.scope_id', 'project-a', true);
SELECT extensions.is((SELECT count(*)::integer FROM mcp_private.memories), 1, 'read is limited to exact owner and scope');

SELECT set_config('app.scope_id', 'project-b', true);
SELECT extensions.is((SELECT count(*)::integer FROM mcp_private.memories), 1, 'same owner can read only the selected project scope');

SELECT set_config('app.owner_id', 'owner-b', true);
SELECT set_config('app.scope_id', 'project-a', true);
SELECT extensions.is((SELECT count(*)::integer FROM mcp_private.memories), 1, 'same scope under another owner stays isolated');

SELECT set_config('app.owner_id', 'owner-a', true);
SELECT set_config('app.scope_id', 'project-a', true);
SELECT extensions.is((SELECT count(*)::integer FROM mcp_private.memories), 1, 'quarantined legacy row is not exposed');
SELECT extensions.throws_ok(
  $$INSERT INTO mcp_private.memories (owner_id, scope_id, content, status) VALUES ('owner-b', 'project-a', 'denied', 'active')$$,
  '42501',
  'RLS rejects an insert for another owner'
);
SELECT extensions.is(
  (WITH gone AS (
    DELETE FROM mcp_private.memories WHERE id = '00000000-0000-4000-8000-000000000103' RETURNING id
  ) SELECT count(*)::integer FROM gone),
  0,
  'delete cannot cross owner boundary'
);

RESET ROLE;
DELETE FROM mcp_private.memories WHERE id IN (
  '00000000-0000-4000-8000-000000000101',
  '00000000-0000-4000-8000-000000000102',
  '00000000-0000-4000-8000-000000000103',
  '00000000-0000-4000-8000-000000000104'
);
SELECT * FROM extensions.finish();
ROLLBACK;
