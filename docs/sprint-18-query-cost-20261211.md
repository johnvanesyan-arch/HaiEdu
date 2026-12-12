# Sprint 18 — profiled query-cost correction

Record date: 11 December 2026, UTC. Local only. Production QA paused; human review deferred.

Owner usability acceptance: not given

Two private observation/preview-state query rewrites are implemented in a separate, guarded local proposal. Both fresh baseline and elevated confirmations passed, each with a complete six-group current-flow qualification. Original A results, retained B history and latest tested B work survived durable forward/reverse changes. The confirmed benefit is lower elevated paired medians; this does not establish uniform or tail improvement. The observer carries candidate parent/session IDs to avoid a redundant full answer-table lookup; preview uses captured unique IDs for four keyed history reads, preserving scope and orphan filters. Installation order is the unchanged transition proposal (`eac34e6c…`), the unchanged empty-draft proposal (`b01baf8f…`), then the unregistered local [query-cost proposal](../supabase/proposals/curriculum-transition/query-cost.sql).

| Paired HTTP median, three samples per version and tier | Baseline old | Baseline new | Elevated old | Elevated new |
| --- | ---: | ---: | ---: | ---: |
| Preview | 102.693 ms | 110.367 ms | 280.501 ms | 175.441 ms |
| Durable forward | 222.595 ms | 220.808 ms | 714.031 ms | 526.748 ms |
| Durable reverse | 187.122 ms | 174.583 ms | 708.977 ms | 473.692 ms |

The small-tier preview median increased about 7.7 ms. The elevated preview maximum also increased, from 412.281 to 462.651 ms. These small samples provide no percentile or tail guarantee. Separate new-body elevated quiet medians were 168.595/436.323/413.909 ms; they are a different population, as are observed SQL/COMMIT and loaded samples. Earlier unpaired capacity timings are not the causal comparison.

Each tier exercised one signed-in B-only worker during a natural A forward change: 12/12 draft-save/resume/selected-status requests succeeded with zero busy or stale responses. Before-and-after A-exclusive witnesses covered six baseline and eleven elevated requests. Traffic overlapped forward only; reverse followed, with latest B work checked afterwards. Fixed A scope remained two contexts; elevated history retained 600 B learners plus one active worker. This is bounded concurrent writing, not classroom-scale concurrency qualification.

Fresh and repeated proposal installation preserved declarations, OIDs, ACLs, settings, all 78 entry bindings and existing guards. Three rollback-only source/cost drift probes refused safely. An old-body preview token committed and reversed under the new bodies; an old-body durable receipt replayed exactly without application writes. The 48 typed relational cases (14 matching outcomes) and five membership-model cases (eight labels) qualify the specific carried-parent/unique-ID rewrites. They do not qualify native orphan insertion, generic bag joins, new formats or wider policy behavior.

Only three new product files implement the two body updates. All old 404 product files, the transition and empty-draft proposals, 16 canonical files, prior 95 report/evidence paths, all 197 Edge inputs and the browser sources/build remain exact. The two new test drivers have separate diagnostic and confirmation roles. No index, schema, API, player or global settings tuning was introduced.

Discovery retained 282 actual nested query plans privately; 286 duration records include four non-query records, and inclusive durations were not summed. Its deliberate `ProfileComplete` stop is diagnostic-only. An earlier candidate command failed its header check before DDL; an unselected carried candidate was not executed. The first native confirmation failed after one prefix group because its harness omitted the worker skill; it remains separate and its partial counts are not added to either final pass.

Residual history scaling/profiling remains open. No active-cohort sweep, multiworker/RPS, aggregate-memory, tail/SLO, wider policy/media/shared-form/legacy, UI/SME/usability, hosted CI or rollout acceptance follows. No Actions or production access occurred.

Evidence: [baseline provider](evidence/sprint-18-query-cost-baseline-provider-20261211.json), [elevated provider](evidence/sprint-18-query-cost-elevated-provider-20261211.json), [source/evidence ledger](evidence/sprint-18-query-cost-ledger-20261211.json). Earlier [current-flow capacity evidence](sprint-18-scoped-capacity-20261211.md) remains unchanged.
