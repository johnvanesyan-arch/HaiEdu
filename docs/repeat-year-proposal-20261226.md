# Repeating a grade: proposal

**Status:** live since 26 December 2026. John accepted the plan the same day. The full fix (steps 2 and 3) replaced the warning from step 1. See the [release](#release).

## Release

John approved the database package, the 11 Edge Functions and the merge separately, and they were done in that order on 26 December 2026. [PR 617](https://github.com/johnvanesyan-arch/HaiEdu/pull/617) merged as `870a1c17`, with exactly the files tested as `75cf9de8`.

- **Database.** `repeat-year-1/forward.sql` is installed (recorded as `20261226084653`). The recorded text equals the file (SHA-256 `b0688a8b…`). Existing records are identical before and after, apart from the new column: 41 sessions, 334 answers and 3 unit states. No pupil has a second start. Browsers can neither read the new tables and views nor call the six new functions.
- **Edge Functions.** Each matched the repository before the deploy, then was deployed and read back. Every file matches the merged source, and each sign-in setting is unchanged. Each function starts and refuses a request without sign-in.
- **Website.** Required CI passed on the merged commit. `www.haiedu.am` serves `870a1c17`, and `haiedu.am` redirects to it (read at 09:49 UTC).

| Function | Before | Now | Files read back |
| --- | --- | --- | --- |
| `start-learning-session` | 40 | 41 | 13 of 13 |
| `get-student-dashboard` | 36 | 37 | 12 of 12 |
| `get-mastery-check-status` | 26 | 27 | 9 of 9 |
| `get-chapter-mastery-lifecycle` | 17 | 18 | 9 of 9 |
| `get-remediation-help` | 26 | 27 | 9 of 9 |
| `get-session-item` | 30 | 31 | 11 of 11 |
| `submit-answer` | 33 | 34 | 15 of 15 |
| `get-teacher-student` | 27 | 28 | 9 of 9 |
| `get-teacher-dashboard` | 35 | 36 | 12 of 12 |
| `manage-school-academic-year` | 9 | 10 | 5 of 5 |
| `manage-institutional-teacher-class` | 9 | 10 | 5 of 5 |

`submit-answer` also uses `types.ts`, which holds only type definitions, is not part of the running code and did not change.

Not checked: any page with a signed-in admin, teacher or pupil, and any changing action on the live site. The automatic review reported no findings on the first commit (`4ac80a99`); the second changes only test downloads and their notes. No one else reviewed it.

To undo: return the website and the 11 functions to their previous versions first, then run `restore.sql`. It refuses once a pupil has a second start.

## Problem

A school admin can place a pupil in the same grade again. If the class uses the same programme release, the pupil's earlier progress still counts. The [rollover policy](academic-year-rollover-localization-policy.md) (section 11) says the opposite: prior-year evidence "never automatically satisfies new-year mastery".

| What the pupil meets | Cause in the database |
|---|---|
| The starting check counts as done | One completed starting check per pupil, programme and unit; the launcher returns the old one |
| Skills already count as ready | `student_skill_mastery_by_release` is keyed by release, pupil and skill; `governed_skill_ready` also reads old answers |
| Passed units stay passed; used final-check attempts stay used | `chapter_mastery_states` is keyed by pupil, release and unit |
| Some checks have no unseen questions left | Audio and shared-text questions, and fixed final-check forms, are refused once seen |

The last row means that removing the one-check rule alone would not work. In 6 of 24 live units every starting-check form contains once-only questions. Eight of 24 final checks use three fixed forms, and a pupil who used all three attempts has seen all three.

**Exposure when this was written:** no school has saved a placement, a transfer or a pupil added from the school list. One pupil record has enrolments in the same programme in two schools' years; whether that is a test account was not checked.

## Options

| Option | For | Against |
|---|---|---|
| A. Warning only on the Pupils page | Small; no database change | Informs the admin but the pupil still cannot start again |
| **B. Numbered course starts** | Earlier work stays intact and separate; affects only repeaters | Largest change: touches the learning core |
| C. New programme release every year | Separates skills and unit results without new keys | Starting checks are still blocked across releases; needs a full release of every unit each year |
| D. Clear old progress when a pupil repeats | Simple | Breaks the rule that history is never overwritten |

**Recommendation: A first, then B.**

## Option B

1. A pupil has a numbered start for each programme. Everything existing is start 1.
2. Skill progress, unit state, starting checks and final-check attempts carry the start number, and their one-per-pupil rules become one per start.
3. Learning, readiness and dashboards read only the current start. Earlier starts remain readable as history.
4. A new start is created when a pupil recorded as repeating joins a class in the new year, by any route, before any work there. It is created once.
5. Once-only questions are judged within the current start.
6. The core stores only pupil, programme and start number, with no subject or grade assumption.

Scope after the full audit: 25 existing database functions, three existing views and 11 Edge Functions change. See [the build](#steps-2-and-3-the-build).

### Cases to handle

- **Repeating after changing school.** The new school has no previous year for the pupil, so the placement is recorded as "placed", not "repeated". The admin needs an explicit choice there.
- **Changing school during a year** keeps progress.
- **Decision corrected later.** Before the pupil works, the start can be withdrawn. After that it needs a deliberate correction, never deletion.
- **Unfinished work** from the earlier start stays in history and is not resumed.

### Delivery

1. Warning on the Pupils page (website only).
2. Database package, tested with a full simulated repeat year, a promoted pupil, a mid-year transfer, erasure and undo.
3. Functions, then pages. Each production step is approved separately.

The undo package can work only until the first pupil has a second start.

## Decisions by John, 26 December 2026

1. A repeating pupil may see last year's questions again.
2. A pupil who changes school during a year keeps their progress.
3. Only the pupil's own school admin sees that there is an earlier start, for now.

## Step 1: the warning

When an admin chooses the same grade again on the Pupils page, a note under the pupil says that, if the class uses the same programme, last year's progress continues: passed units stay passed and a finished starting check cannot be done again. It appears for next year's plan, for a saved decision and when changing a class after the new year has started. It informs and does not block. No service or database change.

Limit: the note needs the pupil's grade in this school last year. It does not appear for a pupil who came from another school over the summer.

**Verification (made-up accounts, local):** four new browser tests cover desktop, phone and 200% text; all four fail on the previous page. The standard run passes 2,349 of 2,349. The full browser run passes 1,393 of 1,394. The one failure is in the teacher's sent-work list (`teacher-workspace-routes`), which sometimes requests its three lists twice when the machine is busy. It passes on its own and also occurs on `main` without this change (2 of 30 runs under load), so it is not caused by it. It is not fixed here.

**Affected production QA:** `sprint-14-actions-qa` and `sprint-14d-analytics-qa` depend on this page's code. Neither script opens the changed controls, so neither needed a change. Production QA not run (paused by owner). Owner usability acceptance: not given.

The Armenian wording is new and has not been read by John.

**Release, 26 December 2026:** John approved the merge. [PR 616](https://github.com/johnvanesyan-arch/HaiEdu/pull/616) merged as `645e4c2b`; both domains serve it. The first CI run on `main` failed in one job because a storage test image could not be downloaded, before any check ran. The failed job was run again once and everything passed. The step 2 and 3 pages replace this warning.

## Steps 2 and 3: the build

**What the school sees.** When the admin chooses a grade the pupil was in last year, or has already worked in, the Pupils page asks how the pupil starts the year:

- **Start again:** the pupil does the starting check and the units again. Earlier work is not deleted.
- **Carry on with earlier progress:** passed units stay passed.

“Start again” is preselected when the school newly chooses last year's grade. A pupil who comes from another school is set to carry on unless the school chooses otherwise. A pupil who starts again is marked in the list. The choice can be corrected until the pupil does any work that year; after that the page says why it cannot.

**What happens to the pupil.** Nothing until they join a class of the new year, by any route. Then every unit of that programme is new: starting check, practice, skills, final-check attempts and required review. Last year's questions may appear again. Last year's sessions and answers are not changed, and unfinished work from then takes no more answers.

**How.**

| Part | Change |
|---|---|
| Database: `supabase/releases/repeat-year-1` | A numbered start per pupil and programme; no record means the first start. Sessions and unit states carry the number, and their one-per-pupil rules become one per start. Skill totals of the earlier start are kept in a private table and return exactly if the choice is withdrawn |
| Edge Functions | `start-learning-session`, `get-student-dashboard`, `get-mastery-check-status`, `get-chapter-mastery-lifecycle`, `get-remediation-help`, `get-session-item`, `submit-answer`, `get-teacher-student`, `get-teacher-dashboard`, `manage-school-academic-year`, `manage-institutional-teacher-class`. `manage-institutional-teacher-class`, `manage-school-academic-year`, `submit-answer` and `get-session-item` change only through shared files |
| Website | The question on the Pupils page, in place of the warning |

The core stores pupil, programme, number and year only; no subject or grade is assumed.

**Release order:** database, then the 11 functions, then the website. The functions read new database views, so they must not be deployed first. Until the website is live no page sends the choice, so no pupil starts again. The undo package works until the first pupil has a second start and refuses afterwards.

### Verification (made-up accounts, local)

| Check | Result |
|---|---|
| Simulated repeat year, `tests/repeat-year-integration.py`, now in CI | All ten checks pass. Real learning calls: starting check, practice, final check, then the same again next year. Also a pupil who carries on, a move to another school, correcting the choice, a choice and a first step at the same moment, two teachers adding the class at once, erasing a pupil, exact undo and reinstall |
| Units without an assessment policy (such as Physics 7 Unit 1) | Their starting check, final check and required review are covered in the same test, by calling the database functions directly |
| Real functions with a browser, `run-local-staging.py` | All nine journeys in CI pass, including starting check, practice, final check and required review. The database there is not in hosted order, so the four new views are simple stand-ins; no pupil in these journeys repeats a year |
| Standard and browser tests | 2,351 of 2,351 and 1,394 of 1,394 |

Not checked: the Edge Functions together with a repeating pupil in one run, a signed-in school admin or pupil, and speed with a large school. Older manual rehearsal scripts that start `start-learning-session` on a database without this package will now fail; they are not part of CI and were not changed.

**Test image downloads.** On 26 December one registry refused a test image twice, on `main` and on this pull request, before any database check ran. The tests now take turns with the publishers' second registry. The image is fixed by its digest in both, so its content cannot differ. With the first registry blocked, the repeat-year and gateway tests pass.

### Limits

1. Teachers and pupils see only the current start. They are not told that an earlier one exists.
2. The count of a pupil's stored data on the privacy page does not include the saved earlier skill totals. Erasure does remove them.
3. The start is per programme. A new programme release in the new year is not affected.
4. All earlier-year units restart together; one unit cannot be chosen.

### Production QA audit

**Affected production QA:** `english-unit1`, `english-unit2` and `english-unit3-pilot-read-acceptance`, `chapter-iii` to `chapter-vi-pilot-read-acceptance`, `mobile-browser-qa`, `resource-assignments-acceptance`, `teacher-feedback-acceptance`, `sprint-14-actions-qa`, `sprint-14d-analytics-qa`. `chapter-ii-pilot-read-acceptance`, `sprint-15a3-authenticated-qa`, `teacher-loading-rollout-acceptance` and `teacher-performance` load only the shared wording file. No script opens the changed controls, and learning is unchanged for a pupil on their first start, so no script needed a change. Production QA not run (paused by owner). Owner usability acceptance: not given.

The Armenian wording of the question, both answers, the mark in the list and the refusal is new and has not been read by John.
