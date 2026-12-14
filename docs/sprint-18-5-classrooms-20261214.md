# Sprint 18.5 teacher classrooms and Headmaster decisions

14 December 2026 UTC · Isolated database candidate · No production rollout

## Scope and changes

The [classroom candidate](../supabase/releases/sprint-18-5/03-classrooms.sql) uses the [school and placement foundation](sprint-18-5-foundation-20261214.md) and the existing public institutional tables. It implements the teacher creation and claim decisions from [sections 5 and 12 of the approved policy](academic-year-rollover-localization-policy.md). This shared logic uses school, academic year, subject programme, grade, release and assignment records. It makes no subject or grade a default.

The existing institutional creation path accepts a teacher-supplied name. It has no canonical school-class grouping or competing-claim workflow. The candidate service requires a prepared group in the enabled school's current active year. The programme selector identifies the subject and grade. The designation must be exactly one uppercase Latin letter A through E. The server builds the title from the published subject, grade number and designation. An unknown group or an unreviewed legacy classroom in the same grade and subject blocks creation. No existing record is matched by name.

The new private mapping reserves one classroom per school class and subject across programme versions. Deferred foreign keys enforce atomic publication of the classroom and assignment. The group's row serializes simultaneous creation attempts. The active assignment has an exclusive upper time bound at the earliest of year end, membership expiry and subject authorization expiry. The assignment resolver checks the current teacher, compatibility field, active school context, effective membership and subject grant, published programme and at least one matching currently released and claimed published unit. Unit-level learning access still requires separate authorization.

The controlled path blocks direct legacy creation for enabled schools, manual renaming of mapped classrooms and competing active assignment writes. The classroom creator remains on the immutable historical assignment and in the private mapping. The public class teacher field remains a compatibility projection. Handover updates that projection to the new authorized teacher.

## Service contracts

All four functions are service-only. A future authenticated adapter must derive the actor and live session from the verified request. Each call must still pass its scoped database checks. The Headmaster requires an active school-admin membership in the selected school and a live AAL2 session. The new tables have row-level security enabled and no direct client grants.

| Function | Behavior |
| --- | --- |
| `service_create_subject_classroom_185` | Accepts actor, session, school, year, programme and designation. Returns the authorized teacher's created or existing classroom and assignment, with reconciliation state. A competing teacher receives only a conflict status and case reference. |
| `service_list_teaching_claims_185` | Lists up to 50 cases for the requested school and status with a UUID cursor. |
| `service_review_teaching_claim_185` | Returns scoped case details, audit history, proposed change, affected counts and a confirmation revision. The revision incorporates the assignment, claimant, current school context, teacher authority, enrollment, pending invitation, join code and other open claim identities. |
| `service_resolve_teaching_claim_185` | Requires the current preview revision, decision and reason. Retain and correction keep the incumbent. Handover ends the assignment and starts the replacement at the same instant. Exact decision retries replay the receipt. A stale or conflicting decision fails. |

Repeated claims by the same membership against the same assignment reuse one case. A handover supersedes competing claims on the former assignment, revokes unused invitations and codes and queues reconciliation. It never grants subjects, recreates profiles or transfers private drafts. Existing fulfillment and the eligibility of new enrollments are separate. A pending claim leaves the incumbent in place and blocks new delivery in the enrollment candidate.

The isolated classroom file refuses to move a populated roster on its own. The [enrollment candidate](../supabase/releases/sprint-18-5/04-enrollment.sql) replaces that guard with an atomic transfer of eligible placement-backed enrollments. Enrollment identities referenced by existing evidence stay attached to the old assignment. An unreviewed legacy roster or unfinished learning session requires resolution first. Failure rolls back the decision and all related writes.

## Verification

- `node --test tests/year-classrooms.test.mjs` passed 12 reported tests including the parent test. The isolated PGlite database used synthetic accounts in two schools. Checks covered live sessions, service permissions, school boundaries, current and setup years, selectors, publication, grants, programme revisions, assignment dates, old paths, retained and corrected decisions, invalidated previews, handover, invitation revocation, retry and rollback.
- `node tests/year-classrooms-concurrency.mjs` passed six races on an isolated PostgreSQL 17.6 container using only a Unix socket and no external network. Each race observed a real lock wait. Two subjects used one school class, a retry returned the existing assignment, a competing teacher got one case, concurrent Headmaster decisions could not overwrite each other, and preceding subject revocation and year closure each blocked a waiting creation. The runner removed the container.
- `node --test --test-concurrency=1 tests/year-classrooms.test.mjs tests/year-enrollment.test.mjs tests/year-progression.test.mjs` passed 32 tests at this checkpoint including the 12 classroom tests. This run exercised the integrated populated handover and preservation of evidence identity.

## Remaining work and release

The service is staged outside the live migration chain. No school was enabled. Existing browser and Edge Function consumers still require a reviewed switch to the controlled path, including validated request shapes, refreshed permissions, conflict filtering and resolution screens, subject authorization impact review and historical visibility checks. Group creation on initial onboarding is deferred. This implementation requires an existing exact school class. Before release, complete reviewed legacy mapping, compatibility comparisons, full-stack checks against the deployed schema including curriculum guards, rollback rehearsal, authenticated two-school and role-specific browser checks, and Armenian wording review.

Production QA not run (paused by owner). No current browser acceptance workflow consumes the isolated SQL. No real account, production migration or production data was used.

Owner usability acceptance: not given.
