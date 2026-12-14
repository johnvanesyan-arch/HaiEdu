# Sprint 18.5 reviewed school mapping

14 December 2026 UTC · Local database rehearsal under the [approved migration procedure](academic-year-rollover-localization-policy.md#13-safe-implementation-and-release-policy).

## Scope

The [mapping candidate](../supabase/releases/sprint-18-5/08-legacy-mapping.sql) can bring one previously unmanaged school into the year model. It runs after the workspace candidate and stays outside the production migration chain. Only the service role can invoke the mapping operation. Each request rechecks the administrator's session, AAL2, account and current membership of that school. No browser action or background enrollment job can select this operation.

A school's reviewed source record supplies the roster, the exact school class for each student and classroom, and the original creator of each classroom. A UUID references that external record. In this rehearsal the record is synthetic. The service cannot verify the authenticity of a school's external register. No real mapping was requested or approved.

The [inventory](../supabase/releases/sprint-18-5/00-legacy-inventory.sql) identifies unresolved records. Each active classroom needs a single, matching current teacher assignment with a bounded end date, an active authorization and a corresponding programme. A creator must have assignment history in that classroom. A missing assignment, a second active assignment, an omitted active learner, an inconsistent subject grant or an unresolved classroom blocks the proposed school switch. No school, teacher, letter designation, student group or historical context is inferred from a label. The operator must return such cases for review. Unbound history remains unchanged.

## Command sequence

The service calls `service_year_mapping_185` with verified actor and session UUIDs, school and year UUIDs, an action, a unique request UUID and a JSON body. The [synthetic fixture](../tests/fixtures/year-mapping-db.mjs) demonstrates the exact manifest. A receipt binds actor, school, year, action and request body. Retrying the same request returns its original result. A changed request under an existing ID is refused.

1. **Preview** accepts `evidenceId`, `groups`, `rooms` and `placements`. Each group uses `id`, `gradeId` and `designation`. Each room uses `classId`, `groupId`, `assignmentId` and `creatorId`. Each placement uses `id`, `studentId`, `membershipId` and `groupId`. The response includes counts, digests, a plan ID and a revision. The rehearsal supports up to 100 groups, 250 active classrooms and 5,000 current placements per school.
2. **Confirm** takes the exact `planId` and `revision`. All later actions use those same fields. Approval creates the school context disabled if needed. It prepares the reviewed groups and records the approving administrator.
3. **Stage** also requires `limit` from 1 to 100. Placements are processed by immutable identifier. Each valid invitation-backed enrollment yields a private fulfilled subject link, preserving the original grant, invitation and history. A stage creates no new access. The last batch compares the complete expected and staged sets.
4. **Enable** checks the revision, sources and staged records again, then installs classroom links, verifies the assignment resolver, compares before and after and switches the school in one transaction. Existing names remain unchanged. Writers waiting for an in-progress switch must reload. The command takes school-scoped locks and avoids provider row locks.
5. **Withdraw** offers a separate recovery path before enablement, including after source drift. It removes only unpublished shadow rows while preserving public records and the audit. The school remains disabled. A new review requires a fresh preview. Once the school is enabled, withdrawal is refused. Subsequent correction requires a separately reviewed compensating operation.

The [enrollment service](../supabase/releases/sprint-18-5/04-enrollment.sql) recognizes a private backlink to the existing grant. When an administrator later approves a handover, the old enrollment ends and a new one references its predecessor. The new deadline cannot exceed the original grant or the new authority. The [student summary](../supabase/releases/sprint-18-5/05-year-context.sql) recognizes the current exact enrollment. Existing evidence keeps its original assignment and enrollment IDs.

## Evidence and limits

Run the [mapping tests](../tests/year-mapping.test.mjs) and [concurrent transaction rehearsal](../tests/year-mapping-concurrency.mjs) from the repository root. The second command requires local Docker and a cached PostgreSQL 17.6 image. It publishes no ports and disables external networking.

```sh
node --test tests/year-mapping.test.mjs
node tests/year-mapping-concurrency.mjs
```

All eight mapping cases passed in the isolated database. They cover receipt replay, an independent school, unbound work, competing assignments, duplicate names, approval scope, withdrawal, stale sources, altered staging, failed enablement, transfer and grant termination. A second roster of 203 students is processed in batches of 100, 100 and 3. The original active invitation covers one student and one subject only. All three PostgreSQL 17.6 concurrency cases passed. They exercised duplicate batch requests, distinct competing batch requests and a legacy classroom insert during enablement. The insert could not create an unreviewed classroom after the school switched.

These checks use synthetic identities, selected project migrations and simplified provider and curriculum tables. The before and after comparisons cover identity, school and year, grants, membership, classroom and assignment facts, enrollment and learning-session provenance. Capacity, full historical evidence reconciliation, review of actual school records, a production change window, hosted acceptance and a live recovery decision remain separate. Production QA not run (paused by owner).
