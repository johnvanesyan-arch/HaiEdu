# Tablet student-header readability — release record, 23 November 2026

> PRODUCT RELEASED AND VERIFIED. Owner-approved [PR543](https://github.com/johnvanesyan-arch/HaiEdu/pull/543) merged as `86247d2a44d53b37f9b556ecb9c48e800e34d7b4`, preserving reviewed tree `dcb8fd70452c51fd8ff6aeb34527f5f6c360d05f`. All five reviewed-head and exact-main jobs and all three CodeQL analyses pass: 1,929 code checks and 951 native browser checks, zero failures, skips or cancellations. Fresh full static verification covers every current page/asset on all three public addresses. The approved browser build is registered and separately read back active. Production QA not run (paused by owner).

John approved this release and the specific build registration, and confirmed no other agent was merging or releasing. This record describes verified product source. Publication, CI and merge of this separate documentation branch remain separate. The Sprint Roadmap has received a prepend-only, source-linked callout for the verified product release; its native child pages were not replaced. The [implementation record](tablet-header-readability-20261123.md) retains its historical candidate checkpoint.

## Released correction and local evidence

At 768 px with doubled root text (32 px), the course/progress title yielded to **zero layout width**, painting approximately **25 character-level lines**. The header was **4,181 px tall** although the document did not overflow horizontally. The bounded 761–1100 px tablet rule now wraps the title/actions when they no longer fit. The same fictional title measures **626 px wide, two intact lines, with a 457 px header**. Normal-text tablet behavior retains the existing same-row and 110 px height expectation.

No text, font size, tab order, action, route or navigation design changed. Utility/staff headers and existing phone, desktop and focused-player presentation rules are retained. The correction contains no subject, grade or assessment assumption. Source JavaScript is unchanged; the generated shell asset changes because it names the new stylesheet asset. No API, schema, deployed backend, scoring, readiness, recommendation, learning-model, content or curriculum-release rule changed.

All **262 fresh local checks** in seven affected native suites passed, including **16 new course/progress regressions**. The new regression failed against the prior stylesheet; it checks useful title width, line count, intact word ranges, overlapping/clipped actions, page width and focusability. Independent rendered review confirmed the repaired title and keyboard access, with retained phone/desktop comparison geometry. Full local code tests passed 1,929 checks. Parity, generated archive and QA dependency/serialization checks passed. [Bounded before/after evidence](evidence/tablet-header-readability-20261123.json).

These local checks use actual repository pages/modules/styles with intercepted fictional service replies in Chromium. Doubled root text is not browser zoom. They do not establish Safari, screen-reader, physical-device or live-account acceptance. No new local backend rehearsal was claimed; unchanged earlier backend behavior remains separately dated. Fresh required CI independently ran its isolated backend suites, including teacher assignment/feedback, class entry, joined learning and Mastery/review, with owned cleanup. Neither form of evidence is production QA or production cleanup.

## Reviewed and merged-source CI

| Checkpoint | Source and runs | Result |
| --- | --- | --- |
| Reviewed PR543 | `2a977a9e0d7ab7e87c3d4fb39644b408b121578a`; [CI 45198946497](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45198946497), [CodeQL 45198940250](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45198940250) | All five required jobs and all three analyses pass; 1,929 code/951 browser checks, zero failures/skips/cancellations. |
| Exact merged main | `86247d2a44d53b37f9b556ecb9c48e800e34d7b4`; [CI 45204606847](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45204606847), [CodeQL 45204604676](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45204604676) | All five required jobs and all three analyses pass on attempt 1; fresh actual log totals 1,929 code/951 browser checks, zero failures/skips/cancellations. [Main receipt](evidence/tablet-header-main-ci-20261123.json). |

Required jobs are `test`, `role-layout-browser`, `phase3-postgres-17`, `institutional-concurrency` and `Platform release checks`. Reviewed CI used a synthetic merge with the identical reviewed tree; main test/browser/backend checkout lines identify the actual merged commit. Database/concurrency verification is separate from code/browser counters. Isolated local-stack removal, injected-failure cleanup controls and final container shutdown passed. The 13 automatic production QA workflows skipped under the owner pause; those are not skipped code/browser cases or passed production acceptance.

## Fresh full public delivery

Independent public static verification passed on **23 November 2026, 15:42:53.709–15:43:12.239 UTC** (**19:42:53.709–19:43:12.239 Asia/Yerevan**). `haiedu.am`, `www.haiedu.am` and `armenian-mastery-platform.vercel.app` serve exact merge `86247d2a44d53b37f9b556ecb9c48e800e34d7b4` and build `e4f555bb4148f8fec0f57948073f9e8a68f980ba3b0132bbbaa891abaaa3e02a`, verified before and after the scan. The apex redirects to `www`.

All **29 pages and 137 current assets per address** pass exact manifest/file hashes, security headers including CSP and HSTS, MIME and cache checks. The verifier made **507 logical GETs and 763 HTTP GETs including redirects** (367 apex, 198 www, 198 Vercel). Manifest SHA-256 is `93d5f7da7a10beec38a364535470f1685aeabed1eab9403730acb1f5e412335c`; full private static receipt SHA-256 is `e9f70296c0bbef2fd51b9344e68995290891721efcff3e7910bb21924baf3132`. [Sanitized full static receipt](evidence/tablet-header-hosted-20261123.json). This is fresh coverage for the changed build, not reused prior-build inventory evidence.

The automatic production deployment was READY for the intended merge before the public aliases switched. All three continued to serve the preceding source for approximately 20 minutes; polling retained that delay as an incomplete checkpoint. The transition was observed at about **15:42:43 UTC** before the fresh full scan. Public bytes/headers establish delivery, not READY alone. No manual promotion, alias assignment or settings change occurred.

Static checks read public bytes without executing pages, cookies, authorization, sign-in, backend requests or production QA. Existing Production Deployment Check configuration evidence remains separately dated; this release does not infer a fresh settings attestation.

## Approved reporting registration and reminder

The specifically approved build `e4f555bb4148f8fec0f57948073f9e8a68f980ba3b0132bbbaa891abaaa3e02a` was registered at `2026-11-23T15:21:31.494938Z`, expiring at `2026-12-23T15:21:31.494938Z`: **23 November, 19:21:31** through **23 December, 19:21:31 Asia/Yerevan**, displayed without subsecond precision. Independent readback confirmed it active at `2026-11-23T15:22:03.566436Z`.

The prior Mastery/review build remains active with its unchanged expiry `2026-12-23T13:34:03.585293Z` (**23 December, 17:34:03 Asia/Yerevan**). Existing settings and earlier registrations remain unchanged. The existing maintenance reminder was updated and read back enabled for **14 December 2026, 19:21:32 Asia/Yerevan**, 21 days after registration rounded up to the next whole second. [Registration/reminder receipt](evidence/tablet-header-registration-20261123.json).

The approved registration is this release's bounded production SQL write; it is not a schema, backend deployment or settings change. The reminder requests a maintenance review, not automatic production renewal. Registration does not itself establish delivery or fresh signed-in reporting capture.

## Production QA and remaining audit work

**Production QA not run (paused by owner).** The 13 affected suites remain mobile; teacher feedback; resource assignments; English Units 1–3 pilot reads; Chapters II–VI pilot reads; Sprint 14 actions; and Sprint 14D analytics. Twelve follow static dependencies and Chapter II follows a computed course route. Some shared-stylesheet consumers do not match the bounded selector, but dependency triggers remain covered. No locator, wording, navigation-hook or confirmation contract changed, so no acceptance-script update was required. A targeted manual tablet course/progress/My work check is appropriate when John authorizes it; no workflow was dispatched or live account signed in.

Other audit findings remain open: Library failure counts, school identification, enlarged-phone navigation density and material explanations. This repair does not close the whole teacher/student journey or Sprint 16.5, activate I-2 or qualify every learning format. Owner usability acceptance: not given.
