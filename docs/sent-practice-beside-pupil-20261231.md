# Teacher class page: sent practice shown beside the pupil

31 December 2026 UTC. **Live since 31 December 2026; see [Release](#release).** John chose this from three options ("let's do A") and approved the mock-up ("Build as drawn").

Production QA not run (paused by owner). Owner usability acceptance: not given.

## Why

Step 4 of the [pilot rehearsal](pilot-unit-3-rehearsal-20261231.md): the pupil finished the sent practice, and the teacher's page still showed 25% and "send practice", with no sign of it. A sent practice does not change a skill result; that is the [design](results-and-sent-practice-20261226.md) and stays so. The page simply did not say what had happened.

## What changes

| Situation, for the pupil's weakest skill | Pupils tab | Button | Next step in the panel |
| --- | --- | --- | --- |
| Finished | «Ուղարկված վարժանք՝ 5-ից 3-ը ճիշտ» and the date | See the answers | See where the pupil went wrong, or that every answer was right. One sentence says the percentage does not change, and why |
| Sent, not finished | Sent, not started or not finished, and the last day | View | Wait until the pupil finishes |
| Not finished and the last day has passed | The same, with "the day has passed" | Send practice | The usual one |

- The answers open on the existing answers page, where a new practice can also be sent.
- In the panel, each skill that needs support also shows its own sent practice.
- A finished practice stops being shown once the pupil does newer course work on that skill. The page then makes the usual suggestion.
- The pupil's last work date and the seven-day filter on this page count sent practice. An unfinished review or other course step still comes first.
- A class now asks for its sent practice once when it opens, also when no pupil has a weak skill and when it is archived. Before, those two cases did not ask. Without it the last work date would be wrong there.

Not changed: scores, the final check, pupil pages, the skills tab, access, and the personal-account teacher page.

## How it works

- **Database:** package `supabase/releases/sent-practice-5`. `practice_list` also returns `pupils`: for each pupil still in the class and each skill, the newest practice that was not cancelled, its state, the number right when finished, and when the pupil last worked on one. One function changes; no records change. `restore.sql` undoes it exactly.
- **Edge Functions:** no change. `manage-teacher-task-delivery` passes the answer on.
- **Page:** `web/teacher-pupil-practice.mjs` holds the rule and the wording.
- **Order:** either can go first. Without the package the page works as it does today.

Shared core: nothing depends on a subject or grade.

## Known limits

- The pupils tab speaks about the weakest skill only. Practice on another skill is in the panel, if that skill needs support, and in the list on the skills tab.
- The "send practice" buttons on the skills tab are for the whole class and stay as they are.
- Other pages that show a last work date still count course work only.

## Verification

- `tests/results-and-practice-integration.py` on a local database: install, exact undo and reinstall; finished, started and not started; the newest practice wins; cancelled practice and pupils who left are not named; the last day; the rest of the list is unchanged and no course record moves.
- The package expects the exact text of the function on production now (compared read-only).
- `tests/browser/sent-practice.browser.test.mjs`: every row of the table above, at 1280 and 390 pixels and at 100% and 200% text, the way to the answers and back, none or all right, newer course work, an impossible result, and the seven-day filter.
- One earlier test changed on purpose: a class without weak skills and an archived class now make one read instead of none.

Affected production QA: teacher feedback, Sprint 14 actions, teacher performance, mobile browser and resource assignments. The Sprint 14 actions script would have blocked the read a class now always makes, and reported a false failure; it now allows that read and still blocks sending and cancelling. The other suites already allow it, and none uses the buttons or texts that change.

## Found while the pull request was checked

- **Known limit of the last work date.** A sent practice that is opened but not finished keeps the day it was opened, because single answers have no time of their own. If a pupil opened a practice more than seven days ago, answers again and still does not finish, the page shows the old date and the seven-day filter counts the pupil. The date is right once the practice is finished. A fix needs a new column and a change to how answers are saved; not done here.
- **Sprint 14 workflow.** The guard's new import added five files to the suite's dependencies; they are now in its trigger list.
- **A pupil Home browser test failed once in CI.** This change does not touch that page. The test read three positions in separate calls just after a resize, while the whole page still moves up by about 100 px. In 240 repeats the order was right in every frame. The test now reads all positions at one moment; what it requires is the same.

## Release

- **Database:** John approved the install ("Install database update"). `sent-practice-5` was applied on 31 December 2026 at 21:15 UTC as migration `20261231211543`. The function read back has the tested hash (`f25950d5…`) and can still be run only by the server role. No records changed. Read-only check: the rehearsal practice on S04 is stored as finished, 3 of 5 right, for a pupil still in the class.
- **Pages:** [PR 665](https://github.com/johnvanesyan-arch/HaiEdu/pull/665) was merged with John's approval ("Confirm and merge PR 665") as `2a3a12b1`. All required checks passed on `ad59f062` and again on the merge commit.
- **Live:** `haiedu.am` and `www.haiedu.am` both serve `2a3a12b1`. The 24 files the teacher page loads directly are identical to the build on both domains.
- No signed-in check was made by the agent. No Supabase logs were read.
- **Production QA not run (paused by owner).** Affected suites: teacher feedback, Sprint 14 actions, teacher performance, mobile browser, resource assignments.
- **Owner check:** asked whether the live teacher's page makes the finished practice and the next step clear, John answered "Yes, it is clear" (after the release). This covers this change only, not the whole teacher area.
