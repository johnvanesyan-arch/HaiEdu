# Sprint 26 rebuilt: regions and the yearly report

Date: 28 December 2026. Status: **live since 28 December 2026**; see [Release](#release).

John decided to release Sprint 26 with the necessary corrections, and to keep the backup postponed. This replaces the "do not release" recommendation in the [review](stage-6-national-readiness-review-20261228.md). The old branch is not merged: it conflicts in 64 files and depends on parts production does not have. The useful parts were rebuilt on the live platform.

## What it adds

| Who | Where | What they can do |
|---|---|---|
| Master admin | Home → «Մարզեր» | Add a region, choose a region for a school, see and publish the yearly report |
| Master admin | A region's own page | Rename it, move its schools, let a school admin read the report for 30 days, 90 days or 1 year, end that permission, delete an empty region |
| School admin with permission | Results | Read the published report. Everyone else sees no change |

A region only groups schools. It gives nobody access to a school, a class or a pupil. Every change appears in History.

## The yearly report

- It shows schools, pupils and participation for each region and for the whole country. Participation has the same meaning as on the school's Results page: the pupil started at least one piece of work.
- It covers schools whose school year is running, and is published once for each school year. It cannot be changed afterwards. The report is named after the schools' own dates, so the same school year cannot be published under two names.
- The whole country includes schools that have no region. If that would reveal such a school, the country total is hidden.
- A group is shown only with at least 3 schools and 20 pupils, and only if the figures would not reveal the largest school. Pupils and percentages are rounded to 5. If the country total would reveal a hidden region, it is hidden too.
- **With today's 2 schools and 3 active pupils nothing can be published yet.** The page says so and explains what is needed. The year is not used up.

## Corrections to the original sprint

| Original | Now |
|---|---|
| Needed parts of Sprints 18.5 and 19 that are not live | Uses the live school years and memberships |
| A school's region was permanent, and a region could not be renamed | Both can be changed; moving a school ends its admin's permission for the old region |
| Participation meant a finished activity | Same meaning as the school's own page |
| A blank report could be published and use up the year | Refused, with the reason |
| Hidden behind a switch, on a separate page | Part of the normal admin pages |

## Left out

John confirmed on 28 December 2026 that the sprint goes ahead without these two parts.

1. **Curriculum policy ("adopt nationwide").** On the live site no page reads it, so it would control nothing. Connecting it would open or close courses for pupils, which is a separate decision.
2. **Support and recovery screens.** The support case list they read does not exist on the live site. The recovery form only records that someone typed "passed"; it makes and checks no copy, and backups are postponed.

## Limits

- The permission does not require a second sign-in step, like the other school admin pages. Every master admin action does.
- The thresholds of 3 schools and 20 pupils come from the original sprint. They reduce the risk of recognising a pupil; they have not been reviewed by a privacy specialist.
- Speed with many schools was not measured on this version.

## Installation

One database package, `supabase/releases/regions-1/` (tables and functions only; no released function and no user data changes), then three functions: `get-admin-dashboard`, `manage-admin-account`, `manage-school-academic-year`. The new shared file is used only by these three. Undo is refused once a region exists, because it would lose it.

## Verification

- Real Postgres 17 with the whole live schema: a failed install leaves nothing, undo and reinstall are exact, no released object changes, a browser has no access, and two changes sent together leave one result.
- Isolated database: 7 tests on permissions, history, hidden groups, rounding and publishing once. Handler: 3 tests.
- Full unit suite: 2,372 tests, 15 failed. All 15 were in two harnesses that did not know the new module. One also led to a real correction: an unexpected error name such as `constructor` could have reached the page. After the fix, the 97 test files that read the changed pages, wording or documents passed; the rest of the suite was not repeated.
- Full browser suite: 1,433 tests, 2 failed, both from the tests themselves (a harness without the new module, and a locator that matched any back link). Both files then passed in full.
- The automatic review of the pull request found two faults in the report before anything was installed: schools without a region were missing from the country total, and near the end of a school year the same pupils could be published again under the next year. Both are fixed. The two new tests fail on the earlier version; the 7 isolated database tests and the real Postgres 17 run pass on the new one.
- The local test site with real sign-in first failed on the school admin page: its setup lacked the new package and did not permit the new request. Both were added, and the journey then passed with the real functions for every role.
- Screens checked at 320, 390 and 1280 pixels and with 200% text. All schools and people in them are made up.

Affected production QA: Sprint 14 actions and Sprint 14D analytics. Their scripts use nothing that changed; only their file lists were updated. Production QA not run (paused by owner).

Owner usability acceptance: not given.

## Release

- John approved each step on 28 December 2026: "Watch and install", "Deploy the three functions after the install" and "Confirm and merge PR 647".
- All checks passed on `e550cc43` before anything was installed. An earlier version had failed on the local test site described above.
- Package `regions-1` (SHA-256 `cad01d1a…`) was installed at 18:40 UTC as migration `20261228184011`. Read back: the 8 new functions have the expected text, and only the server role can call the two public ones. The 5 new tables are empty, protected, and not readable by any app role. The other 505 functions have the same fingerprint as before the install.
- The three functions were compared with `main` before the deployment and matched. After it, all 15 deployed files match the reviewed source: `get-admin-dashboard` version 10, `manage-admin-account` version 15, `manage-school-academic-year` version 11. Token checking is still on. Each refuses a request without a sign-in (401).
- [PR 647](https://github.com/johnvanesyan-arch/HaiEdu/pull/647) merged as `35228a56` at 18:45 UTC. CI passed on the merged commit at 19:15 UTC.
- `haiedu.am` and `www.haiedu.am` both served that commit when checked at 19:16 UTC. The two scripts and the stylesheet that hold the new screens are identical to the reviewed build.
- Signed in: John used the region screens on production on 28 December and reported that they worked. See the [check](stage-7-follow-up-repairs-review-20261228.md#region-check-after-sprint-26).
- No region, permission or report was created. No Supabase logs were read. No settings changed.
- To undo: revert the merge, deploy the previous versions of the three functions, then run `supabase/releases/regions-1/restore.sql`. It refuses once a region exists.
