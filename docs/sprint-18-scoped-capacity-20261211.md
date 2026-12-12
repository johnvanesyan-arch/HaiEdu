# Sprint 18 — current-flow local capacity observations

Record date: 11 December 2026, UTC. Unpublished local qualification on `codex/sprint-18-local-recovery-20261207`. No runtime/product change, push, Actions, hosted target, deployment or settings change. Production QA is paused; human review is deferred.

Owner usability acceptance: not given

**Baseline and elevated owned providers each pass six groups.** The operated A cohort stays at two contexts. Retained B history grows from 1 to 600 synthetic learners; each tier adds one separate genuine B-only active worker. The [baseline receipt](evidence/sprint-18-scoped-capacity-baseline-provider-20261211.json), [elevated receipt](evidence/sprint-18-scoped-capacity-elevated-provider-20261211.json) and [source/evidence ledger](evidence/sprint-18-scoped-capacity-ledger-20261211.json) bind the exact observations and limits.

| Quiet warm HTTP population | Baseline median | Elevated median | Samples per tier |
| --- | ---: | ---: | --- |
| Initial previews | 174.422 ms | 927.339 ms | 5 |
| Durable forward | 174.479 ms | 837.203 ms | 3 |
| Durable reverse | 137.280 ms | 552.089 ms | 3 |

The elevated tier starts with 600 retained learners/12600 closed sessions/25200 answers/1000 archived classes. After the worker it has 601 B learners/12602 total sessions/12601 closed sessions/25202 answers. Baseline after-worker counts are 2 learners/4 total sessions/3 closed sessions/6 answers. Retained closed history is not a concurrent-user workload.

Both tiers complete 12/12 worker requests with no busy/stale response: four draft saves, four resumes and four selected-status reads. Seven baseline requests and all 12 elevated requests have A programme-exclusive observations both before and after the response; no post-only witness is counted. Thus all three elevated routes have four strong overlaps each. Traffic runs during a naturally timed **forward** SQL APPLY/outer COMMIT; reverse follows after traffic stops, with latest draft state checked again. This does not measure concurrent reverse traffic or multiple workers.

Quiet HTTP samples, fresh direct-SQL RPC/outer-COMMIT samples and loaded/observed samples are separate populations. Occupancy observations are lower bounds, and the observer may perturb its separate sample. The initial elevated preview median is 927 ms, while later pair previews are 329–508 ms; backend warming and sample population matter. There is no paired old/current causal comparison, cold-start or percentile claim.

Fixed busy/stale/person/programme controls pass, including irrelevant B saves retaining A confirmation and a real relevant durable change rejecting the old token. Original A results, retained B history, latest tested B work, old receipt replay, guarded entry metadata and owned-provider cleanup remain exact. All product/API/player/build sources stay unchanged; 95 current runner inputs and 197 Edge inputs match both completed receipts. The eac transition, b01 empty-draft proposal, 404 product files, 16 canonical files and browser build `aa705583c2e13c5141cac664d4c2910b0bde4e050346c6dc6633a0548fe03c5f` retain prior qualification.

The first baseline attempt remains failed/incomplete after five groups because a late assertion-only driver edit changed its frozen source. Its f73 execution archive is retained; the clean baseline/elevated runs use df9613d3. Partial groups are not added. Reused functional evidence retains its earlier scope. The one-unit ASCII 2,944-grant SQL shape limit is reused only through exact normalizer/helper equivalence; its older approximately 4.4-second near-cap timing is historical, not a current measurement. No 62-context, full-format, browser or normalizer benchmark is rerun.

**Erratum to the earlier empty-draft predicate count:** the 58 owner SQL cases were **8 valid blank/populated cases plus 50 trimming cases**. Malformed/unsupported shape handling was source-reviewed; those 58 did not exercise it. The old report, receipts, ledger and frozen baseline remain byte-exact; this clarification applies to their evidence description, not executable behavior.

History-correlated cost is observed, but these runs isolate no bottleneck, unexpected contention failure, timeout or accepted-SLO violation. No speculative runtime optimization follows. Residual scaling/profiling remains open; production capacity is not accepted. This is one synthetic retained-history workload with a fixed two-context A cohort and one B worker on captured local hardware/tmpfs settings. Broader active cohorts, multiworker traffic, other routes, aggregate memory, UI/SME/usability, hosted recovery, required CI and rollout remain open. Production QA stays paused; human review stays deferred.
