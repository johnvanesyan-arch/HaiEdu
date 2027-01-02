# School admin pages: activity, class results and compact lists — 1 January 2027

**Status:** live since 2 January 2027; see [Release](#release). John approved items 1 to 5 of the proposal on 1 January 2027. Item 6, skills by need of support on the class page, is not approved and not built. John approved the Edge Function deploy and the merge separately.

## Why

John asked for a much better design and data presentation for the school admin. An audit of the live design with invented data for 12 classes found:

- pages used at most 896 px of a wide screen;
- Results gave every class and test version its own percentage, so the page was 2,872 px high on a computer and classes were hard to compare;
- the same passes were counted as attempts in one place and as pupils in another, for example 1 / 1 beside 1 / 2;
- Home said nothing about whether pupils work now.

## What changes

| Page | Before | After |
|---|---|---|
| All | At most 896 px wide | At most 1,280 px |
| Home | Counts of the school | Pupils who worked in the last 7 days, an eight-week chart, and classes with the least active first. Six classes show; the rest open on request |
| Home, «Ձեր ուշադրությանը» | Invitations, teachers, year | Also up to three classes whose activity has dropped |
| Results | A table of percentages | One grid per subject: how many pupils of each class passed the check of each chapter. Year, subject and class filters are always visible |
| Class page | None | `#class=<class>/<programme>`: weekly activity, and pupils who finished the diagnostic, the practice and the check of each chapter |
| Teachers | Number of classes | Class names and the active pupils of those classes |
| Pupils, current year | One folded block per class | One list with class buttons (a menu above eight classes). Thirty rows show at first |
| School year | — | Only the width |

Planning the next year keeps its form and its Save buttons. Scores, pass marks, access and the detailed record do not change.

## Rules behind the numbers

- **Active:** the pupil started or finished any work in the period. Periods are rolling 7-day windows, not calendar weeks.
- **Passes:** each pupil counts once per class and chapter, whatever the number of attempts. Passes are joined across releases of a chapter. Accuracy of different versions is still never combined.
- **Who is counted:** weekly figures use pupils in the class now. The chapter figures use every pupil who was in the class during the year. The class page says so when the two differ.
- **Dropped activity (assumption, not calibrated):** at least 5 pupils, a usual level of at least 3 over the four windows before, and now under 60% of it. Nothing is flagged when the whole school drops by the same rule, as in holidays.
- **No result** is «—», never 0. Subjects are not compared, and no class is ranked by results.

## Server change

`supabase/functions/_shared/school-performance-analytics.ts` adds `analytics.activity` and `analytics.classes` to the reply of `get-school-performance-analytics`, the only function that imports it. Existing fields and authorization are unchanged. The reply still holds no pupil names, emails or ids. There is no database change.

Release order: function first, read back, then the pages. If the pages are live first, they say that the figures are not available and show no zeros.

## Consumers

- The master admin's school results use the same grid, without links and at the old width.
- `web/school-admin.css` is also loaded by the master admin, admin security and school teacher pages. The wider layout applies only to the school admin pages.
- Browsers read the school's teacher list for names in Results, so that page no longer reads the list of pupils.

This is shared core. It reads programmes, releases and chapter order, and holds no subject, grade or unit.

## Exceptions and limits

- At double text size on a phone the weekly chart shows the last four periods, not eight.
- On a phone, a grid with more than three chapters scrolls inside its card.
- On a phone, Home leaves out the teacher and the current chapter; the class page shows them.
- The activity column on Teachers can be read as a rating of teachers. It is not one: it depends on the classes and the time of year.
- Figures count the pupils of the teachers' classes. The Pupils page shows the school's own list, so the two can differ until teachers add their pupils.
- The Armenian wording needs John's check.

## Verification

- **Browser, invented data:** all six views at 1630, 1024 and 390 px, and at 390 and 320 px with 200% text, for a school with 12 classes, one with six chapters, and one with 1 or 2 pupils per class. No page scrolls sideways.
- **Regressions:** six new browser tests fail on the previous source and pass now. New tests cover repeated checks, weekly counts, the drop rule, missing server figures, filters that must not change Home, and sign-out.
- **Full suites:** all 1,508 browser tests and all 2,437 unit tests pass locally, as do the type, bundle, browser build, copy, font and syntax checks. The database suites were not run locally, because no database file changed; CI runs them.
- Not done: a signed-in check on the live site, and any reading of live data through the new function code.

**Review finding, fixed before release:** after a pupil left or arrived, Home, Teachers and the class page kept the earlier figures until the page was loaded again. The whole-year figures are now read again, which also resets the filters on Results. A browser regression covers it.

**Merge with `main` on 2 January:** the branch includes PR 669. After the merge 706 tests of the school, teacher, master admin and wording areas passed locally; CI runs the full suites on the merged code.

## Release

2 January 2027, times in UTC.

| Step | Evidence |
|---|---|
| Approval | John: deploy the function once all checks pass, merge PR 670 once it is deployed, and release PR 670 before PR 671 |
| PR checks | All required checks, including `Platform release checks`, passed on `9601740` |
| Function | `get-school-performance-analytics` version 13 to 14, `verify_jwt` on, bundle `f4cffb75e1a8…`. Before the deploy the live files matched `main`. After it all five files matched the branch. A preflight request reached the function; an unsigned POST was refused with 401 |
| Merge | [PR 670](https://github.com/johnvanesyan-arch/HaiEdu/pull/670), `4b3e4b0`. `main` had not moved and no workflow was running or queued on it |
| `main` checks | CI run 53263766608 passed, including `Platform release checks` |
| Domains | `haiedu.am` and `www.haiedu.am` served `4b3e4b0` from 07:46, deployment `dpl_F35LBGKGNFjZxW1w1TSox4Kx6wk2`, with the new school admin files. Assigned by Vercel, not promoted by hand |
| Production QA | Not run (paused by owner) |
| Supabase logs | No reads |

Not done: a signed-in check of the new pages, and a check of the new figures against real school data.

## Affected production QA

Scripts updated: Sprint 14D analytics (the filters are no longer folded) and the local staging dashboard checks. Neither was run against a live site.

Affected suites: directly, Sprint 14D analytics and Sprint 14 actions. The shared navigation file `web/role-layout.js` also changed, with one rule for class addresses, so the other suites that load it are affected in principle: mobile browser, teacher feedback, resource assignments, the Chapter read checks and the English Unit 1 to 3 read checks. Recommended: a manual run of Sprint 14D analytics only. Production QA not run (paused by owner).

Owner usability acceptance: not given.
