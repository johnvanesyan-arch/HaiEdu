# Sprint 26.5 · Local database scale rehearsal

14 December 2026 UTC · PostgreSQL 17.6 · Synthetic data only

## What changed

One annual publication computes regional and national participation together. The [publication query](../supabase/releases/sprint-26/01-analytics.sql) checks the academic year, student placement, membership, enrollment, teacher assignment and exact session provenance. The system retains the privacy-filtered totals. A dashboard lookup selects a frozen result by year and region, with a distinct national entry for a null region. Additional dashboard visits do not rescan learning history.

In an initial 5,000-student trial, the planner underestimated the number of rows matching several correlated school, class, enrollment and student keys. It repeatedly read a school's session records for each enrollment. The private function `measure_26` discourages nested loops during this one national aggregation. Its settings end with the function. Sign-in and interactive transactions retain normal planning. The [directory index](../supabase/releases/sprint-26/00-hierarchy.sql) covers active school administrator memberships, so staff pagination can skip student and teacher memberships.

## Reproduce

Run `node tests/national-scale.mjs` from the repository root with project dependencies installed and a cached `postgres:17.6` Docker image. The [test](../tests/national-scale.mjs) uses a [disposable offline cluster](../tests/fixtures/year-races.mjs) on memory-backed storage with no host ports. It accepts no database URL. Hosted identity, storage and scheduling use local stand-ins.

The [fixture](../tests/fixtures/national-scale.mjs) loads the checked baseline and updates, synthetic curriculum, and local SQL candidates through Sprint 25. It creates a legacy roster and its equivalent school-year mapping directly in ten-school batches. Existing triggers populate session context. The test installs the five Sprint 26 scripts on that populated database, links schools through the service procedure and runs `ANALYZE` before comparing plans. This tests the reporting queries. It does not measure account provisioning or bulk enrollment throughput.

| Input | Count |
| --- | ---: |
| Regions | 10 |
| Schools | 250 |
| School administrators | 250 |
| Teachers and subject classrooms | 1,000 each |
| Students with a current placement | 25,000 |
| Subject programmes | 2 |
| Curriculum releases | 3 |
| Completed diagnostic sessions | 13,750 |
| Unfinished diagnostic sessions | 2,500 |
| Open urgent support escalations | 250 |
| Closed support cases | 4,750 |

Exactly 12,500 students completed at least one session. Repeat completions contributed once per student and the unfinished sessions contributed none. National participation was 50%. Each region held 25 schools and 2,500 students, with participation rates from 30% to 70% in ten-point steps. The test checks all eleven reports, the national and regional support counts and all ten pages of schools and administrators for missing or duplicate entries. The diagnostic records carry no item-level answer evidence. Participation measures completion only.

## Measurements

The runner compares every aggregate field across the two plans and independently checks the published results against the generated population. `EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)` executes the same aggregation with default nested-loop planning and with the function's local setting. Both use a join collapse limit of four. After a warm-up the test alternates the order of the two plans and reports the median of three executions each. Shared blocks count buffer hits plus reads, including repeats.

| Local run | Default plan | Publication plan | Default blocks | Publication blocks |
| --- | ---: | ---: | ---: | ---: |
| Initial fixture | 791.7 ms | 192.6 ms | 1,072,839 | 3,446 |
| Final fixture | 1,538.4 ms | 409.8 ms | 1,074,839 | 3,287 |

Both runs used the same population. Other local checks shared the four CPUs, so absolute times vary between runs. The final fixture loads the second programme through an optional parameter of the shared seed helper. Neither plan wrote temporary blocks for this sample. The administrator directory used the partial index `national_admin_directory_26`. In the final run the full `publishSnapshot` database operation took 335.9 ms, including scope validation, persistence and a replay receipt.

Each read measurement below covers 50 sequential SQL calls by the synthetic master administrator after one warm-up. Calls within each series share a database connection and transaction. The 95th percentile is the 48th value in ascending order. Bytes measure the formatted JSON result in PostgreSQL.

| Final run | Median | 95th percentile | Bytes |
| --- | ---: | ---: | ---: |
| National participation | 0.34 ms | 0.95 ms | 154 |
| Regional participation | 0.39 ms | 3.63 ms | 186 |
| Region directory | 0.60 ms | 1.36 ms | 916 |
| First school page | 0.64 ms | 3.63 ms | 3,296 |
| First administrator page | 0.90 ms | 3.94 ms | 4,925 |
| Regional support and recovery status | 0.55 ms | 1.60 ms | 219 |

## Remaining evidence for 26.7

The fixture uses one year, equally sized schools and a single sequential client. Its timings exclude browser, Edge, network and managed storage latency. They cannot establish production throughput, availability, infrastructure sizing or an SLA.

Before sizing hosted infrastructure, repeat the plan checks on uneven schools with several years of accumulated history and many sessions per learner. Measure temporary writes, buffer reads, connection wait, publication time and user-facing latency under concurrent sign-in, assignment and reporting traffic. Recheck the planner choice after each major PostgreSQL upgrade. If the annual publication approaches the request deadline, schedule a bounded background publication and expose results only after the complete privacy check. Keep historical snapshots immutable.

Production QA not run (paused by owner).
