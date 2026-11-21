# Teacher navigation keyboard focus after resize — 21 November 2026

Status: [PR526](https://github.com/johnvanesyan-arch/HaiEdu/pull/526) merged at `f73abe5e1111295d574431f86710951549b97bd2` on 21 November 2026, 16:27:43 UTC. All five checks passed on exact reviewed head `b5d7c79dec226d19819211e41fdd5b068a425cc7`; the reviewed and merged tree is `080ba23f5a74918805c4160ded5bd2c1ea6215b2`. John approved this PR, its exact build registration and release record, and confirmed no competing merger/releaser. Corrected browser build `fdbdc70fd0fbb25c9257412879255f144208879cb41b80b93cfb15568a2ca217` is registered and read back active. All five required merged-source jobs pass (1,914 code tests and 748 browser checks), and independent public static checks verify the intended source/build, all 29 pages and 128 assets on each of the three public addresses. This releases navigation/Home within the stated scope. Production QA not run (paused by owner).

## Failure and correction

[PR524](https://github.com/johnvanesyan-arch/HaiEdu/pull/524) merged the approved navigation/Home slice at `e21ac4ee0a475f4428cfa00d6c53a370f682292c` after all five reviewed-head checks passed. Its main-branch [CI run44920242708](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44920242708) passed 1,914 code tests, database/local-provider checks and institutional concurrency, but failed one of 745 browser checks and the aggregate release check.

The Forest staff teacher keyboard case at 360 px and normal text found the Home control above the visible viewport: top −96 px and bottom −40 px. A native resize from 390 to 360 px reproduces the product defect. A second regression finds focused sign-out clipped when enlarged More changes from an in-flow layout to a fixed layout. These are product defects, not stale QA selectors or harmless test failures.

The teacher layout now tracks changes to viewport size and root text size. After applying the new layout, it scrolls a still-focused, keyboard-visible navigation control into view. Existing focus handoffs continue to handle controls that become hidden; pointer-focused controls do not trigger the new scroll. The fix is confined to the teacher navigation installer in the shared layout module. It adds no teacher screen, backend deployment, API, database change, assessment rule or I-2 activation.

A separate fixture timing issue was measured: immediately after `setViewportSize` reached 768 px, the browser could still expose the previous desktop presentation until its queued resize event ran. The Forest staff matrix now waits for the expected compact/reflow presentation before opening More and inspecting navigation. All viewport, readability, focus and role assertions remain. Dedicated native-transition tests still fail on the original product source, so this synchronization does not hide the product failure.

## Local verification

The [sanitized repair receipt](evidence/teacher-navigation-focus-repair-20261121.json) records source/file hashes, pinned browser versions, log hashes and exact limitations. The browser checks use real local teacher HTML/modules with synthetic mocked services in Playwright 1.63.0 / Chromium 153.0.8010.12. They are not a new real-provider journey or a production check.

| Evidence | Result |
| --- | --- |
| Regression against original PR524 source | Three selected cases: both keyboard cases fail; the pointer-focus control passes. This confirms the fixed behavior was missing in the original source. |
| Corrected navigation suite | 7/7 pass, including native resize, enlarged More, keyboard visibility and pointer distinction. |
| Shared Forest staff and role-layout suites | 28/28 pass with the original readability and role assertions retained. |
| Packaged built-page suite | 35/35 pass; zero failures, skips or cancellations. |
| Full code suite on unchanged product source `dd026479` | 1,914/1,914 pass; zero failures, skips or cancellations. |
| Generated artifacts | Teacher bundle parity, web archive parity, typecheck and browser-QA dependency guard pass. Retained archive: 45 releases and 581 assets. Corrected build contains 29 HTML pages and 128 current assets. |
| Required CI on exact repair head | All five jobs pass on `b5d7c79d`, [run44922520020](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44922520020): 1,914 code tests and 748 browser checks. |
| Merged repair source and main CI | Merged `f73abe5e`, tree equal to reviewed head; all five jobs pass in [run44924702712](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44924702712), including 1,914 code tests and 748 browser checks with no failures, skips or cancellations. |
| Public commit/manifest/all-file verification | All three addresses pass: exact source before/after, manifest, all 29 pages and 128 assets per address, security/cache/MIME, enforcing CSP and HSTS. [Static receipt](evidence/teacher-navigation-hosted-static-20261121.json). |

The suite counts describe separate verification layers and are not added into a single unique-test total. Earlier main database success remains separate evidence. The repair now passes all five required jobs on its exact reviewed head, including the complete local-provider job; all five required jobs also pass on the merged source. Independent source review found no blocker in teacher-only scope, keyboard/pointer behavior, lifecycle behavior or retained assertions.

Keep both earlier failed runs in the release evidence. PR524's first PR run44914186483 failed on two unclassified pilot writing/audio transport errors; those did not recur after diagnostic-only changes, but their cause remains undiagnosed. The main-branch resize defect is a separate, reproduced and locally repaired issue. Neither earlier failure is relabelled a pass or retrospectively attributed to the other.

## Merge, registration and verified static delivery

The repair is merged, and its required main CI passes. Between 16:39:01.929 and 16:39:22.548 UTC on 21 November, independent public static checks verify source `f73abe5e1111295d574431f86710951549b97bd2` and build `fdbdc70fd0fbb25c9257412879255f144208879cb41b80b93cfb15568a2ca217` on `haiedu.am`, `www.haiedu.am` and `armenian-mastery-platform.vercel.app`. The apex redirects to `www`; the verifier checks source before/after, the exact manifest and all current pages/assets. Security/cache/MIME behavior, enforcing CSP without a report-only header and HSTS pass. Vercel deployment `dpl_FcFuw3goaojuCMbXBVgtnZqdRwZs` has all three aliases; delivery is established by the independent receipts, not READY alone. No manual promotion/domain change was performed.

The static check used 480 logical GETs / 727 HTTP GETs including redirects. It read bytes without executing browser scripts, signing in, calling Supabase or dispatching production QA. Earlier observations of preceding source `a3eb5047` remain historical. [Merged CI receipt](evidence/teacher-navigation-main-ci-20261121.json) · [Sanitized static summary](evidence/teacher-navigation-hosted-static-20261121.json).

The specifically approved registration statement upserted only corrected build `fdbdc70fd0fbb25c9257412879255f144208879cb41b80b93cfb15568a2ca217` for 30 days. Readback confirms that build and active expiry. No collection setting, schema, learner record or Edge Function changed, and older registrations remain intact.

- Derived registration time: **21 November 2026, 20:25:09.244489 Asia/Yerevan**.
- Saved expiry: **21 December 2026, 20:25:09.244489 Asia/Yerevan**.
- Existing enabled maintenance reminder reset and read back: **12 December 2026, 20:25:09 Asia/Yerevan**, 21 days after registration.

The catalog has no registration-time column; the receipt derives registration time from the saved expiry minus 30 days. The reminder requests a maintenance review and never renews automatically. [Executed registration receipt](evidence/teacher-navigation-focus-registration-receipt-20261121.json) · [Historical prepared plan](evidence/teacher-navigation-focus-registration-plan-20261121.json) · [Executed SQL](evidence/teacher-navigation-focus-registration-20261121.sql).

PR524's earlier build `7c1f04640522856036d0cfdde31cec1379850584b8c897fb352dbaf868f8729e` remains registered through 21 December, 19:37:37.607636 Asia/Yerevan. It was not verified as served. Its earlier reminder time is superseded by the corrected-build reminder above; the earlier registration is not retroactively evidence for the replacement hash.

The [release record](teacher-navigation-home-release-20261121.md) and [current release checkpoint](evidence/teacher-navigation-final-release-20261121.json) preserve the failed PR524 main check, separate transport failure and persistent Vercel-check evidence limits. Required merged-source CI and actual public-byte receipts now establish the navigation/Home release. This record verifies product source `f73abe5e`; documentation publication and Notion completion are recorded separately in the associated PR and roadmap. No new production-QA dispatch or manual promotion is authorized by this record.

## Remaining boundaries

The existing 15 affected production-QA consumers remain listed in the [implementation record](teacher-navigation-home-20261121.md#production-qa-currency). A targeted hosted run would require separate owner authorization. Wider Review, Assign, My tasks, sent-work, library and class-control redesigns remain later slices. Sprint 16.5 is not closed.

Owner usability acceptance: not given for this implemented slice. The broader layout approval remains valid. Safari, real devices, screen readers, classroom capacity and a fresh signed-in hosted teacher journey remain unverified.
