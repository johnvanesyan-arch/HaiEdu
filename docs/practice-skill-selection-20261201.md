# Practice skill selection and the all-ready result

**Current delivery — 2 December 2026:** released and independently read back. [Verified release](practice-skill-selection-release-20261202.md). The remaining sections preserve the pre-release implementation checkpoint; their historical pending-release wording is superseded by that record. Owner usability acceptance remains not given.

## Historical implementation checkpoint — 1 December 2026

1 December 2026, Asia/Yerevan. **Implemented and locally qualified; not released.** John approved the bounded implementation and exact Armenian completion wording, with existing scoring, assessment rules and code compatibility retained. He also stated that continuity of older test estimates is unimportant. No production activity was reset or deleted.

[Candidate source and release scope](content/practice-skill-selection-release-proposal-20261201.json) · [Sanitized local evidence](evidence/practice-skill-selection-local-20261201.json).

## Behavior

Previously, generic governed Practice chose the first unfinished skill by UUID text. When every delivered skill was ready, its successful response contained no session; the player then read the absent session ID and displayed a technical error. The legacy player also failed to recognize that response, while generic legacy entries could silently inherit a cached named recommendation.

New generic governed starts select the first not-ready skill in the exact release's teaching sequence, with a stable ID tie break. The candidate set stays inside the bound Practice delivery scope. It does not borrow Mastery's scored-skill list or infer readiness from a displayed percentage. Existing ready/unknown values on learning-only units are not reinterpreted in the browser.

An existing authorized session resumes first with its original target, binding, pending item, draft and metadata. An explicitly chosen valid skill remains explicit, including optional Practice of a ready skill. The new selection version and automatic/explicit target provenance are recorded only on new Practice sessions.

When no valid unfinished target remains, the API returns `practiceSelectionComplete: true` and `selectionPolicyVersion: haiedu-practice-skill-order-v1` without a learner session. All three generic consumers—the governed player, older Practice page and older inline Home controller—render:

> **Վարժանքի ընթացիկ նպատակներին հասել եք։**  
> Կարող եք ընտրել հմտություն և շարունակել վարժվել։

The choose-skill link retains the selected course context. The governed player links to its course skills section. No session-status/item/answer request follows the no-session result. The new frontend also recognizes the previous `unitReadyForMasteryCheck` flag during a rolling deployment, interpreting it only as a Practice terminal response. A simultaneous session result takes precedence over that flag.

Generic Home card wording now describes generic Practice instead of promising a named recommendation. Its button, fallback handler and older Practice bootstrap all leave automatic selection to the server. Explicit named routes retain their target. Initializer/account guards prevent late terminal or ordinary session replies from replacing a disposed player or another account's screen; malformed no-session replies produce a bounded error.

This state is not a passed chapter or an assessment entitlement. Existing course configuration and lifecycle continue to control required review, retries, final failure and unavailable Mastery/Review modes. Broken or missing delivery scope is a configuration error rather than vacuous “all ready.”

## Scope and preserved rules

This is a **subject-neutral shared-core start-selection change**, with an explicit registered legacy adapter. Governed courses use released sequence; the older adapter retains its existing catalogue-sequence fallback. Generic legacy entries now reach that fallback instead of injecting a dashboard target. Explicit named recommendation/remedial links retain their selected targets.

The older named dashboard recommendation policy and advisory after-answer policy remain their documented separate scopes. This release does not unify all recommendation screens, add automatic cross-unit progression or follow recommendations during an active session.

Prerequisite suggestions retain their existing rules. No new prerequisite traversal, hard gate or cross-chapter jump is introduced. A later prerequisite-aware selector needs versioned graph provenance, cycle/reference checks, available authorized targets and an explicit unknown-evidence/fallback policy.

Graders, partial credit, hint treatment, evidence weights, adaptive question selection `11B-v1`, readiness/recovery thresholds, starting checks, pass groups/thresholds, attempt budgets and required reviews are unchanged. The UUID-sorted immutable binding scope/fingerprint is preserved; the selector joins released order without rewriting that snapshot. No new model, curriculum release, assessment bank or outcome is activated.

Teacher evidence remains separated by its original full contract, including runtime identity. No estimate-merging feature or historical rescore is added. Fresh fictional learners verify the new connected progress path; old test percentages need not remain one continuous estimate.

## Verification and its limits

