# Student work lock fix, 23 December 2026

**Installed in production on 23 December 2026, 14:38 UTC, with John's approval. One live student page load succeeded afterwards.**

## Problem

At 14:20:05 UTC on 23 December, one student's page load produced four `55P03` / `curriculum_transition_busy` errors: the task, writing and resource inboxes and the activity summary. All four overlapped that student's dashboard call.

The dashboard holds the global transition lock in shared mode. The four reads request it in exclusive mode and fail at once if anyone else holds it. They need to exclude curriculum changes, which also use the shared mode, but they do not need to exclude other students.

## Change

[forward.sql](../supabase/releases/sprint-18-student-work-locks/forward.sql) lets these reads take the global lock in shared mode plus the compatible mode of the fence installed with the [sign-in fix](sprint-18-auth-locks-rollout-20261223.md). Every curriculum change already takes the conflicting mode of that fence.

- Nine function bodies change: `private.ct_native_entry`, the public and private forms of the three inbox services, and both activity functions. Eight recorded binding hashes are updated to match.
- Only the `inbox` action and the activity summary change. Every other action keeps the exclusive lock.
- No table definition, trigger, grant, Edge Function, web page, content or learner data changes. The behaviour is the same for every subject and grade.
- If the sign-in fix is ever restored first, these reads return to the exclusive lock automatically.

## Installation record

At 14:38:00 UTC all nine starting hashes and both sign-in fix hashes matched, no advisory lock was held, and no workflow was running or queued. The last site request was at 14:20:20 UTC. The installer ran once as migration `20261223143852`, moving the ledger from 222 to 223 entries.

Readback at 14:39:20 UTC matched: 9 of 9 function hashes, 8 of 8 binding hashes, 7 Auth triggers, 309 application guards, no browser role access and no advisory locks left behind. No database errors were logged in that interval.

The owner then reported that the student work list loads. Logs show one page load at 14:40:43 UTC. All four work reads returned 200 in 118 to 348 ms and no database error was logged. Request timestamps and durations indicate that the three inbox reads overlapped the 950 ms dashboard call, the condition that failed at 14:20. The activity read started after it. No new password sign-in appears in that interval, and simultaneous use by several students remains unverified.

## Local evidence

[The regression](../tests/student-work-locks-integration.py) uses an owned PostgreSQL 17 stack with managed Auth roles. It passed on Auth v2.200.0, the production version, and now runs in the CI workflow file. CI has not run on this branch.

| Overlapping calls, 10 synthetic students | Refused before | Refused after |
| --- | --- | --- |
| Student work reads | 533 of 600 | 0 of 600 |
| Dashboards | 15 of 30 | 0 of 30 |
| Sign-in timestamp writes | 0 of 150 | 0 of 150 |

Calls were deliberately started together, so these are not expected production rates. Two students had a class and one writing assignment; eight had empty inboxes.

The regression also checks:

- inbox results are identical during a dashboard, and the reads write only the internal lock register;
- a curriculum change and a student read exclude each other in both orders, including the forward, rollback, first activation and promotion commit entries;
- other actions remain strict, and foreign sessions and browser roles are denied;
- a late failure leaves nothing installed, a second install is refused, and the undo is exact in either order with the sign-in fix.

The full `npm test` run passed 2,296 tests. The production function bodies were read back and match all nine starting hashes.

## Remaining limits

- **Opening, saving and submitting teacher tasks and other actions behind the exclusive lock can still be refused** when they overlap any other guarded activity. These paths write data and need a separate design. The number affected in production has not been measured.
- A student read is still refused during a curriculum change or an operation with unknown scope. The page then marks that source unavailable, as before.
- Task and resource inboxes were tested empty. Hosted latency and class-sized production load were not tested.

## Install steps used

1. Confirm that no other agent or workflow is releasing and the site is quiet.
2. Check the file hash, then apply `forward.sql` unmodified once, as migration `sprint18_student_work_locks_forward`: `d7bdcb4e198ff41ea2f4a4e5123bb18d3288784b20c4a439bc83b36462b18085`.
3. On `student_work_lock_install_busy`, nothing changed. Get agreement before another attempt. Stop on any other error. After a timeout, read the migration history and function hashes before doing anything else.
4. Compare all nine function hashes with the `after_hash` values in `forward.sql` and confirm 7 Auth triggers and 309 application guards.
5. Sign in as a student with assigned work, open the home page and check the logs for `curriculum_transition_busy`.

Undo, with separate approval: [restore.sql](../supabase/releases/sprint-18-student-work-locks/restore.sql), `4ed92ec48536c3757225040c7fc411e7b75f40b268f4db82046e76d9fa8dfdba`.

Affected production QA: none of the scripts need changes. After release, a targeted mobile and student inbox run is recommended. Production QA not run (paused by owner). Owner usability acceptance: not given.
