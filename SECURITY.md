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
- MCP POST bodies are capped at 64 KiB, including streamed bodies without a usable `Content-Length`. Embedding calls have a 15-second abort timeout and reject wrong-sized, non-finite, or zero-norm vectors.
- Token registry digests must be unique; a token with no read or write permission is rejected. Read and write permissions are checked independently for every tool call.

## Secret handling

Keep `SUPABASE_DB_URL`, `OPENAI_API_KEY`, and plaintext MCP client tokens in an encrypted secret store or an ignored local env file. Never use a Supabase `service_role` key in this application. Rotate a token by adding a new digest, updating the client, verifying it, and then removing the old digest.

## Known operational boundary

Per-token/owner rate quotas, anomaly alerts, idempotent writes, and a shared revocation registry are not implemented. The current token registry is part of an immutable deployment's environment; removing a digest from a newer deployment does not prove immediate revocation from an older Preview. Keep the endpoint restricted until an explicit quota policy, revocation procedure, and client acceptance are verified. The database migration is applied to the selected Supabase project; pgTAP isolation tests remain NOT_RUN and require a supported runner before the integration gate is closed.
