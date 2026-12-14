# Sprint 24.5 database rehearsal

14 December 2026 UTC · PostgreSQL 17.6 · Two fictional schools

## Reproduce the check

Run `node tests/intervention-full.mjs` from the repository root with project dependencies, the local Docker socket and the cached `postgres:17.6` image. The [test](../tests/intervention-full.mjs) uses the [profile fixture](../tests/profile-full.mjs) and an [offline runner](../tests/fixtures/year-races.mjs). The container has no network, published ports or persistent volumes. The test accepts no connection string. Both PostgreSQL clusters use local sockets with TCP disabled.

The fixture loads the checked application baseline, technical seed and updates, then the Sprint 18 Auth changes, Sprint 18.5 school-year package, Sprint 19 beta, Sprint 23 profiles and Sprint 24 analytics. Application triggers, constraints and grants stay active. Local fixtures stand in for hosted authentication, storage and scheduling. The synthetic course and its questions convey no content approval.

## Installation and recovery

Apply [00-bank](../supabase/releases/sprint-24-5/00-bank.sql), [01-plans](../supabase/releases/sprint-24-5/01-plans.sql) and [02-work](../supabase/releases/sprint-24-5/02-work.sql) in order to the isolated fixture. The first two steps reference helpers or tables installed later in the sequence. Keep the feature disabled until all three are present. The service entry point is `public.service_intervention_245`. Six private tables hold plans, events, receipts, results, first presentation times and option orders.

The SHA-256 digest of the three SQL files concatenated in installation order was `69fe33242686d6270485e2ede741da41a11cc3944609b0320073066acd73e65a`. The runner checks that those files stay unchanged during the test.

The rehearsal compared counts and SHA-256 row digests across all 198 existing tables during installation. It reapplied the three files after assignments and submissions and checked that all 204 tables were unchanged. A custom-format dump restored into a second cluster with a different PostgreSQL system identifier. All 204 table counts and digests matched. Privilege checks, school boundaries, learner history, inbox summaries, staff evidence and plan results still passed after recovery.

For a future operational rollback, disable the intervention feature and retain the private records and linked practice evidence. Restoring a test dump into an empty cluster verifies recoverability. A live rollback would require a separate approved plan to preserve writes made after a backup.

## Workflow checks

| Check | Observed outcome |
| --- | --- |
| Access | Anonymous and authenticated database roles could not execute the functions. The service role could use the RPC and lacked direct access to the six private tables. Invalid or expired sessions, a suspended teacher, revoked subject authorization, disabled year context and a mismatched classroom were denied. |
| Classroom directory | Before any plan existed, each current teacher received only the assignment and eligible release for that classroom. A colleague at the same school, a different school, a previous year, a mismatched session and a revoked subject grant all failed. The same checks ran after recovery. |
| Bank | Four questions were available from the six synthetic practice candidates. An unreviewed item and an item also in a diagnostic blueprint were withheld. A question shared with chapter review through the same unprotected practice pool remained eligible. |
| Approval | Draft and approved work stayed out of the learner inbox. Assignment made the work available to the selected learner. Another student and a different school could not open it. |
| Choice order | The fixed-order item retained its sequence. The shuffled item retained its presented order across reload and submission. PostgreSQL recorded the same private order, presentation algorithm, displayed letter and canonical answer. A choice submission before opening was refused. |
| Atomicity | A malformed second response invalidated the whole submission. Table digests matched their pre-submit values. No partial attempt or exposure remained. |
| Evidence | The initial assessment scored 1 of 2 and the linked reassessment scored 1 of 1. Two completed practice sessions contained three reciprocal attempts and three exposure events. The profile and staff evidence agreed on the same release, model and classroom. Neither session declared a mastery result. |
| Transfer | Previously assigned work became inaccessible at both schools after transfer. The original teacher's plan counted an unavailable recipient and withheld the former student's identity. |

The mixed-choice test initially found that the automatic session trigger could save a different order from the one displayed. The revised workflow uses the course option generator on first open and carries that order into the new session slot in the submission transaction.

All four teacher work types use the practice evidence path. The database saves the responses under the active learning model for profile and staff reporting. It leaves skill mastery updates, baseline diagnostics and chapter progression to the existing course workflows. A first presentation time is kept for the plan. Per-question durations remain unknown because the learner submits one batch.

## Concurrent requests

The test runs each pair through independent PostgreSQL connections. It confirms that the second transaction is waiting for a lock before committing the first. Six pairs cover duplicate draft creation, duplicate assignment, competing approval and rejection, cancellation against learner submission, duplicate submission, and two distinct answers to the same reassessment. Identical requests received the original receipt. A stale decision or competing answer conflicted. Cancellation blocked the waiting submission and left the prior diagnostic attempts unchanged.

These tests exercise transaction behavior on a small synthetic cohort. They establish no hosted capacity or response-time estimate. No hosted migration, real student data or production login was used. Production QA not run (paused by owner).
