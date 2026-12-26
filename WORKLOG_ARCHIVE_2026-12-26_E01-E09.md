# Vercel MCP Memory — WORKLOG_CURRENT

## 2026-12-26 UTC+4 | VMM-SUPA-20261226 | E01 | START

- Source owner: `arcanalord/vercel-mcp-memory`, baseline branch `codex/node26-preview`, commit `8ab448cd30a83d9ef69e00b764098cc04957264a`.
- Scope: implement the approved Supabase sidecar design in an isolated source branch; preserve existing local knowledge-base data and user data.
- Google Drive: searched for a project-specific CURRENT/WORKLOG; none found. This is the first worklog in the repository source tree, not an update to another project's separate WORKLOG.
- Current state: source copied read-only for local work; no Vercel, Supabase, GitHub Actions, production or credential changes.
- NEXT: write bounded failing tests for auth, validation and scoped repository calls, then implement the matching code and run local checks.

## 2026-12-26 UTC+4 | VMM-SUPA-20261226 | E02 | CHECKPOINT

- Confirmed current Vercel project `vercel-mcp-memory`: latest deployment is protected Preview READY at the audited source SHA; project runtime remains Node 20.x and no Production deployment is live. No settings were changed.
- Added local auth and validation contract tests. Baseline is intentionally red: 5 FAIL / 1 PASS, exposing fail-open/missing-scope behavior. `tsx --test` CLI cannot open its IPC pipe in this workspace; `node --import tsx --test` runs the cases and is the test command going forward.
- Local environment has Node 24, no Docker, Supabase CLI or psql. Exact Node 26 and Supabase DB tests remain BLOCKED until an available runtime/database is confirmed.
- NEXT: implement fail-closed token verification, scope schemas and repository injection; then rerun the same tests.

## 2026-12-26 UTC+4 | VMM-SUPA-20261226 | E03 | CHECKPOINT

- Implemented local Node source changes: required bearer auth with SHA-256 token digests; independent read/write flags; explicit scope in all five MCP tools; owner/scope transaction GUC plus explicit SQL predicates; scoped statistics; vector search through a definer function that returns no vector; forced RLS and a `NOBYPASSRLS` runtime role; safe public liveness; bounded fields; sanitized errors/logs.
- Legacy rows without verified owner and scope are marked `quarantined`; no importer or sample seeding remains. No external knowledge-base data or SQLite was read or copied.
- Added Supabase config/migration and pgTAP source tests. Database migration/pgTAP are NOT_RUN: this environment has no Docker, Supabase CLI, psql, or target project credentials. No Supabase project, Vercel setting, secret, Production deployment, or GitHub Actions run was changed.
- Updated dependency lock and fixes: `npm audit --audit-level=moderate` reports 0 vulnerabilities; Next remains 15.5.31, with PostCSS pinned to 8.5.35 and ESLint plugins updated. Official Next.js December 2026 security release lists 15.5.31 as the maintenance patch.
- Local checks on Node 24.24.0: clean `npm ci`; `npm test` PASS 10/10; `npm run lint` PASS (Next 15 deprecation notice only); `npm run build` PASS; `npm run typecheck` PASS after build; `npm audit` PASS. A Git-linked Vercel Preview for commit `0a5bac1c21bfdfb30b8cc8169d4094813bd80eab` reached READY. Vercel build log confirms package `engines.node=26.x` overrides the unchanged project setting `20.x`; no setting was changed.
- The Preview remains access-protected. We did not add or change Supabase/OpenAI/MCP secrets, and existing Vercel environment values were not inspected. It was not exercised with a real MCP client. Supabase DB checks and client acceptance remain BLOCKED; the Preview build alone does not establish a working database-backed service.
- HTTP smoke-test attempt was BLOCKED by workspace network isolation (`ECONNREFUSED` across command sessions); direct route test confirms unauthenticated MCP GET returns 401 and health returns only `{status:"ok"}`.
- NEXT: run migration/pgTAP on a disposable Supabase project and configure only protected Preview secrets after the project owner selects that target; then run real OpenCode/Codex acceptance. Production promotion stays separate.


## 2026-12-26 UTC+4 | VMM-SUPA-20261226 | E04 | START / P0.1

