# Teacher navigation keyboard focus after resize — 21 November 2026

Status: locally qualified repair on branch `codex/teacher-navigation-resize-focus-20261121`; exact-head CI, specific build-registration approval, merge approval/coordination and verified public delivery remain pending. Product source: `dd0264796091bf53ac207fe2aabb13325304e3ab`. Corrected browser build: `fdbdc70fd0fbb25c9257412879255f144208879cb41b80b93cfb15568a2ca217`. Production QA not run (paused by owner).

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
| Required CI on exact repair head | Pending. Local qualification is not CI or release acceptance. |
| Merged repair source and main CI | Pending. |
| Public commit/manifest/all-file verification | Pending. |

The suite counts describe separate verification layers and are not added into a single unique-test total. Earlier main database success remains separate evidence; the repair must still pass the complete required CI on its exact proposed head. Independent source review found no blocker in teacher-only scope, keyboard/pointer behavior, lifecycle behavior or retained assertions.

Keep both earlier failed runs in the release evidence. PR524's first PR run44914186483 failed on two unclassified pilot writing/audio transport errors; those did not recur after diagnostic-only changes, but their cause remains undiagnosed. The main-branch resize defect is a separate, reproduced and locally repaired issue. Neither earlier failure is relabelled a pass or retrospectively attributed to the other.

## Release hold and registration plan

Public identity reads on `www.haiedu.am` and `armenian-mastery-platform.vercel.app` still show the preceding source `a3eb5047057e60f46b9f11bf2776ac76c1a092e8`. The PR524 candidate's Vercel READY state does not establish public delivery. No manual promotion/domain change was performed. The navigation/Home release remains on hold until the correction passes the required release gates and public verification.

The owner-approved PR524 browser build `7c1f04640522856036d0cfdde31cec1379850584b8c897fb352dbaf868f8729e` has an active 30-day reporting registration, but has not been verified as served. Its expiry is 21 December 2026, 19:37:37.607636 Asia/Yerevan; the confirmed maintenance reminder is 12 December, 19:37:38. This historical registration and reminder do not cover the corrected build.

The corrected build's [registration plan](evidence/teacher-navigation-focus-registration-plan-20261121.json) and [exact SQL statement](evidence/teacher-navigation-focus-registration-20261121.sql) are **prepared, not executed**. The statement upserts only `fdbdc70fd0fbb25c9257412879255f144208879cb41b80b93cfb15568a2ca217` for 30 days, preserving previous registrations and changing no settings, schema, learner data or Edge Function. It needs specific owner approval. After approval, reconfirm the reviewed head, CI and manifest, execute once, read back the exact build and active expiry, then reset and read back the existing reminder for 21 days after the derived registration time in Asia/Yerevan.

See the [blocked release record](teacher-navigation-home-release-20261121.md) for the exact prior head/main identities, earlier registration and persistent Vercel-check evidence limits. This repair and record form one reviewable candidate; required exact-head CI, merge approval/coordination, any approved registration and merged-source/public verification precede release closure. This record does not authorize promotion or production-QA dispatch.

## Remaining boundaries

The existing 15 affected production-QA consumers remain listed in the [implementation record](teacher-navigation-home-20261121.md#production-qa-currency). A targeted hosted run would require separate owner authorization. Wider Review, Assign, My tasks, sent-work, library and class-control redesigns remain later slices. Sprint 16.5 is not closed.

Owner usability acceptance: not given for this implemented slice. The broader layout approval remains valid. Safari, real devices, screen readers, classroom capacity and a fresh signed-in hosted teacher journey remain unverified.
