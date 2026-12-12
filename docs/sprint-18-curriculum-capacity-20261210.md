# Sprint 18 — local curriculum transition capacity qualification

Record date: 10 December 2026, Asia/Yerevan. Unpublished local work on `codex/sprint-18-local-recovery-20261207`, base `d4052ce561c652e5eb6ad05990c78db64073aac5`. John authorized capacity qualification with everything local, existing evidence reused, no GitHub Actions, production QA paused and human review deferred.

Owner usability acceptance: not given.

## Question and acceptance boundary

This qualification measures the existing fixed 105-table global transition fence and its operational limits. It does not change lifecycle, authorization, learner-history or rollback rules. No transition-specific latency, lock-duration, school/learner-count or concurrent-classroom SLO has been accepted in the project. Existing teacher UI/read budgets belong to another flow and are not adopted as transition acceptance gates.

Completion of this local measurement task is distinct from production capacity acceptance. A successful harness check means the stated workload/schedule and preservation assertions were observed. It does not mean that an arbitrary production population, disk configuration, interactive operator delay or busy classroom workload is qualified.

## Evidence reused and measured dimensions

The [operator UI report](sprint-18-curriculum-operator-ui-20261210.md), [API report](sprint-18-curriculum-transition-api-20261210.md) and [commit guard report](sprint-18-curriculum-commit-20261207.md) retain the existing browser/authentication, transaction/finalizer, forward/rollback, receipt recovery, privacy and erasure evidence. Those business sources remain frozen. No full old API/core/browser suite or uploaded-file/natural-lease phase is repeated for this benchmark.

The earlier [BF-23 teacher-read audit](qa/teacher-read-audit-20261117.md) supplies a grounded synthetic volume: 60 students, 1,000 archived classes, 1,260 closed sessions and 2,520 answers. Its SQL cloning pattern is a fixture construction technique, not evidence of 60 simultaneous browser sessions or a transition SLO. New tiers keep the operated two-context plan separate from unrelated programme history so the global cost is visible. A larger bounded tier and a separate fresh-grant cohort are measured only within owned-fixture resource limits.

The measurements distinguish:

- actual HTTP latency through Auth/Edge/PostgREST;
- server RPC execution versus the subsequent ordinary deferred COMMIT;
- natural observed table/advisory lock windows and another programme's writer/read behavior;
- preview-to-confirmation gaps and unrelated committed-write invalidation;
- request/JSONB byte limits and pure normalization cost;
- off-scope retained-history growth versus active-context/grant growth.

Small samples are reported as raw values, count, minimum, median and observed maximum. First observed calls are not called cold-cache measurements: fixture insertion and earlier calls warm caches. No population percentile or production throughput guarantee is inferred. Deliberate confirmation/scheduling waits are recorded separately from execution time. ROLLBACK-only samples are not used as deferred-COMMIT results.

## Known cost and interference model

Every successful preview captures all 105 relations once; a fresh commit captures them before/after the operation and again in the deferred finalizer. Most relations materialize and sort full row JSON, then encode/hash it. Global row width, history volume and temporary-sort behavior matter; the bounded request size does not bound this database work. Every global enrollment also runs an authority observation. Active operated contexts scan planned grant arrays, and normalization builds a growing JSONB grant array.

The EXCLUSIVE NOWAIT fence covers shared curriculum, learner history and minimal Auth authority across programmes/schools. Plain SELECT can proceed, but DML and row-locking reads can block. This includes relevant Auth sign-in/refresh/logout writes; ordinary endpoints that take locks or record events are not equivalent to plain SELECT. An existing writer can make the transition busy; a writer arriving afterward can wait for the transition to finish.

The state checksum is global. An unrelated committed save between preview and reason/confirmation/recovery-download can make a later commit stale, even if the operation itself is fast. Exact committed-receipt replay avoids the state/observation passes but still takes the global fence and verifies current MFA authority.

Advisory keys cover all historical learners of the programme, including ended contexts, at approximately `learners × (1 + selected units + programme unit codes)`, plus the relation locks and other backend demands. PostgreSQL's shared lock table is a separate resource limit; `max_locks_per_transaction` is not a per-transaction hard cap. A 10,000-entry array limit is not a proven usable multi-unit/learner capacity. No shared-lock exhaustion test is inferred from source analysis alone.

## Environment and results

Local measurement is complete; **an online production operating envelope is not cleared**. The guard preserves its tested data/authorization boundaries, but the measured cost and interference are material. No runtime rule or PostgreSQL memory/lock setting was changed to obtain these results.

The [baseline](evidence/sprint-18-curriculum-transition-capacity-baseline-20261210.json), [moderate](evidence/sprint-18-curriculum-transition-capacity-moderate-20261210.json) and [elevated/cohort](evidence/sprint-18-curriculum-transition-capacity-elevated-20261210.json) receipts pass five, five and six measurement groups respectively. These are observation/preservation groups, not accepted latency gates. The [source/evidence ledger](evidence/sprint-18-curriculum-capacity-ledger-20261210.json) binds every stage, runner revision, source-equivalent reused check, failed attempt and remaining limit.

