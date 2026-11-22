# Teacher–student journey, stage 1 — release record, 23 November 2026

> RELEASED AND VERIFIED: TEACHER–STUDENT JOURNEY, STAGE 1. Owner-approved [PR535](https://github.com/johnvanesyan-arch/HaiEdu/pull/535) merged at `435422509432bdf8e5ad4b51e85d4604c1f65467`. All five required checks and CodeQL passed on reviewed head `bef8c7bc2fdbc94d6bd74d0ee09ccf2c851237ec` and merged source: 1,927 code tests and 862 native browser checks. The connected isolated teacher/student journey passes. All three public addresses serve the exact source/build; every current page and asset is verified. The approved browser build is registered and read back active. Production QA not run (paused by owner).

John explicitly approved the release and its specific browser-build registration, and confirmed no competing merger or releaser. Reviewed and merged source share tree `33447d79d84d6c1ebf6b4538c99b84aa7ab579cc`. This documentation-only record is prepared separately from the product release.

## Released scope and preserved contracts

Teacher Assignments groups private Drafts, Sent work and Assign under `view=assignments&tab=drafts|sent|assign`. Existing Assign/My tasks/Sent/assign-writing links remain supported. Class, assignment, curriculum release and unit continue to define the authorized context. Review retains its distinct all-active-class course-writing queue and class/unit-scoped custom-task queue.

Student My work distinguishes To do, Submitted and Teacher feedback. Feedback identifies corrections separately from completed reviews, while preserving legacy `show=returned` links and the underlying service statuses. Private teacher drafts, student drafts and feedback drafts remain private until their existing send, submit or publication actions. Correction, resubmission and published feedback retain the same task and immutable earlier versions. Recovered receipts report the current state, including resubmission and cancellation, without inventing a new successful write.

Course-writing messages retain their actual destination. PDF/link materials remain resources to open; no reading, submission or completion evidence is fabricated. Library publication and recipient selection remain separate operations. No product API, schema, deployed backend function, authorization, scoring, recommendation or curriculum-release rule changed. The release's single production SQL write registered the specifically approved browser build; the existing maintenance reminder was updated separately.

The [implementation record](teacher-student-journey-20261122.md) preserves the rendered audit, regressions, failed attempts and verification limits. The original Home screenshot's generic warning remains unexplained; this release does not claim its root cause was fixed.

## CI and isolated backend evidence

| Checkpoint | Source | Run | Result |
| --- | --- | --- | --- |
| Reviewed PR535 head | `bef8c7bc2fdbc94d6bd74d0ee09ccf2c851237ec` | [45061522758](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45061522758) | All five required jobs and CodeQL passed; 1,927 code tests and 862 native browser checks, with zero failures, skips or cancellations. [Receipt](evidence/teacher-student-journey-reviewed-ci-20261123.json). |
| Merged product source | `435422509432bdf8e5ad4b51e85d4604c1f65467` | [45064201892](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45064201892) | All five required jobs and CodeQL passed; 1,927 code tests and 862 native browser checks, with zero failures, skips or cancellations. [Receipt](evidence/teacher-student-journey-main-ci-20261123.json). |

The five required jobs are `test`, `role-layout-browser`, `phase3-postgres-17`, `institutional-concurrency` and `Platform release checks`. Database/concurrency results are separate from the code/browser totals. All 14 gated production QA workflow jobs were skipped under the owner's pause; these are not skipped code/browser test cases.

The connected teacher journey passed on reviewed and merged source against real isolated Auth, Edge, PostgREST and PostgreSQL with fictional accounts in two schools/subjects. Its runner covers recipient and foreign-context refusals, private learner revisions, private teacher feedback, correction/resubmission, late idempotent receipts and independent SQL history checks. Browser lifecycle regressions also use real handlers and SQL in PGlite. These are distinct forms of isolated evidence; neither is fresh signed-in production acceptance.

The first local provider attempt exhausted workspace disk before the database started. The first CI attempt later exposed a runner resize/sign-out race. Both failed attempts remain documented; the corrected reviewed-head and merged-source jobs pass. Their completed connected checks supersede those attempts without reclassifying them as successful runs.

## Public static delivery

**Passed for PR535 merged source.** Independent public static verification ran on **23 November 2026, 00:18:14.905–00:18:33.489 Asia/Yerevan** (22 November, 20:18:14.905–20:18:33.489 UTC). All three addresses—`haiedu.am`, `www.haiedu.am` and `armenian-mastery-platform.vercel.app`—serve commit `435422509432bdf8e5ad4b51e85d4604c1f65467` and browser build `9efa57c0cf6a04f05734d7ed05f035df00ed39479de484ae9078564f2fe1f97e`. The apex redirects to `www`.

Source/build identity, the manifest, all **29 pages and 137 current assets per address**, and security/cache/MIME headers pass, including CSP and HSTS. The verifier made **507 logical GETs and 763 HTTP GETs including redirects**. The manifest SHA-256 is `a93a49dee0f79a8274f292484303adf88a38cc3851bb73c3da4d56ba9e8bfc6d`; the full private static receipt SHA-256 is `6f7bf83c4cdd52d05a400c0e69a4086e2beca82062a7ff091b92262ea5747886`. [Sanitized static receipt](evidence/teacher-student-journey-hosted-static-20261123.json).

Vercel production deployment `dpl_CBDvbGXM2VCzy1wd5816vUT22vDU` is READY for the exact merge and its readback includes all three public aliases. [Deployment metadata receipt](evidence/teacher-student-journey-deployment-20261123.json). Independent public-byte/header checks establish static delivery; READY alone is not the evidence.

The static checks read public files without executing pages, signing in or running production QA. No product backend deployment, schema change, manual promotion or domain reassignment is included. Existing Production Deployment Check configuration evidence remains separately dated; this record does not infer a fresh blocking-settings attestation.

## Approved reporting registration

The specifically approved build `9efa57c0cf6a04f05734d7ed05f035df00ed39479de484ae9078564f2fe1f97e` was registered and separately read back active at `2026-11-22T20:07:31.884757Z`. Registration is **23 November 2026, 00:02:48 Asia/Yerevan**; expiry is **23 December 2026, 00:02:48 Asia/Yerevan**. The [registration receipt](evidence/teacher-student-journey-reporting-registration-20261123.json) retains exact UTC timestamps: `2026-11-22T20:02:48.178010Z` for registration and `2026-12-22T20:02:48.175442Z` for expiry. Displayed local times omit subsecond precision.

The previous PR531 build `209b3794d63ae1d4e1c6fac7823b81a1774774703cd5d8cc2fb5d682a0aafb9b` was also read back active with its unchanged `2026-12-21T21:30:31.182172Z` expiry (**22 December, 01:30:31 Asia/Yerevan**). Older registrations and reporting settings remain unchanged. The existing enabled reminder is now **14 December 2026, 00:02:48 Asia/Yerevan**. It requests a maintenance review, not automatic production renewal. Registration does not itself establish public delivery or fresh signed-in production reporting capture.

## Production QA and remaining work

**Production QA not run (paused by owner).** The 17 affected suites remain: mobile; teacher feedback; resource assignments (including custom-task, writing-delivery and B.12.3 reads); English Units 1–3 pilot reads; Chapters II–VI pilot reads; Sprint 14 actions; Sprint 14D analytics; teacher performance; teacher loading rollout; and English Unit 1 and Unit 2 learner acceptance. The [implementation audit](teacher-student-journey-20261122.md#production-qa-currency) includes computed/manual consumers and the retained designated-fixture serialization guard.

A targeted manual run of the affected teacher/student journeys is recommended when John authorizes production QA. No production QA workflow was dispatched and no signed-in production journey is claimed.

This stage does not close the wider class setup, joining, learning and progress journey, B.12.3 usability, Sprint 16.5, performance qualification, the separate teacher-account work or I-2. Documentation publication and source-verified Notion synchronization remain separate; this record does not claim either has completed.

Owner usability acceptance: not given. Approval to implement and release the paired design does not substitute for hands-on acceptance of the implemented pages.
