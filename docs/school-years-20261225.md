# School years: next year, moving up and changing school

Date: 25 December 2026. Status: **built and tested locally. Not installed, deployed, merged or released.**

John's decisions after the [stage 2 review](stage-2-school-years-review-20261225.md): Sprint 18.5 stays unreleased and its handover and dispute page is dropped. These are built small on today's pages: preparing next year early, adding existing pupils without invitations, moving pupils up a grade, and moving pupils between schools. School-assisted account recovery is on hold. Results by year are decided in stage 3.

## What changes

| Who | Before | After |
|---|---|---|
| School admin, School year | A year could only be opened, and it opened at once | Next year is prepared while this year runs. It starts only when the admin says so, after this year has ended and the effects are shown |
| School admin, Pupils (new page) | No list of pupils | Pupils by class. For next year: up a grade, same grade, another grade, leaving, or not decided. During the year: change the class, end access |
| School admin, Pupils | A pupil could not change school | One school offers the move and gets a code. The other school's admin enters the code. Nothing changes until then |
| School admin, Home | — | Reminders: prepare next year (60 days before the end), start the prepared year, answer a waiting move |
| Teacher, class invitations tab | An e-mail or code for every pupil in every class | Pupils the school placed in the same grade can be ticked and added |
| Student, Home without courses | "Join a class" | The school and class. If the grade has no published subject, the page says so |

Rules kept by the database:

- Only an active admin of the school can do this, and only for that school.
- A second admin's older screen cannot overwrite a newer decision.
- Starting ends school access only for pupils marked as leaving. Undecided pupils stay and can be placed later.
- An offer shows the other school no pupil name. Ten wrong codes close it. It expires after 14 days. The person who offered cannot also accept.
- Work and results stay with the school and class where they were made. No pupil account is created, copied or deleted.
- No released database function or table is changed. The package can be undone until a school uses it.

## Known limits

1. **Same course again.** Progress is stored once per pupil, programme release and unit. A pupil who repeats a grade, or who moves to a school using the same programme, continues with the earlier progress: passed units stay passed, and a finished diagnostic cannot be repeated. This differs from the [rollover policy](academic-year-rollover-localization-policy.md) for repeaters. Moving up to another grade is not affected. This comes from the code and database rules and was not run as a full repeat year.
2. **Grade 8.** Only grade 7 has published programmes. Pupils can be moved to grade 8, but teachers cannot open classes there until a programme is published. The admin and the pupil are both told.
3. Unfinished work at the end of a year stays in history. There is no step that asks what to do with it.
4. A pupil's privacy export does not list the new class placements or moves between schools yet.
5. A pupil added from the school list also gets an already used invitation record, because the released class rules require one.
6. A phone shows the school admin menu in two rows, because there are now five items.

## Parts

- Database package: `supabase/releases/school-years-1` (four private tables and the functions that use them).
- Edge Functions to deploy after the package: `manage-school-academic-year`, `manage-institutional-teacher-class`, `get-student-classes`, `get-school-performance-analytics`. The new shared file `_shared/school-year-actions.mjs` is used only by the first two.
- Release order: database package, functions, then pages. The current pages keep working with the new functions.

Scope under the subject-neutral policy: shared core. Grades and programmes come from the published data; no subject, grade or language rule is fixed in the code.

## Verification

All checks use made-up accounts.

| Check | Result |
|---|---|
| Database rehearsal (`tests/school-years-integration.py`, now in CI) | All 9 checks pass: install and undo, rights, preparing, decisions, two starts at once, adding pupils, transfers, two acceptances at once, account removal |
| Standard tests | 2,349 pass |
| Browser tests, all 94 files | 1,390 pass. Two files first ended with an error because their test setup did not know the new school-list request. After correcting the setup, both files and every file sharing it pass |
| New browser regressions | 9: preparing, starting, this year's changes, arriving from another school, three page sizes, the teacher's list, the student message |
| Widths | School admin screens do not scroll sideways at 1280 and 390 pixels, and at 320 pixels with 200% text. The teacher's list and the student message were viewed at desktop width only |
| Build, wording and QA trigger checks | Pass |

Not checked: Edge Functions running against a real server, a signed-in check on production, speed with large schools, and an independent review.

Affected production QA: `sprint-14-actions-qa`, `sprint-14d-analytics-qa` (both load the new file and call changed functions). Their scripts do not use the changed controls; the browser guard allows the new reads and still refuses the new changes. Production QA not run (paused by owner).

Owner usability acceptance: not given.

## Production QA audit

A class without pupils opens on Invitations, which now reads the school's list. The production QA scripts block every request they do not know, so they would have reported a false failure. The scripts now allow that one read (`classPupilReadAllowed`); adding pupils stays blocked and is tested.

- Scripts updated: `sprint-14-actions-qa`, `mobile-browser-qa`, `teacher-feedback-acceptance`, `teacher-performance`, `teacher-loading-rollout-acceptance` (runs the teacher performance script), `resource-assignments-acceptance`, `chapter-vi-pilot-read-acceptance`, `english-unit1-pilot-read-acceptance`, `english-unit2-pilot-read-acceptance`.
- Fixture expectation or trigger list updated: `sprint-14d-analytics-qa`.
- Load a changed shared file only: `sprint-15a3-authenticated-qa`, `chapter-ii` to `chapter-v`, `english-unit3`.

These scripts were checked by unit tests and syntax only. Production QA not run (paused by owner).
