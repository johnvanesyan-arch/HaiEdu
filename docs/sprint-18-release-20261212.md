# Sprint 18 — publication and deployment status, 12 December 2026

**Deployment update, 12 December 2026 UTC.** [Production delivery and readback](sprint-18-production-20261212.md) supersede the preparation status below. This report preserves the earlier qualification evidence.

**Status: source published in PR #585; production deployment blocked.** John explicitly authorized publication and deployment of the completed local work. Remaining teacher/account/email/notification localization and human/language acceptance are deferred. This preparation record does not close all Sprint 18 scope or record owner usability acceptance.

## Source and delivery snapshot

| Item | Preparation state |
| --- | --- |
| Starting repository HEAD, main and live production | `d4052ce561c652e5eb6ad05990c78db64073aac5` |
| Intended local browser build | `7b8ee6b8f3a909d0b29dae367ea3f54e823800a04806d5d3ac163324f9127d8f` |
| Local build inventory | 30 pages, 149 assets, 278 inputs |
| Vercel production | Existing `d4052ce` deployment is `READY`; the intended build is not yet delivered |
| Source publication | [PR #585](https://github.com/johnvanesyan-arch/HaiEdu/pull/585), initial head `292bd918a59768e76c7352ca614c3307c29fef3f` |
| Required remote CI and production rollout | Required CI corrections prepared; full rollout blocked by hosted Auth-table owner authority |

The completed local chain includes explicit baseline compatibility, read-only previous curriculum history, unfinished-work handling, curriculum commit safeguards, authenticated administration and operator UI, scoped ordinary learning paths, empty-draft hints, capacity qualification, first pilot activation, same-release promotion, monitoring, full local recovery, MFA account isolation and the bounded Armenian interface foundation. Existing reports retain their original evidence and limitations: [admin API](sprint-18-curriculum-transition-api-20261210.md), [operator UI](sprint-18-curriculum-operator-ui-20261210.md), [capacity](sprint-18-cohort-capacity-20261212.md), [first activation](sprint-18-first-activation-20261212.md), [promotion](sprint-18-promotion-20261212.md), [monitoring](sprint-18-monitoring-20261212.md), [recovery](sprint-18-full-recovery-20261212.md), [MFA isolation](sprint-18-mfa-account-isolation-20261212.md), [common interface foundation](sprint-18-locale-foundation-20261212.md) and [dynamic learning/admin copy](sprint-18-dynamic-copy-20261212.md). Local qualification does not establish hosted rollout or production acceptance.

## Verified publication progress and production blocker

The Vercel preview is READY at `dpl_BP9VFYiBYaNvtG8kBC4MLHnFQiq1` for the exact initial publication commit. Its manifest is byte-exact for build `7b8ee6b8…` (30 pages, 149 assets, 278 inputs); 14 bounded page/asset reads match bodies and reviewed cache/security headers. This is static preview evidence, not browser usability or signed-in production acceptance. The independent receipt SHA-256 is `523bdbf57446ce37d4250bd76d90d71f0844a58dd937c56d4ef67eb4a6fd5cf9`.

Initial [PR CI](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/48992222386) failed: Node 2,289/2,290 (fixture time zone); native Chromium 1,168/1,234 (65 launcher hook failures and one tab interaction); and three owned staging journeys failed before browser startup because their temporary trees omitted current build identity inputs. Institutional concurrency passed. The aggregate failed. This remains the historical result; the different pre-publication local native run is recorded separately below.

Corrections change fixtures only: both temporary-root wrappers copy the three actual builder dependencies, the saved render test reproduces its original Asia/Yerevan time zone, and three remaining browser launchers use Playwright's managed executable unless an explicit local override is supplied. All 115 JavaScript/TypeScript launch sites were audited; no forced native-CI executable default remains. The separately configured embedded local integration runner is outside required CI and unchanged. Product code, saved goldens, CI jobs, guards, assertions and timeouts are unchanged by these corrections.

Both actual temporary build preludes reproduce the old missing-input failure and pass afterward. The three owned-provider journeys pass (dashboard/account isolation 28 groups, joined learning 19, joined Mastery 21), with cleanup. The unchanged saved render outputs pass all nine checks from both UTC and Los Angeles hosts. The three launcher files pass all 65 cases locally using the documented system-Chromium adapter. Their receipt SHA-256 is `63949a2cada9acd2b109a9b8c78972da4b7b9a580444e6bd322bf57fc275d305`; staging receipt SHA-256 is `2e7aa949a0c142e330de56a3310f582889f722411b63d973d7768549789842d0`.

The tab failure did not reproduce in the original focused case or the unchanged full 24-case file using exact Playwright Chromium 1243. The five-second assertion and click behavior remain intact; event capture does not support a speculative font-wait fix. No product repair is claimed for it. These focused executions are separate from a full required-CI pass. The associated PR reports current exact-head CI; every required job remains mandatory.

A fresh read-only role check returned `current_user=postgres`, `rolsuper=false`, owner `supabase_auth_admin`, `may_act_as_owner=false` and `may_create_trigger=true` for both `auth.users` and `auth.sessions`. Creating triggers and enabling ALWAYS triggers have different PostgreSQL authority requirements; the complete candidate includes the latter on both provider-owned relations. The current connection therefore does not establish a supported authority path for that installation. Do not attempt it, change ownership/grants, omit those guards or claim full hosted qualification. No production mutation has occurred. Remaining metadata timeouts stay unqualified; timeout does not mean object absence.

The target-specific guarded package is frozen at 969,770 bytes (SHA-256 `5555cd4ae15d0ed1507186506ae5fb9286eaee415a060e6278f0c0f87d58ab08`), retaining all 12 exact installer inputs. Ten owned-local groups passed, including full atomic install, late-failure rollback, busy-lock refusal, body-drift/repeat refusal, missing-owner refusal despite TRIGGER privilege, and a whole-transaction deadline. The package bounds its own transaction to 15 seconds; it does not disconnect other sessions. These tests use PostgreSQL 17 and a SQL-only mirror of provider-owned columns, not fresh provider Auth acceptance. They do not overcome the hosted owner-authority blocker. Standalone read-only preflight/recovery and the freeze receipt remain in `release/guarded-install/`; no hosted migration is registered or claimed applied.

The [read-only authority receipt](evidence/sprint-18-deployment-blocker-20261212.json) records the production stop condition and unchanged state. The existing separately verified 20 October Production/Blocking Deployment Check receipt is reused, as in prior releases; present settings are not freshly re-attested through the simplified connector. A green CI/build must not be described as a new verification of persistent enforcement.

## Latest local release checks

The complete pre-publication `npm test` run passed **2,290/2,290**, with zero failures, cancellations or skips. The retained release log is `release/node-release-final.log`, SHA-256 `a0dc90a22519b4c5e3b5eb1de9ff3e074a10a45262d80aef011e69daf6b87f1b`.

The initial native run covered 89 files and recorded **1,170 passes and 64 failures or aborted/incomplete cases**. It was not a passing full native run. After correcting stale fixture bindings and expectations, a separate whole-file rerun of the 22 affected/related native files passed **271/271**, with no failures, cancellations or skips. The correction changed no product code, authorization guards, timeouts or required CI jobs. These totals are separate executions and must not be added as a unique passing total or described as a fresh full native pass. The retained receipt is `release/browser-ci/result.json`, SHA-256 `3fbb815aaf93d30bb21dafe1c41e17ea67f7d8f6d1d7f5b51a894fd418d98ef3`.

The associated PR reports current exact-head CI. Publication must retain the existing `test`, `role-layout-browser`, `institutional-concurrency` and `phase3-postgres-17` jobs and their aggregate `Platform release checks` on the exact publish commit. Neither a local build nor a Vercel `READY` result replaces those checks or the separate production Deployment Check. No release bypass or guard change is part of this preparation.

## Backend rollout prerequisites and order

Read-only comparison has matched the 20 hosted B4 prerequisite functions and their ABI/trigger expectations. The already-present chronological prerequisite updates must not be replayed: client-failure reports, assignment activity summary, exact-number support and practice skill selection. There is no new registered migration or update-plan entry that automatically delivers the Sprint 18 proposals.

Remaining target metadata qualification and a safe, exact target-specific rollout plan are still pending. The qualified local stack supplies this dependency order for the 12 standalone SQL candidates:

1. [Baseline compatibility schema](../supabase/proposals/baseline-compatibility/schema.sql).
2. [Baseline compatibility consumers](../supabase/proposals/baseline-compatibility/consumers.sql).
3. [Baseline compatibility erasure](../supabase/proposals/baseline-compatibility/erasure.sql).
4. [Previous curriculum history](../supabase/proposals/student-history/history.sql).
5. [Curriculum work](../supabase/proposals/curriculum-work/work.sql).
6. [Curriculum-work serialization](../supabase/proposals/curriculum-work/serialization.sql).
7. [Complete curriculum-transition installer](../supabase/proposals/curriculum-transition/transition.sql).
8. [Transition erasure](../supabase/proposals/curriculum-transition/erasure.sql).
9. [Empty-draft hint safeguard](../supabase/proposals/learning-help/empty-draft.sql).
10. [Transition query-cost correction](../supabase/proposals/curriculum-transition/query-cost.sql).
11. [First activation](../supabase/proposals/curriculum-transition/first-activation.sql).
12. [Same-release promotion](../supabase/proposals/curriculum-transition/promotion.sql).

This is the source-qualified dependency basis, not an executable hosted rollout plan or an instruction to reapply installed definitions. The [recovery fixture](../tests/fixtures/sprint18_recovery_state.py) records the qualified stack; its synthetic seeding must never be used as a hosted installer. Baseline rebuilds, template SQL and fragments included by generated installers are not additional rollout steps. Exact installed definitions, ownership, privileges, triggers and guarded prerequisites must be reconciled before target writes; drift must stop the rollout.

The Edge inventory has **65 stale existing functions and four new functions** requiring delivery; two unchanged entrypoints need no redeployment. The target-specific proposal separates existing compatible dependencies from five routes held until their SQL prerequisites are installed. It remains a proposal while target metadata is incomplete. Every affected deployed bundle needs source readback. Preserve the existing false gateway flags for `get-client-failure-summary`, `get-teacher-student` and `manage-supplementary-resources`, and preserve the existing `HAIEDU_RATE_BUDGETS_MODE`; this release does not authorize changing those policies.

The private preparation receipts are report-only references: `release/backend-release-manifest.json` (`453a0a0d94a40d5cae4220e1ae73c110aaf8570b00c25c3e8c68956a0c79bfd1`), `release/backend-edge-manifest.json` (`a796a83f35041f6770b95c6dc3ec9d373a276128dbb0f1d1acf1e9d9f800c58f`) and `release/guarded-forward-rollout-proposal-v2.json` (`2812c5239d83d309de0c24cf2e24f9a85488ac5d17e10fd01e962b934f9aae8b`). They contain preparation evidence, not proof of deployment. Code delivery does not activate curriculum/content, create compatibility grants, migrate learners or invoke a curriculum commit as a smoke test; those business actions retain their gates.

## Pending delivery and deferred acceptance

The release owner still needs to record the corrected publication head, required CI on that exact commit and on main, completed target-specific SQL/Edge delivery with readback, and the Vercel deployment serving the intended commit on both production domains. The frontend must not expose a new capability before its backend prerequisites are ready. Source publication and static preview delivery are verified above. No merge, production SQL application, Edge deployment or production Vercel delivery is claimed here.

**Production QA not run (paused by owner).** The 16 acceptance workflows retain their existing manual/`PRODUCTION_QA_AUTORUN` conditions; none was dispatched for this preparation. The repository-variable API read returned **403**, so its current value is unverified. This is an API access limitation, not an automatic approval-review rejection, and must not be reported as verification that the variable is off. Shared browser changes affect the production QA dependency routes; the owner decides any later targeted manual acceptance run.

Remaining teacher/account/email/notification localization, human review and Armenian language/terminology acceptance are explicitly deferred. Content/SME, curriculum activation, authorization and release guards remain in force. **Owner usability acceptance: not given.** These deferrals allow the authorized completed work to proceed through publication and deployment; they do not constitute full Sprint 18 or production-acceptance closure.
