# Teacher/student clarity — release record, 23 November 2026

> PRODUCT RELEASED AND VERIFIED. Owner-approved [PR545](https://github.com/johnvanesyan-arch/HaiEdu/pull/545) merged as `7b36fe4e0eaafdfe5699bf1d623b47b9ff961eb5`, preserving the reviewed tree. All five reviewed-head and exact-main jobs and all three CodeQL analyses pass: 1,932 code tests and 979 browser checks, zero failures/skips/cancellations. Fresh full public static verification and the approved build registration/readback are complete. Production QA not run (paused by owner).

John approved merging/releasing PR545 and its exact-build reporting registration and confirmed that no other agent was merging or releasing. This records product source `7b36fe4e0eaafdfe5699bf1d623b47b9ff961eb5`, with the exact reviewed tree `88228a72a7c7c71cbb783d314ca4098444267e4b`. Publication, CI and merge of this separate documentation record remain separate. The Notion Sprint Roadmap received a prepend-only, product-source-linked callout; its native child pages were not replaced. The [implementation record](teacher-student-clarity-20261123.md) preserves the earlier local-candidate checkpoint.

## Released behavior

- Library reads show unknown counts while unloaded/loading/failed, rather than a false zero. Successful empty reads retain zero. Retry/filter/context/account and late-response controls cover teacher, content staff and learner consumers.
- Student work carries existing authorized school/class/subject/unit labels and the assigning teacher where supplied. School names distinguish otherwise matching course options. Task detail retains context after save, the course/writing header includes its school, and external-material confirmation retains title/context/sender.
- Current available PDF/link assignments and inert teacher previews explain that opening/downloading does not record completed work. Cancellation, unavailable material and submission states remain separate. On small screens the material confirmation has enough text width, and initial focus starts at the heading instead of scrolling past its new context.

These are subject-neutral browser changes. Exact IDs, authorization, existing actions, scoring, readiness, recommendations, evidence grouping, content and rollout gates are unchanged. No schema, API or backend runtime was changed or deployed. The only production SQL write is the specifically approved registration below. General course navigation has no teacher name, and assignment inboxes have no academic-year label; this release does not invent either field or add a lookup. Course-writing attribution remains available in its originating assignment list, while its editor uses authorized course context.

## Qualification

Local `npm test` passes **1,932/1,932** checks, and eleven affected native-browser suites pass **312/312**, zero failures/skips/cancellations. Prior-source controls reproduce Library count errors, ambiguous school labels, missing opened-task/course context and missing material explanations. The existing dialog padding independently fails the new 390 px/32 px whole-word control; the bounded spacing correction passes. An independent source-contract review caught and corrected an inaccurate synthetic status (`active` instead of the SQL value `assigned`). [Bounded local evidence](evidence/teacher-student-clarity-20261123.json).

Native checks use actual pages/modules/styles with fictional intercepted reads; the task fixture additionally exercises real isolated SQL/handlers. Phone/tablet/desktop, doubled root text, keyboard/focus, safe labels and existing save/submit/retry behavior are covered. Doubled text is not browser zoom. No Safari, physical-device, screen-reader or owner usability acceptance is inferred.

| Checkpoint | Exact source and runs | Result |
| --- | --- | --- |
| Reviewed PR545 | `eeb472df80e30c177f00fbed9511ca4151206175`; [CI 45223508898](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45223508898), [CodeQL 45223498641](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45223498641) | All five required jobs and all three analyses pass: 1,932 code / 979 browser checks, zero failures/skips/cancellations. |
| Exact merged main | `7b36fe4e0eaafdfe5699bf1d623b47b9ff961eb5`; [CI 45227463622](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45227463622), [CodeQL 45227462152](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45227462152) | All five jobs and all three analyses pass on attempt 1; fresh logs confirm 1,932 code / 979 browser checks, zero failures/skips/cancellations. [Main receipt](evidence/teacher-student-clarity-main-ci-20261123.json). |

Required jobs are `test`, `role-layout-browser`, `phase3-postgres-17`, `institutional-concurrency` and `Platform release checks`. Reviewed checkout has the exact reviewed tree; merged-main source preserves that tree. Fresh merged-main local-provider qualification passed all 47 verification stages, both provider-access checks, teacher assignment/feedback, class entry, joined progress and Mastery/review profiles, diagnostics/SQL races and explicit owned-stack/container cleanup. These isolated checks are distinct from production acceptance and production cleanup. The thirteen triggered production QA workflows skipped under the owner pause; those skips are distinct from zero skipped code/browser cases. The existing automatic failure observer also succeeded; no reporting settings changed.

## Public delivery

Fresh full public verification passed on **23 November 2026, 17:43:14.538–17:43:33.576 UTC** (**21:43:14.538–21:43:33.576 Asia/Yerevan**). All three public addresses served exact merge `7b36fe4e` and build `ff303f55`, checked before and after the scan. All 29 pages and 137 current assets per address passed exact hashes, MIME/cache, CSP/security-header and HSTS checks. The apex redirects to `www`. The verifier made **507 logical GETs and 763 HTTP GETs including redirects** (367 apex, 198 www, 198 Vercel). Full private receipt SHA-256: `c6db4d72a7ce93d75cf5c8483122da45b10c0ea61236c159fda378ea2ef04843`. [Sanitized full static receipt](evidence/teacher-student-clarity-hosted-20261123.json).

The automatic deployment was READY before public addresses switched. All three initially retained prior source `fbb74b1f`; the fifteen-minute pending checkpoint was reported, and the automatic transition was observed at **17:42:43.871 UTC**, about 16.5 minutes after the first source probe. The full inventory was scanned only after the transition. [Read-only deployment metadata](evidence/teacher-student-clarity-deployment-20261123.json). No promotion, domain assignment, configuration change, browser execution, live sign-in or backend request was performed by the static checker.

Build: `ff303f55d48ede4ba9bdbae5b3294a90e950079ebd74528ddeb27306517f3012`; manifest SHA-256: `0d3fe6094b02957d4389d11e7ed8626bc488525c5b82d15d871f56c973011aa4`. The complete inventory on `haiedu.am`, `www.haiedu.am` and `armenian-mastery-platform.vercel.app` is freshly verified, including bytes/hashes, MIME/cache, CSP/security headers and HSTS. READY alone does not establish public delivery. No manual promotion, domain assignment or settings change is authorized or claimed.

## Approved reporting registration

The exact approved build was registered at `2026-11-23T17:26:28.159975Z` and expires at `2026-12-23T17:26:28.159975Z`: **23 November, 21:26:28** through **23 December, 21:26:28 Asia/Yerevan**, displayed without subseconds. Independent readback confirms the row active at `2026-11-23T17:26:46.525318Z`. Prior build `e4f555bb` remains active with its original expiry `2026-12-23T15:21:31.494938Z` (**23 December, 19:21:31 Asia/Yerevan**).

The existing maintenance reminder was updated and read back enabled for **14 December 2026, 21:26:29 Asia/Yerevan**, 21 days after registration rounded up to the next whole second. It requests a maintenance review, never automatic production renewal. Earlier rows/settings remain unchanged. [Sanitized registration/reminder receipt](evidence/teacher-student-clarity-registration-20261123.json). Registration does not itself prove delivery or a fresh signed-in reporting capture.

## Production QA and remaining work

**Production QA not run (paused by owner).** Twelve suites are affected: mobile; teacher feedback; resource assignments; English Units 1–3 pilot reads; Chapters II–VI pilot reads; Sprint 14 actions. Eleven are static dependency consumers; Chapter II follows computed course routes. Existing locator, state and matched-wording contracts remain valid; no acceptance-script rewrite was needed. Thirteen configured production workflows may be triggered by the shared build manifest but skip under the pause; that is distinct from the twelve changed-source consumers and from code/browser skip counts.

No live sign-in or production QA workflow was run. A targeted manual Library failure/retry and student assignment/material check is appropriate when John requests it. The separate phone-navigation density proposal and wider pilot/usability work remain open; this does not close Sprint 16.5 or activate I-2.

Owner usability acceptance: not given.
