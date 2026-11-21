# Teacher navigation and Home — 21 November 2026

Status: local implementation candidate; code and native browser checks reconciled, full local-provider browser integration still pending because of test-machine disk capacity. Not pushed, merged, deployed or activated. Production QA not run (paused by owner). Final browser build: `7c1f04640522856036d0cfdde31cec1379850584b8c897fb352dbaf868f8729e`.

## Approval and scope

John approved V14's broader layout choices on 21 November and then instructed: “Start the implementation”. The approved standalone design has SHA-256 `5fc061993d216f13bf39353057dc9d9e1fda77f1ae2833a2fa9c6125d007d8ab`. This candidate starts from main `a3eb5047057e60f46b9f11bf2776ac76c1a092e8`, containing the PR522 school roster, student panel and Skills release.

This first slice implements the teacher navigation and Home. It provides a small route bridge into the existing course-writing queue so Home's actions remain functional. The full Review, unified Assign, My tasks, sent-work, library and remaining class-control redesigns are later slices. Existing destinations remain usable in the meantime. No unreleased assessment, account-work or old design-branch history was merged into this candidate.

The approved design is the layout reference. Existing server responses remain the authority for capability, scope and numbers. This change adds no API, schema, authorization, scoring or release rules. Shared layout code retains the student, school-administrator, master-administrator and content-role behavior; the new arrangement is teacher-specific.

## Before and after

The previous teacher Home repeated navigation, summary and queue content. It displayed the complete course-writing queue alongside the class cards. The new Home presents a bounded course-writing summary, a Continue action, an all-queue link and up to six recent/active class cards, with a link to the full class directory. Counts describe course writing in active school contexts; they do not imply custom-task or cross-curriculum completeness. Personal teachers receive an explicit unavailable aggregate, not a fabricated zero. An institution with no pending work still receives a genuine zero.

Desktop navigation uses one sidebar. The compact layout uses Home, Classes, Review and More; More contains the existing secondary destinations and sign-out. The pilot notice is retained in the navigation utility area. There is one set of controls, rather than duplicate focusable desktop and phone menus. Navigation remains behind the existing teacher-role check and is removed on account change or sign-out.

`teacher.html?view=review&queue=course` opens the existing course-writing queue. Optional `todayWork` and `queueAssignment` select the exact work or permitted class scope. Existing `view=home` links containing those selectors continue to open the legacy queue/editor. Ordinary scoped Review and `taskKind=custom` remain distinct. Continue, exact-work review, Next, paging, refresh and unsaved-work protection retain their behavior. A normal Home load reuses the combined directory/workspace response rather than adding class-analytics requests.

A failed dashboard read after confirming an active teacher now keeps the permitted navigation, sign-out and a Retry action. It does not falsely instruct that teacher to sign in again. A missing session still shows sign-in; an unverified session/role lookup stays outside the authenticated workspace. Late responses cannot restore a signed-out user's view.

## Verification

The [sanitized local evidence receipt](evidence/teacher-navigation-home-local-20261121.json) records the exact source/build hashes, results and limitations. Evidence is separated into:

1. Native Chromium checks of actual page modules, with fictional records through the real teacher handlers and local PGlite SQL. Browser authentication/transport is intercepted in this layer. This is not a hosted Supabase check.
2. Regression checks of shared navigation and the existing role pages, including keyboard navigation, enlarged text, stale responses and error recovery.
3. A disposable local Supabase stack journey with real Auth, database, PostgREST and Edge runtime, fictional accounts from two schools, and no hosted target. Its result is recorded separately; startup alone is not a pass.

The baseline was captured before implementation at phone and desktop widths with normal and doubled root text. Final captures use the same actual teacher page and synthetic data. Doubled text means a 200% root font size, not browser zoom. Safari, real devices, screen readers and a new owner hands-on usability session are not claimed.

Regression controls demonstrate that the compact Home expectation and authenticated read-error recovery fail against the previous source. Existing runtime/tenant guards are retained. The deployment-retention fixture now declares an empty data favicon: system Chromium otherwise requested an absent `/favicon.ico` and falsely failed its all-requests-success assertion. The asset-retention and unfinished-input assertions were not weakened.

Final review caught and repaired a long Armenian word splitting at doubled text, keyboard focus hidden under the compact menu, and a dark-on-dark More hover state. The fixed More state measures 6.60:1 contrast. A separate in-place dashboard refresh regression caught the view selector accidentally including the document body; view hiding now targets dashboard sections only. All these focused regressions pass after repair.

