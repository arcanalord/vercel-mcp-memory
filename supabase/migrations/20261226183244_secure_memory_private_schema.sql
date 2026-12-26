-- Supabase schema for the MCP sidecar. Apply with Supabase CLI as the project
-- administrator. Existing rows without verified ownership stay quarantined.
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
CREATE SCHEMA IF NOT EXISTS mcp_private;
REVOKE ALL ON SCHEMA mcp_private FROM PUBLIC, anon, authenticated, service_role;
SET search_path = pg_catalog, mcp_private, extensions;

DO $role$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mcp_runtime') THEN
    CREATE ROLE mcp_runtime LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
END
$role$;


CREATE TABLE IF NOT EXISTS mcp_private.memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content text NOT NULL,
  embedding extensions.vector(1536),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  user_id text,
  owner_id text,
  scope_id text,
  category text,
  source_ref text,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Upgrade the old single-user table without assigning legacy records to anyone.
ALTER TABLE mcp_private.memories ADD COLUMN IF NOT EXISTS owner_id text;
ALTER TABLE mcp_private.memories ADD COLUMN IF NOT EXISTS scope_id text;
ALTER TABLE mcp_private.memories ADD COLUMN IF NOT EXISTS source_ref text;
ALTER TABLE mcp_private.memories ADD COLUMN IF NOT EXISTS status text;
UPDATE mcp_private.memories
SET status = 'quarantined'
WHERE status IS NULL OR owner_id IS NULL OR scope_id IS NULL;
ALTER TABLE mcp_private.memories ALTER COLUMN status SET DEFAULT 'active';
ALTER TABLE mcp_private.memories ALTER COLUMN status SET NOT NULL;
ALTER TABLE mcp_private.memories ALTER COLUMN metadata SET DEFAULT '{}'::jsonb;
UPDATE mcp_private.memories SET metadata = '{}'::jsonb WHERE metadata IS NULL;
ALTER TABLE mcp_private.memories ALTER COLUMN metadata SET NOT NULL;

DO $constraint$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'mcp_private.memories'::regclass AND conname = 'memories_status_owner_scope_check'
  ) THEN
    ALTER TABLE mcp_private.memories
      ADD CONSTRAINT memories_status_owner_scope_check
      CHECK (
        status IN ('active', 'quarantined')
        AND (
          status = 'quarantined'
          OR (
            owner_id IS NOT NULL AND char_length(owner_id) BETWEEN 1 AND 128
            AND scope_id IS NOT NULL AND char_length(scope_id) BETWEEN 1 AND 128
            AND char_length(btrim(content)) BETWEEN 1 AND 10000
            AND (category IS NULL OR char_length(category) BETWEEN 1 AND 100)
            AND (source_ref IS NULL OR char_length(source_ref) <= 2048)
            AND octet_length(metadata::text) <= 4096
          )
        )
      );
  END IF;
END
$constraint$;

DROP POLICY IF EXISTS mcp_runtime_scope_access ON mcp_private.memories;
ALTER TABLE mcp_private.memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE mcp_private.memories FORCE ROW LEVEL SECURITY;

CREATE POLICY mcp_runtime_scope_access ON mcp_private.memories
  FOR ALL TO mcp_runtime
  USING (
    status = 'active'
    AND owner_id = nullif(current_setting('app.owner_id', true), '')
    AND scope_id = nullif(current_setting('app.scope_id', true), '')
  )
  WITH CHECK (
    status = 'active'
    AND owner_id = nullif(current_setting('app.owner_id', true), '')
    AND scope_id = nullif(current_setting('app.scope_id', true), '')
  );

CREATE INDEX IF NOT EXISTS memories_active_owner_scope_created_idx
  ON mcp_private.memories (owner_id, scope_id, created_at DESC)
  WHERE status = 'active';
CREATE INDEX IF NOT EXISTS memories_active_owner_scope_category_idx
  ON mcp_private.memories (owner_id, scope_id, category, created_at DESC)
  WHERE status = 'active';
CREATE INDEX IF NOT EXISTS memories_active_embedding_hnsw_idx
  ON mcp_private.memories USING hnsw (embedding extensions.vector_cosine_ops)
  WHERE status = 'active';

CREATE OR REPLACE FUNCTION mcp_private.search_memories(
  p_owner_id text,
  p_scope_id text,
  p_query_embedding extensions.vector(1536),
  p_category text,
  p_threshold double precision,
  p_limit integer
)
RETURNS TABLE (
  id uuid,
  scope_id text,
  content text,
  category text,
  metadata jsonb,
  source_ref text,
  created_at timestamptz,
  updated_at timestamptz,
  similarity double precision
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, mcp_private, extensions
AS $function$
  SELECT m.id, m.scope_id, m.content, m.category, m.metadata, m.source_ref,
         m.created_at, m.updated_at,
         (1 - (m.embedding <=> p_query_embedding))::double precision AS similarity
  FROM mcp_private.memories AS m
  WHERE p_owner_id = nullif(current_setting('app.owner_id', true), '')
    AND p_scope_id = nullif(current_setting('app.scope_id', true), '')
    AND m.owner_id = p_owner_id
    AND m.scope_id = p_scope_id
    AND m.status = 'active'
    AND m.embedding IS NOT NULL
    AND (p_category IS NULL OR m.category = p_category)
    AND (1 - (m.embedding <=> p_query_embedding)) > coalesce(p_threshold, 0.5)
  ORDER BY m.embedding <=> p_query_embedding
  LIMIT greatest(1, least(coalesce(p_limit, 10), 50));
$function$;

REVOKE ALL ON SCHEMA mcp_private FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE mcp_private.memories FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION mcp_private.search_memories(text, text, extensions.vector, text, double precision, integer)
  FROM PUBLIC, anon, authenticated, service_role;

GRANT USAGE ON SCHEMA mcp_private, extensions TO mcp_runtime;
GRANT SELECT (id, owner_id, scope_id, content, category, metadata, source_ref, status, created_at, updated_at)
  ON mcp_private.memories TO mcp_runtime;
GRANT INSERT (owner_id, scope_id, content, embedding, category, metadata, source_ref, status)
  ON mcp_private.memories TO mcp_runtime;
GRANT DELETE ON mcp_private.memories TO mcp_runtime;
GRANT EXECUTE ON FUNCTION mcp_private.search_memories(text, text, extensions.vector, text, double precision, integer)
  TO mcp_runtime;
