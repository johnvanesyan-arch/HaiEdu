# School admin pages: one job per page — 24 December 2026

Status: **released on 24 December 2026.** See [Release](#release). John approved items 1–7 of the [school admin audit](school-admin-audit-20261224.md) after seeing mock-ups. Item 8 (give a class to another teacher) and removing a subject from a teacher were not approved and are not built.

## What changed

| Page | Before | After |
|---|---|---|
| Menu | Five entries, two outside a phone's screen; Account and Sign out on a second row | Home, Teachers, Results, School year, all on screen, with icons. On phones Account is one link and Sign out is on the Account page |
| Home | 5,819 px on a phone, about seven screens; four shortcuts repeating the menu | 850 px in the same state: what needs attention, then four numbers that open their pages |
| Home, new school | The full page with nothing in it, 4,062 px | Three steps: open the year, invite teachers, teachers create classes |
| Home, failed load | “Settings are ready” and 0 pending invitations | Names the parts that did not load, shows “—”, offers “Try again” |
| Teachers | Three sections and long cards with two red buttons each | One page: invite, waiting invitations, search, one row per teacher; archived and former teachers folded |
| Teacher's page | Classes only | Subjects with “Add subject”, classes with students, then archive and stop work, each with one line on what it does |
| Results | At the end of Home, after six filters | Own page: four totals, then one row per class with its latest chapter |
| School year | Form always open; dates as 2026-09-01 | Current year first, form folded while a year is active, dates as 01.09.2026 |

## Defects fixed

| Audit | Defect | Now |
|---|---|---|
| F1 | A failed load looked like zero invitations and a ready school | Failure is shown and can be retried |
| F2 | The overlap message for a new year could not appear | It appears, and the form keeps what was typed |
| F3 | No page could give an existing teacher another subject | The teacher's page calls the existing `manage-teacher-subject` function after a confirmation |
| F5 | With two schools, sending an invitation could pair one school with the other's subjects | One school choice serves the whole page |

Two more were found and fixed while building: after sign-out, class names stayed in the hidden results filters; and the teacher's page showed the classes of an archived year as current.

## Second look, before the pull request

John approved five fixes after a second review of the finished pages:

1. **One count of invitations.** Home said 2 waiting and Teachers said 3, because Teachers included an expired one. The heading is now «Հրավերներ · 2 սպասվող · 1 ժամկետանց».
2. **Totals say what they count.** Each of the four totals has one line of explanation, taken from how the server counts. For example, a student counts once per class in the diagnostic total.
3. **A class leads to its teacher.** Each class in Results names its current teacher and links to their page. Several teachers are all listed. The link uses class ids from the existing `get-school-admin-overview` function, read once and only when Results is open. If that read fails, results stay complete without links.
4. **Results on phones.** Each result has its own line.
5. **Adding a subject on phones.** The list has the full width, with the button below.

Trade-off: Results on a phone is about a fifth longer (1,847 px instead of 1,510 px in the same state).

## Found in review of PR 602

With several schools, switching schools while a change was being saved could show its result under the other school and clear that school's form. This applied to opening or archiving a year and to sending, resending or cancelling an invitation. The school choice now waits until the change is finished and reported, so a failure is not lost either. A reply that arrives after sign-out is ignored. No current admin has two schools.

## Exception that needs John's decision: “Invite again”

The mock-up offered “Invite again” on an expired invitation, and I said it needed no server change. **That was wrong.** The live database function `service_register_staff_invite_14b` accepts an address only if its sign-in account was created within the last hour. For an address first invited over an hour ago, the service would send an email and then refuse the invitation. The link would give no access.

The button is therefore not built. An expired invitation says that this address cannot be invited again now and suggests another address. The same limit applies after an invitation is cancelled, so the cancel question says so. On 24 December production had no open expired invitations. Fixing this needs a small server change and John's approval.

## How results are shown

- The newest result of each kind within a class's latest chapter leads. Other chapters are folded.
- Results of different test versions are never added together. An older version has its own line, marked “other version”.
- No result is shown as “—”. A result without a comparable percentage shows correct answers out of answered.
- The full record with versions stays under “How results are calculated”.
- Filters on this page do not change the numbers on Home.

## Trade-offs

- Archive and stop work take one more tap, because they moved from the list to the teacher's page.
- A subject added by mistake cannot be removed on these pages. The confirmation says so.
- An archived teacher's page lists classes but not students, because the server sends students only for active teachers.
- Choosing Home in the menu loads the page again, as before.

## Scope

Subject-neutral: subjects, grades, chapters and classes come from server data. No server function, database, access rule, scoring or curriculum change. The shared menu code changed only for the two school admin pages; the snapshot test confirms that every other role's menu is identical. The master admin still sees the invitation list on `school-admin.html`. Old links to `#teacherPanel` and `#pendingPanel` open Teachers.

## Production QA audit

Affected production QA:

- `sprint-14-actions-qa`: ending a teacher's work is now tested on the teacher's page. Script and triggers updated.
- `sprint-14d-analytics-qa`: opens Results and its folded filters. Script and triggers updated.

The updated scripts have not been run against production. Other suites load the shared menu files but use nothing that changed on the school pages. Production QA not run (paused by owner).

## Release

With John's approval, [PR 602](https://github.com/johnvanesyan-arch/HaiEdu/pull/602) was merged at 17:18 UTC as `3ff92931`. [CI](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/51633008084) passed on that commit at 17:38 UTC, and `haiedu.am` and `www.haiedu.am` then moved to the deployment built from it. No signed-in check was made on the live site. Production QA not run (paused by owner); a targeted manual run of the two affected suites is recommended.

## Verification

All with made-up accounts, never on production:

- 92 native browser test files pass (1,323 tests).
- 324 standard test files pass (2,314 tests). Two checks were updated and passed again: one lists the page scripts that may hold wording, and one pins the number of page texts.
- Nine full local journeys with a real local database pass. After the five later fixes only `dashboards`, the one that opens these pages, was run again. The first `dashboards` run failed because its script clicked a refresh button that now appears only after a failed load. The script now asks for results through a filter, and the second run passed.
- New tests: `tests/browser/school-admin-pages.browser.test.mjs` (19) and `tests/school-results.test.mjs` (4). The first 15 browser tests fail on the pages before this build, and the four that cover the later fixes fail on the build before them. So do the two for the review finding. After that last fix, the browser tests that open these pages and the related standard tests were run again; the full suites run in CI. Many of them look for parts that did not exist there, so the failures alone do not prove each old defect; the audit reproduced those directly.
- No sideways scrolling at 390 px, 1280 px, or 360 and 390 px with 200% text.
- Static checks and the browser QA trigger check pass.

Not checked with a signed-in school admin on production. Owner usability acceptance: not given.
