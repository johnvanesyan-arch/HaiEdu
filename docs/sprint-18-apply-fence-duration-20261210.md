# Sprint 18 — shorter APPLY captures and late authority checks

Record date: 10 December 2026, UTC. Unpublished local candidate on `codex/sprint-18-local-recovery-20261207`, base `d4052ce561c652e5eb6ad05990c78db64073aac5`. Owner-authorized work follows the [scoped-preview qualification](sprint-18-scoped-transition-preview-20261210.md). Work uses owned local services; no hosted target, GitHub Actions, push, merge, deployment or settings change. Production QA remains paused; human review remains deferred.

Owner usability acceptance: not given

Eleven fresh local groups complete: seven baseline and four elevated, with 60 recorded transition HTTP responses. The selected state capture preserves the exact checksum domain and has lower measured execution cost. A reproduced existing authority-expiry gap is corrected. The global write fence remains in place and online capacity remains uncleared. The [source/evidence ledger](evidence/sprint-18-apply-fence-duration-ledger-20261210.json) binds source versions, diagnostics, actual checks and retained evidence.

## Bounded change

Two function bodies change: the global state capture and its deferred finalizer. The state function's normal relation branch builds the canonical JSON array text directly from sorted canonical JSONB row text, using the original C ordering, separators and UTF-8 hash input. This avoids constructing a large intermediate JSONB array merely to serialize it for hashing. Physical relation records remain non-NULL aggregate inputs; NULL columns remain JSON null. Duplicates and empty relations retain their representation. Auth user/session projections keep their original fields and ordering.

The state object and checksum domains remain unchanged. APPLY still acquires the same 105-table EXCLUSIVE NOWAIT fence and learner advisory set and captures full global before/after state. Its deferred finalizer retains the preservation comparisons and adds a late actor-authority assertion after that expensive work. The service RPC, mutation tail, scopes, lifecycle/status guards, exact grants, other authority-clock handling, privacy/erasure handling and receipt schema retain their definitions. Online commit capacity remains uncleared; no owner write-pause target or transition SLO has been accepted.

Optimistic preview and scoped freshness retain the prior implementation. The API/Edge/browser inputs are unchanged. Preview still permits mixed READ COMMITTED observations, while APPLY rederives the exact captured observation and scoped facts under its global fence before writes. Preview orphan discovery still reads global attempt/session-parent keys and legacy candidate buckets; its cost is not proven to depend only on the operated population.

## Frozen source boundary

The pre-edit content-addressed baseline archives 817 paths in 799 blobs. It binds all 395 finalized product files, the prior `f49ebc78b8b1e5fc369ce0eb515c9713548376782d6fcb867cc2610270d93bd1` generated candidate, the [prior source/evidence ledger](evidence/sprint-18-scoped-transition-preview-ledger-20261210.json), its report and six summaries, API/test dependencies, 197 Edge inputs, 260 browser inputs, 141 immutable assets and 30 compiled browser pages. Its manifest SHA256 is `c145240c57081efe68dc3c2c97000bb428fe08b9540993c7554f734ec84dda1d`.

PostgreSQL AST and body-token comparison excludes only comments, whitespace, source locations and statement lengths. All eighteen function declarations/security/SET attributes remain exact. Sixteen function definitions remain exact; the state and finalizer bodies change. The finalizer's sole token addition is an actor assertion immediately before `RETURN NEW`, after the full-state comparisons; its initial assertion remains. All seventeen non-function statements — eleven schema/index/RLS/trigger contracts and six privilege statements — remain exact. The generated candidate matches the four source components. The new state definition matches the measured variant after the same conservative normalization. This source proof supports bounded reuse of unchanged contracts; the changed state algorithm and late authority assertion have separate fresh qualification below.

Current state source SHA256: `9890ffd32caaf8368a5cc7e11452162b255ce2fb641fb6fdd7ae62e2f6bf00fe`. Current generated SQL SHA256: `aea47cd5555c717923fda34921f2c733aa33fc865dafb618e446d3e684a54cd4`. The earlier state-only `ef7102…` candidate is archived as an unqualified intermediate stage; it does not include the authority correction.

The previous report/ledger and all previous provider receipts remain immutable historical evidence. No whole current candidate is relabeled as the previously qualified source.

## Actual component profile

