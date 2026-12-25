# Staff changes, phase 2: giving a class to another teacher

Date: 25 December 2026. Status: **[live](#release).** John approved building part C of the [proposal](staff-changes-proposal-20261224.md#part-c-giving-a-class-to-another-teacher), option 1: the class keeps its teaching record and only its teacher changes.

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

## Production changes

John approved each step separately, in this order:

1. Install `supabase/releases/staff-changes-2/forward.sql`: one private table, five new functions, nine replaced functions and two changed keys on the review tables. It changes no user data and stops if the live source differs from what was read on 24 December.
2. Deploy `manage-school-teacher`, `manage-institutional-membership` and `manage-admin-account`. The last one loses its unused `reassign_class` action. Compare each live bundle with the source first and read it back afterwards.
3. Merge the pages.

The earlier pages kept working after step 1, except that ending a teacher with an open class would have shown a general failure message until step 3. No shared Edge Function file changed.

`restore.sql` undoes step 1. It refuses once any class has been handed over, because the old functions would hide that class's earlier work from its new teacher.

## Verification

- `tests/class-handover-integration.py`, on a disposable local copy with real Postgres, now also in CI. It covers install, failed install, undo and rights; wrong role, school, subject and suspended or archived teachers; a changed class; two handovers at once and one during a student's save; every kind of class work before and after; private drafts; handing back; and ending a teacher.
- Server function tests with a simulated database, and browser tests with made-up accounts.
- Pages viewed at 1280 and 390 pixels and at 200% text. A sideways scroll at 200% on a phone was found and fixed.
- Results: 2,323 standard tests and all 93 browser test files pass; two of the files first ran past a local time limit on a busy machine and passed in full alone. The `dashboards` and `teacher-workspaces` local journeys pass. The other seven journeys were run only in CI, where they pass. The four new browser tests fail on the previous source.

## Release

All on 25 December 2026 UTC.

- **Database:** migration `20261225075759_staff_changes_2_forward`. The stored text equals `forward.sql` (sha256 `1e72dd45…`). All 14 function bodies and their rights, the new table with its rights and edit guard, and both review keys were read back and match. No curriculum binding is out of date. Teaching records (243, of which 129 active), enrolments (6), teacher material versions (192), reviews (3) and review drafts (2) are unchanged. No class had been handed over.
- **Edge Functions:** `manage-school-teacher` v9, `manage-institutional-membership` v9 and `manage-admin-account` v14, all requiring a signed-in caller. Before deployment the live versions matched `main` byte for byte; afterwards every file read back equals the source. Each starts, and refuses an unsigned request with 401.
- **Pages:** [PR 607](https://github.com/johnvanesyan-arch/HaiEdu/pull/607) merged as `9f43407c`. CI passed on the final branch commit `1587d317`. On the merged commit, which has identical code, the job `phase3-postgres-17` failed first and passed on its one re-run: the browser had lost its connection to the local test server. `haiedu.am` and `www.haiedu.am` serve the merged commit. All 2,171 published files match the merged source.
- **No independent review:** the automatic code review did not run, because its usage limit was reached.
- **Not checked on production:** a signed-in handover, and the refusal to end a teacher with an open class.

The SQL functions are not subject-, grade- or programme-specific.

Affected production QA: `sprint-14-actions-qa` uses the changed functions and page; `sprint-14d-analytics-qa` loads changed files. No script change: the run archives its own class before it ends the teacher, and the stale-preview refusal still comes first. Production QA not run (paused by owner).

Owner usability acceptance: not given.
