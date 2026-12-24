# Teacher screen clarity — 23 December 2026

Status: **live on both domains since about 06:07 UTC on 24 December 2026.** See [Release](#release). John approved preparing item 1 of the [page and role audit](page-role-audit-20261223.md), then approved building all six design changes below. He approved the merge and release on 24 December.

## Scope

| Screen | Before | After |
|---|---|---|
| Home | Full “awaiting review” card | Card stays here, shortened by design change 2 |
| Classes, Assignments, Library, Profile, Archive | The same full card above the page's own content | No card; a number beside “Review” in the menu |
| Review | Full card plus the course queue: two counts, two refresh buttons | Course queue, plus one line for the teacher's own tasks only when some are waiting |
| Phone menu | Home, Assignments, Review, More | Home, Classes, Review, Assignments, More |

The course queue on Review does not list work teachers made themselves. Removing the card there completely would have hidden those submissions, so one line keeps them reachable. The queue's refresh button now updates both. If that line cannot be read, the page says so and offers a retry.

- The number is hidden at zero, and after a failed read it keeps the last known value. Home states that the value is old.
- The menu link is still named “Ստուգում”; screen readers receive the number as a description.
- Phone menu text is 11.5 px medium (was 12 px semibold) so that five words fit at 384 px. Narrower screens and enlarged text use the existing stacked menu.
- “New work” announcements now appear on Home and on Review's own-work line; other screens update the number silently.
- No server function, database, permission or learning rule changed. The number of activity reads changes only when a teacher presses the Review refresh button.

Shared code: `web/assignment-activity.mjs` also serves the student pages, whose behaviour is unchanged. `web/role-layout.js` serves all staff pages; the number is added only to the teacher menu. The teacher guide page shows the new menu order but no number.

## Six design changes

1. **Review:** the waiting work comes first. Class, unit and archive selectors sit behind one “Filter” line that names the current choice. It opens by itself when the teacher must choose before continuing.
2. **Home:** the card shows the number, its two parts and one “Review” button. The list, links, check time and refresh open under “Details”. After a failed read the refresh button appears without opening Details.
3. **Page tops:** on phones the page path is hidden because the title and menu already name the place. Subtitles are one short line. Repeated headings are gone from Profile, New class and Archive at every width.
4. **Assignments:** Drafts and Sent are one side-by-side switch with the open half marked; Assign is the main button. The open half was not visibly marked before. The switch stacks only when enlarged words do not fit.
5. **Menu:** five daily links. Archive is the second half of an Active/Archive switch in Classes. Guide and Profile join the account area, or “More” on phones. Old `?view=archive` links still work.
6. **Classes:** one introduction, and space between the refresh button and the first class.

## Two further fixes before release

John approved both on 23 December.

- **Assignments** no longer opens on two empty selectors. It opens the last class and unit used, or the only class. With several classes and no history the teacher still chooses. If the remembered unit is gone, the page says so and one retry opens the class. The class and unit stay visible above the work, including on Assign. The memory holds four record identifiers for one account in one browser tab, and is cleared at sign-out; the server still checks every opened class. Opening Assignments this way makes the same class read that choosing by hand made.
- **Review** shows waiting course writing first, then the teacher's own tasks, then the filter. An empty course queue moves below them. A failed queue read stays at the top.

Limit: drafts are read one class and unit at a time, so there is still no single list across classes. A new browser tab starts without history.

## Marking page

John approved five fixes on 23 December after a closer look at the page behind “Review”. All five problems are also on the live site.

1. The send button cut off its second line on phones. Stacked actions now keep their own height.
2. The queue, its summary and the Review controls stayed above the open work. While one work is open, only that work is shown; “Back to queue” or the browser's Back returns to the rest.
3. Two back buttons did the same thing. One remains, beside “Next work”. Lists that open work without a queue keep their own.
4. The learner notice “waiting for the teacher's review; you can continue with other tasks” no longer appears to the teacher. Students still see it.
5. Less scrolling: on a 390 px phone the test work takes 3,760 px instead of 6,528 on the live site. The note that writing does not count toward the automatic check moved below the work, and keyboard hints are hidden on phones. On wide screens the send actions stay in view inside the scoring panel.

Also added: focus moves into the opened work, and after sending the page returns to the confirmation and “Next work”. Scores, saved drafts, sending and what students receive are unchanged. `web/written-work.mjs` also serves the student page, whose content is unchanged.

Trade-off: changing class or unit on Review now takes one extra tap.

## Verification

- `tests/browser/teacher-screen-clarity.browser.test.mjs` has eleven regressions. Each fails on the source before its change.
- Existing tests that pressed moved controls now follow the same visible steps as a teacher.
- On `cf7bee86`, before the menu correction below: the standard suite passed (2,304 tests) and all 90 browser test files passed locally. Four of those files passed on a rerun after their tests were updated, and one slow file passed when run alone after hitting a time limit.
- CI's browser job failed on three earlier commits. `3624e66f` had one test that expected the old Review card. `9e702b1d` had a height limit 5 px above the real height, so different fonts broke it; the limit now allows one more line. `9e702b1d` and `cf7bee86` also failed the keyboard test for “More”.
- That keyboard failure was a real page fault, first recorded here wrongly as test timing. With enlarged text on a phone-width window, pressing Escape just as the page began to scroll could leave the “More” button up to 9 px above the screen edge (seen in about 1 of 60 to 220 immediate presses). `web/role-layout.js` now checks the position again after the scroll stops: 220 of 220 immediate presses land correctly, and a regression that simulates the late movement fails on the previous source. The live site has the same menu code, but 60 immediate presses there did not show the fault.
- The recorded menu snapshot changed only by the approved Archive removal and the new order.
- They cover 320, 384, 390, 430, 768 and 1280 px and enlarged text, with synthetic data. No live account was used.
- Defects found in screenshots and fixed: the page path repeated the number, the Drafts/Sent switch stacked on computers, and the Archive refresh button touched the list.

## Release

- [PR 593](https://github.com/johnvanesyan-arch/HaiEdu/pull/593) merged to `main` as `4c4310cb` at 05:43 UTC on 24 December 2026, after every CI check passed on `5d9212e8`.
- [CI on the merged commit](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/51520101573) passed, including `Platform release checks`.
- `haiedu.am` and `www.haiedu.am` both point to the deployment built from `4c4310cb`. All 1,426 files in `web-build/assets` were read back from the live site and match the merged source.
- The home page and the signed-out teacher page load in a browser without errors or failed requests.
- No signed-in live check was made. The new screens have not been used with a real account.
- The same release includes the [practice page fix](practice-help-fixes-20261223.md).

## Production QA

Affected production QA: every suite that uses the teacher menu helper `scripts/teacher-navigation-qa.mjs`, plus the teacher Today and teacher performance suites. These scripts were updated here:

- The menu helper reaches Archive through Classes.
- The Today check opens Details before using the queue link.
- The teacher feedback check reads the queue time from the page even while an open work hides it.
- The local staging journeys open Details and Filter first. They were not run.

The Archive timing in the performance suite now includes one more click, so it is not directly comparable with earlier results.

Production QA not run (paused by owner). Owner usability acceptance: not given.
