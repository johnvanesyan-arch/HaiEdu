# Teacher navigation and Home — blocked release attempt, 21 November 2026

> RELEASE VERIFICATION BLOCKED. PR524 is merged and exact-build registration/reminder readback is complete. Main-branch browser CI exposed a confirmed product keyboard-focus bug after a native 390→360 px resize: the Home control remains above the visible viewport. Database/code/concurrency jobs pass; browser and aggregate release checks fail. Public identity reads still show the preceding release. The separate [repair candidate](teacher-navigation-focus-repair-20261121.md) is locally qualified at product source `dd026479`: all 1,914 code tests, 7 navigation, 28 shared-layout and 35 packaged-page cases pass. Exact repair-head CI, registration approval, merge and public verification remain pending. This is a release-hold record, not a verified release receipt.

The first approved V14 teacher-workspace slice is merged in [PR524](https://github.com/johnvanesyan-arch/HaiEdu/pull/524), merged source `e21ac4ee0a475f4428cfa00d6c53a370f682292c`. John approved this release, confirmed release coordination and explicitly approved the exact build's 30-day failure-reporting registration. The reviewed PR head is `679d4c185b6df9e718cdbbbe935a71e05286694f`; its tree is `fe9bc058ecb6b86f7d302f251e18cfd6248e8b47`.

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
| Merged source | `e21ac4ee0a475f4428cfa00d6c53a370f682292c` | [44920242708](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44920242708) | Code tests pass 1,914/1,914; database and institutional-concurrency jobs pass. Browser tests: 744 passed, one failed (Forest staff teacher, 360 px/100% text; Home control outside viewport, top −96/bottom −40). The aggregate release check fails. Native resize reproduces the product focus bug. The subsequent repair passes local checks; this main run remains failed. |

The first pilot run printed success for its writing/audio interaction assertions but failed the final transport guard. It is a failed run. Ordinary navigation and cancellation probes did not reproduce it. The follow-up added bounded, sanitized transport classifications only; the error conditions, timeouts, origin guard and teardown behavior remain unchanged. The next exact-head run passed the full original job, including that guard. **The original transport failure's cause remains undiagnosed; no product repair or root-cause fix is claimed.**

The passing reviewed-head database job includes genuine owned local Auth, PostgreSQL, PostgREST, Storage and Edge Runtime journeys for dashboards, assessment/files, mastery/review, pilot writing/audio, resources and client failures, plus the existing database controls. These are synthetic local-provider checks, not production QA. No extra test-count total is inferred from job success.

Earlier local evidence remains separately attributed: the unchanged product source `6b654529` completed 28 dashboard checks with six fictional accounts in two schools and two subjects. Its capacity profile initialized Storage, stopped it before Edge startup and verified zero Storage requests. That narrower receipt does not itself cover files or audio; the later complete CI job supplies separate evidence for those journeys. Browser shutdown, sessions and owned-resource cleanup remain required. The [implementation record](teacher-navigation-home-20261121.md) retains the earlier local suite failures, fixes, positive-handler evidence and exact limitations.

Production QA selectors were updated with the navigation change. A regression verifies unique active-section selection and rejects hidden sections, including a previous-source negative control. Shared-role and local network tests retain their original failure assertions.

The merged tree equals reviewed tree `fe9bc058ecb6b86f7d302f251e18cfd6248e8b47`. [Machine-readable release evidence](evidence/teacher-navigation-home-release-20261121.json).

## Public static delivery

Public `/release.json` reads on `www.haiedu.am` and `armenian-mastery-platform.vercel.app` still identify the preceding release `a3eb5047057e60f46b9f11bf2776ac76c1a092e8`. Vercel reports the candidate deployment READY, but that is not evidence that the public addresses serve it. No manual promotion or domain change was performed. Full new-build static verification has not completed, and no hosted-byte acceptance is claimed for build `7c1f04640522856036d0cfdde31cec1379850584b8c897fb352dbaf868f8729e`.

After the repaired source passes its required checks and release gates, the static verifier must check the actual intended commit before and after, exact manifest, all 29 HTML pages and 128 current assets on each public address, and security/cache/MIME behavior. Only actual receipts can establish which build is served. These checks read public bytes and make no sign-in, script execution, Supabase request or production-QA call.

The persistent Vercel Production Deployment Check is supported by the [independent 20 October configuration receipt](evidence/vercel-deployment-check-verification-20261020.json). This release reuses that historical configuration evidence. A READY deployment or matching public build does not establish a fresh settings attestation; no new blocking-configuration verification is claimed.

## Failure-reporting registration

This registration is active, but the build has not been verified as publicly served. The owner-approved statement upserts only build `7c1f04640522856036d0cfdde31cec1379850584b8c897fb352dbaf868f8729e` in the existing private build catalog. It changes no collection settings or learner records. Readback confirms the exact build and active expiry. The database has no registration-time column; the receipt derives that time from the saved expiry minus the generator's 30-day interval.

- Registered: **21 November 2026, 19:37:37.607636 Asia/Yerevan**.
- Expires: **21 December 2026, 19:37:37.607636 Asia/Yerevan**.
- Existing maintenance reminder reset and read back: **12 December 2026, 19:37:38 Asia/Yerevan**, 21 days after registration.

The reminder prompts a maintenance review; it does not renew anything automatically. Corrected browser build `fdbdc70fd0fbb25c9257412879255f144208879cb41b80b93cfb15568a2ca217` has a [prepared registration statement](evidence/teacher-navigation-focus-registration-plan-20261121.json), not an executed registration; the replacement hash needs its own specific owner approval. The earlier registration and reminder remain unchanged until an approved replacement is executed and read back. A later approved build can supersede this receipt. Fresh signed-in production failure capture is not established by registration. [Registration receipt](evidence/teacher-navigation-home-reporting-registration-20261121.json).

## Production QA and remaining work

**Production QA not run (paused by owner).** Affected consumers: Chapter II–VI pilot reads, English Units 1–3 pilot reads, mobile browser QA, resource assignments, Sprint 14 actions, Sprint 14D analytics, teacher feedback, teacher-loading rollout and teacher performance. The [implementation record](teacher-navigation-home-20261121.md#production-qa-currency) lists all 15 exact suite names and distinguishes the 14 automatic main-push matches from affected consumers. A targeted manual run of the relevant teacher/mobile and curriculum paths would require separate owner authorization; no full production round was dispatched.

Owner usability acceptance: not given for this implemented slice. The broader layout approval remains valid. The earlier provisional acceptance of PR522's three school views remains separate. Chromium evidence covers synthetic desktop/phone layouts and 200% root text; browser zoom, Safari, real devices and screen readers are not claimed. A signed-in hosted teacher journey and classroom capacity remain unverified. Remaining teacher screens and I-2 activation are not included.

Immediate next step: pass required CI on the exact repair head, obtain its specific build-registration and merge approvals with release coordination, then verify the merged source and public bytes before completing this release. The local repair and registration statement are prepared; no repair merge or new registration is claimed. The remaining review/assignment workspace follows this repair and release closure; it retains the same data and authorization boundaries.
