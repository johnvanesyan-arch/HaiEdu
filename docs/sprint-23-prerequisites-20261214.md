# Sprint 23 prerequisite links

14 December 2026 UTC · Shared platform core · Local rehearsal only

The [Sprint 23 roadmap](sprint-roadmap.md#sprint-23--cross-grade--cross-subject-learner-profile) calls for cross-grade and cross-subject relationships while preserving the original learning record. Earlier course requirements continue to operate independently. The new [SQL candidate](../supabase/releases/sprint-23/01-links.sql) adds a separate history of reviewed curriculum links and a read-only student projection. It installs an empty graph after [00-profile.sql](../supabase/releases/sprint-23/00-profile.sql). All examples in the [test fixture](../tests/fixtures/profile-links.mjs) are synthetic. No real curriculum mappings have been approved or imported here.

## Meaning and limits

The source is a prerequisite for the target. Each endpoint identifies one skill snapshot by the pair `(curriculum_release_id, skill_id)`. A release change needs a separate decision, even when a skill keeps its UUID, code or Armenian name. Both snapshots must belong to activated releases with exact provenance. Pilot, production, superseded and retired releases qualify to preserve historical context.

Two links A → B and B → C show just those two direct relationships. They establish neither A → C nor equivalence. A link does not certify mastery, diagnose a gap, calculate a grade, alter a recommendation, grant course access or change an assessment. Adding or withdrawing it leaves the learner's attempts and historical results intact. Existing in-course prerequisite rules continue to govern access.

## Offline review and withdrawal

1. In the isolated database, resolve both UUID pairs against `public.curriculum_release_skills`. Confirm the programmes, releases and direction against the curriculum review. Keep an external review record with its decision UUID, intended pair, action, expected version, reviewer authority and rationale. No learner data belongs in that record.
2. Verify the SHA-256 digest against the reviewed artifact. As the local database owner, use one short `READ COMMITTED` transaction and a parameterized append for each decision. The [fixture](../tests/fixtures/profile-links.mjs) demonstrates the eight input columns using invented UUIDs and digests. The database checks digest format, uniqueness of the decision UUID and transition validity. The operator remains responsible for the authenticity and contents of the review.
3. Start each ordered pair at version 1 with `approve`. To remove a link, append `withdraw` at the next integer version with a new decision UUID and review digest. Reinstatement needs a new approval at the following version. To correct an endpoint, withdraw the old pair before adding the reviewed replacement in the same transaction.
4. Read back `private.prerequisite_links_23` in version order and check the current result in `private.active_prerequisites_23`. Confirm the source, target, decision UUID, digest, version and database-stamped account and time. Roll back the transaction if the review and result differ. After commit, corrections are append-only.

The trigger rejects skipped versions, stale decisions, duplicate approvals, self-links and cycles. A transaction-scoped advisory lock serializes graph imports so an opposing concurrent decision sees the first commit. Higher isolation levels are rejected because an older snapshot could hide the first writer. The cycle check traverses only the latest active decisions. Student reads do not take this graph lock. Normal updates, deletes and truncation are blocked. An administrator with schema ownership could change the protections, so retain review artifacts independently.

## Student read boundary

Only the server role can invoke `public.service_learner_links_23(p_actor uuid, p_session uuid, p_offset integer)` through the application. Client and service roles have no direct table or view access. The service checks the active student and session before returning data. The learner's distinct eligible release and skill pairs come from the [same evidence query as the timeline](../supabase/releases/sprint-23/00-profile.sql), once per request across all pages. Both endpoints must match. Missing evidence, a different release or a withdrawal hides the link. Staff and other learners gain no visibility into the learner's history.

Each result contains `role` set to `student`, `readOnly` set to true, `offset`, `hasMore` and `links`. Each link exposes `source`, `target` and its current integer `version`. Each endpoint supplies `releaseId`, `skillId`, the skill snapshot `name`, `grade`, the subject label `subject` and `releaseNumber`. Review records, evidence counts and hidden endpoints stay private. Paging sorts by the four endpoint UUIDs after filtering. Offsets run from 0 to 100000. Each response returns at most 20 links and checks one additional visible row. Pages reflect current decisions, so restart at offset zero after an import.

## Local checks

`PROFILE_LINKS_POSTGRES=1 node --test tests/profile-links.test.mjs` passed all nine tests. The eight default embedded database tests use the real profile SQL and a reduced synthetic school schema. They cover direct links, repeated attempts, account and session isolation, release mismatches, loss of evidence, withdrawal and reinstatement, immutable audit records, cycle rejection and two disjoint pages of 20 and 6 links.

The ninth test uses the cached PostgreSQL 17.6 image without external networking. It checks the rejection of repeatable read and serializable imports. Four pairs of concurrent database sessions exercise opposite approvals, competing withdrawals, competing reinstatements and two edges that together would close a 27-node cycle. This test isolates graph imports. It does not benchmark production data volumes.

No hosted migration, publication or deployment was performed. The release status remains **production QA not run (paused by owner)**.
