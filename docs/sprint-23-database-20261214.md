# Sprint 23 learner profile database rehearsal

14 December 2026 · Local PostgreSQL 17.6

Run `node tests/profile-full.mjs` from the repository root with dependencies installed, the local Docker socket available and `postgres:17.6` already present. The [test](../tests/profile-full.mjs) uses [two isolated clusters](../tests/fixtures/year-races.mjs) in one disposable container. It disables networking and TCP listeners, uses temporary storage and never pulls an image.

The test builds the checked application baseline, technical seed and update plan. It adds the Sprint 18 managed Auth and locking packages, Sprint 18.5 school-year package and five Sprint 19 beta steps. Two synthetic schools prepare an incoming class and map an existing class. The [fixture](../tests/fixtures/profile-full-items.sql) adds two item snapshots before publication. The test inserts synthetic session and answer records with the application constraints and triggers enabled.

## Results

| Check | Observed result |
| --- | --- |
| Upgrade | Installing [00-profile](../supabase/releases/sprint-23/00-profile.sql) then [01-links](../supabase/releases/sprint-23/01-links.sql) preserved the counts and row digests of all existing tables. |
| Access | Both calls denied anonymous and authenticated database roles. The service role could read for a verified student. Platform administrators, school administrators, teachers, a suspended learner and a mismatched session were denied. Null, negative and excessive offsets failed. |
| Evidence | A completed diagnostic showed the two skills from reciprocal answers. Another learner in the second school had a completion with no skill evidence. A classmate had an empty timeline. The event fields matched the original school, year, grade, subject, programme, release, unit, blueprint and model. |
| Mastery | A passing session alone yielded an unknown result. The exact matching completed mastery attempt produced a pass. |
| Prerequisites | A synthetic owner decision linked the two evidenced skills. Withdrawal hid the link and a later approval restored it at version 3. Learners without those answers saw no links. |
| Transfer and departure | The receiving school accepted the transfer and approved the subject. After 20 new completions, the previous school's diagnostic moved to page two. Its prerequisite remained visible. After withdrawal, both schools' records appeared as history. Reads preserved every table's row digest. |
| Recovery | A custom-format `pg_dump` restored in a separate cluster with a distinct system identifier. Counts and SHA-256 row digests matched for 198 tables. Role denials, grants, profiles, pagination and prerequisite visibility passed again after restore. |

The SHA-256 of the two Sprint 23 SQL files concatenated in installation order was `8f4590c3fab038a755e55604abde006e1ddaf6a5230440d1ae04b2a2e7660da2`.

## Local query timings

A separate `EXPLAIN ANALYZE` of the evidence query with 200 synthetic completions took 891 ms to plan and 10 ms to execute. Limiting join reordering to groups of four reduced these to 78 ms and 8 ms in that trial. The candidate sets `join_collapse_limit=4` only inside `private.learner_evidence_23`. Other database queries retain their existing planner settings.

The rehearsal timed both service calls after the transfer. PostgreSQL measured ten alternating calls per function in a single transaction for each sample size, after `ANALYZE`. The second sample added 179 temporary practice sessions and rolled them back. Each read returned 20 events or one link. All times are in milliseconds.

| Completed sessions | Call | First call | Median of next nine | Range of next nine |
| ---: | --- | ---: | ---: | ---: |
| 21 | Events | 43.36 | 28.75 | 11.98–64.01 |
| 21 | Links | 396.35 | 36.91 | 10.75–58.44 |
| 200 | Events | 48.72 | 18.52 | 14.29–57.78 |
| 200 | Links | 32.12 | 30.98 | 20.91–61.91 |

The first link call took 396 ms. Shared CPU load and cache warmth varied. This small test included only two answered items and one visible prerequisite. It excludes network, browser and Edge Function latency. Use representative answer volumes and concurrent learners before making capacity estimates.

The exercise used provider stand-ins for Auth, storage and scheduling. It covers database behavior with synthetic evidence. Hosted sign-in, real lesson delivery, production performance and provider recovery remain untested here. Production QA not run (paused by owner).