The full code run completed 1,914 tests: 1,913 passed, while its generated-archive test caught the source changing during the final fixes. After rebuilding the final artifacts, all 71 relevant build/observer/role checks pass, including that archive test. The final compiled-page suite passes all 35 cases. These are recorded as a full run plus targeted final-source rechecks, not a second clean full run. Bundle/source parity, retained archive checks and production QA trigger checks also pass.

The full native Chromium run completed 742 tests: 740 passed and the two test portability issues described here failed. Both corrected cases pass on focused reruns; the complete final built-page suite also passes. All teacher Home/navigation, scoped review, released school views, personal-account states, stale-response, request-isolation and unsaved-work cases in the full run passed. The final navigation suite separately passes four tests, including eight width/text combinations and computed contrast; three actual-page error-recovery cases pass. No skips or cancellations were used to reconcile the full run.

The system-Chromium browser run additionally exposed an unrelated portability assumption in the student typography audit: native radio circles reported a 50% radius. The unchanged test passes in the configured Playwright Chromium. Its portability repair excludes only native-appearance radio controls from the authored surface-radius palette and separately verifies their visible size, keyboard selection and mutually exclusive behavior. The original authored radius/font-weight assertions remain unchanged; no learner product code changed.

### Full local-provider boundary

Five bounded setup attempts were retained as diagnostic evidence. The final corrected attempt applied the complete local baseline/forward migrations, created six fictional accounts in two schools through real local Auth, and reached healthy Auth, Storage and PostgREST. Docker then returned a disk-full error while creating the Edge Runtime container. The browser journey never started. All owned containers and networks were removed; no production or hosted-test project was contacted. Target-isolation guards pass 5/5.

The failed setups included slow Docker `vfs` copies, one evidence-adapter dispatch error that was corrected, and insufficient disk space. An evidence-only adapter allowed named owner-labelled provider startup up to 300 seconds; Edge Runtime's existing bound and all journey assertions remained unchanged. Recovering space from old saved local checkouts allowed provider startup but did not leave enough room for the runtime. Branches, commits and existing scratch files were preserved; this was not repository-history deletion.

This is an environment limitation, not a passing integration result or an observed application failure. The actual-handler/PGlite/browser tests provide substantial local integration evidence, but they do not replace the outstanding real Auth → Edge → page journey. Run `scripts/run-local-staging.py --journey dashboards` in an environment with sufficient free disk, using its owned local fixture and current assertions, before claiming that boundary verified. The default fixture covers school teachers and an empty course-writing queue; positive review and personal-teacher cases remain the separately recorded PGlite/browser evidence.

## Production QA currency

Production acceptance scripts use stable teacher navigation hooks and open More when necessary. Existing exact-main, designated-fixture, identity, target and cleanup guards remain. The browser QA dependency map is checked locally; no production workflow is dispatched.

Affected production QA: `chapter-ii-pilot-read-acceptance`, `chapter-iii-pilot-read-acceptance`, `chapter-iv-pilot-read-acceptance`, `chapter-v-pilot-read-acceptance`, `chapter-vi-pilot-read-acceptance`, `english-unit1-pilot-read-acceptance`, `english-unit2-pilot-read-acceptance`, `english-unit3-pilot-read-acceptance`, `mobile-browser-qa`, `resource-assignments-acceptance`, `sprint-14-actions-qa`, `sprint-14d-analytics-qa`, `teacher-feedback-acceptance`, `teacher-loading-rollout-acceptance`, and `teacher-performance`.

The 12 canonical checker suites consume either teacher code or shared role CSS; common generated-build paths also match. Chapter II additionally matches the build archive. Performance and loading rollout consume changed runners; the loading rollout retains its existing narrow trigger policy, so it belongs to the affected consumer list even though this diff does not trigger it automatically. There are 14 actual main-push matches and 15 affected consumers in total. The touched usability reads and Teacher Today acceptance follow the new route. Future release verification should select only the affected suites John authorizes; a local pass does not waive the production pause.

## Remaining gates

The broader layout approval is recorded and does not need to be requested again. Owner usability acceptance: not given for this implemented slice; the earlier design approval remains valid.

Finish the full local-provider journey before treating backend integration as complete. A pull request, required CI on its exact commit, merge coordination and explicit merge/release authorization remain separate. No live build or deployment is claimed by this local candidate. After a release, verify the served build and update the release record and Notion from the merged source. The next implementation slice is the remaining review/assignment workspace using the same existing data boundaries.
