# Sprint 18 — larger-cohort and multiuser capacity

Record date: 12 December 2026, UTC. Local only. Production QA paused; human review deferred.

Owner usability acceptance: not given

The completed fixed scenario passed 6 groups. It operated 62 A contexts across two schools: two native originals and 60 SQL-cloned closed baselines. The first durable forward/reverse pair used 62 fresh plans, creating 62 mappings and 62 grant events. Original source/mapping associations were preserved. This differs from older 60-fresh-plus-two-retained evidence and does not imply 62 native journeys.

| Current HTTP observations | Preview | Durable forward | Durable reverse |
| --- | ---: | ---: | ---: |
| First pair with 62 fresh mappings, one sample | 1377.237 ms | 3181.396 ms | 610.922 ms |
| Three quiet pairs with 62 retained mappings, median [min–max] | 364.980 [364.271–386.717] ms | 1663.601 [1566.332–1813.539] ms | 615.952 [611.375–757.315] ms |

Retained B history was SQL-expanded from native two-answer templates: 600 fictional learners, 12,600 completed sessions, 25,200 items/answers and 1,000 archived classes. Four fresh, normally signed-in B-only workers brought the B total to 604; this is not 600 native journeys. Each direction independently ran four cycles per worker of draft save/resume/selected status. The observed loaded SQL populations are separate from the quiet HTTP samples:

| Loaded direction | Successful requests | Busy/stale | Strong full-request overlaps | Actual peak / strong peak | RPC body | Deferred outer COMMIT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Forward | 48/48 | 0/0 | 48 | 4/4 | 2573.122 ms | 348.870 ms |
| Reverse | 48/48 | 0/0 | 48 | 4/4 | 1587.636 ms | 159.356 ms |

A strong overlap requires both A-exclusive witnesses and the same A transaction before/after the request. Peaks were recomputed over half-open request intervals, ending requests before starting equal-time requests. Four workers are not 604 concurrent learners. The observed A-exclusive occupancy lower bounds were 2896.379 ms forward and 1727.301 ms reverse.

All 62 original learning snapshots and baseline rows, the 62 owned mappings/grant events, and retained B history hashes remained exact; the latest four workers' draft payloads, revisions and owner links were verified. Same-programme, same-person and global-exclusive controls returned 503; peer-session misuse returned 400 invalid_session_request and a foreign selected context returned 403 learning_context_unavailable, without application writes. An unrelated B save left A's confirmation usable, a relevant state change refused the old token with 409, and the first fresh receipt replayed exactly. All 78 entry metadata bindings, 315 original guards plus four existing learner guards, Auth-transient cleanup and owned-provider cleanup passed.

All 101 executed runner inputs matched final source readback. All 407 product files, 197 Edge inputs, 433 browser source/output paths, 16 canonical files and 99 earlier report/evidence paths remain exact. Only the new local runner extends qualification; no product optimization or deployed change is introduced. Prior evidence is reused at its exact source boundary.

Two earlier attempts remain failed/incomplete and separately archived. Attempt 1 stopped after one recorded group and 62-context forward because of a harness lookup signature; attempt 2 stopped after four groups at a peer-saved-session status expectation (the original contract returns 400 invalid_session_request, while foreign-context 403 is separate). Neither partial counts nor timings are added. A narrow existing mock test confirms the routing contract; it is not captured attempt 2 response evidence or an added native group.

The local cgroup envelope was four CPUs/16 GiB, PostgreSQL 17.6 with shared_buffers=128 MB and work_mem=4 MB, with PGDATA on tmpfs. No tuning was performed. These timings do not measure persistent hosted storage I/O. Fresh/quiet HTTP, loaded SQL/COMMIT and observed occupancy are distinct populations; occupancy is a lower bound and observation may perturb its sample. Small fixed samples establish no general ceiling, percentile/SLO, aggregate-memory, wider policy/media/shared-form/legacy, UI/SME/usability, hosted CI or rollout acceptance. Residual scaling stays open. No Actions or production access occurred.

Evidence: [provider](evidence/sprint-18-cohort-capacity-provider-20261212.json), [source/evidence ledger](evidence/sprint-18-cohort-capacity-ledger-20261212.json). Earlier [query-cost evidence](sprint-18-query-cost-20261211.md) remains unchanged.
