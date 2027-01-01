# Unit numbers and what the final check still needs — 1 January 2027

**Status:** live since 1 January 2027, 12:59 UTC. From [rehearsal step 5](pilot-unit-3-rehearsal-20261231.md). John approved both changes as drawn on 1 January 2027.

## Why

1. Pupils could not see which unit number a unit has. John had to ask whether "Unit 3" meant «Մեխանիկական շարժում».
2. The final check stayed locked after six practice sessions. The lock was right: none of the four required skills was ready. But four of the six sessions were on skills the check does not wait for. The page listed all eight together and never said how many right answers were missing.

## What changes

| Before | After |
|---|---|
| «Մեխանիկական շարժում» | «Գլուխ III. Մեխանիկական շարժում», wherever a unit is named |
| Next step: "go to practice" | Next step names the required skill nearest to ready, says how many right answers it still needs, and opens that skill |
| Required and optional skills in one list | Required skills first, nearest on top, each with its number. Optional ones fold under «Մյուս հմտությունները · … · ստուգումը բացելու համար պարտադիր չեն» |

The rule for opening the check, scores, questions and access do not change.

## Unit numbers

- One versioned setting, `web/unit-numbering.mjs`, holds the numbers; one function, `web/unit-names.mjs`, adds them. Stored titles belong to published releases and are not edited.
- Physics 7 (2023 book) prints «ԳԼՈՒԽ I» to «ԳԼՈՒԽ VI». The six chapter titles match.
- Algebra 7 keeps its titles, which already say «Գլուխ 1». English 7 and Armenian 7 keep theirs until their books are checked. English Units 4 to 6 already show a number and Units 1 to 3 do not.
- Applied to pupil, teacher, school admin and content staff pages. A test fails if a page prints a stored unit title without the shared function.
- In the teacher's unit list, a numbered unit shows the book's number in place of the position number. Other units keep the position number.

## The number of right answers

Package `supabase/releases/skill-answers-needed-1`. `service_student_learning_dashboard` adds `answersNeeded` to each skill: 0 when ready, otherwise the fewest new right answers without help that make it ready. It is empty while a starting check or final check is open, like the other skill results. It reads only.

- It assumes no mistake in between and questions the pupil has not answered before. A mistake can raise it.
- **Known limit:** a skill can also become ready through a high enough score. That can happen sooner than the number says, never later if the answers are right. The page says "at least".
- The page works without the package: required skills still come first, without numbers. `get-student-dashboard` passes the reply through unchanged, so no Edge Function is deployed.

## Scope against the subject-neutral core

The list, the order and the count are shared core and use only each course's own rule. The book numbers are a course setting: version `unit-numbering-v1`, no default course, replaceable without changing the pages.

## Verification

- **Database, real functions on an isolated copy:** a failed install leaves nothing, undo is exact, one new helper and one recorded hash change. For every pattern of earlier answers tried (up to six answers), exactly that many right answers made the skill ready and one fewer did not. The number falls during a real practice and is hidden during a final check.
- **Browser, invented data:** course page at 1280 and 390 px and at 390 px with 200% text; the next-step button opens the skill it names; no sideways scrolling.
- **Full suites:** 2,426 unit tests pass. In the browser suite, 1,470 tests passed and 13 failed because two test files serve a fixed list of page files that lacked the two new ones; after adding them, both files pass in full (18 tests).
- New tests cover the unit name on pupil, teacher and school views, and the order and numbers on the course page.
- **Review finding, fixed before release:** the teacher's sent work, opened from a class, showed the number twice («Գլուխ III. Գլուխ III. …»), because the class page passed on a title that already had it. A new browser test reproduced it and passes with the fix.
- Not done: a signed-in check on the live site.

## Also in this pull request: a development package update

`ws` goes from 8.23.0 to 8.23.4 in `package-lock.json`, with the refreshed build record. John approved adding it here. It closes two high-severity alerts (GHSA-w7p6-25gg-jppr, GHSA-25qv-j4h4-x525) and two more findings of `npm audit`, which then reports none. The package comes in only through the tool that builds test versions of server functions. No page file changed. The deployed functions' own copies were not inspected. It replaces Dependabot's pull request 666, whose checks fail because the build record was not refreshed.

## Release evidence, 1 January 2027

- PR 667: all required checks passed on `ba8137ad`. John approved the database install and the merge, and confirmed that no other agent was active.
- Database package installed at 12:19 UTC as migration `20270101121923`. Read back: the dashboard function and its guard record have the expected fingerprint `416a87c9…`, the new function matches the file, and no application role can call it directly.
- Read-only check on the live data: of 61 pupil and skill records, the 29 ready ones return 0 and the 32 others return 1 to 4.
- Merged as `7268448c` at 12:22 UTC. CI passed on that commit, and `haiedu.am` and `www.haiedu.am` were both serving it at 12:59 UTC.
- GitHub shows no open security alert after the merge, and Dependabot's pull request 666 is closed.
- No Edge Function was deployed. No Supabase logs were read.

## Affected production QA

Unaffected scripts: the suites that read the course title check that it contains the unit title, which stays true. No script matched the changed wording or groups. Trigger paths were added to seven workflows.

Affected suites: Chapters II to VI read checks, English Units 1 to 3 read checks, mobile browser, resource assignments, Sprint 14 actions, Sprint 14D analytics, Sprint 15A3, teacher feedback, teacher loading, teacher performance. Production QA not run (paused by owner).

Owner usability acceptance: for rehearsal step 5 only, John answered "Yes, it is clear" on 1 January 2027 after looking at the live page as the test pupil. Not given for the teacher, school admin and content staff pages.
