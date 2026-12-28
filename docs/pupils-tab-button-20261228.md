# Teacher class page: the pupils tab promises sending only when there is something to send

28 December 2026. [Live since 28 December 2026](#release). John approved the wording: "yes, build the pupils tab button fix with the wording «Դիտել հմտությունները»".

## Why

The line above the pupil list always offered "view and send practice" («Դիտել և ուղարկել վարժանք»). When none of the skills it leads to has a question, the teacher found only "no questions" notes. This was the known limit of [the previous change](practice-without-questions-20261227.md#known-limit).

## What changes

| Case | Button on the pupils tab |
|---|---|
| At least one of the weak skills listed on the skills tab (up to three) has a question | «Դիտել և ուղարկել վարժանք», as before |
| None of them has | «Դիտել հմտությունները» ("view the skills"); it opens the same list |
| The answer is slow, fails or does not name skills | The wording stays as before |

The page asks the same question as the skills tab (`practice_list`) when a class opens, but only if the line is shown. That is one more small read each time a class with weak skills is opened. The skills tab uses the answer at once and still reads the list again when opened.

Shared core: nothing depends on a subject or grade. School classes only; an archived class shows no line and makes no read. No database, Edge Function or settings change.

## Known limit

The button starts with the old wording and changes when the answer arrives, so a teacher may briefly see the change.

## Production QA scripts

The class page now makes this read as soon as it opens. Suites that block unknown requests would have stopped it and failed. Four now allow exactly this read (`sentPracticeListReadAllowed` in `scripts/teacher-sent-qa-read.mjs`): resource assignments, teacher feedback, and the English Unit 1 and Unit 2 learner runs. Sending, cancelling and opening practice stay blocked. The teacher performance, mobile and written work suites already allowed it for their own classes. The Sprint 14 actions suite opens only new classes without pupils, which show no line.

**Affected production QA:** resource assignments, teacher feedback, English Unit 1 learner, English Unit 2 learner (scripts updated); teacher performance, mobile and written work (one more allowed read, no script change). Production QA not run (paused by owner).

## Verification

- `tests/browser/sent-practice.browser.test.mjs`: both wordings, at 1280 and 390 pixels and 100% and 200% text; one read for the open unit; an unknown and a failed answer; a sendable skill that the skills tab does not list; no read without weak skills or in an archived class. The new test fails on the released page.
- `tests/teacher-sent-qa-read.test.mjs`: the scripts allow this read and nothing else of that service.
- All 2,360 unit tests and all 1,037 tests of the 62 browser files that mention teachers pass. The remaining browser tests were not run as a check here; CI ran them all and passed.
- The teacher bundle, web assets and production QA trigger checks pass.
- Built screens looked at by eye with made-up data.
- Not done: a signed-in check on production.

## Release

- John approved the merge with "Watch and merge it".
- [PR 638](https://github.com/johnvanesyan-arch/HaiEdu/pull/638) merged as `306e0f19` at 08:25 UTC on 28 December 2026. All checks had passed on `668e4b95`, and the automatic review of that commit had no findings.
- CI on the merged commit passed the first time. `haiedu.am` and `www.haiedu.am` both served it at 08:49 UTC, and the teacher page's live script contains the new wording.
- No database, Edge Function or settings change. No Supabase logs were read.
- The four updated production QA scripts have not been run.
- To undo: revert the merge. No record depends on it.

Owner usability acceptance: not given.
