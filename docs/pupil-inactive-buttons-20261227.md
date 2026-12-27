# Pupil pages: a switched-off button now looks switched off

27 December 2026. John approved it as drawn with "Build button fix". [Live since 27 December 2026](#release).

## Why

On pupil pages, buttons that could not be pressed looked the same as working ones. Two places where a pupil can meet this for a long time:

- a listening question: "send answer" is off until the recording has been played;
- the older practice, diagnostic and final check pages: "check answer" is off until an answer is given.

The pupil theme already had a grey style for this. The normal button colours load after it and are equally specific, so they covered it. The fault was found while fixing the [sign-in page](sign-in-early-press-20261227.md).

## What changes

- The grey style now comes after the normal button colours, in one place (`web/student-forest.css`). It applies to main and secondary buttons on every pupil page.
- The separate correction on the sign-in page is removed; the shared one covers it.
- A button also turns grey for a moment while the page handles a press.

No wording, behaviour, database, Edge Function or settings change. The rule has no subject or grade in it. Staff pages are not affected: the rule applies only where the page is marked as a pupil page.

Exception: "sign out" in the pupil menu keeps its own menu look while signing out, which lasts a moment.

## Found, not in this change

On the staff question page, "save new version", "run QA" and "approve" can also look active while they are off. They have their own grey style (`web/content-workspace.css`), which the shared staff theme covers in the same way. Other staff buttons fade when off. Later the same day this was [fixed separately](staff-question-buttons-20261227.md).

## Verification

- New test in `tests/browser/student-utilities.browser.test.mjs`: on every pupil page, with that page's own stylesheets, each kind of button must look grey when off and different when on. It fails on the previous source and passes now.
- All unit tests (2,359) and browser tests (1,408) pass, with the generated files rebuilt.
- While the browser tests ran, every switched-off button on a page marked as a pupil page was recorded, before and after. Afterwards each one was seen in grey, except "sign out". Buttons that were off only for an instant were recorded with the colour fade turned off; that extra run was stopped by its time limit after every remaining button had been seen.
- Before the page's stylesheets have loaded, the sign-in button briefly shows the browser's own disabled look, as it did before.
- The practice and listening questions were looked at by eye at 390 pixels, before and after, with sample questions.
- **Affected production QA:** `chapter-iii-pilot-read-acceptance`, `chapter-iv-pilot-read-acceptance`, `chapter-v-pilot-read-acceptance`, `chapter-vi-pilot-read-acceptance`, `english-unit1-pilot-read-acceptance`, `english-unit2-pilot-read-acceptance`, `english-unit3-pilot-read-acceptance`, `mobile-browser-qa`, `resource-assignments-acceptance`, `sprint-14-actions-qa`, `sprint-14d-analytics-qa`, `teacher-feedback-acceptance`. No script change: none of them checks button colours. Production QA not run (paused by owner).
- On production, after the release and without signing in: test buttons added to the live practice and course pages turn grey when switched off.
- Not done: a check while signed in on production.

## Two unreliable tests, corrected here

The first check run on the pull request failed in two older tests that this change does not touch. Both depended on timing; the pages were right.

- The activity counter's refresh test moved the clock forward before the previous read had finished, so no further refresh was planned. It now waits for each read to finish. Holding back one reply reproduces the exact failure.
- The teacher's sent-work test chose a class that the page had already opened by itself, which loads the lists twice. A person cannot do that: choosing the option already selected does nothing. The test now expects the class to open by itself. Pausing before the choice reproduces the exact failure.

With those delays both corrected tests pass; both also passed 12 repeated runs. Nothing they check was removed, except that the lists start empty before a class is chosen, which was never certain because the class opens by itself.

## Release

- John approved the merge with "Confirm and merge".
- [PR 632](https://github.com/johnvanesyan-arch/HaiEdu/pull/632) merged as `032d6069` at 19:44 UTC on 27 December 2026. All checks had passed on `76ca5d84`. The automatic review had no findings on the button change (`7e402010`); it did not review the later test corrections.
- CI on the merged commit passed the first time. `haiedu.am` and `www.haiedu.am` both served it at 20:10 UTC.
- No database, Edge Function or settings change. No Supabase logs were read.
- To undo: revert the merge. No record depends on it.

Owner usability acceptance: not given.
