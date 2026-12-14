# Sprint 18.5 backend, migration and recovery rehearsal

> Earlier checkpoint at `f106bf7`. The [extended rehearsal](sprint-18-5-continuity-closeout-20261214.md) supersedes the installation order, SQL digests and test counts below. Its candidate revises steps 03 and 09 and adds 10–13.

14 December 2026 UTC · Local development on `codex/sprint18-5-year-lifecycle` following the [role screens](sprint-18-5-role-screens-20261214.md) at `6fd61b9`.

The three Armenian school-year screens now reach the backend through the dashboard handlers. An isolated school can adopt a verified roster, switch years, enroll students as classrooms become available and recover from an interrupted change. The local rehearsals passed. All school data was synthetic. No production change or school activation took place.

Owner usability acceptance: not given.

## What changed

| Area | Previous checkpoint | This checkpoint |
| --- | --- | --- |
| School-year access | A local adapter supplied the actor and school to the screens. | The administrator, teacher and student handlers discover an enabled school using verified identity and current membership. Every command checks authority again. |
| Enrollment | Delivery required a caller to identify a specific class and subject. | A [queued worker](sprint-18-5-worker-20261214.md) finds due work. A missing classroom stays pending. Two competing workers cannot create duplicate enrollments. |
| Open browser tabs | A student could keep seeing a waiting message after enrollment during the same year. | Returning to the tab refreshes the subject status and courses. Direct teacher archive entry also discovers the correct school. |
| Existing classrooms | The inventory identified prior records but could not adopt them. | A [reviewed mapping](sprint-18-5-mapping-20261214.md) preserves existing classroom names, creators, assignments and invitation-backed access. Unsupported or ambiguous mappings block the switch. Handover preserves the original access deadline. |
| Recovery | Isolated transaction checks covered rollback and replay. | The [checkpoint drill](sprint-18-5-recovery-20261214.md) restores partially staged work and completed activity. A separate [full application drill](sprint-18-5-schema-20261214.md) restores a fresh PostgreSQL cluster. |

## Request and rollout boundaries

This is shared school infrastructure. It uses the authorized programme, release and placement for each school. No subject, grade or course was made the default. The SQL remains in the [release candidate directory](../supabase/releases/sprint-18-5/), outside active migrations.

- The server switch `HAIEDU_SCHOOL_YEAR_MODE` must equal `v1`. A school also requires explicit enablement. With the switch off, dashboard entry adds no discovery request. An enabled context supplies `yearAccess` containing only `actorId` and `schoolId`. Ambiguous discovery fails closed. A managed school rejects old year mutations with HTTP 409.
- The [workspace](../supabase/functions/academic-year-workspace/index.ts) accepts authenticated JSON POST requests up to 2 MiB. The SDK verifies the identity, the database checks the session and membership, and school administrators need AAL2. The route enforces an actor budget even if older routes have their limiter switched off. It returns a retry interval on HTTP 429. The [15 permitted actions](../supabase/functions/academic-year-workspace/year-commands.mjs) exclude roster adoption and worker operations.
- School adoption requires an independently reviewed manifest. Preview, confirm, stage in batches of at most 100 and compare the final sets before enabling. Withdraw only unpublished changes. Once students have new work, preserve it and apply a reviewed correction. An older backup would discard later activity.
- The enrollment scheduler runs in the local preview. No hosted scheduler has been configured. Each call commits separately, processes one school, class and subject, and rechecks delivery eligibility.

## Evidence

| Exercise | Result |
| --- | --- |
| [Application schema](sprint-18-5-schema-20261214.md) | The pinned baseline, seed, four ordered updates, Sprint 18 managed Auth and lock changes, and all ten installable year files ran on PostgreSQL 17.6. All 16 new private tables and 19 service procedures passed grant checks. Six cross-school reads were refused. |
| [HTTP and transaction boundaries](sprint-18-5-postgrest-20261214.md) | 173 PostgREST requests exercised all 15 commands, budget enforcement, rejected commit, retry, handover and read-only history. Repeated activation produced a single audit entry. |
| Existing roster | 203 synthetic placements staged in batches of 100, 100 and 3. Duplicate submissions, competing batches and a concurrent legacy classroom write were tested. An unfinished diagnostic retained its original references and rejected stale changes. |
| Recovery | Seven interrupted operations left no partial changes. Three checkpoint restores matched schema and data. A truncated archive failed atomically. A fourth successful restore used a fresh cluster and matched all 188 table digests, access checks, dashboard results and activation replay. |
| [Identity continuity](sprint-18-5-continuity-20261214.md) | Five simulated recovery cases covered expiry, single use, withdrawn authority, suspension and continuity without a student sign-in during rollover. Provider effects were simulated. |
| [Browser integration](../tests/browser/year-roles.browser.test.mjs) | A teacher created a classroom and a student's existing tab showed access after enrollment. After rollover the same student saw Grade 8 and read-only Grade 7. The second school stayed in Grade 7. The role handlers ran with synthetic identity and course fixtures. |
| Native Deno | The new endpoint passed Deno 2.5.6 type checking and a [loopback test](../tests/year-edge-deno.mjs) with SDK 2.118.0 and simulated Auth and REST responses. The three existing handlers and dependencies still report 137 strict Deno diagnostics. The codes and messages match the previous commit after fixing two new type issues. |

