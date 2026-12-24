# Student pages, round four: design fixes — 24 December 2026

John asked for design improvements to the student pages and then to address all the design problems one by one. The released pages were captured first with made-up accounts at 390 and 1280 px.

| # | Page | Before | After |
|---|---|---|---|
| 1 | All dates | Browsers without Armenian locale data showed the American order (12/24/2026, 01:29 PM) | One shared file writes 24.12.2026 and 24.12.2026 13:29 on student, teacher, school admin, master admin and content pages |
| 2 | Course | Tabs began with Checks; the open tab sat in the middle | Course, Checks, Progress |
| 3 | Course | Every skill to practise listed, each with the same badge | The first three, the rest under «Մյուս հմտությունները»; on phones the badge that repeats the heading is hidden and the bar sits beside the number. Four or fewer skills are all shown |
| 4 | Course | Unit steps were plain text, unlike the path on Home | The same done, locked and open markers |
| 5 | Checks | Decorative box and icon above the current work | Plain heading and one line |
| 6 | Guides, writing | Two headings for the same thing; Refresh before the text | One heading; on Guides, Refresh follows the text |
| 7 | Home | «3 of 8 answered» in words only | The same line with a progress bar |
| 8 | Courses, phones | A wide button on its own line in every card | The button sits beside the picture; cards are shorter |
| 9 | End of practice | Score and next step only | Also names the skills answered wrongly |
| 10 | My work, separate sections | Writing card text touched the card's edge; material cards showed a version number to students | Same padding as the other cards; date and teacher only |

Item 9 shows only skills the learner was already told were wrong, only in practice, and only when the whole session was answered without leaving the page. A resumed session, a diagnostic or a final check shows no list.

Item 10 concerns the separate sections that appear when the combined work list cannot be read. The normal list already used one card style.

## Not changed

- The question page. The browser already asks for an answer when none is chosen, and rules open before a final check were a round one decision.
- The height of the course header on phones. A smaller title would break the approved rule of one size per heading level.
- The «Դասընթացներ» button in the course header on computers, which repeats the side menu.
- The older pages `physics-7.html`, `progress.html`, `assessment.html` and `diagnostic.html`, whose dates name the month in words. Whether to retire them is John's decision.
- Questions, scoring, pass marks, unlocking, server functions and the database.

## Scope

Dates are shared core code and carry no subject rule. The other items are student presentation read from the same server replies.

## Production QA audit

No production QA script reads the tab order, the banners, the skill rows, the material version or a formatted date, so none needed a change. Seven workflows list the new `web/local-dates.mjs` among their triggers.

## Release

John merged [PR 601](https://github.com/johnvanesyan-arch/HaiEdu/pull/601) at 14:36 UTC as `118ff426`. CI passed on that commit at 15:01 UTC. At 15:02 UTC `haiedu.am` and `www.haiedu.am` both pointed to the deployment built from it. No signed-in check was made on the live site.

## Verification

- 91 native browser test files pass. The full run found four files whose fixtures had to allow the new dates file or whose expectations changed; these were corrected and the 28 files touching the changed pages were run again.
- 2,311 standard tests pass, as do the static checks and the browser QA trigger check.
- Nine local end-to-end journeys pass against a local database.
- New tests: skills to practise first (seven and four skills), unit step markers, the progress bar on Home, the list after practice (whole, faultless and resumed sessions and a final check), and shared dates. The practice list test fails on the previous source.

Production QA not run (paused by owner). Not checked signed in. Owner usability acceptance: not given.
