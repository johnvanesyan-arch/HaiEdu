# Sprint 18.5 local PostgREST transaction rehearsal

> Earlier checkpoint at `f106bf7`. The [extended rehearsal](sprint-18-5-continuity-closeout-20261214.md) supersedes the installation order, SQL digests and test counts below. Its candidate revises steps 03 and 09 and adds 10–13.

14 December 2026 UTC · Two synthetic schools · PostgreSQL 17.6 and PostgREST v14.1

## What ran

Run `node tests/year-postgrest.mjs` from the repository root with dependencies installed, a local Docker socket, and the two cached images `postgres:17.6` and `postgrest/postgrest:v14.1`. The [harness](../tests/fixtures/year-postgrest.mjs) runs entirely within a disposable loopback namespace. It publishes no ports and accepts no service address or project credentials. PostgreSQL data lives in temporary memory.

The [test](../tests/year-postgrest.mjs) loads the real academic-year Edge handler through the local TypeScript fixture. The Auth identity check is simulated. The handler reserves each actor's request budget before reading their profile. It calls the year service through the installed PostgREST client over HTTP. Separate local PostgREST processes select fixed SQL roles with distinct, unprivileged logins. This exercises database grants and commit semantics. It does not test hosted JWT verification, GoTrue, the Deno runtime or a deployed API gateway.

The database uses the [reduced year fixture](../tests/fixtures/year-lifecycle-db.mjs), two synthetic curriculum releases per subject across two grades, the BF-16 budget migration and the year candidates through step 9. The test grants the service access to only the profile columns its handler reads. Its simulated cutover date puts the target year in the delivery window. The full application schema is a separate rehearsal.

## Results

The final run passed 173 HTTP requests, excluding readiness probes. This counts individual database requests within one scenario.

- Both ordinary API roles were denied access to discovery, workspace, budget, migration and enrollment worker procedures. School discovery returned no hint for the disabled school until its reviewed mapping was staged and enabled. A repeated mapping request returned the staged receipt. The teacher kept the original classroom ID, title and assignment. Each school's users were denied access to the other school.
- All 15 human command types succeeded through the Edge handler. The test also refused a stale review revision, changed batch size and premature activation. A repeated batch returned the original receipt. A depleted actor budget returned HTTP 429 with a retry interval even when the older route budget setting was off.
- A test-only deferred trigger rejected activation at commit. The Edge handler returned a generic 503, the old year remained current, the plan remained staged and the activation audit count stayed at zero. After removing the synthetic fault, activation and replay returned identical receipts with one audit event. The student saw Grade 8, retained read-only Grade 7 history, and a second student had a pending placement. The other school retained its original view.
- The worker enrolled nobody while the requested classroom was missing. Creating the classroom woke the pending job and repeated execution left one enrollment. After a reviewed handover, the incoming teacher had the existing classroom, the previous teacher no longer had current access and the student retained one active seat linked to the original enrollment. The administrator's Armenian handover reason appeared unchanged in the decision history.

Production QA not run (paused by owner). No hosted data, live school, deployment or plan change was involved.
