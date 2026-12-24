# Student round two: Home, phone menu, Library — 24 December 2026

Status: **released on 24 December 2026.** John approved the three changes after seeing mock-ups. They come from the [student side audit](student-side-audit-20261224.md) and follow [round one](student-round-one-20261224.md).

## What changed

| Screen | Before | After |
|---|---|---|
| Home, order | Teacher news card, next step, path, two menus, course cards, feedback card | Next step, one line of teacher news, path, course cards |
| Home, choosing a course | Two menus and the course cards | The course cards only. Home follows the last unit opened, also after Back |
| Phone menu | Two rows, 109 px. Two destinations shared one icon | One row, 68 px. Four different icons, each above a short name |
| Library, student | Welcome box, purpose buttons and five filters before the first material | Course and unit, search, one “Filters” button, then the materials |
| Library card, student | Large picture, version and date | Purpose with a small icon, title, description, source, format and size, button |

## Decisions made while building

- **News line:** it says how many pieces are returned, to do and reviewed. The mock-up said “new”, but the count also includes work already started. It is hidden when there is no news. If the news cannot be read, a message and a retry button show.
- **News card:** Courses uses the same line. My work keeps its card, because changing it was not part of the approval.
- **Fewer requests:** Home no longer reads the whole work list only to find returned work.
- **Nothing chosen yet:** the message points to the course cards. After joining a class, that course's unit list opens. No unit is chosen for the student.
- **Short menu names:** the full names stay in page titles, the computer menu and for screen readers.
- **Large text:** at 200% text the phone menu keeps its earlier stacked layout.
- **Library scope:** class, school and year appear only when two of the student's units would otherwise read the same.
- **Teacher's “view as student” preview:** it shows the new simpler card too, because it shares that code. The teacher and admin Library itself is unchanged.

## Trade-off

Changing the next step to another course now means opening that course. The two menus did it without leaving Home.

## What did not change

Questions, scoring, unlocking, access rules, server functions and the database.

## New Armenian wording

«Ուսուցչից՝ 1 վերադարձված · 2 կատարելու · 1 ստուգված աշխատանք», «Բացեք դասընթացը կամ դրա բաժինը ստորև։», «Դասընթաց», «Աշխատանք», «Զտիչներ», «Ուսուցչի ուղարկած առաջադրանքները «Իմ աշխատանքները» բաժնում են։»

John has not checked this wording yet.

## Verification

All with made-up accounts, never on production:

- 90 native browser test files pass. After a last wording clean-up in the code, the five files that cover the changed screens and the built site passed again.
- 322 standard test files pass (2,307 tests).
- Nine full local journeys with a real local database pass: dashboards, assessment files, mastery, pilot activities, resources, teacher workspaces, class entry, class learning and class mastery.
- Teacher bundle, web assets, wording inventory, favicon, font and production QA trigger checks pass.
- New tests cover the one-row menu at 390, 360 and 320 px with four different icons, the news line in each state and when it cannot be read, Home following the last opened unit after Back, the open unit list after joining a class, and the student Library with folded filters.
- Home and the Library were looked at on a 390 px phone and at 1,280 px. Tests check 200% text for sideways scrolling.

Testing found one defect, corrected before this record: a student with several units and none chosen saw a Library with the course menu hidden. The filters now start open in that case.

Tests that used the removed menus, news card, feedback card or old Library card were changed to the new screens. Two local journey scripts now choose units from the cards and open news items through My work.

Not checked: a signed-in session on the live site, and use by a real student.

## Release

John merged [PR 598](https://github.com/johnvanesyan-arch/HaiEdu/pull/598) at 11:43 UTC as `0011b69b`. CI passed on that commit at 12:08 UTC, and Vercel then assigned `haiedu.am` and `www.haiedu.am` to the deployment built from it. No signed-in check was made on the live site. Production QA not run (paused by owner).

## Production QA audit

Affected production QA: the eight chapter and English unit read suites (`chapter-ii` to `chapter-vi`, `english-unit1` to `english-unit3`).

- They open the unit list on Home by clicking it. Home now opens that list itself when a student has one course and no chosen unit, so the click would have closed it. Each script now clicks only when the list is closed.
- `mobile-browser-qa` starts from Courses, where the lists stay closed.
- `resource-assignments-acceptance` creates and publishes in the teacher Library and reads the student side through My work and the API. Those did not change.
- `b123-usability-reads.mjs` reads the full menu name from the computer menu, which did not change.

These are source checks. No production script was run.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
