# Vercel MCP Memory

Stateless MCP memory endpoint hosted on Vercel. Supabase Postgres stores memories and pgvector embeddings. Every request requires a bearer token; every tool call names an exact scope such as `global` or `project-example`.

## Security model

- Tokens are verified against `MCP_API_TOKENS_JSON`; only SHA-256 token digests are stored in Vercel configuration.
- Each token maps to one owner, an explicit allowlist of scopes, and independent read/write permissions.
- Queries use the exact owner and scope and set transaction-local PostgreSQL context. RLS repeats those checks.
- The database login is `mcp_runtime`, a `NOBYPASSRLS` role. It cannot select embedding vectors directly; semantic search returns only memory fields.
- Public `/api/health` is a liveness check and does not expose database status, versions, or provider errors.
- Existing rows without a verified owner and scope are marked `quarantined`. They are not searchable, listed, counted, or deleted by the MCP tools.
- Existing external knowledge bases remain independent sources of project data. This server provides scoped memory storage and provenance fields; it does not import external files, chats, or local SQLite databases.

## Local setup

Requirements: Node.js 26.x, an OpenAI API key for embeddings, and a Supabase project with the database migration applied.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Apply the schema to a newly selected Supabase project with the Supabase CLI:

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

The migration creates the restricted `mcp_runtime` role without a password. Set a unique password for that role in the Supabase SQL Editor, then copy the connection string for that role from the Supabase Database settings. Use the Transaction Pooler URL with SSL. Do not use the `service_role` key or the default `postgres` login for the MCP application.

## Configure secrets

Set these only in local ignored `.env.local` or the Vercel project’s encrypted environment variables:

- `SUPABASE_DB_URL`: the `mcp_runtime` transaction-pooler connection string with SSL required.
- `OPENAI_API_KEY`: key for `text-embedding-3-small` embeddings.
- `MCP_API_TOKENS_JSON`: JSON array of token records. Store the hash here, never the plaintext bearer token.

Create a client token and its digest on a trusted local machine:

```bash
node -e "const c=require('node:crypto'); const token=c.randomBytes(32).toString('base64url'); console.log(JSON.stringify({token,tokenHash:c.createHash('sha256').update(token).digest('hex')}))"
```

Put the printed `token` in the MCP client and place only `tokenHash` in Vercel. Example registry shape:

```json
[
  {
    "id": "opencode-main",
    "tokenHash": "64-lowercase-hex-characters-from-the-command",
    "ownerId": "example-owner",
    "allowedScopes": ["global", "project-example"],
    "read": true,
    "write": true
  }
]
```

Use separate tokens for clients or permission sets. A token can only access the exact scopes listed in its record. All tool inputs require a `scope`; there is no implicit default scope.

## MCP client

Use the Streamable HTTP endpoint `https://YOUR_DEPLOYMENT/api/mcp`. The old `/api/mcp/sse` path remains as an authenticated compatibility alias; it now serves the same Streamable HTTP protocol.

Example OpenCode server entry:

```json
{
  "mcp": {
    "vercel-memory": {
      "type": "remote",
      "url": "https://YOUR_DEPLOYMENT/api/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_PLAINTEXT_CLIENT_TOKEN"
      },
      "enabled": true
    }
  }
}
```

Keep the plaintext token only in the client’s local secret store or ignored configuration file. Never paste it into source files, screenshots, issue trackers, or this repository.

Available tools: `add_memory`, `search_memory`, `list_memories`, `delete_memory`, and `memory_stats`. Each tool takes a required `scope`; writes and deletes need a token with `write: true`, and reads need `read: true`.

## Checks

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

`supabase/tests/rls.test.sql` contains database-side isolation checks. Run those with `supabase test db` in an environment with the Supabase CLI and a working local Supabase stack.

## Deploy notes

Before a Vercel Preview is expected to build, set the project’s Node.js runtime to 26.x and add the three secrets above to Preview. Apply the migration to the intended Supabase project first. This repository does not run a data migration or promote a Production deployment automatically.
