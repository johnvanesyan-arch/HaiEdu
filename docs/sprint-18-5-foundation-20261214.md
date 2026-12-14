# Sprint 18.5 school-year and placement foundation

14 December 2026 UTC · Isolated SQL candidate · No production rollout

## Scope

The [rollover policy](academic-year-rollover-localization-policy.md) separates a learner's permanent identity, school placement and individual subject enrollments. The [foundation](../supabase/releases/sprint-18-5/01-foundation.sql) adds a private model for those distinctions. It keeps the existing public account, institutional membership, academic year, subject, grade, teacher authorization and assignment identities. It adds one supporting unique index to institutional memberships and makes no changes to existing rows, permissions, role grants or legacy service functions.

Previously the existing setup service created an active year immediately. Existing subject classrooms could not establish a school's authoritative roster. For the candidate, setup uses the existing `draft` state. Each school's context starts disabled, with a single current-year reference. Installation inserts no context or placement. A school requires reviewed identity mapping before enablement. There is no grouping by display name, matching by email, or reconstruction from classroom rosters.

## Data boundaries

- A school class belongs to one school, year and grade. The fixed A–E designation and numeric grade identity distinguish successive annual classes. A continuation explicitly names both classes and both years. The same label in another year carries no history by itself.
- An open primary placement is unique per school, year and student. A compound foreign key binds the permanent person, school and student role to the exact membership. Ending a placement frees that unique slot while preserving the row. A suspended learner can keep a placement.
- One progression plan records its source revision, preview digest, confirmation and state. A decision binds one source placement and permanent learner to its exact destination. Leaving, graduation and unresolved decisions cannot carry a target or subject list. Subject references are normalized and foreign-key checked. Each staged decision references a batch in the same plan and school. Per-plan request IDs are unique.
- The private current-placement view includes an open placement only in the school's enabled current active year. Staged placements require an activated plan and a recorded staging timestamp. A placement identifies the approved grade and group. Learner access still requires separate membership, account, classroom, teacher and publication checks. The subject intent starts pending.
- Direct access to the new relations and helper functions is revoked for anonymous, authenticated and service clients. Row-level security is enabled on every new table. The human actor check requires an active profile and live session, with AAL2 for school and master administrators. Callers must also check operation and school authority. Audit records are append-only.

## School Admin setup

Install the [setup candidate](../supabase/releases/sprint-18-5/02-setup.sql) after [progression](../supabase/releases/sprint-18-5/02-progression.sql). Its two service-only operations use the same school-scoped lock, live actor and school membership checks as the progression service.

- `service_setup_year_185(actor, session, school, label, starts, ends)` creates a non-overlapping draft after the current year. The school, label and dates identify a retry. Conflicting dates fail. No staff assignment, subject classroom or placement is created.
- `service_setup_school_class_185(actor, session, school, target, grade, designation, source_class)` accepts a grade ID and an uppercase Latin A–E designation. Omitting the source permits an incoming group. Naming a current same-school class explicitly records continuation into the next grade. Repeated requests return the same group and the recorded source. Conflicting mappings and changes to confirmed structures fail. Individual exceptions remain separate student decisions.

Enabled schools reject the legacy active-year insertion and reopening path. Deferred checks at commit require one active year matching the current context and a corresponding activated plan for each switch. This permits the old-year closure, new-year activation and context revision to commit together. The private audit must record draft creation. A setup year rejects teacher classroom insertion. Unconfigured or disabled schools keep their previous paths.

## Local verification

Command run on the candidate

```sh
node --test --test-concurrency=1 tests/sprint-18-5-foundation.test.mjs tests/sprint-18-5-setup.test.mjs
```

All 15 checks passed, including parent tests. The 10 [foundation checks](../tests/sprint-18-5-foundation.test.mjs) exercise tenant and membership mismatches, invalid designations, same-name students, exact source and target lineage, repeated batch keys, invalid subject sets, inactive sessions, elevated administrator checks, read visibility, direct access restrictions and immutable auditing. They use [disposable PGlite fixtures](../tests/fixtures/year-lifecycle-db.mjs) with two synthetic schools, selected original SQL migrations and simplified Auth, curriculum, profile and learning tables.

The five [setup checks](../tests/sprint-18-5-setup.test.mjs) use the original Sprint 14B active-year and archive functions alongside the candidate. They verify the legacy path on a disabled school and rejection on an enabled school. A manual context change without an approved plan failed atomically. The integrated test installed the classroom and enrollment candidates, staged three placements in two batches, replayed the first batch, and activated twice. All three placements appeared exactly once, the suspended account remained suspended, and zero subject classrooms or enrollments were created.

The transaction rollback test inserts synthetic history before the installation, checks that the original profiles, years, memberships, learning rows and audit entries remain equal, rolls back before commit and verifies that the added index and context table disappear. This exercises pre-enablement DDL rollback only. It does not establish rollback after real school activity, two-connection concurrency, legacy parity or hosted performance.

## Release boundaries

No active migration, hosted data, browser route, email, learning criterion, subject release or production configuration changed in this foundation. The SQL sits outside the normal migration path. Production browser QA has no direct dependency on these isolated files. Production QA not run (paused by owner). The school-level switch, historical mapping, all writer and dashboard integrations, two-school browser acceptance, terminology review and operational recovery evidence require review before any rollout.

Owner usability acceptance: not given.
