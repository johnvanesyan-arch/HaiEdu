# Staff changes, phase 2: giving a class to another teacher

Date: 25 December 2026. Status: **built on a branch and tested locally. Not installed, not deployed, not merged.** John approved building part C of the [proposal](staff-changes-proposal-20261224.md#part-c-giving-a-class-to-another-teacher), option 1: the class keeps its teaching record and only its teacher changes.

## What changes

| Who | Before | After |
|---|---|---|
| School admin, teacher page | No way to change a class's teacher | “Hand over” inside each open class. The admin chooses a teacher, reads what will change and confirms |
| School admin, nobody qualifies | – | The page says to add the subject to another teacher first |
| School admin, “End work” | Allowed with open classes, which stopped the students' work | Refused while a class is open. The page says how many are open and what to do |
| School admin, “Archive” | No warning about open classes | The confirmation says that students cannot work until access is restored or the class is handed over |
| New teacher | – | Sees tasks, writing, submissions, reviews and published materials of the class, and can review, correct and cancel earlier work |
| Old teacher | – | Loses the class at once. Earlier reviews keep their name |
| Students | – | Nothing changes: same enrolment, open work, sessions, results and materials |

A teacher qualifies if they are active in the same school, their account is active and they have the class's subject.

The old teacher's unused student invitations and join codes for the class are cancelled. Invitations sent by the admin stay. Each handover is recorded with both teachers, the admin and the time; the record cannot be edited. A wrong handover is corrected by handing the class back.

## Found while building, not in the proposal

1. **Unfinished review.** A submission could have only one review draft, so the old teacher's draft would have blocked the new teacher. Each teacher now has their own draft.
2. **Unpublished new version of a material.** It would have blocked changes to the published one. It stays private and no longer blocks.
3. **Published materials.** Students would have lost those published by the old teacher. They stay with the class.
4. **A second way to end a teacher.** The general “end membership” service also reaches the new refusal, so it cannot be used to avoid it.

## Production changes, each needing separate approval

1. Install `supabase/releases/staff-changes-2/forward.sql`: one private table, five new functions, nine replaced functions and two changed keys on the review tables. It changes no user data and stops if the live source differs from what was read on 24 December.
2. Deploy `manage-school-teacher`, `manage-institutional-membership` and `manage-admin-account`. The last one loses its unused `reassign_class` action. Compare each live bundle with the source first and read it back afterwards.
3. Merge the pages.

The present pages keep working after step 1, except that ending a teacher with an open class shows the general failure message until step 3. The new pages offer no handover until steps 1 and 2 are done. No shared Edge Function file changed.

`restore.sql` undoes step 1. It refuses once any class has been handed over, because the old functions would hide that class's earlier work from its new teacher.

## Verification

- `tests/class-handover-integration.py`, on a disposable local copy with real Postgres, now also in CI. It covers install, failed install, undo and rights; wrong role, school, subject and suspended or archived teachers; a changed class; two handovers at once and one during a student's save; every kind of class work before and after; private drafts; handing back; and ending a teacher.
- Server function tests with a simulated database, and browser tests with made-up accounts.
- Pages viewed at 1280 and 390 pixels and at 200% text. A sideways scroll at 200% on a phone was found and fixed.
- Results: 2,323 standard tests and all 93 browser test files pass; two of the files first ran past a local time limit on a busy machine and passed in full alone. The `dashboards` and `teacher-workspaces` local journeys pass. The other seven journeys were not run for this change; CI runs them on a pull request. The four new browser tests fail on the previous source.

The SQL functions are not subject-, grade- or programme-specific.

Affected production QA: `sprint-14-actions-qa` uses the changed functions and page; `sprint-14d-analytics-qa` loads changed files. No script change: the run archives its own class before it ends the teacher, and the stale-preview refusal still comes first. Production QA not run (paused by owner).

Owner usability acceptance: not given.
