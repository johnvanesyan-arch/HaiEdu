# Sprint 18 — programme-scoped saves in existing sessions

Record date: 11 December 2026, UTC. Unpublished local candidate on `codex/sprint-18-local-recovery-20261207`, base `d4052ce561c652e5eb6ad05990c78db64073aac5`. Production QA is paused; human review is deferred. No network publication, GitHub Actions, push, production, deployment or settings change.

Owner usability acceptance: not given

The configured full local run passes **eight groups with ten native answer saves** in already-created, pre-served sessions. Disjoint B answers, supported drafts, exact replay and conflict handling work while A's outer APPLY transaction is deliberately held open. This is functional evidence; no new-session launch/serve/help/playback concurrency, 600-tier, classroom-scale capacity, latency SLO or rollout acceptance follows.

The [sanitized receipt](evidence/sprint-18-scoped-answers-provider-20261211.json) omits raw answer responses, private fixture/key contracts and ephemeral resource labels. Its SHA256 is `de50932b48b3c95f0c16d77572cc865ccd030b9794b6abaeb0eade1d68f74976`; the raw archived receipt is `87ce54a3ea4a4cf91379bc40a7d6abe96ad6b7afc38f0c618b8f48e2731311e1`. The [compact ledger](evidence/sprint-18-scoped-answers-ledger-20261211.json) binds sources and retained attempts.

## Qualified behavior and controls

The ten answer cases cover diagnostic, practice, mastery-check and chapter-review modes, with single-choice, true/false, typed fields, matching, ordering and exact-number formats. This covers the recorded cases, not their full cross-product. Draft cases, exact saved-response replay, conflicting replay, failed-answer/draft rollback, mastery failure/retry/pass and completion observations are recorded separately.

Only the initial diagnostic case executes the actual prechange `19f3` rollback control. Remaining cases compare the candidate outside APPLY with the candidate during APPLY, using exactly preserved original business bodies. Declared generated identity/clock fields are normalized; grading and effect rows, counters, exposure/fence effects and receipt behavior otherwise match. Existing saved replay adds its original `replayed:true` flag. Original A results and latest B work survive forward/reverse APPLY.

Questions are created and served outside the held APPLY. Where the original business implementation completes a mode on a later serve, that completion is observed **outside APPLY**; it is not attributed to the answer during APPLY. The qualifying-review clear/reset branch remains source-reviewed only and is not separately exercised.

## Protection and negative evidence

Existing-session answer admission coordinates programme and learner ownership before original work and linked dependencies. A completed A answer replay holds programme/learner protection before DML and makes concurrent APPLY refuse. Same-programme, same-person and excluded operations remain conservative; no availability improvement for shared learners is claimed.

The original 105 protected relations/315 ALWAYS guards remain, with four additional ALWAYS learner-resource guards/cleanup triggers. All 76 original business-body hashes and OID/ACL/settings bindings are preserved; seven answer prefixes change. Shared learner resources gain conditional verified ownership, not generic programme attribution. Final BEFORE guards verify existing proof without borrowing permission from later rows; source review closed that issue before native installation.

The receipt distinguishes **12 positive raw resource statements**, **14 resource refusals**, **two late-owner multirow refusals**, **five backlink refusals** and **six sealed-resource cases**. These raw-owner SQL checks are not extra answer saves or client-write authorization. All six sealed cases return from RPC before the prohibited write is denied, including constraints set immediate before or after RPC. The new resource policy does not reopen own-APPLY writes. Current sealed markers actively deny through COMMIT; older committed markers are inert, and transient learner attestations are cleared.

A separately labelled synthetic-history probe inserts one constrained release-mastery row for a learner absent from the old four-population/observation closure. It verifies broader APPLY exclusion, busy-without-mutation while that learner is held, success of the same request after release, and preservation through reversal. This is targeted synthetic closure evidence, not a native historical-learner flow.

## Sources, retained evidence and limits

Generated SQL remains `4968b370a25b0d495aa8d0db5a9f9221fedc6108e68f250762d6334876be35d7`: ten components, 97 statements and 43 PL bodies. The source audit finds 35 of 39 earlier static definitions exact, four changed and eight added. The configured run binds all 65 runner inputs/197 Edge inputs and restores the canonical catalogue with owned cleanup. Public submit-answer/governed runtime, the full Edge import graph and all browser inputs/artifacts remain byte-equivalent; no client rebuild or new UI pass is claimed.

The prior [programme-fence report](sprint-18-programme-fence-20261211.md), ledger, receipt and earlier evidence remain unchanged. Smoke attempt 1 failed an existing replay-flag expectation in the harness; smoke 2 passed three partial groups. Modes attempt 1 passed four partial groups with the earlier ten-answer matrix, before the added late-failure/final checks; qualification was explicitly incomplete. Every raw artifact/source version remains archived and partial groups are not counted as the full eight groups. No product bug was identified by that smoke failure.

Remaining launch/serve/help/media, unknown/legacy routes, shared rows and learner contention retain their bounds. Raw resources, synthetic history and source-reviewed branches are not substituted for unexecuted native paths. No wholesale prior suite, 600-tier or native UI rerun occurred. Real-content/SME and usability acceptance, hosted recovery, required CI and rollout remain open; further qualification is not automatic. Production QA stays paused and human review deferred.
