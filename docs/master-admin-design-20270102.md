# Master admin pages: new design and participation totals — 2 January 2027

**Status:** live since 2 January 2027, 11:32 UTC (see [Release](#release)). John approved the drawings, asked for all seven items and approved the full release on 2 January 2027.

## What changes

| # | Before | After |
|---|---|---|
| 1 | A school's results waited in a closed fold under teachers and admins | The school opens on its results: four totals with bars, then a grid of classes and chapters for each subject. Teachers and Admins are tabs with their own address |
| 2 | Pages used 56rem of the width | All master admin pages use up to 80rem; running text keeps a shorter line |
| 3 | Accounts were a list; the filters were in a fold; a nameless person showed the email twice | A table with name, role, status, last sign-in and actions. The role and status filters are always visible. A nameless person is «Անունը նշված չէ» |
| 4 | Some history lines did not say what the action was about | The line names the region or school, or says «Ջնջված հաշիվ». Four filters: all, accounts and roles, regions, privacy |
| 5 | The curriculum-change page had no way back to Home | It has «‹ Գլխավոր», for the master admin only, and a simpler header. Regions and login security share the same width |
| 6 | The school list showed counts only | It also shows how many pupils took part this year and when the school last worked, with a choice of order. The school page shows participation for each class |
| 7 | Home had counts only | Pupils who worked in each of the last eight weeks, participation by school, and a notice about schools where nobody worked for seven days |

Schools are compared by participation and activity only, never by scores. Every earlier action stays: invitations, teachers, rosters, all result filters, account actions, deletion requests, technical details and old links.

## How the numbers are counted

- **Pupil:** has an active or ended place in the school's current year, as on the school's own Results page. The platform total counts a person once.
- **Took part:** started at least one piece of work in that place.
- **Worked in a week:** a piece of work was started or finished that week. A day on which a pupil only answered inside older work is not seen. Weeks run Monday to Sunday in Armenia; the last one is not finished.
- **Quiet school:** its year is running, it has pupils, and no work was started or finished for seven days.
- When the totals cannot be read, the page says so and never shows zero.

## Server change

- Database package [`platform-learning-1`](../supabase/releases/platform-learning-1/forward.sql): one read-only function that returns totals to the server role only. No table, existing function or data changes. [Undo](../supabase/releases/platform-learning-1/restore.sql) removes it.
- `get-admin-dashboard`: Home gets `learning`; the school list gets `learning` for each school and accepts `sort`.
- `get-school-performance-analytics`: each entry of `analytics.classes`, added by [PR 670](school-admin-dashboard-20270101.md), also gets `participating`. The change is in the shared `school-performance-analytics.ts`; this is the only function that imports it.
- Access does not change: an active master admin with the second sign-in step.

**Release order:** install the package, deploy the two functions and read them back, then merge. Each step works with the older version of the next one.

## Scope and exceptions

- Shared core; no subject, grade or unit is assumed.
- The school admin's Results page uses the same grid. It does not ask for the participation column, so it does not change.
- The content team also uses the curriculum-change page. They get the simpler header but no link to the master admin's Home.
- The tile for the final check says «Հանձնել է», the wording approved on 1 January, where the drawing said «Անցել է».

## Joined with the school admin pages

PR 670 was merged into `main` while this one was open and gave both admins one grid: how many pupils of each class passed the check of each chapter. The drawing approved for the master admin had a table with the latest percentages instead. This page now uses the shared grid, with a participation column, so that both admins read the same numbers for a school. The percentages stay in «Ինչպես են հաշվվում արդյունքները». The total for the final check also counts the same pupils as the grid.

## Release

2 January 2027, times in UTC.

| Step | Evidence |
|---|---|
| Approval | John: "Approve full release", for the database package, the two functions and the merge of PR 672, with no other agent merging |
| PR checks | All required checks, including `Platform release checks`, passed on `c2c492cd` |
| Database | `platform-learning-1` installed at 10:38, migration `20270102103845`. Read back: the function body equals the repository; only `postgres` and `service_role` may call it. A test read returned totals for the platform and both schools |
| Functions | `get-admin-dashboard` version 10 to 11, bundle `3232eaad3450…`; `get-school-performance-analytics` version 14 to 15, bundle `8deb94051d70…`; `verify_jwt` on for both. Before the deploy the live files matched `main`; after it all ten files matched the branch. A preflight request reached each function; an unsigned POST was refused with 401 |
| Merge | [PR 672](https://github.com/johnvanesyan-arch/HaiEdu/pull/672), `618c0ef8`, 10:43. `main` had not moved and no workflow was running or queued on it |
| `main` checks | CI run 53286294651 passed, including `Platform release checks`, at 11:26 |
| Domains | `haiedu.am` and `www.haiedu.am` serve `618c0ef8` from 11:32, deployment `dpl_HSGu9rfNGscagGqUFFeief3tf6Q3`. The scripts and styles of the live Home, curriculum-change and school admin pages equal the committed build |
| Manual build | Vercel listed no build for the merge commit in the 48 minutes after the merge; the cause is not known. John approved starting one production build of `618c0ef8` by hand ("Start the build"). The domains were then assigned by Vercel, not promoted by hand |
| Production QA | Not run (paused by owner) |
| Supabase logs | No reads |

Not done: a signed-in check of the new pages.

## Affected production QA

Sprint 14 actions and Sprint 14D analytics: their workflow file lists gained the new files. No production QA script reads a changed locator or wording. Production QA not run (paused by owner).

## Tests that changed because something moved

- School page: results are read on opening, so the old check "results wait until opened" became "results are read once". Teachers and admins are opened from their tabs.
- Home: one more notice comes first in the attention list.
- The frozen copy of `school-analytics-view.mjs` was renewed, as on 24 December, because its layout changed on purpose.

## Verification

- New browser tests cover the charts and their text version, unknown totals, the school order, the results with every filter, the account table and the history. They fail on the previous source and pass now. The back link on the curriculum-change page has its own check.
- Every master admin page fits at 320, 390 and 1280 px and at 390 px with double text, and its controls are large enough to tap. Screenshots were also looked at, at 1440 px and at 1280 px with double text.
- The database function is tested on an isolated PostgreSQL engine: rights, install, undo, counting rules and weeks. The check on PostgreSQL 17 with the whole live schema runs in CI only.
- All 2,449 unit tests and 1,521 browser tests pass locally on the code merged with PRs 670 and 671. The later merge of PR 673 changed documents only. The browser-QA trigger, wording and generated-file checks pass.
- No signed-in check on the live site.

Owner usability acceptance: not given.
