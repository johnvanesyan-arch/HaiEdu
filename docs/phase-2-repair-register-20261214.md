# HaiEdu repair register after the local audit

14 December 2026 · [Phase 1 evidence](phase-1-platform-audit-20261214.md) · Baseline [a96fa02](https://github.com/johnvanesyan-arch/HaiEdu/commit/a96fa0208e10483a01c265ebb7d50e222d22beb4)

**Phase 2 status.** All 17 workflow findings were repaired and tested locally. See the [repair results](phase-2-platform-repairs-20261214.md) and [release rehearsal](phase-2-local-release-20261214.md) for evidence and remaining requirements. The [frozen register](https://github.com/johnvanesyan-arch/HaiEdu/blob/e2eccc5a77a6e1100857eb82f4e610c9adfff24c/docs/phase-2-repair-register-20261214.md) preserves the file and line references as they were during the audit.

**At the audit checkpoint.** Priority reflects the consequence if a user encounters the issue. The local fixtures cannot tell us how often this happens in a school. Four high priorities affect finding, assigning or managing work. Eleven medium priorities affect guidance, decisions or unsaved changes. Two low priorities affect error wording and date display. The four release requirements below are tracked separately.

For each repair, first convert its reproduction into a regression that fails against the baseline. Recheck other users of the same component. Test the compiled pages as well as the underlying service when both change. Use fictional records. Keep the existing subject, school and account boundaries intact.

## 1. Keep assigned work usable

### W1 · High · A large history shuts down the teacher's assignment board

**Reproduce.** In a single teacher scope the [volume probe](../tests/platform-assignment-volume.mjs) returned 200 at 9,999 and 10,000 eligible completed sessions. After another submitted practice, the board request returned 413 `analytics_limit`. The underlying board still had two plans, ten learners and eight bank items. The UI needs that request to show results, create manual work or cancel a plan.

**Cause.** The [teacher command](../supabase/functions/academic-year-workspace/interventions.mjs#L111-L144) fetches optional recommendations as part of the required board call. Its manual fallback handles absent evidence but propagates [report overflow](../supabase/releases/sprint-24/00-evidence.sql#L165-L202). In a second class fixture the board also worked at 50,000 answers and returned 413 at 50,001. The [analytics test](../tests/analytics24-scope.test.mjs#L212) independently checks both SQL limits.

**Pass when** recommendations can be marked unavailable while verified teachers retain the roster, plans, results, cancellation and manual assignment. Recheck current teaching authority after the failed report lookup. Cover both sides of both thresholds, a class switch and loss of authority. Never offer recommendations from partial evidence.

### W2 · High · The 501st assigned plan hides the student's whole inbox

**Reproduce.** The [same probe](evidence/phase-1-assignment-volume-20261214.json) lists 499 and 500 school-year plans, including one completed plan. Assign one more. The inbox returns 413 and the UI refers to an unavailable report. Opening the newly assigned work directly returns 200. The [documented cap](sprint-24-5-teacher-interventions-20261214.md#L47) applies before eligibility filtering across the year's assignments. See the [inbox query](../supabase/releases/sprint-24-5/02-work.sql#L148-L185) and [error mapping](../web/year-workspace.mjs#L42).

**Pass when** bounded pages list every eligible plan exactly once, with outstanding work easy to find. Test multiple teachers and completed, closed and no-longer-eligible work at 499, 500 and 501. Keep per-request limits and explain any assignment error in terms students can act on.

### W3 · High · Teachers cannot verify a selection between two namesakes

**Reproduce.** Give two pupils the same full display name in one class. The [assignment builder](../web/interventions.mjs#L248-L254) exposes identical checkbox labels. Select the second pupil alone. The saved ID is correct, but the preview shows only the shared name. The teacher cannot verify the recipient. The test observed no misdelivery.

**Pass when** a school-recognizable, non-sensitive distinction follows each pupil through selection, accessible labels, preview, results and reassignment, even after reordering. Avoid contact details or raw database IDs. Check the [roster response](../supabase/functions/academic-year-workspace/interventions.mjs#L132), [class list](../web/teacher-class-workspace.mjs#L64), [custom tasks](../web/teacher-task-send.mjs#L19), [reviews](../web/teacher-task-review.mjs#L30) and [analytics](../web/advanced-analytics.mjs#L87). Those additional surfaces were identified in source.

### W4 · High · A prerequisite gives no way to find the right diagnostic

**Reproduce.** Assign a generic assessment title before the first diagnostic. The student sees “Նախ կատարեք այս բաժնի նախնական ստուգումը։” with Refresh as the only inbox action. Neither the subject nor the unit is identified. The [server summary](../supabase/functions/academic-year-workspace/interventions.mjs#L88-L95) and [student panel](../web/interventions.mjs#L357-L365) carry the requirement without the learning context. The [existing test](../tests/browser/year-roles.browser.test.mjs#L885-L909) stops at the blocked state.

**Pass when** students see the exact course and unit, can open the corresponding diagnostic when available and can return to the assignment after completing it. Test two units sharing an assignment title and an unavailable unit. Preserve the prerequisite.

## 2. Reconcile student and teacher workflows

| ID and priority | Observed locally | Repair and acceptance |
| --- | --- | --- |
| W5 · Medium | Open My Work with an empty intervention inbox alongside ordinary assignments. The page says the teacher has assigned nothing, above four to do, two submitted and two with feedback. Three refresh controls have different scopes. [Inbox](../web/interventions.mjs#L357-L365) · [My Work](../web/multi-subject-home.js#L225-L239) | Give the empty message and refresh controls a clear scope or compute a combined state. Cover either source alone, both, neither, and one unavailable source. |
| W6 · Medium | A promoted learner has an approved subject but no teacher-created classroom yet. Home explains the wait. Courses and My Work prompt for a code or invitation. [Home](../web/multi-subject-home.js#L248-L263) · [Rollover rule](academic-year-rollover-localization-policy.md#L43) | Use the placement state on all three views. Verify automatic enrollment after classroom creation, preserve history and retain manual joining where it applies. |
| W7 · Medium | In the [reassessment builder](../web/interventions.mjs#L203-L233), edit the title, choose a question, select Return and reopen. Both edits disappear without warning. | Offer to stay or discard on Return and [year navigation](../web/year-workspace.mjs#L270-L287). Staying must preserve items, dates, recipients and reason. Saved and clean forms should exit normally. |
| W8 · Medium | Assign a linked reassessment. The [review queue](../web/interventions.mjs#L49-L69) shows zero outstanding decisions, yet the [original result](../web/interventions.mjs#L334-L351) still preselects the same learner. Two explicit approvals can create two matching outstanding items. An expired, unassigned approval also hid a reminder after a simulated date change. | Default both entry points to learners still needing follow-up. Identify existing work and allow an intentional repeat. Test partial coverage, expiry, cancellation and return to the queue. No automatic duplicate submission was observed. |

The student worksheet warns explicitly that unsent answers are not stored. Returning before submission clears them. That separate design choice is a usability review item. We saw no loss of submitted answers in this exercise.

## 3. Make navigation and feedback reliable

| ID and priority | Observed locally | Repair and acceptance |
| --- | --- | --- |
| N1 · Medium | Fail the first profile read in the student Home fixture, restore it and refresh after 1.8 seconds. The greeting and three courses return, alongside the old access warning and Sign out. [Role router](../web/role-router.js#L18-L46) · [Alert](../web/index.html#L91-L95) | Clear the warning after a valid route resolves. Cover repeated failure, recovery without reload and sign-out. This is a stale alert after a successful local refresh. The hosted login incident is independently open. |
| N2 · Medium | From Join with a fictional eight-character class code go to Sign in, then Forgot password and Back. The class code and join destination disappear. Sign in to Create account has the same problem. Direct Join to Register and Back preserves both. [Join](../web/join.js#L17-L21) · [Panel transitions](../web/account-access.js#L161-L213) · [Destination](../web/account-roles.js#L14-L19) | Preserve the validated join intent through both round trips, return a student to Join with the correct code and verify ordinary staff routing is unchanged. |
| N3 · Medium | Use Enter on Forgot password or registration, then return to Sign in. Focus lands on the document body. Tab goes to Home instead of the login controls. [Panel switch](../web/account-access.js#L58-L69) | Move focus to the new heading or input on a user-initiated transition. Restore an appropriate login control on Back. Check Enter, Tab and Shift+Tab in both directions. |
| N4 · Low | Without Armenian locale data in Chromium, school and platform support show “Բացվել է 9/1/26, 5:30 PM” for 1 September 2026 at 13:30 UTC in Yerevan. The teacher helper produces “01.09.2026 17:30”. [Support](../web/institutional-beta.mjs#L75) · [Date helper](../web/teacher-dates.mjs) | Share the numeric fallback while retaining each view's intended time zone. Test with and without Armenian locale support and check invitation, writing and content-history dates. |

## 4. Correct administrative decisions and messages

| ID and priority | Observed locally | Repair and acceptance |
| --- | --- | --- |
| A1 · Medium | With an active year, a failed teacher list shows a dash and a suspended-only roster shows zero. Both cases say basic settings are ready. The [overview](../web/school-admin.js#L85-L102) uses different conditions for its count and hint. This did not enable school launch. | Wait for both current-school reads and apply the same membership and account checks. Test loading, failed year, failed roster, zero, suspended only, one eligible teacher and recovery after refresh. |
| A2 · Medium | In the [legacy year form](../web/school-admin.js#L800-L822), submit for A, switch to B with no year, then release A's successful response. B shows both “year opened” and “no year”. Only A received the write. | Bind feedback and refresh to the submitting school and view generation. Test A to B and A to B to A, success and failure. Reopen A to verify its result. Check similar archive and restore actions. |
| A3 · Medium | Revoke a North school's regional grant in the national demo. The [picker](../web/national.mjs#L308-L326) offers South. The [service](../supabase/releases/sprint-26/00-hierarchy.sql#L188-L237) correctly refuses South. The panel closes and suggests the administrator's authority expired. | Offer only eligible grants for that membership. For this school, show North and national. Distinguish conflicting selection from expired authority. Test both regions, unlinked schools, revocation and expiry. |
| A4 · Medium | Link a ninth school without placements to the eight-school demo. The [one-time confirmation](../web/national-copy.hy.mjs#L47) promises all linked schools. Publication counts eight, correctly following [eligibility rules](../supabase/releases/sprint-26/01-analytics.sql#L61-L78). | State which schools count before freezing a year. Test nine linked, eight eligible and mixed years. Preserve the snapshot, rounding and small-group rules. |
| A5 · Low | Give the [year form](../web/school-admin.js#L814-L817) an SDK 409 response with `school_year_overlap` in the error context and null data. It shows generic dates and permissions advice despite a translated overlap message. | Read the returned error code through the existing helper. Confirm the overlap message and separate responses for rate limiting and unrelated failures. |

## 5. Qualify a reproducible release

These are source and configuration findings. They describe what a future release must demonstrate. None establishes a production outage or a production configuration change.

### R1 · Before release · Exercise the complete upgrade in automation

The [existing update plan](../supabase/updates/plan.json) ends with four updates through 1 December. The local branch adds 34 SQL files to the release packages, including read-only inventory. The [staging list](../tests/fixtures/staging-services.json) covers 46 of 73 functions. It omits five of the 17 directly edited handlers, including both new endpoints. The other three are `get-admin-dashboard`, `manage-content-quality` and `manage-school-teacher`. The [CI jobs](../.github/workflows/ci.yml) exercise individual tests, but omit the standalone combined upgrade, restore, Deno and national PostgREST runners. The usual browser fixtures for the new roles default to uncompiled sources.

**Exit check.** Add a versioned candidate manifest with ordered dependencies and checksums. Mark inventory separately from writes. Preserve the historical baseline. In a clean disposable environment, verify a populated upgrade, repeat install, rollback or restore, data and schema parity, real loopback calls for both new endpoints and the compiled role journeys. Require failure when a needed step or route is absent or out of order. Keep all hosted checks paused.

### R2 · Before packaging · Make the service dependencies reproducible

The [73-entry inventory](evidence/phase-1-edge-consumers-20261214.csv) compares tracked source with `da63918`. Of the 73 entry points, 39 use the floating SDK major version, including 11 of 17 edited handlers. [Staging](../scripts/build-staging-functions.mjs#L8-L21) maps that major to 2.118.0. Its resolver does not cover the explicit [2.95.0 import](../supabase/functions/get-learning-context/index.ts#L1). Both new endpoints pin 2.118.0.

Across the source dependency graph 71 entry points consume the edited shared rate list. One additional entry point, `record-client-failure`, reaches a type-only change in the Auth helper. A source dependency does not imply that every resulting bundle is different or stale on the host.

**Exit check.** Reproduce the SDK resolution for all affected services on two clean builds, resolve the 2.95.0 discrepancy, compare output hashes and include each affected runtime in the future deployment inventory. Verify the hosted versions separately at release.

### R3 · Before switching on features · Rehearse mixed versions

When year mode is enabled, a missing [year access RPC](../supabase/functions/_shared/year-access.mjs#L17-L25) can yield 503 during initial student and institutional teacher dashboard loads. Conversely, disabling beta discovery leaves the [admission checks](../supabase/releases/sprint-19/04-late-admission.sql#L181-L196) in place for managed schools. A hidden approval workflow could leave outstanding offers without an operator.

**Exit check.** Require the database contract and handler to be available before activating the dashboard. Rehearse legacy and managed schools before and after activation, during a missing dependency and after turning off discovery. Prove the operator can reconcile pending offers without changing existing receipts. Preserve refusal when authority is uncertain.

### R4 · Deferred operating dependency · Own enrollment and recovery processing

The [worker](../supabase/releases/sprint-18-5/year-worker.mjs) needs a scheduler and an adapter. The demo uses a local timer and simulated provider. The [provider report](sprint-18-5-provider-recovery-20261214.md) explicitly defers live delivery and scheduling.

**Exit check.** In an isolated environment demonstrate start, interruption, restart, retry and queue drainage without duplicate actions. Verify actual notification delivery and ongoing monitoring only during the later hosted phase.

## Order of work

1. Repair W1–W4 first and keep the boundary probes alongside ordinary classroom cases.
2. Address W5–W8, N1–N4 and A1–A5 in their shared components. Include keyboard, translated guidance and both mobile and desktop layouts in each regression.
3. Qualify R1–R3 locally before final integration. Keep R4's hosted work and real provider verification deferred. Record each resolution against its ID, test evidence and commit.
4. Run integrated student, teacher, content and administrator journeys on the same build. Validate the existing Grade 7 subject requirements before a formal school pilot.

Affected production QA: none for the original audit. The [Phase 2 report](phase-2-platform-repairs-20261214.md) lists affected suites for the changes.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