The isolated database uses minimal provider tables and cron stand-ins. The fresh cluster has its own data directory, server process, system identifier and Unix socket within the same offline container. The remaining three successful restores used separate databases in one cluster. No hosted backup, point-in-time restore, provider outage, storage object recovery, email or real sign-in was exercised. None of these results establishes recovery time, capacity or hosted availability.

## Reproduce locally

Use the repository dependencies, Chromium, local Docker and cached images `postgres:17.6` and `postgrest/postgrest:v14.1`. The full schema runner verifies the baseline and ordered update files, then reads 00 as inventory. Install order is 01 foundation, 02 progression, 02 setup, 03 classrooms, 04 enrollment, 05 year context, 06 workspace, 07 backend, 08 legacy mapping and 09 worker. The concatenated SQL SHA-256 including 00 is `37d532b7ffed7a630c6584e4e3e57661399f2df7906da0fea70ab42ffd7d2234`.

```sh
npm test
npm run build:web
YEAR_COMPILED=1 node --test --test-concurrency=2 tests/browser/{teacher-startup,teacher-navigation,teacher-home-consolidation,teacher-school-view,student-home,school-class-history,admin-dynamic-copy,year-roles,year-preview,year-admin,rate-budget,client-failure-reporting}.browser.test.mjs
node tests/year-full-schema.mjs
node tests/year-postgrest.mjs
node tests/year-recovery-postgres.mjs
node tests/year-lifecycle-postgres.mjs
node tests/year-mapping-concurrency.mjs
node tests/year-progression-concurrency.mjs
node tests/year-classrooms-concurrency.mjs
python3 tests/year-enrollment-concurrency.py
node tests/year-worker-postgres.mjs
deno check --no-config --node-modules-dir=manual --no-lock supabase/functions/academic-year-workspace/index.ts
deno run --no-config --node-modules-dir=manual --no-lock --allow-net=127.0.0.1 --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,HAIEDU_SCHOOL_YEAR_MODE,HAIEDU_LEARNER_PROFILE_MODE,HAIEDU_ADVANCED_ANALYTICS_MODE,HAIEDU_INTERVENTION_MODE,HAIEDU_AI_MODE tests/year-edge-deno.mjs
```

## Build, QA and release status

All 2,416 project tests passed with no skips. After the final adapter adjustments, 37 focused tests, the 173-request PostgREST exercise and all 16 school-year browser tests passed again. The initial run identified outdated QA dependency coverage and a route count that omitted the new endpoint. The corrected checks passed. The 151 native Chromium tests and 35 focused localization checks passed. The local build, core type check, shared module parity, browser SDK, syntax, font, favicon, teacher bundles and archive checks passed. Browser build `e965ae012534defc1e8cdc5138392c8479e2bc34ed2f0ca47cfa30e0662709d9` has 155 assets. The archive retained 86 releases and verified 1,492 immutable files.

Production QA not run (paused by owner).

Affected production QA: mobile browser, teacher feedback, resource assignments, English Units 1–3, Chapters III–VI, Sprint 14 actions and Sprint 14D analytics.

Four chapter workflows gained dependency paths. Their branch restrictions, release controls and job conditions are unchanged. The browser dependency check passed. Existing live fixture schools have no new capability. Add a designated school-year fixture and exercise the affected flows before live enablement.

Local import traversal covered all 72 Edge entry points. The four [year access](../supabase/functions/_shared/year-access.mjs) consumers are `academic-year-workspace`, `get-student-dashboard`, `get-teacher-dashboard` and `manage-school-academic-year`. All 70 [budget routes](../supabase/functions/_shared/rate-budget.mjs) import the shared budget helper. The only other entry points are `get-client-failure-summary` and `record-client-failure`. The budget registry adds only the new route. Live bundle comparison, approved deployment of stale dependencies and source readback remain release tasks.

## Remaining work

- Exercise inter-school transfers, offboarding, historic analytics and remaining write paths. Review Armenian wording and usability with the owner.
- Design and verify school-assisted recovery with the provider, including notification and partial failures. The production sign-in incident and hosted rollout of #591 remain separate.
- Before any school switch, review its source records, verify the hosted Auth and backup process, size the worker, address runtime type checks, obtain release approval and run the required CI and acceptance checks.

No merge, production migration, live service deployment, hosted scheduler, plan change or school activation was performed.
