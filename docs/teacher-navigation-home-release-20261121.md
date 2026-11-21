# Teacher navigation and Home — release record, 21 November 2026

> RELEASED AND VERIFIED: NAVIGATION/HOME ONLY. PR524 introduced navigation/Home; its failed main browser check exposed the resize focus defect. PR526 corrects that defect and is merged at `f73abe5e1111295d574431f86710951549b97bd2`. All five required checks pass on both the exact reviewed head and merged source (1,914 code tests, 748 browser checks). Independent static receipts verify the intended source/build and all 29 pages plus 128 assets on each of the three public addresses. The corrected build is registered and the maintenance reminder read back. Production QA not run (paused by owner); wider teacher screens, implemented-page usability acceptance and I-2 remain outside this release.

The first approved V14 teacher-workspace slice is merged in [PR524](https://github.com/johnvanesyan-arch/HaiEdu/pull/524), merged source `e21ac4ee0a475f4428cfa00d6c53a370f682292c`. John approved this release, confirmed release coordination and explicitly approved the exact build's 30-day failure-reporting registration. The reviewed PR head is `679d4c185b6df9e718cdbbbe935a71e05286694f`; its tree is `fe9bc058ecb6b86f7d302f251e18cfd6248e8b47`.

The correction's reviewed head is `b5d7c79dec226d19819211e41fdd5b068a425cc7`; the reviewed and merged tree is `080ba23f5a74918805c4160ded5bd2c1ea6215b2`. PR526 merged on 21 November 2026 at 16:27:43 UTC. John explicitly approved the corrected build registration, PR526 and this release record, and confirmed no concurrent release. The [repair record](teacher-navigation-focus-repair-20261121.md) retains the local source controls and measured fixture synchronization.

## Merged implementation scope

Desktop teacher navigation uses one sidebar. The compact layout uses Home, Classes, Review and More, with secondary destinations and sign-out in More. Compact Home shows the existing course-writing count, a Continue action, a link to the full course queue and up to six authorized recent/active class cards. The count describes course writing in active school contexts; unavailable personal-account aggregates remain distinct from a genuine school zero.

The route `/teacher.html?view=review&queue=course` opens the existing course-writing queue. Exact work/class selectors, ordinary scoped Review, custom-task review, legacy Home links, paging, refresh and unsaved-work protection remain supported. A confirmed teacher retains navigation, sign-out and Retry when the dashboard read fails; failed role/session verification does not expose the workspace. Late responses cannot restore signed-out data. The Home load reuses the existing combined directory/workspace response.

The change adds no API, schema, backend deployment, authorization or assessment-rule change. PR522's released school roster, student panel and Skills tab remain in place. The full Review, unified Assign, My tasks, sent-work, library and remaining class-control redesigns remain later slices. I-2 and the separate teacher-account branch remain outside this release. This implementation does not close Sprint 16.5 or the wider teacher redesign.

## Verification and retained failures

All five required jobs passed on the exact reviewed head: `test`, `role-layout-browser`, `phase3-postgres-17`, `institutional-concurrency` and `Platform release checks`.

| Checkpoint | Source | Run | Result |
| --- | --- | --- | --- |
| First PR run, retained failure | `de02db39210b38788691faf91f5f20cafa4f3ec6` | [44914186483](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44914186483) | 1,914 code and 743 browser checks passed. Database/aggregate jobs failed on two unclassified local browser transport errors in the pilot writing/audio journey. |
| Reviewed PR head | `679d4c185b6df9e718cdbbbe935a71e05286694f` | [44915187582](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44915187582) | All five jobs pass; 1,914 code tests and 745 native browser checks; zero failures, skips or cancellations in those suites. |
| PR524 merged source, retained failure | `e21ac4ee0a475f4428cfa00d6c53a370f682292c` | [44920242708](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44920242708) | Code tests pass 1,914/1,914; database and institutional-concurrency jobs pass. Browser tests: 744 passed, one failed (Forest staff teacher, 360 px/100% text; Home control outside viewport, top −96/bottom −40). The aggregate release check fails. Native resize reproduces the product focus bug. The subsequent repair passes local checks; this main run remains failed. |
| PR526 reviewed head | `b5d7c79dec226d19819211e41fdd5b068a425cc7` | [44922520020](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44922520020) | All five required jobs pass; 1,914 code tests and 748 browser checks. |
| PR526 merged source | `f73abe5e1111295d574431f86710951549b97bd2` | [44924702712](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44924702712) | All five required jobs pass; 1,914 code tests and 748 browser checks, zero failures, skips or cancellations. [Receipt](evidence/teacher-navigation-main-ci-20261121.json). |

The first pilot run printed success for its writing/audio interaction assertions but failed the final transport guard. It is a failed run. Ordinary navigation and cancellation probes did not reproduce it. The follow-up added bounded, sanitized transport classifications only; the error conditions, timeouts, origin guard and teardown behavior remain unchanged. The next exact-head run passed the full original job, including that guard. **The original transport failure's cause remains undiagnosed; no product repair or root-cause fix is claimed.**

The passing reviewed-head database job includes genuine owned local Auth, PostgreSQL, PostgREST, Storage and Edge Runtime journeys for dashboards, assessment/files, mastery/review, pilot writing/audio, resources and client failures, plus the existing database controls. These are synthetic local-provider checks, not production QA. No extra test-count total is inferred from job success.

Earlier local evidence remains separately attributed: the unchanged product source `6b654529` completed 28 dashboard checks with six fictional accounts in two schools and two subjects. Its capacity profile initialized Storage, stopped it before Edge startup and verified zero Storage requests. That narrower receipt does not itself cover files or audio; the later complete CI job supplies separate evidence for those journeys. Browser shutdown, sessions and owned-resource cleanup remain required. The [implementation record](teacher-navigation-home-20261121.md) retains the earlier local suite failures, fixes, positive-handler evidence and exact limitations.

Production QA selectors were updated with the navigation change. A regression verifies unique active-section selection and rejects hidden sections, including a previous-source negative control. Shared-role and local network tests retain their original failure assertions.

PR524's merged tree equals its reviewed tree `fe9bc058ecb6b86f7d302f251e18cfd6248e8b47`; its [historical receipt](evidence/teacher-navigation-home-release-20261121.json) remains unchanged. PR526's merged tree equals its reviewed tree `080ba23f5a74918805c4160ded5bd2c1ea6215b2`. [Current release checkpoint](evidence/teacher-navigation-final-release-20261121.json).

## Public static delivery

**Passed for merged PR526 source.** Independent public static verification ran from 16:39:01.929 to 16:39:22.548 UTC on 21 November. All three addresses—`haiedu.am`, `www.haiedu.am` and `armenian-mastery-platform.vercel.app`—serve source `f73abe5e1111295d574431f86710951549b97bd2` and corrected build `fdbdc70fd0fbb25c9257412879255f144208879cb41b80b93cfb15568a2ca217`. The apex redirects to `www`. Source identity is checked before and after each domain's reads. The exact manifest, all 29 HTML pages and 128 current assets per address match their expected hashes; security/cache/MIME behavior, HSTS and an enforcing CSP without a report-only header pass.

The verifier made 480 logical GETs and 727 HTTP GETs including redirects: 349 for the apex, 189 for `www` and 189 for the Vercel address. It read HTML/JavaScript as bytes, without page execution, cookies, authorization, sign-in, Supabase requests, production QA, settings changes or promotion. [Sanitized static summary](evidence/teacher-navigation-hosted-static-20261121.json), including the full private receipt's SHA-256.

Vercel candidate `dpl_FcFuw3goaojuCMbXBVgtnZqdRwZs` is READY with all three public aliases. Public delivery is established by the independent exact-source/static receipts, not READY alone. Earlier identity reads that still showed `a3eb5047` remain historical; no manual promotion or domain change was performed.

The persistent Vercel Production Deployment Check is supported by the [independent 20 October configuration receipt](evidence/vercel-deployment-check-verification-20261020.json). This release reuses that historical configuration evidence. A READY deployment or matching public build does not establish a fresh settings attestation; no new blocking-configuration verification is claimed.

## Failure-reporting registration

The specifically approved corrected build `fdbdc70fd0fbb25c9257412879255f144208879cb41b80b93cfb15568a2ca217` was registered and read back active. The executed statement upserts only this build in the existing private catalog, preserving all older registrations. It changes no collection settings, schema, learner records or Edge Functions. Registration alone does not establish public delivery or fresh signed-in production failure capture.

- Derived registration time: **21 November 2026, 20:25:09.244489 Asia/Yerevan**.
- Saved expiry: **21 December 2026, 20:25:09.244489 Asia/Yerevan**.
- Existing enabled maintenance reminder reset and read back: **12 December 2026, 20:25:09 Asia/Yerevan**, 21 days after registration.

The database has no registration-time column; registration time is derived from saved expiry minus the reviewed 30-day interval. The reminder prompts review during maintenance; it does not renew automatically. [Corrected-build registration receipt](evidence/teacher-navigation-focus-registration-receipt-20261121.json).

Historical PR524 registration is preserved: build `7c1f04640522856036d0cfdde31cec1379850584b8c897fb352dbaf868f8729e` was registered at derived time 21 November, 19:37:37.607636 Asia/Yerevan and expires 21 December at the same time. Its earlier reminder for 12 December, 19:37:38 is superseded by the corrected-build reminder above. PR524 was not verified as served. [Historical registration receipt](evidence/teacher-navigation-home-reporting-registration-20261121.json) · [Prepared correction plan retained as history](evidence/teacher-navigation-focus-registration-plan-20261121.json).

## Production QA and remaining work

**Production QA not run (paused by owner).** Affected consumers: Chapter II–VI pilot reads, English Units 1–3 pilot reads, mobile browser QA, resource assignments, Sprint 14 actions, Sprint 14D analytics, teacher feedback, teacher-loading rollout and teacher performance. The [implementation record](teacher-navigation-home-20261121.md#production-qa-currency) lists all 15 exact suite names and distinguishes the 14 automatic main-push matches from affected consumers. A targeted manual run of the relevant teacher/mobile and curriculum paths would require separate owner authorization; no full production round was dispatched.

Owner usability acceptance: not given for this implemented slice. The broader layout approval remains valid. The earlier provisional acceptance of PR522's three school views remains separate. Chromium evidence covers synthetic desktop/phone layouts and 200% root text; browser zoom, Safari, real devices and screen readers are not claimed. A signed-in hosted teacher journey and classroom capacity remain unverified. Remaining teacher screens and I-2 activation are not included.

The remaining review/assignment workspace follows within the same data and authorization boundaries. This record verifies product source `f73abe5e`; documentation publication and source-verified Notion completion are recorded separately in the associated PR and roadmap. A later documentation-only merge may reuse this full static verification only if all non-documentation trees are identical; its new source identity, manifest and representative teacher HTML/JavaScript must still be read back on all three public addresses.