- Владелец разрешил продолжать утверждённый план и сохранить его в Google Drive. Редакция 3 прочитана обратно: https://drive.google.com/file/d/1BWiq77sAPnFEBPGmAGu-X5V5KkR7tdRX/view; файл находится в новой папке проекта.
- Baseline source owner: arcanalord/vercel-mcp-memory, ветка codex/supabase-secure-memory, HEAD/последний Vercel Preview commit 8de1caf25c4079e9a78e6c09cdd7c23bda77029b; Preview READY, Production не менялся.
- Начат P0.1: read-only preflight. Доступная среда: Node 24.24.0; Docker CLI, Supabase CLI и psql отсутствуют; в среде нет имён переменных SUPABASE/POSTGRES/DATABASE_URL. Точный disposable Supabase target не выбран. Значения Vercel/Supabase секретов не читались и не менялись.
- Переход к миграции/pgTAP остановлен до появления target и пригодного DB runtime. Никаких SQL-тестов в этом событии не запускал; прежние 10/10 — только локальные unit tests из E03.
- NEXT: проверить наличие авторизованного Chatreey как разрешённого пути для локального Supabase runtime; если он недоступен, запросить точный disposable project и безопасный путь доступа. Не создавать новый cloud project и не менять Vercel env автоматически.

## 2026-12-26 UTC+4 | VMM-SUPA-20261226 | E05 | PAUSE / P0.1

- Preflight завершён без изменения базы: в этой сессии нет доступных Supabase tools (Supabase plugin найден, но installed=false), в локальной среде нет Docker/Supabase CLI/psql, Remote Desktop Commander сообщает, что устройства не подключены. Ни один тестовый или production Supabase project не определён.
- Не создавал Supabase project, не устанавливал CLI, не открывал значения env/секретов и не менял Vercel deployments/config. Миграция и pgTAP в данном событии NOT_RUN.
- План на Google Drive подтверждён readback; единственный WORKLOG в source-owner GitHub получил E04 START и E05 PAUSE.
- NEXT: владелец подключает штатный Supabase plugin через предложенную кнопку; затем только read-only list projects/region/tier для выбора disposable target. Если коннектор не подходит, требуется доступный Supabase CLI/runtime или подключённый Chatreey. Миграция — после подтверждения target ID и наличия backup.


## 2026-12-26 UTC+4 | VMM-SUPA-20261226 | E06 | CHECKPOINT / P0.1

- Supabase plugin подключён. Read-only inventory показывает одну организацию и один проект: `fpv-club-staging` (`fxraktuwzdihdxavkbpu`), регион `eu-central-1`, статус `INACTIVE`. Назначение проекта для MCP Memory не подтверждено.
- `get_project` подтверждает метаданные. `list_tables` и `list_migrations` завершились `INVALID_ARGUMENT`; состав схемы и историю миграций подтвердить не удалось. Повторных запросов не делал.
- План v4 сохранён и прочитан обратно из Google Drive. В него добавлены фактический статус проекта, блокировка миграции до выбора изолированной цели и перенос vector-search `SECURITY DEFINER` из exposed `public` в закрытую схему. В текущей миграции уже есть явные REVOKE для API-ролей и GRANT для `mcp_runtime`; подтверждённой эксплуатации нет.
- В этом checkpoint базу, настройки проекта, Vercel env и секреты не менял. Миграцию, pgTAP и новые тесты не запускал.
- NEXT: владелец выбирает одно: явно разрешить проверить/восстановить `fpv-club-staging` как disposable target или создать отдельный Free test project в доступной организации (перед созданием проверить, что расчёт стоимости равен $0). После выбора — снова read-only проверка схемы и миграций; до этого SQL не применять.


## 2026-12-26 UTC+4 | VMM-SUPA-20261226 | E07 | CHECKPOINT / P0.1

