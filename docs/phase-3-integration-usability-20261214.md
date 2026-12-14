# HaiEdu · Phase 3 integration and usability

14 December 2026 · [Roadmap](sprint-roadmap.md#what-remains) · [Tested changes](https://github.com/johnvanesyan-arch/HaiEdu/commit/7c3ce89fa9a1b11c6264e25da844fef1f2b6d2e9) · [Local evidence](evidence/phase-3/checks.json)

**Local outcome.** All five account roles were exercised on browser build `8c0fb906b747c61c0e4b82c84ada27c7b83d16db9b339b12ff11bf40b44c6e2a`. The fixes protect unsent worksheet answers and keep important content and controls visible at large text sizes. The [four-subject pilot](phase-3-grade-7-20261214.md) and [hosted sign-in incident](auth-timeouts-20261213.md) remain open.

The exercises used fictional people and disposable schools. Related actors shared a database within each connected journey. The suites reset their fixtures between journeys. Browser checks and screenshot inspection establish technical usability. No real students or staff took part.

## Journeys on the same build

| Role | What happened | Evidence |
| --- | --- | --- |
| Student | Opened a selected unit after a delayed response, completed a diagnostic, returned to the right assignment and submitted a worksheet. When a successful submission reply was lost, retry sent the same request. Reload showed one score, and the database held one result. | [Course navigation](../tests/browser/phase3-course-return.browser.test.mjs) · [Assignment return](../tests/browser/student-year-navigation.browser.test.mjs) |
| Teacher | Created, approved and assigned work, reviewed the pupil's score and issued a reassessment. A second browser context saw the same 1/2 result after the lost reply. Only the teacher saw the classroom reference. Written work moved from private draft through return for revision, resubmission, grading and feedback. | [Year and assessment journeys](../tests/browser/year-roles.browser.test.mjs) · [Writing and feedback](../tests/browser/written-work.browser.test.mjs) |
| School administrator | Tested rollover and teacher handover. Opened a case, escalated, reopened and confirmed the corrected resolution. The stale school tab could not close a reopened case. A second school saw no case. | [Administration results](phase-3-administration-20261214.md) |
| Platform administrator | Saw the case only after escalation. A lost response and retry produced one decision. A separate outage went through regional and national reporting. Tested delegation and one-time publication. | [Connected case](../tests/browser/phase3-administration.browser.test.mjs) · [Delegation](../tests/browser/beta-onboarding.browser.test.mjs) |
| Content administrator | Found the last item in a 1,105-row bank, reopened a revision and performed technical QA and approval. SQL preserved one approval through reload. Neither the learner release nor pilot flag changed. A delayed success after sign-out stayed hidden. | [Content results](phase-3-content-20261214.md) |

## Usability repairs

| Before | After and verification |
| --- | --- |
| Returning from a partially completed assessment discarded the answers immediately. | The existing Armenian confirmation now protects both worksheet and school-year return controls. A student can stay with answers intact or deliberately discard. Blank and submitted forms leave directly. Keyboard, numeric, radio and pending-request behavior are covered. |
| An explicit Home link to `#mySubjects` could leave keyboard focus at the top. With large text on the phone, the intended heading appeared more than 4,300 px down the page. | The heading receives focus once on arrival. Tab enters the course list. Prior interaction, an account change or later refresh cannot take focus back. The ordinary course return still preserves the selected unit. |
| The course icon left too little room for the Armenian title. The sidebar footer could leave only a sliver of the focused destination visible. | Phone course cards put text beneath the artwork when needed. Desktop sidebar navigation scrolls as a whole. Forward and reverse Tab reveal all eight controls. |
| The listening progress bar made a 320 px page 362 px wide at double text size. | The meter now fits within its column. All 16 subject layout cases fit, including playback pause, recovery and an unscored exit. |
| Important case and oversight choices were clipped. Completing a support action or closing the panel could leave focus off-screen. | The selected Armenian option wraps while the native control retains its keyboard operation and accessible name. Completing an action reveals the heading. Closing returns focus to the launcher. |

The worksheet guard retains answers only in the current form. A browser may suppress an unload prompt, and a closed tab or a forced change of account or access can still clear unsent answers. In activities with draft saving, wait for the saved status before relying on a reload. No student answers were added to device storage.

### Visual evidence

These captures show the source pages at 200% text with fictional data. The compiled suite independently verifies the same layout and keyboard behavior.

| Screen | Before | After |
| --- | --- | --- |
| Course card at 320 px | <img src="evidence/phase-3/before-320-32.png" width="200" alt="Course title squeezed into a narrow column"> | <img src="evidence/phase-3/after-320-32.png" width="200" alt="Course title uses the full card width below the artwork"> |
| Navigation at 1280 px | [Links squeezed between the brand and account actions](evidence/phase-3/before-1280-32.png) | [Visible scrollable navigation](evidence/phase-3/after-1280-32.png) |

Some long Armenian headings, the audio action and editor labels require extra lines at 320 px with double text. The controls remain operable. Include these specific cases in hands-on usability sessions.

## Verification

These are separate runs. Coverage overlaps, so the counts should be read individually. All completed test groups below had zero failures, skips and cancellations.

| Local run | Result | What the result establishes |
| --- | --- | --- |
| [Compiled role journeys](evidence/phase-3/checks.json) | 92 of 92 | All eight browser suites in the updated final stage passed against the same compiled assets. Most use synthetic identities and controlled service replies. Specific connected cases use application handlers with disposable SQL. |
| Related browser regressions | 191 of 191 | Assignment paging, assessment building, navigation, keyboard focus, learner work, writing, feedback and sign-out on source pages. |
| Staff layout and teacher review | 30 of 30 | Desktop and narrow staff layouts, keyboard access, local preview routing, review filters, unsaved comments and feedback. |
| Role handlers and feature switches | 52 of 52 | Updated first stage, including recovery, worker behavior, four historical subject checks and checks of the release runner. |
| Targeted Node tests | 101 of 101 | Web and subject contracts, packaging and regression checks. The project TypeScript check, teacher bundle, shared core, locale and asset checks also passed. |
| [Compiled routes](evidence/phase-3/routes.json) | 30 pages, 136 links | No missing page or asset, uncaught page error, duplicate ID or orphaned label. Six static fragment references resolve through dynamic rendering. Five belong to the teacher preview router. The sixth is the delayed student course list tested above. |
| Web archive | 165 current assets | Verified 1,898 immutable files across 95 retained builds. |

**Release rehearsal.** A clean checkout of the [Phase 2 checkpoint](https://github.com/johnvanesyan-arch/HaiEdu/commit/196fba251992edccad1065fe185fb609b5e665f0) passed all 13 stages together, including 48 initial checks and 54 compiled journeys. The [rehearsal](phase-2-local-release-20261214.md) built 73 handlers twice and checked 37 ordered SQL files. After restore, 218 table digests, 213 application table layouts and 625 routine definitions matched. Six isolated PostgREST suites issued 957 requests. Phase 3 kept the same backend and SQL. On the new commit we ran the expanded first stage, web build and expanded last stage separately. The full 13-stage result belongs to the earlier commit.

### Two schools using local services

The [separate rehearsal](../scripts/run-four-subject-staging.py) used the Phase 3 source commit and a temporary loopback build `afe9085d6e70c68d41a6676848d4d83150c57b96d578af300e416133b7b26a83`. It ran Chromium with local Auth, PostgreSQL, PostgREST, file storage, mail capture and the Edge runtime. This fixture uses its own database baseline and 46 local function bundles. It exercises the four-subject integration independently of the newer ordered upgrade.

Storage startup timed out on the first attempt with the previous checkpoint. Edge runtime startup timed out on the first Phase 3 attempt. Once the pinned images were available locally, the unchanged Phase 3 commit passed all 39 browser check groups and the independent SQL checks.

- Twelve fictional accounts covered two schools, each using Physics, English, Algebra and Armenian. Learners switched subjects, reloaded, signed out and returned. The original questions, options and progress stayed with the selected subject.
- The database contained 24 completed learning sessions and two preserved in-progress sessions, with 50 distinct answers. The exercise checked recommendations across all eight school and subject combinations.
- Teachers assigned eight tasks. The database held eight submissions and eight published reviews. The right learners saw their feedback, and both administrator summaries matched the learning records.
- The test verified that no local Auth session remained open and removed its temporary containers and network. No hosted project was involved.

### Repeat the checks

Use locked dependencies, local Playwright Chromium and the disposable services listed in the [release instructions](phase-2-local-release-20261214.md#reproduce-locally). The commands below use Bash. The plan lists all stages. Running the compiled browser tests alone does not execute the database installation.

```sh
node scripts/check-local-release.mjs --plan
npm run build:web
YEAR_COMPILED=1 node --test --test-concurrency=1 tests/browser/{student-year-navigation,year-roles,beta-onboarding,written-work,phase3-course-return,phase3-subjects,phase3-content,phase3-administration}.browser.test.mjs
node --test --test-concurrency=1 tests/browser/{assignment-paging,intervention-preview,intervention-builder,student-role-recovery,keyboard-focus,role-layout,student-course-page,student-work,teacher-feedback,writing-assignments,account-signout}.browser.test.mjs
node --test --test-concurrency=1 tests/browser/{forest-staff,teacher-review}.browser.test.mjs
node scripts/check-browser-qa-triggers.mjs
```

For the full local sequence run `node scripts/check-local-release.mjs --run`. Run the [four-subject fixture](../scripts/run-four-subject-staging.py) separately in a clean checkout with its local dependencies and pinned images. Keep the evidence directory outside the repository. Keep raw diagnostics private.

## Next hands-on session

Use fictional accounts. Let each participant work without coaching first. Record the role, build, device, text size, whether they completed the task unaided, the first place they hesitated, and what they expected to happen. Do not collect account details or student work. Repeat any difficult step using a phone or enlarged text.

| Participant and prompt | What to observe |
| --- | --- |
| Student — Start a worksheet, go back, keep your work and finish. Switch subjects, find your original course and resume listening. | Can they distinguish unsaved answers from a saved draft, understand the play limit and locate the result without help? |
| Teacher — Find the right pupil when two names match. Return writing for revision, grade the revision and assign a follow-up. | Can they identify the correct class and subject and explain the result the pupil will see? |
| School administrator — Report a problem, escalate it and respond after the proposed solution changes. | Can they recognise which decision is current and find the case again after closing the panel? |
| Platform administrator — Respond to the escalation and explain what a regional summary means. | Can they distinguish a school response from an aggregate incident and read long choices at 200% text? |
| Content administrator — Find a late item in a large bank, revise it and check its status. | Can they distinguish a saved draft, technical approval and learner publication without publishing anything? |

Follow the [Grade 7 qualification matrix](phase-3-grade-7-20261214.md) for actual lessons, starting with the outstanding Algebra and Armenian Review and Mastery checks. The [existing 135 native Deno diagnostics](phase-2-platform-repairs-20261214.md) in `get-teacher-dashboard` remain open. This phase did not change or recheck that native service. The hosted sign-in issue, real provider operations, capacity checks and deployment remain separate work.

## Release boundary

These are shared interface changes. They add no subject-specific policy, migration or API change. The [dependency check](../scripts/check-browser-qa-triggers.mjs) confirmed coverage for the affected mobile browser, teacher feedback, resource assignments, English Units 1–3, Physics Chapters III–VI, Sprint 14 actions and Sprint 14D analytics workflows. The teacher feedback workflow now includes the role router dependency. All 12 checked workflows retain their main-branch restriction and 20 designated workflows retain their shared queue. No hosted setting, production data or rollout flag changed.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
