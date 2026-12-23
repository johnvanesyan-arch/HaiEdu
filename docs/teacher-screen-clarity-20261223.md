# Teacher screen clarity — 23 December 2026

Status: **prepared, not merged and not live.** John approved preparing item 1 of the [page and role audit](page-role-audit-20261223.md). Merge and release need his separate approval.

## Scope

| Screen | Before | After |
|---|---|---|
| Home | Full “awaiting review” card | Unchanged |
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

## Verification

- New browser regressions: `tests/browser/teacher-screen-clarity.browser.test.mjs`; all four fail on the previous source.
- Standard suite: every file passes (2,314 tests), nine files on a rerun after the test machine ran out of memory. The 46 affected browser files pass (623 tests).
- They cover 320, 384, 390, 430, 768 and 1280 px and enlarged text, with synthetic data. No live account was used.
- One defect was found by looking at the screenshots and fixed: the page path repeated the number.

## Production QA

Affected production QA: every suite that uses the teacher menu helper `scripts/teacher-navigation-qa.mjs`, plus the teacher Today and teacher performance suites. The helper finds Classes in the visible menu or under More, so it needs no change. The Today and performance checks read the card on Home, where it is unchanged. The local staging journey was updated for Review but not run.

Production QA not run (paused by owner). Owner usability acceptance: not given.