- Владелец разрешил использовать существующий fpv-club-staging. Проект восстановлен и переименован в vercel-mcp-memory-staging (ref fxraktuwzdihdxavkbpu, eu-central-1, Free, ACTIVE_HEALTHY). Dashboard показывает branch main / PRODUCTION; проект не считать отдельной disposable database.
- Применена только additive migration secure_memory_private_schema, version 20261226183244. Старые 19 public Payload tables и их четыре migration records не изменялись.
- Supabase catalog readback PASS: роль mcp_runtime login=true, superuser/createdb/createrole/replication/bypassrls=false; mcp_private.memories имеет RLS и FORCE RLS; schema USAGE и search_memories EXECUTE выданы runtime, но не anon/authenticated/service_role; runtime не может читать embedding; у SECURITY DEFINER задан search_path=pg_catalog, mcp_private, extensions; scope policy назначена только mcp_runtime; extensions.vector 0.8.2. Memory rows=0.
- Supabase advisor продолжает помечать CRITICAL отключённый RLS на 19 существующих public Payload tables (0 rows при инвентаризации). Не включал RLS и не создавал policies: самостоятельный ALTER TABLE без website policies может изменить доступ сайта. Полный точный SQL приведён в плане v6 и требует отдельного policy review.
- Local npm test: 10/10 PASS на Node 24.24.0 (по существующему тестовому прогону текущей редакции). Remote pgTAP NOT_RUN: Supabase SQL connector вернул INVALID_ARGUMENT при передаче тестового файла; последующий readback подтвердил pgtap не установлен и память остаётся пустой. Идентичный вызов не повторял; нужен поддерживаемый runner на изолированной Supabase branch.
- План редакции 6 обновлён в Google Drive: https://drive.google.com/file/d/1BWiq77sAPnFEBPGmAGu-X5V5KkR7tdRX/view и сохранён в Library (тот же Library ID, version 6).
- Vercel env/секреты не читались и не менялись; production/preview deployments не менялись; реальный MCP client/embedding smoke не запускался.
- NEXT: завершить P0.1 через поддерживаемый pgTAP runner, затем выполнить P0.2 response contract и P0.3 security/cost checks; только после них настраивать protected Preview. Публичные Payload таблицы оставить до отдельного решения владельца и policy review.


## 2026-12-26 UTC+4 | VMM-SUPA-20261226 | E08 | CHECKPOINT / P0.2

- P0.2: search_memory/list_memories retain tool names and add MCP structured output (SDK 2.6.0 outputSchema/structuredContent) with id, scopeId, content, category, sourceRef, createdAt, updatedAt and search similarity. Raw metadata/owner/token/vector are not exposed. Human-readable content shows ID/source/timestamps too.
- Response bound: 160 KiB across structured and readable text output; the first whole records are included, IDs are never cut. If list output hits the byte cap, structured result says truncated and provides nextOffset; search tells the client to narrow the query/reduce limit.
- Added lib/memory-output.ts and tests/memory-output.test.ts; synced route, formatter, tests, db queries and RLS SQL to GitHub branch codex/supabase-secure-memory in one commit b1b5c5dea92e04b012c358f4f94b072cc5f87d2a. Replaced the earlier public-based migration file in the working branch with supabase/migrations/20261226183244_secure_memory_private_schema.sql matching the already applied Supabase migration; did not change Production.
- Local checks on Node 24.24.0: npm test PASS 13/13; npm run typecheck PASS; npm run lint PASS (Next 15 deprecation notice only); npm run build PASS. package target remains Node 26.x; these are not Node 26 local checks and do not replace real MCP client tests.
- Git integration created protected Preview deployment dpl_5SizvhWpkhPVujfRBTpLKLG26pmo for commit b1b5c5dea92e04b012c358f4f94b072cc5f87d2a. Vercel readback state BUILDING, target=null. No bypass or env values inspected; no Vercel environment/Production changes; no real MCP smoke.
- Plan revision 7 saved/read back from Drive and Library v7.
- NEXT: check this exact Preview's build result. If READY, test only unauthenticated denial/health without bypass first, then continue P0.3; do not set secrets until security, cost and client requirements are ready. Remote pgTAP still requires a supported runner; 19 existing Payload tables remain untouched pending website policies.


## 2026-12-26 UTC+4 | VMM-SUPA-20261226 | E09 | CHECKPOINT / P0.4

- Vercel Git Preview for source SHA b1b5c5dea92e04b012c358f4f94b072cc5f87d2a reached READY: deployment dpl_5SizvhWpkhPVujfRBTpLKLG26pmo, target=null, URL https://vercel-mcp-memory-2oz1y5gjj-fpv-club.vercel.app .
- Safe no-token checks: GET /api/health returned 200 with only {"status":"ok"}; GET /api/mcp returned 401 invalid_token / No authorization provided. No bearer, POST tool call, database query, bypass secret, or Vercel env value was used.
- This confirms the deployed route fails closed without bearer and exposes generic liveness. It does not confirm DB connectivity, embedding operation, or OpenCode/Codex acceptance.
- Plan revision 8 saved and verified in Google Drive; Library file version 8.
- NEXT: P0.1 pgTAP still needs a supported test runner; P0.3 security/cost controls remain before any env setup; P0.5 real client tests follow. Existing public Payload tables remain unchanged pending a website policy review.