### Retained history outside the operated programme

Each row below keeps **two active operated contexts and one unit**. After an initial two-fresh-grant forward/reversal warm-up, five measured forward/reversal pairs use the two retained accepted mappings and **zero new planned grants**. Forward is actual Auth/Edge/PostgREST HTTP; curriculum reversal uses actual service SQL followed by the normal deferred outer COMMIT. These are durable operations, not transaction-ROLLBACK simulations.

| Other-programme students | Other-programme closed sessions / answers | Archived classes added | Warm HTTP preview median / maximum | Warm HTTP forward median / maximum |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 2 / 4 | 0 | 0.076 / 0.139 s | 0.122 / 0.135 s |
| 60 | 1,260 / 2,520 | 1,000 | 0.527 / 0.634 s | 1.101 / 1.147 s |
| 600 | 12,600 / 25,200 | 1,000 | 5.776 / 6.385 s | 11.290 / 11.503 s |

There are five samples per displayed metric; the receipts retain every raw value. The global totals are six / 1,264 / 12,604 sessions and 12 / 2,528 / 25,208 answers. Global student-profile counts are two / 61 / 601 because the original other-programme learner is also one of the two operated learners. The three grown history tables contain approximately 27 kB / 5.82 MB / 58.08 MB of projected row JSON; that is not the complete 105-table dataset size.

The curriculum-reversal SQL samples open a **new backend per pair** with warm relation data. Their median server RPC bodies were 0.540 / 1.784 / 8.395 s, followed by separately measured median outer COMMITs of 0.023 / 0.257 / 2.282 s. These are instrumented EXPLAIN body measurements and fresh-backend function/catalogue plan costs. They must not be added to or substituted for pooled HTTP forward latency. Persistent SQL-preview and HTTP backend warm-up patterns are separately retained. Even the tiny fixture’s first two-fresh-grant HTTP forward took 0.708 s; its later 0.122 s retained-mapping median does not represent every first-use path.

### Natural contention and confirmation gaps

The extra natural-preview probes add no deliberate transaction hold. With a fresh direct SQL backend, `public.attempts` was observed under EXCLUSIVE lock for at least 0.442 / 1.442 / 5.708 s. These are sampled **lower bounds on one relation within the closure**, not precise first-to-last lock times across all 105 tables. The 2 ms observer perturbs these separate samples; their timing is not pooled with the warm HTTP trials.

The normal other-programme writing operation shares a learner with the operated cohort. At elevated volume it waited on the learner’s **advisory** lock for an overall 5.729 s operation wall time. This is cross-programme/same-person interference, not proof by itself of different-person table-fence contention.

The elevated run therefore adds a separate controlled SQL `SELECT ... FOR UPDATE` on a B-only learner who is absent from the operated cohort. It takes no learner advisory key and changes no data. It was observed waiting on `relation / RowShareLock / public.profiles` for an overall 5.697 s, then completed after the preview fence released; its transaction rolled back without DML. In the reverse ordering, the existing B-only row lock made actual admin HTTP preview return fixed busy/503 in 69.617 ms without changing protected data. This demonstrates global table-fence collateral independently of same-learner serialization. It is a database-fixture row-locking read, not a fresh different-person normal HTTP writer test.

A plain `SELECT count(*) FROM public.attempts` completed while the fence remained held: 2.265 / 3.676 / 4.510 ms in the three probes. That does not qualify all read endpoints; some normal endpoints take row locks or write observations. Existing normal writing transactions produced bounded fixed busy replies (47.803 / 46.631 ms in the first two tiers; exact larger values are in its receipt).

At each history tier, one deliberate normal B save was inserted between preview and commit under scheduled waits of 0, 1 and 5 seconds. **All nine controlled attempts returned fixed stale/409 and made no transition DML.** Actual preview-to-commit gaps also include the writer and verification overhead, and are recorded separately. This demonstrates invalidation by an included unrelated save; it is not a stochastic traffic success rate or a claim that zero-delay uncontended operations fail. Successful uncontended pairs above provide the control.

### Fresh compatibility cohort and request limits

After the large-history phase, 60 newly constructed A learners with closed starting results are added. The operation now has **62 active/historical contexts, 60 fresh exact grants and two retained mappings**. One actual HTTP forward completed in 10.401 s and returned the expected durable 60-grant receipt; the normal curriculum reversal also committed. A separate fresh-backend body-only diagnostic took 9.566 s and deliberately transaction-rolled back: it excludes deferred COMMIT and is not another durable timing. One later natural preview observed 186 advisory keys, matching three keys for each of the 62 one-unit historical learners. This is one fresh-cohort success, not a 600-context migration, multi-unit limit or tail-latency claim; its lower single value than the warm-history median does not isolate grant overhead.

