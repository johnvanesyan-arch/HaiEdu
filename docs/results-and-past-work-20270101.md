# Results, past work and the next unit — 1 January 2027

**Status:** live since 1 January 2027 (seen at 20:00 UTC). From [rehearsal step 7](pilot-unit-3-rehearsal-20261231.md). John approved the drawings and four small fixes on 1 January 2027.

## Why

John passed Unit 3 as the test pupil and found the «Գնահատումներ» page and «Իմ նախորդ աշխատանքները» messy. The Assessments page also still told a pupil who had passed to strengthen the skills first.

## What changes

| Before | After |
|---|---|
| After passing, no way on | Button «Բացել՝ Գլուխ IV. …», only if the pupil may already open a later unit of the course |
| «Ստուգարքն անցած է», «Ստուգարքը չի անցել» | «Ստուգումը հանձնված է», «Ստուգումը դեռ չի հանձնվել»; short labels «Հանձնված է», «Չի հանձնվել» on pupil, teacher and school pages |
| Assessments: an overview card and four cards with repeated rules | Three blocks: attempts at the final check against the needed mark, the unit's other work, and the check's rules in up to four lines with the detail folded |
| Past work: one long block per work | One row per work under its day, with the practised skill named. The first eight show; the rest and each row's parts open on request |
| A failed check showed only the score | It also says what was needed and names the weak skills |
| «Չի սահմանափակում ստուգարքի հասանելիությունը» | «Ստուգման համար պարտադիր չէ» |
| «Գլխի կրկնություն» had a button that the server would refuse before the first attempt | The button shows only when a review can start |
| After a failed check, skills in order of state | Skills the check requires come first |

Scoring, pass marks, access and questions do not change. At double text size the Progress banner also squeezed its text into one letter per line; that is fixed here.

## Database package

`supabase/releases/work-history-skills-1` adds two fields to each finished work in `service_student_learning_dashboard`: `targetSkillId` (the practised skill) and `weakSkillIds` (the saved weak skills of a final check). It reads only. `get-student-dashboard` passes the reply through, so no Edge Function is deployed. Without the package the pages work, but do not name practised or weak skills.

## Scope against the subject-neutral core

All of this is shared core. It reads each course's saved policy, results and unit order, and holds no subject, grade or unit.

## Exceptions

- The teacher analytics functions can still send a sentence with the old word «Ստուգարքի» (`supabase/functions/_shared/institutional-teacher-analytics.ts`). Changing it needs a function deploy, which John has not been asked to approve yet.
- At double text size on a computer, the skills table on Progress still breaks words inside its columns. That was so before and is not part of this change.

## Verification

- **Database, real functions on an isolated copy:** install, undo and the new fields pass in `tests/skill-readiness-integration.py`.
- **Browser, invented data:** Assessments and past work at 1280 and 390 px, and at 1280, 768 and 390 px with 200% text; no sideways scrolling and no one-letter columns.
- **Full suites:** all 1,498 browser tests pass. The full unit run passed 2,422 of 2,432 tests; the other 10 compare the pages with frozen old wording or pin the number of governed files. After recording the approved change in those four test files, all four pass. CI then passed the whole suite.
- A signed-in check on the live site was not done by the agent; John looked at the pupil pages (see the end of this record).

**Review finding, fixed before release:** the updated QA scripts expected a question count in rows that are locked or waiting, which show a reason instead. They would have reported false failures. Each row now carries `data-question-count`, and the shared check is tested against the page before the diagnostic, before the first check, after a failed check and after a pass.

**CI finding, fixed before release:** two signed-in test journeys in CI looked for past work as one list. They now use `data-testid` hooks, and both pass locally with the real database functions: 5 final checks and 5 reviews, including a pass and a final failure. The four-subject journey had the same lookup; it was updated but not run.

## Release evidence, 1 January 2027

- PR 668: all required checks passed on `ebcc355f`. John approved the database install and the merge, and confirmed that no other agent was active.
- Database package installed at 17:42 UTC as migration `20270101174219`. Read back: the dashboard function and its guard record have the expected fingerprint `824abcfe…`, and who may call it is unchanged.
- Read-only check on the live data: all 36 finished practices have their skill saved, and all 6 finished final checks have a weak-skills list.
- Merged as `0eb6ef2f` at 19:07 UTC. All required checks passed on that commit at 19:59 UTC, and `haiedu.am` and `www.haiedu.am` were both serving it at 20:00 UTC.
- No Edge Function was deployed. No Supabase logs were read.

## Affected production QA

Scripts updated in this change: Chapters II to VI read checks and English Units 1 to 3 read checks, now on `data-testid` hooks through `scripts/course-assessment-work.mjs`. Their shared assertions ran against the isolated page only for Chapter II; the other seven were updated but not run.

Affected suites: Chapters II to VI read checks, English Units 1 to 3 read checks, mobile browser, resource assignments, Sprint 14 actions, Sprint 14D analytics, teacher feedback, and the other suites that load the course or teacher pages. Production QA not run (paused by owner).

Owner usability acceptance: given for the pupil pages. Asked to open them live as the test pupil, John answered "New pages are clear" on 1 January 2027. Not given for the teacher and school pages, where only wording changed.