A controlled owned-provider profile uses 600 unrelated learners' closed history. The complete five-field returned state object is exactly equal between the original and selected text-aggregate variant: state SHA, data SHA, history SHA, relation count and authority SHA. Three original state server executions take 2,466.306, 2,510.494 and 2,634.430 ms; three selected-variant executions take 992.982, 1,256.014 and 954.398 ms. Their medians are **2,510.494 ms** and **992.982 ms**. These are component server executions, not HTTP/COMMIT wall time or the exact global-fence hold interval.

All six state executions record 11,502 temporary blocks written and 11,480 temporary blocks read. No spill reduction or peak-memory improvement is established. The standalone row-SHA prototype is not selected; its different checksum domain is not introduced. Generic prototype wording remains in the immutable diagnostic receipt, while the selected candidate's complete state object is equal and both changed-hash flags are false.

A separate read-only, typed five-case PostgreSQL matrix checks empty input, duplicate rows, NULL fields, escaping/Unicode and nested numeric values. Original and direct-text UTF-8 bytes and SHA256 values match the independently expected result. The expected/actual output digest is `fba121564a365145bef9a91dd5848c05fbba060df352c55ee08d8e2ad2278ec8`. This is an exact serialization predicate check; it does not replace native transition/temporal protection checks.

Profile result SHA256: `e9485e625196215beace72b061c2f6528c8a5cecf7ba1a587c7c0c5c8633aad3`. The pass means diagnostic measurements, exact-output comparisons, source/catalogue restoration and owned cleanup completed. The fixture-prefix `ProfileComplete` exit is deliberate control flow, not a product failure or an additional functional qualification group. The profile and eighteen safe source/summary artifacts are content-addressed separately; private Auth/service logs are not copied into public evidence.

## Authority deadline correction

Source review found an existing MFA/session deadline gap in the old finalizer: it checked the actor before a potentially long state capture, so the deadline could pass during that capture without another live actor check before return. The local correction retains that initial check and adds the same verified-actor assertion after hashing and preservation comparisons. This is a late pre-durable logical authorization check. Scheduling and COMMIT still follow it; it does not promise authorization at the exact physical durability instant or add an API error after durable success.

The fresh baseline installs the actual pinned old `f49` candidate as a control. A disclosed read-only state wrapper captures its real result and sleeps 3.5 seconds only for the empty-operation final capture; a fixture actor deadline is preset three seconds ahead. The observer sees a live actor and `COMMIT`/`PgSleep`; the deadline expires during the capture. The old finalizer commits after that deadline. The corrected candidate instead refuses outer COMMIT, restores the complete protected state and leaves no new receipt. Fixture deadlines/functions are restored separately; an ordinary reverse restores the old control's committed source release. No existing trigger is disabled.

A separate actual PostgREST path adds a nine-second deferred timing trigger before the existing initial finalizer authority check, with an eight-second fixture deadline. It returns HTTP 403 at outer COMMIT, with full rollback and no receipt. This verifies the retained initial check at the HTTP transaction boundary; the within-capture old/new control is the specific proof for the added trailing check. Both are controlled timing seams, excluded from performance samples.

## Fresh baseline qualification

The [fresh baseline receipt](evidence/sprint-18-curriculum-transition-apply-baseline-20261210.json), SHA256 `1ebbd83a820c385e141678898049534e7ff98b6ecad0b0601bc555fc96da0250`, completes seven named groups and 32 transition HTTP responses on 47 frozen runner inputs/197 unchanged Edge inputs. It applies a 23-statement function-only upgrade, preserving complete application/Auth rows and both full five-field state objects for a normalized operation and `{}`. An already reviewed scoped preview/token remains unchanged and actually applies after upgrade, creating two fresh mappings for two participants in two schools. The old committed receipt replays exactly.

Fresh baseline native transitions preserve original results/latest B work; an existing B writer still produces busy, and actual post-RPC mutation still forces complete outer rollback. A natural instrumented SQL APPLY observes all 105 application ExclusiveLocks and six learner advisory keys. Its `public.attempts` observed interval is at least 629.350 ms; the real B writer takes 632.569 ms and is rolled back. That B writer is the same fictional person as a scoped learner, so both global table and shared advisory fences may apply. These are lower-bound/observed-client figures, not an exact whole-closure interval. Three separate unobserved warm HTTP pairs have forward/reverse medians 124.541/138.475 ms with retained mappings. Instrumented fresh-backend SQL and unobserved pooled HTTP are separate paths, not interchangeable timing populations.

Source/catalogue assertions and owned cleanup pass.

