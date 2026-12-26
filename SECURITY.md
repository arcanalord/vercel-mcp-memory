# Security policy

## Supported version

The `codex/supabase-secure-memory` implementation line is the current planned version. No Production rollout has been performed from this branch.

## Reporting a vulnerability

Use a private GitHub Security Advisory for this repository. Do not include bearer tokens, connection strings, memory text, or embedding data in a public issue.

## Runtime protections

- MCP GET and POST requests require a bearer token. An absent, malformed, or unrecognized token registry fails closed.
- Token records store SHA-256 digests and grant an owner, exact scope allowlist, and separate read/write rights.
- Every memory operation requires a scope. The database query and forced RLS policy both check owner and scope.
- The application role is a dedicated `NOBYPASSRLS` login. Its column grants do not permit direct vector reads.
- Legacy rows without known owner and scope are quarantined by migration. Do not assign them to a user or project without reviewing provenance.
- Public health output contains only a liveness status. Application logs exclude memory/query text, bearer values, and raw provider or database errors.

## Secret handling

Keep `SUPABASE_DB_URL`, `OPENAI_API_KEY`, and plaintext MCP client tokens in an encrypted secret store or an ignored local env file. Never use a Supabase `service_role` key in this application. Rotate a token by adding a new digest, updating the client, verifying it, and then removing the old digest.

## Known operational boundary

Rate limiting and anomaly alerts are not implemented in the application. Configure limits at the hosting edge before exposing the endpoint broadly. The database migration and its pgTAP isolation checks must be applied and run against the intended Supabase project before enabling a Vercel Preview.
