# Master admin pages: new design and participation totals — 2 January 2027

**Status:** built, not released. John approved the drawings and asked for all seven items on 2 January 2027. Merge, database install and function deployment each wait for his separate approval.

## What changes

| # | Before | After |
|---|---|---|
| 1 | A school's results waited in a closed fold under teachers and admins | The school opens on its results: four totals with bars, then a table for each subject. Teachers and Admins are tabs with their own address |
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
- `get-school-performance-analytics`: gets `analytics.classes` through the shared `school-performance-analytics.ts`. This is the only function that imports that file.
- Access does not change: an active master admin with the second sign-in step.

**Release order:** install the package, deploy the two functions and read them back, then merge. Each step works with the older version of the next one.

## Scope and exceptions

- Shared core; no subject, grade or unit is assumed.
- The school admin's Results page uses the same table module. It does not ask for the participation column, so it looks the same as before.
- The content team also uses the curriculum-change page. They get the simpler header but no link to the master admin's Home.
- The tile for the final check says «Հանձնել է», the wording approved on 1 January, where the drawing said «Անցել է».

## Affected production QA

Sprint 14 actions and Sprint 14D analytics: their workflow file lists gained the new files. No production QA script reads a changed locator or wording. Production QA not run (paused by owner).

## Tests that changed because something moved

- School page: results are read on opening, so the old check "results wait until opened" became "results are read once". Teachers and admins are opened from their tabs.
- Home: one more notice comes first in the attention list.
- The frozen copy of `school-analytics-view.mjs` was renewed, as on 24 December, because its layout changed on purpose.

## Verification

VERIFICATION

Owner usability acceptance: not given.
