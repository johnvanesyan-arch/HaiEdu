# General Practice error after all delivered skills are ready

**2 December 2026 — Resolved separately by PR560.** Shared generic Practice selection and the all-ready no-session consumers are released and verified; see [verified engine release](practice-skill-selection-release-20261202.md). Chapter 3 now reuses that runtime and its fresh generic start/resume/save/teacher path passes. The dated source-audit history below is retained unchanged.

1 December 2026. **Existing shared-platform issue identified by source audit; no fix or production reproduction is claimed.** This is separate from Algebra Chapter 3 content correctness and its initial learner flow. Broader platform refinement remains deferred by the owner.

## Trigger and current behavior

An untargeted governed Practice start selects an unfinished delivered skill. When every delivered skill already satisfies the selected learning model, the SQL returns `unitReadyForMasteryCheck: true` without a session (`supabase/updates/sql/20261128130813_exact_number.sql:592–599`). The governed runtime forwards that result (`supabase/functions/_shared/governed-learning-runtime.mjs:67–71`).

The player assumes `data.session` exists and reads `session.id` (`web/learning-player.mjs:179–180`). The resulting error reaches its failure handler. The course's general Practice entry can therefore display an error at this state. Its per-skill Practice links supply a target (`web/course-page.js:115`) and avoid the untargeted selector branch.

The technical response does not grant Mastery access or establish official outcome attainment. Mastery still requires a configured policy. Chapter 3's proposal has no Mastery or Review policy, and its dashboard's readiness values remain null. No current consumer aggregates the supporting outcome links into official programme attainment.

## Follow-up scope

Handle the no-session response explicitly using the current course's actual available modes. A learning-only unit must not be sent to an unconfigured Mastery check. Keep the route back to the course and targeted Practice usable. Audit every consumer of this shared response, obtain approval for any new visible state/wording, add a regression that fails on the current source, and update affected production-QA contracts in the same implementation.

This record does not implement or approve that change, silently replace a learning criterion, or claim the exhausted-Practice state was exercised in Chapter 3's focused checks. No production browser QA was dispatched.
