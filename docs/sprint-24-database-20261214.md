# Sprint 24 database rehearsal

14 December 2026 UTC · PostgreSQL 17.6 · Fictional school records

## Scope

Run `node tests/analytics24-full.mjs` from the repository root with project dependencies, the local Docker socket and the cached `postgres:17.6` image. The [rehearsal](../tests/analytics24-full.mjs) extends the [Sprint 23 transfer fixture](../tests/profile-full.mjs). The [runner](../tests/fixtures/year-races.mjs) uses a disposable container with networking disabled and temporary storage. Each database uses a local socket with no TCP listener. The runner accepts no connection string and never pulls an image.

The fixture builds the checked application baseline, technical seed and update plan, then installs the Sprint 18 managed Auth and lock changes, Sprint 18.5 school-year package, Sprint 19 beta steps and both Sprint 23 profile steps. The application triggers and grants stay active. Auth, storage and scheduling use local stand-ins. Two schools share a fictional course release. The fixture publishes diagnostic and practice item snapshots before sealing the blueprints, then the first school transfers a student to the second.

The Sprint 24 installation order is [00-evidence](../supabase/releases/sprint-24/00-evidence.sql), followed by [01-portability](../supabase/releases/sprint-24/01-portability.sql). Each function reads existing records. No report cache or new student record is required.

## Verification

| Check | Result |
| --- | --- |
| Upgrade | Counts and SHA-256 row digests stayed unchanged across installation on a populated database. |
| Direct access | Anonymous and authenticated database roles could execute neither public function. The service role used the verified staff and student scopes. The report projection was checked separately against the SQL output. |
| Revocation | A mismatched or expired session, suspended teacher, revoked subject grant, insufficient administrator assurance and disabled school context denied the relevant reads. |
| School and classroom | A teacher needed the exact assignment. A second teacher at the same school could not read it. School administrators could select only their own school and year. An unknown release failed. |
| Evidence | The roster retained an enrolled learner without a completion. The two diagnostic answers matched their original blueprint, release, unit and skills. A session result alone yielded an unknown mastery outcome. The corresponding exact attempt established the pass. |
| Transfer and departure | Each school retained its own evidence. The original teacher lost the transferred learner’s name. The receiving teacher lost it after departure. The school service received no learner names. |
| Small groups | Twenty-one completions by two learners did not qualify the group for school metrics, staff downloads or benchmarking. The assigned teacher retained the authorized class report. |
| Personal download | The student's 21 events matched both pages of their personal history, including the prior school. Disabling that school excluded its record. Other students saw their own single event or no events. Staff could not use the student route. An export of 1,001 records failed as a whole. |
| Recovery | A custom-format dump restored into a separate cluster with a different system identifier. The test matched all 198 table counts and SHA-256 row digests, repeated grants, scope denials, staff reads and student downloads, then checked that those reads left table data unchanged. |

## Timing method

The timer runs inside PostgreSQL to exclude process startup. Two learners share a classroom. Temporary samples add a reciprocal practice answer to each practice session, verify the expected count and metadata, then roll back. Each sample uses ten alternating teacher and administrator calls in one transaction after `ANALYZE`. The first call is listed separately. Other values are the median of the remaining nine calls, in milliseconds.

| Sessions | Answers | Teacher first | Teacher median | School first | School median |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 21 | 19 | 25.70 | 1.21 | 9.61 | 1.24 |
| 200 | 198 | 24.60 | 7.83 | 13.49 | 8.74 |
| 1,000 | 998 | 50.03 | 30.17 | 76.71 | 32.34 |

A separate `EXPLAIN ANALYZE` comparison used the staff evidence query with the teacher's scope values substituted. The previous plan grouped the same answer records once per session. With 1,000 sessions the grouping ran 1,000 times. Materializing the groups and using a full join reduced it to one grouping. Every answer originates from a completed session, so the join preserves sessions with no answers and introduces no extra sessions. Query execution in this sample fell from 1,904 ms to 40 ms at 1,000 sessions, and from 71 ms to 10 ms at 200 sessions.

These are local diagnostics. The timing sample used one course, one classroom and repeated answers to the same practice item. The ten-call samples had variable CPU load. The teacher call at 1,000 sessions reached 174 ms on one repeat. The measurements exclude browser rendering, network, provider latency, report preparation in JavaScript and concurrent users. Test representative school sizes, question distributions and user concurrency before making a capacity or hosted performance claim.

The verified SHA-256 of the Sprint 24 SQL files concatenated in installation order was `b0e8d61e6cda7c0d9163466b88771b210f7599af551442895e0753d7ad5a0fa6`. The test checks that the files stay unchanged during each run.

No hosted migration, real student data or production sign-in was used. Production QA not run (paused by owner).