## Fresh elevated qualification

The [fresh elevated receipt](evidence/sprint-18-curriculum-transition-apply-elevated-20261210.json), SHA256 `1848bb4391faa6fa70c421f4bbcfb186c39edb9386e13c1da58a6a38040beb77`, completes four groups and 28 transition HTTP responses on the same frozen 47 runner inputs/197 Edge inputs. It contains 600 unrelated learners, 12,600 closed sessions, 25,200 answers and 1,000 archived classes. Global counts are 601 student profiles, 602 enrollments, 1,003 classes, 12,604 sessions and 25,208 answers; the operated cohort is two contexts. Full operation/empty-object state and complete Auth/application rows remain equal across the actual function-only upgrade. An existing scoped token applies; its retained two-school mappings and old committed receipt replay remain intact.

One old/new natural direct-SQL pair runs in the same owned dataset, with an ordinary successful reverse after each forward. Receipt/audit/timestamp cycles differ. Both versions retain all 105 application ExclusiveLocks and six learner advisory keys; both preserve original learning rows/latest B work. The real B writer waits until release and is rolled back in both probes.

| Instrumented observation | Old `f49` | Current candidate |
| --- | ---: | ---: |
| `public.attempts` observed lock interval, lower bound | 8,444.628 ms | 4,979.236 ms |
| Direct service RPC client wall | 6,047.806 ms | 3,813.306 ms |
| Ordinary deferred COMMIT client wall | 2,414.310 ms | 1,179.384 ms |
| Real B writer client wall | 8,469.354 ms | 4,988.161 ms |

These are one pair's observations, not medians or the exact interval for the whole 105-relation closure. The B writer is the same fictional person as a scoped learner, so this probe does not isolate disjoint-person table blocking from shared learner advisory blocking. Earlier disjoint-person evidence remains historical; no new disjoint-person probe is claimed.

Three separate unobserved pooled HTTP forward samples are 3,196.990, 3,119.269 and 3,463.824 ms; reverse samples are 3,219.247, 3,124.538 and 3,510.840 ms. Medians are **3,196.990 ms forward** and **3,219.247 ms reverse**, maxima 3,463.824/3,510.840 ms. They use warm data and retained mappings with no new grant plan. These paths have no lock polling and are separate from the instrumented SQL/COMMIT pair. They do not establish percentiles, offered-load throughput, hosted behavior or an accepted SLO.

The elevated dataset statistics are captured after the old natural pair/upgrade/pending-token application and before the new natural pair and remaining HTTP samples. Its 88 temporary files/2,068,250,624 bytes are cumulative at that checkpoint, may lag and include setup/old/new work; they are not per-request, peak-memory or entire-run-final counters. PGDATA is tmpfs, PostgreSQL 17.6 has 4 MB work_mem/128 MB shared_buffers, and shared Cloud resources have a four-CPU-equivalent quota/16 GiB cgroup memory limit.

Both first-attempt runs pass source/catalogue and owned-cleanup checks. No failed APPLY qualification run is recorded. Eleven fresh groups are separate from the fourteen referenced scoped-preview groups; the diagnostic profile adds no functional groups. Actual candidate generator/parse checks (35 statements/14 PL bodies), Python syntax and whitespace checks pass. No GitHub Actions, broad npm/native-browser suite or fifteen-minute file phase is newly run. Online capacity and an acceptable global write-pause target remain uncleared.

Existing fourteen scoped-preview groups, eight authenticated API groups, nine core groups, three UI groups, 74 native checks and the 2,080-case Node composite remain historical evidence with exact unchanged-input boundaries. No broad npm/native-browser suite or fifteen-minute uploaded-file/natural-lease phase has been rerun. New qualification must name actual exercised paths and distinguish rollback-only component probes from durable HTTP transitions.

## Remaining limits

The 105-table global write fence, three full global captures, advisory-pool limits, authority-clock/refusal behavior and roughly 4.4-second near-cap request normalization remain. Global unrelated-history volume still affects APPLY work. Shorter measured capture execution does not clear hosted online operating capacity, many-unit/wide-content capacity, concurrency, accepted real-content mappings, owner usability, hosted recovery or rollout/CI.

All local fixture timing uses shared Cloud resources and PostgreSQL PGDATA on tmpfs. It is not hosted persistent-storage, hardware or offered-load equivalence. Production QA is paused; human review deferred. No source push, PR, merge, GitHub Actions, production write, deployment or settings change.