Actual PostgreSQL byte checks establish a **2,944-grant** maximum for the particular one-unit, one-character ASCII reason commit shape: 1,048,516 bytes of JSONB text. The next grant gives 1,048,872 bytes and is rejected by the unchanged 1 MiB SQL limit. The compact HTTP envelope alone could fit 3,046, so the SQL representation is the tighter bound in this shape. More units, longer reasons and other file/envelope details can reduce it. This is a mapping/context limit for that shape, not a universal learner capacity.

Three pure-normalizer samples at the near-limit shape had a median 4.437 s **before** the service acquires its table closure. These probes use synthetic UUID references and establish only normalization/byte behavior, not accepted mappings or a runnable 2,944-grant transition. The 10,000-unit shape boundary was also checked only in the pure normalizer; no 10,000-key advisory-lock or whole-release operation is implied. A ready atomic cutover cannot blindly split required grants into separate activation requests. Larger plans need an explicitly designed protocol rather than automatic batching.

### Environment, preservation and evidence limits

The owned instance is PostgreSQL 17.6 with 4 MB work_mem, 128 MB shared_buffers, 100 max_connections and 64 max_locks_per_transaction; no memory, planner-GUC or lock-pool tuning was applied. Fixture construction refreshes statistics with ANALYZE, and direct timing statements have the separately recorded timeout. The execution environment recorded five visible logical CPUs, a four-CPU cgroup quota and a 16 GiB cgroup memory limit; the owned database container has no extra explicit Docker CPU/memory limits. PGDATA is tmpfs. This cannot establish hosted persistent-storage, production network or production cache performance.

At the elevated history-phase checkpoint, cumulative database counters recorded 264 temporary files and 6,205,833,216 bytes (about 5.78 GiB) of temporary writes. These counters include setup and measured/verification queries, can lag, precede the additional fresh-cohort phase, and are neither per-request I/O nor peak RAM nor network egress. The source’s full-row JSON materialization/sorting and measured EXPLAIN temporary blocks expose a cost that fast tmpfs does not turn into a production SSD qualification.

Only three retained learning-history row families are deliberately scaled, with synthetic Auth/profile/roster/archive construction. Normal answer-receipt, exposure, writing, upload/audio and other companion-family densities are not fully reproduced. The fixture is one governed unit with a two-question bank. It is not 600 simultaneous browser users, a real-content four-subject capacity proof, a dense production dataset or a maximal multi-unit/advisory-pool test. Natural unrelated enrollment/lease clock-boundary churn remains unexercised. SQL volume construction retains the real constraints/triggers but is not normal learner activity or learner scoring evidence.

All observed HTTP calls settled with responses; there was no timeout uncertainty. Direct SQL diagnostics used 15 s per-statement limits, while the owned gateway’s REST hop has a 20 s ceiling, the outer Python client 45 s and Edge worker 60 s. Those are fixture transport/protection limits, not production SLOs. Deferred COMMIT remained enabled. Every durable call executes the unchanged guard’s before/after/deferred history and state checks; the six quiescent forward receipts per stage retain identical history digests. Busy/stale refusals also have independent before/after protected-row hash comparisons. Prior independent saved-result, browser, privacy and erasure readbacks are reused from the frozen receipts rather than repeated by this timing driver. The canonical SQL catalogue and runtime sources remain exact, and all owned Auth sessions, synthetic source sessions, containers, networks and bundles were removed.

The first moderate attempt completed all five warm pairs but its natural observer scheduled the other-programme/same-person writer before all learner advisory keys had been acquired. The guard correctly returned busy. Its partial receipt remains [preserved](evidence/sprint-18-curriculum-transition-capacity-moderate-20261210-attempt-1.json). Subsequent probes explicitly order the executor first, retain the earlier contention outcome and distinguish advisory versus disjoint relation waits. This was a measurement-schedule correction, not a product repair or a weakened fence. Pure payload results are reused by exact SQL/helper hashes; stage-specific instrumentation/source revisions remain bound separately.

### Practical conclusion

The current conservative guard is correct within the exercised schedules but has material global latency/interference and a fragile interactive preview window. These results do not clear online rollout or establish an accepted production capacity. Before active-classroom use, define an operating budget and choose a bounded redesign: reduce full-history serialization/global fencing and irrelevant preview invalidation, and make grant normalization scale without growing JSONB-array copying. Alternatively, a separately designed and enforced quiescent operating mode needs its own qualification. Merely increasing memory, shortening leases, omitting history checks, changing payload limits or splitting required grants is not established as a safe remedy by this test.


## Release boundary

No product SQL, API, UI, baseline/update plan or hosted migration is changed by capacity qualification. Real-content decisions, unsupported lifecycle policies, owner usability, hosted recovery and any required lock/throughput redesign remain separate. Exact-source rollout and required hosted CI still require authorization.

Production QA not run (paused by owner). Human review deferred. No push, PR, merge, Actions, deployment, production access, hosted write or settings change. Existing required CI and manual production-QA controls remain intact; Notion synchronization remains deferred until publication. Affected production QA for this measurement-only slice: none. The earlier unpublished UI release still has its separately recorded shared-SDK/navigation QA impact; these local measurements do not waive it.
