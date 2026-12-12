# Sprint 18 — selected-context resume and course reads

Record date: 11 December 2026, UTC. Unpublished local candidate on `codex/sprint-18-local-recovery-20261207`, base `d4052ce561c652e5eb6ad05990c78db64073aac5`. No push, Actions, hosted target, deployment or settings change. Production QA is paused; human review is deferred.

Owner usability acceptance: not given

Selected-context resume, readiness/status, lifecycle and dashboard reads pass **seven groups in one complete owned-provider run**, plus **five separate mock handler tests**. They preserve original responses and application rows while a disjoint programme's outer APPLY remains open. The [sanitized provider receipt](evidence/sprint-18-scoped-resume-provider-20261211.json) and [source/evidence ledger](evidence/sprint-18-scoped-resume-ledger-20261211.json) bind the exact sources and limits.

## Qualified behavior

Actual old109492 controls show that resume and selected dashboard already returned 200 during disjoint APPLY: those roots were ungated reads. This change adds early programme/person coordination to them. Selected status and lifecycle previously returned 503 through the globally gated read-only launcher; the narrowed read-only entry now returns 200 for the tested disjoint context. Original authority, tenant, policy, date, baseline and legacy-projection business bodies remain unchanged.

Active-session, valid no-session and completed-baseline scenarios cover **10 successful public Edge reads** during real held APPLY. Full responses match original rollback controls, with zero B application mutations and no new session. Three durable forward/reverse pairs preserve original A results and latest B work; all six receipts retain one history digest and the same two active contexts/two historical learners, with no fresh grants. Completed resume returns false; its Edge start fallback still returns 503 under the held gate and creates nothing.

The **22-case matrix** contains three early pure-read entry proofs that exclude A APPLY before protected DML, 11 HTTP503 refusals, five HTTP403 refusals and three SQL busy refusals. It covers same programme/person, a global holder, foreign and mixed selectors, unknown context, and false/NULL launch flags. The completed-start fallback is an additional case. After forced finalization, all three pure-read roots may return while the APPLY marker stays sealed; a later protected write is denied and the entire transaction rolls back. Zero DML does not mean lock-free: learner, row/form and pool contention remain possible.

The dashboard adapter maps only the selected RPC's exact `curriculum_transition_busy` error to sanitized 503 `learning_context_service_unavailable`. Other errors retain 403; navigation/legacy routing is unchanged. Five fresh mock tests cover this routing, success context and authority refusal; they are separate from native provider groups.

## Source and evidence boundary

Generated SQL SHA256: `e452834ed46ee765e3a9f4c4bcf21fd99604a6f54b56db6937624a5d827469e3`. Ten components contain 99 statements/45 PL bodies/49 static definitions: all 47 prior definitions are exact, with two new private context/launch helpers. All 76 original business-body hashes, OIDs, ACLs and settings remain exact; one launch prefix changes, and two read roots retain their original business bodies/OIDs/ACLs/settings, giving 78 bound entries. Helper ACL lists only add the new signatures. All 105 protected relations retain 315 ALWAYS guards plus four existing learner guards; private attestations are empty after cleanup.

All 80 runner inputs match the completed receipt. Of 197 Edge inputs,196 remain exact to the previous serving checkpoint; only the dashboard handler changes, with `get-student-dashboard` its direct consumer. All 260 browser inputs/141 assets/30 compiled pages remain exact. Prior [serving qualification](sprint-18-scoped-serving-20261211.md), reports and receipts are preserved; answer, serving, media-refusal and unchanged protection evidence is reused within its original limits.

Attempt1 failed before group 1 because fixture definition capture used an unqualified enum type, then restored it under `pg_catalog`. Only the driver capture/search-path handling changed. Its failed receipt and all 80 executed sources remain archived; attempt2 is the fresh seven-group pass. No partial counts are added. Atomic restoration/re-prefixing is an owner-controlled fixture upgrade, not a concurrent production hot-upgrade qualification.

New launches and false/NULL launch flags remain global; unknown or mismatched provenance falls back globally. Exact known enrollment/release/unit provenance can coordinate a read without a legacy-type branch. Original legacy projection and mutation/delivery endpoints remain unchanged; no legacy-projection branch is newly qualified. No positive media journey or new response format is qualified. No new 600-tier, natural latency, classroom-scale concurrency, SLO, UI/SME/usability, hosted recovery, CI or rollout acceptance follows. Existing pool/form contention and operating-capacity questions remain open. No automatic wider qualification. Production QA remains paused; human review remains deferred.
