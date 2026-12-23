# Teacher screen clarity — 23 December 2026

Status: **prepared, not merged and not live.** John approved preparing item 1 of the [page and role audit](page-role-audit-20261223.md), then approved building all six design changes below. Merge and release need his separate approval.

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

Trade-off: changing class or unit on Review now takes one extra tap.

## Verification

- `tests/browser/teacher-screen-clarity.browser.test.mjs` has seven regressions, all of which fail on the live source.
- Existing tests that pressed moved controls now follow the same visible steps as a teacher.
- All 90 browser test files pass, counting reruns after test updates. The previous commit's CI browser job failed one test that expected the old card on Review; that test is corrected.
- The recorded menu snapshot changed only by the approved Archive removal and the new order.
- Standard suite rerun on the final source: 2,303 tests passed and one failed because it pinned the old count of labelled page texts (1,233, now 1,227). That count was updated and its file then passed.
- They cover 320, 384, 390, 430, 768 and 1280 px and enlarged text, with synthetic data. No live account was used.
- Defects found in screenshots and fixed: the page path repeated the number, the Drafts/Sent switch stacked on computers, and the Archive refresh button touched the list.

## Production QA

Affected production QA: every suite that uses the teacher menu helper `scripts/teacher-navigation-qa.mjs`, plus the teacher Today and teacher performance suites. These scripts were updated here:

- The menu helper reaches Archive through Classes.
- The Today check opens Details before using the queue link.
- The local staging journeys open Details and Filter first. They were not run.

The Archive timing in the performance suite now includes one more click, so it is not directly comparable with earlier results.

Production QA not run (paused by owner). Owner usability acceptance: not given.
