# Teacher–student journey, stage 1 — 22 November 2026

**23 November 2026 — Release update:** owner-approved [PR535](https://github.com/johnvanesyan-arch/HaiEdu/pull/535) merged as `435422509432bdf8e5ad4b51e85d4604c1f65467`, preserving reviewed head `bef8c7bc`'s tree. All five required reviewed-head and merged-source jobs and CodeQL pass (1,927 code tests; 862 native browser checks), including the connected isolated teacher/student journey. All three public addresses serve the exact source/build; every current page and asset is verified. The specifically approved browser build is registered and read back active through 23 December at 00:02:48 Asia/Yerevan. Signed-in production acceptance and owner usability acceptance remain separate. See the [release record](teacher-student-journey-release-20261123.md) for current status. Production QA not run (paused by owner).

**Historical candidate checkpoint — 22 November 2026:** implementation was based on main `6a67b59b04cc07a6544866ccf7442d70f6881fd0` and published as draft PR535. At that checkpoint it was not merged or deployed, and no production setting or assessment activation had changed. The implementation and failure history below remain part of the record.

John approved building the paired journey step by step after reviewing its design direction. This stage connects assignment preparation, delivery, submission, correction, resubmission and published feedback through the existing services. It is not closure of the complete teacher–student journey.

Owner usability acceptance: not given for the implemented pages. Approval to implement the paired design does not substitute for trying the resulting product.

## Before and after

The fresh pre-change audit used the actual teacher/student pages with fictional read responses at 390 and 1280 px, normal and doubled root text. It found three competing teacher work destinations, a student “Returned” filter that also contained completed reviews, and Armenian words broken into fragments on all seven phone/enlarged-text screens. Twenty-eight captures had no document overflow or page errors. The audit did not exercise backend authorization or writes.

- **Teacher:** Assignments (`view=assignments`) contains Drafts, Sent and an Assign action. Drafts remain scoped to the chosen class, curriculum release and unit. Review remains a separate destination; its course-writing queue and class-scoped custom-task queue retain their different coverage.
- **Student:** My work presents To do, Submitted and Teacher feedback. Feedback explicitly distinguishes correction requests from completed reviews. The existing `show=returned` links still work; service status values are unchanged.
- **Round trip:** private teacher drafts are not deliveries; private student drafts are not submissions; private feedback is not a published review. Receipts describe the confirmed destination. Corrections and later reviews stay with the same task and preserve earlier submissions.
- **Other work types:** course-writing labels and receipts use the same distinction. Materials remain resources to open, with no fabricated submission, reading or completion status. Publishing a library material and selecting assignment recipients remain different operations.
- **Compatibility:** existing teacher Assign/My tasks/Sent/assign-writing links remain accepted. Existing authorization, archive, personal-account and subject/release boundaries remain in force. No backend schema, API, scoring or recommendation rule changes are intended.

## Complete-journey checklist

| Stage | Delivery boundary |
| --- | --- |
| Teacher/class/course setup; student invitation and joining | Existing capabilities; a connected acceptance pass still needs to establish the complete entry journey. |
| Teacher-created text assignment: draft → send → submit → correction → resubmit → feedback | This implementation and its focused verification. |
| Course writing, file/link responses and materials | Existing capabilities with distinct rules. Retain their regressions; verify each full recipient/reviewer path separately before claiming complete coverage. |
| Practice, audio, checks, progress and next recommendations | Existing learning routes; not redesigned or activated by this change. Connect and verify these in a later stage. |
| Cancellation, unavailable context, private drafts and uncertain requests | Preserve each source's real behavior and exercise relevant regression cases. Never infer a successful write from a lost response. |
| Whole journey in a real classroom | Owner usability/pilot acceptance and supported-device checks remain separate. |

The next stage follows the actual gaps found here. B.12.3 usability, wider Sprint 16.5, performance qualification, the separate teacher-account work and I-2 are not closed by this stage.

## Verification record

The native browser checks use actual repository pages/modules with synthetic service transport; writing/task lifecycle tests also execute the real handlers and SQL in PGlite. The separate connected runner uses actual isolated Auth, Edge, PostgREST and PostgreSQL. Neither is fresh production acceptance. Screens with doubled root text do not establish browser zoom, Safari, real-device or screen-reader behavior.

- Teacher: 35 retained native checks, nine route checks and four new regressions pass. Further focused checks cover one confirmation when leaving a dirty draft, current-tab no-op, Armenian whole words and private saved indicators. Baseline source demonstrably fails the saved-indicator regressions.
- Student: 36 native cases pass, followed by five final layout/header and four journey/recovery checks for the later refinements. Fourteen source/service checks and the existing phone Home regression pass. The full correction → resubmission → final published-feedback loop preserves immutable history and private feedback.
- Root integration: the first related-browser run passed 133/142. The nine failures exposed a real flex-wrap overflow, obsolete Classes-navigation selectors and an old page-title assertion. After repair, all 23 checks in the three affected suites pass; the remaining 119 checks retain their earlier passing evidence. No assertion was dropped or weakened to hide a failure.
- The first complete code run passed 1,925/1,927. The two failures were an old expected route list and generated assets becoming stale during the layout correction. Both repaired suites pass 14/14; **the final complete `npm test` run passes 1,927/1,927** (no failures or skips).
- Independent review reproduced and rechecked two races with real SQL/handlers: publication replay after student resubmission, and submission replay after cancellation. Both now report the actual current state/destination, with no page errors. Other corrected findings include duplicate dirty-navigation prompts, pristine-draft false save claims and an inaccurate destination for unassigned course writing.
- The first full CI browser run passed 844/861. Fifteen failures used hidden Classes links rather than the current visible navigation, one expected an old breadcrumb label, and one found a real phone heading-size regression. The six updated navigation suites pass 118/118 locally. The heading correction retains the shared 24px title and 20px section headings at 390px; all 46 student-Home checks and six focused enlarged-text/layout checks pass without changing their assertions.
- Build, teacher-bundle parity, immutable asset/archive checks, core/SDK parity, font/favicon checks and QA dependency guards pass. Browser build: `9efa57c0cf6a04f05734d7ed05f035df00ed39479de484ae9078564f2fe1f97e` (29 pages, 137 assets). Registration and deployment verification are tracked in the release update above.
- Final reviewed head `bef8c7bc` passes all five required jobs and CodeQL in [CI run 45061522758](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45061522758), including 1,927 code tests and 862 native browser checks. [Reviewed-head receipt](evidence/teacher-student-journey-reviewed-ci-20261123.json). [Merged-source run 45064201892](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45064201892) also passes all five required jobs and CodeQL with the same code/browser totals and zero failures, skips or cancellations. [Merged-source receipt](evidence/teacher-student-journey-main-ci-20261123.json).

### Connected backend verification history

The v9 runner now covers two schools/subjects, selected/nonrecipient and foreign-school refusals, private learner revisions, private teacher feedback, correction/resubmission, late idempotent receipts, unchanged learner submission counts, and independent SQL checks for two deliveries, four submissions, four reviews and eight work events. Thirteen staging checks and twelve handler/PGlite checks pass; independent source review also checked the runner's selectors and assertions.

The real-provider run stopped **before the database started** because Docker's storage driver ran out of workspace disk. It did not execute the connected journey. Its owned network was removed; no containers remained. Existing unrelated Docker images/volumes and source/evidence were not deleted. Only reproducible old temporary package caches and generated staging web copies were removed to leave room for builds. This is an environment-capacity failure, not a passed backend check or evidence of a product failure.

The required CI database job includes `python scripts/run-local-staging.py --journey teacher-workspaces --evidence-dir /tmp/haiedu-teacher-workspaces-evidence`. The first CI run reached real sending, recipient/isolation checks, submissions and the first teacher correction, then its sign-out helper selected the disappearing mobile menu before desktop resize completed. A native regression reproduced this runner race. Desktop restoration now waits for the desktop controls; all eight navigation checks pass locally. That partial execution remains a failed attempt. The final reviewed-head and merged-source required CI jobs now pass, including the complete connected teacher/student journey in the isolated backend job. These checks use isolated fictional accounts and no production credentials.

Generated teacher/browser assets, code tests, relevant native browser suites, QA trigger/dependency audit and reviewed-head CI passed before the approved merge. The exact browser build is registered. Merged-source CI and independent public static delivery have also passed, as recorded in the [release record](teacher-student-journey-release-20261123.md). Production QA remains paused.

## Production QA currency

Affected production QA: mobile; teacher feedback; resource assignments (including custom-task, writing-delivery and B.12.3 reads); English Units 1–3 pilot reads; Chapters II–VI pilot reads; Sprint 14 actions; Sprint 14D analytics; teacher performance; teacher loading rollout; English Unit 1 and Unit 2 learner acceptance. These are 17 suites, including computed/manual consumers beyond the 12 static entrypoint maps. All 20 designated-fixture workflows retain their shared serialization guard.

Updated scripts use the visible Assignments navigation and its Drafts/Sent/Assign controls. Exact learner receipt assertions match the current course-writing message. Navigation helper tests (8), guard/dependency tests (15), and learner workflow guards (11) pass. Production QA not run (paused by owner); a targeted live run remains John's decision.

## Original red message

The original Home screenshot's generic technical warning remains unexplained. The pre-change investigation identified the global unhandled-promise listener that displays it. Synthetic startup/refresh and caught service errors did not reproduce a product defect; injecting an unrelated rejected promise reproduced the display mechanism only. This change does not suppress the warning or claim its root cause is fixed. A sanitized error and stack from an actual occurrence remain the missing evidence.