- **Code:** the final complete `npm test` run passes 1,972 reported tests, zero failures/skips/cancellations, on implementation commit `d9bd7e3518346266e36dbb4ee6644705f49a7dc6`. Type checking, teacher bundle parity, browser build/archive parity and QA-trigger coverage pass. The earlier full run is retained separately.
- **SQL:** 12 new leaf cases plus their parent pass using the complete proposed launcher body with compatible synthetic dependencies. The previous launcher fails five relevant leaf controls while seven preservation cases pass. These are scoped PGlite checks, separate from the full provider rehearsal below.
- **Legacy:** five real-handler cases cover generic/explicit metadata and neutral completion. Nine Chromium cases execute the actual source-extracted controller functions with the real shared helper, synthetic DOM/Auth/API replies. They are not a real legacy-backend qualification. Whole legacy page startup/keyboard behavior is separately covered by existing native fixtures.
- **Native UI:** final exact-source runs pass 152 relevant workspace/course/Home/legacy/race cases and 14 whole-page legacy/keyboard cases: **166 total**, zero failures/skips/cancellations. These include the enlarged-phone completion-card word-wrapping correction, old/new response shapes, generic versus explicit entry intent, malformed replies and native microtask/account races. Earlier runs and failure controls are retained rather than included in this final count.
- **Provider/database:** an owned fresh PostgreSQL/Auth/Edge stack installs the guarded fourth forward update exactly once. Catalogue comparison shows only the intended existing launcher definition changed; signature, owner, security, search path, ACL, RLS, tables and schemas are unchanged. All 152 prior application tables and Auth/Storage rows are preserved during migration. The initial catalogue qualification is rolled back before guarded application.
- **Fresh learner–teacher path:** the accepted fresh run exits **0** against frozen commit `d9bd7e35`, with all 40 committed source hashes unchanged through shutdown. Two fictional subjects with three skills each deliberately disagree with UUID/live-catalogue order. Six starting-check answers and four Practice answers are saved through actual local HTTP/Auth/Edge services. A zero-score starting check opens learning; the first Practice answer reaches the authorized teacher's four-attempt milestone. Resume/manual choice, foreign-context refusal, old open work and configured/unconfigured assessment modes behave as expected. Nine contract/class tables and fourteen local policy bindings remain exact through this flow. This is a connected API journey, not a wholly browser-driven baseline/Practice/teacher-page trial.
- **Actual-backend terminal UI:** three explicit synthetic readiness projections arrange the all-ready state; they are not learner answers. Native governed-player captures at 390 px/doubled base text and 1280 px receive actual no-session API replies, preserve keyboard/course navigation and create no sessions/answers/items/exposures. No unavailable Mastery offer or browser/layout error occurs. This actual-backend coverage is governed-player only.
- **Reuse/cleanup:** the bundle set has 38 source-identical reused services and one rebuilt `start-learning-session`; the accepted run reuses all 39 prepared bundles without recompilation. Independent cleanup confirms no owned containers, networks or labelled volumes remain. Across all three completed functional runs, 30 actual synthetic answers were saved; bootstrap attempts and native terminal setup added none.

### Retained harness failures

Private fixture corrections included array types, required catalogue scaffolding, the canonical catalogue-digest method and synthetic policy uniqueness. Failed fixture boots created no new learner answers and were cleaned up; post-start corrections used rollbackable fixture commands. Product/scoring/security guards were not weakened.

Two earlier aggregate attempts exit **1** and remain recorded. The first retained an earlier corrected gateway startup diagnostic although its functional assertions completed. A separate startup/shutdown-only smoke then exited **0**, with no accounts/sessions/answers. The second functional attempt completed its assertions but correctly failed its freeze guard because this agent edited `web/app.js` during that run. That sequencing mistake was acknowledged; its receipt was not overwritten. The final independent fresh run uses the committed, frozen source, starts normally on its first attempt, passes all components and exits **0**. Only non-secret compiled-code directory/entry permissions changed during fixture repair; credential/private-directory permissions stayed restricted.

Before-source controls reproduce the absent-session technical error and stale generic Home targeting. Separate native controls reproduce disposed-player/account overwrites without the new guards. Test-harness selector/parser corrections remain distinguished from product defects.

Native evidence is Chromium with enlarged base text, not browser zoom, Safari, a screen reader, real devices or empirical learning validation. The selection sequence is a transparent engineering default, not a calibrated claim of optimal learning.

## Production and QA boundary

Read-only preflight confirms deployed `start-learning-session` version 36 has JWT verification enabled and all thirteen files match the unchanged base; only its entrypoint changes in this candidate. No shared Edge helper changes. The live launcher body matches the reviewed base. The active inventory contains fourteen unit bindings across six older runtime identities. A later approved release requires one new immutable neutral runtime record and an exact allowlisted update to those fourteen existing bindings' runtime references and update timestamps. Binding IDs, model IDs, status, scope, six older runtime records and historical session identities stay intact. This prospective provenance update is separate from the forward SQL's verified 152-table row-preservation claim. An exact guarded registration operation and fresh activity/source checks remain required before executing production writes.

The rebuilt frontend is `25e7306bf9d71afea2307d2e7a50a614748887c3fc148639bd468af11ac7690c`: 29 pages and 139 immutable assets. Production deployment, reporting-build registration, Edge/SQL installation, source readback and exact-head CI/merge are separate release steps. Publish the backwards-compatible frontend before the new terminal API response; coordinate the backend/runtime cutover and inspect unexpected concurrent activity rather than rewriting history. The unpublished intermediate build is retained privately and excluded from the public build archive.

Affected production QA: **Mobile Browser, Teacher Feedback, Resource Assignments, English Units 1–3 and Physics Chapters II–VI** (eleven workflows). Trigger coverage includes the new helper and forward SQL. Existing mode-card, field and designated-fixture assumptions remain valid; no fixture reset occurs. The twenty shared serialized queues, pause conditions, permissions and reviewed-main guards are retained. Production QA not run (paused by owner).

No production database write, reset, account sign-in, Edge deployment, setting change or course activation has occurred. Production release and merge approval remain pending. Algebra Chapter 3 publication stays separate; its runtime references need refreshing if this engine is released first, while unchanged content/comparison evidence can be reused.

Owner usability acceptance: not given.
