# Student submission lock fix, 23 December 2026

**Installed in production on 23 December 2026, 15:01 UTC, with John's approval. One live student submission succeeded afterwards.**

## Problem

A student opening, saving or submitting a teacher task asks for the global transition lock in exclusive mode and fails at once if anyone else holds it. Every dashboard holds it in shared mode, so any student's dashboard, even in another school, can refuse another student's save. Opening an assigned writing task or resource has the same conflict.

This was reproduced locally. No refused save or submission has been confirmed in production logs, and the number affected there has not been measured.

## Change

[forward.sql](../supabase/releases/sprint-18-task-submission-locks/forward.sql) makes these student actions take the shared lock of their own programme, as written work already does.

| Student action | Lock before | Lock after |
| --- | --- | --- |
| Open, save or submit a teacher task; upload or open its files; open its source file | Global, exclusive | Own programme, shared |
| Open an assigned writing task or resource | Global, exclusive | Own programme, shared |
| Anything with a missing, malformed or unknown task or enrollment | Global, exclusive | Unchanged |
| All teacher actions | Global, exclusive | Unchanged |

- The delivered item and the student's enrollment must resolve to one and the same programme. Otherwise the exclusive lock is kept.
- The existing row guards still check the programme of every row written. The installer refuses to run if those guards have changed.
- Seven function bodies change: `private.ct_native_entry` and the public and private forms of the three assignment services. Six recorded binding hashes are updated to match.
- No table definition, trigger, grant, Edge Function, web page, content or learner data changes. The behaviour is the same for every subject and grade.

## Installation record

At 15:01:15 UTC all seven starting hashes and four guard hashes matched, no advisory lock or active client query was present, and no workflow was running or queued. The last site request was at 14:40:45 UTC. The installer ran once as migration `20261223150144`, moving the ledger from 223 to 224 entries.

Readback at 15:02:34 UTC matched: 7 of 7 function hashes, 6 of 6 binding hashes, 7 Auth triggers, 309 application guards, no browser role access and no advisory locks left behind. No database errors were logged between 14:40 UTC and the readback. 
The owner then sent a new text task as a teacher at 17:01:45 UTC and submitted it as the student. Logs show the student's open, save and submit calls at 17:03:54, 17:04:01 and 17:04:01 UTC. All returned 200 in 354 to 415 ms and no database error was logged. The database holds one submission for that student, its content matches the saved work, and no advisory lock was left behind.

These calls did not overlap a dashboard or another student, so the overlap this fix addresses is verified locally only.

## Local evidence

[The regression](../tests/task-submission-locks-integration.py) uses an owned PostgreSQL 17 stack on Auth v2.200.0, the production version. Nine synthetic students in one class opened and saved a task eight times and then submitted it, while their dashboards and work lists loaded. Calls were deliberately started together, so these are not expected production rates.

| Nine students together | Before | After |
| --- | --- | --- |
| Open, save and submit actions refused | 143 of 153 | 0 of 153 |
| Students who submitted | 0 of 9 | 9 of 9 |
| Dashboard and work list reads refused | 263 | 0 |

The regression also checks:

- every accepted save and submission is stored once, in the right student's row;
- two devices saving at once give one success and one conflict, and a repeated submission returns the same receipt;
- stale and late writes are rejected as before, and PDF metadata can be reserved, confirmed and submitted;
- student actions and curriculum changes to the same programme exclude each other, including all four commit entries, and teacher task actions cannot overlap a student save;
- unknown, malformed and teacher requests stay strict, and other students' work stays inaccessible;
- a late failure leaves nothing installed, the undo is exact, and the earlier student work undo refuses to run out of order.

The student work lock regression, the managed Auth integration and `npm test` (2,296 tests) also passed. Both lock regressions are in the CI workflow file. CI has not run on this branch.

Read-only production checks on 23 December found that all seven starting hashes and six bindings match and that replacement gives the expected result hashes. All 63 task deliveries, 68 writing assignments, 188 resource assignments and 6 enrollments resolve to exactly one programme.

## Remaining limits

- Teacher actions, such as creating, assigning and reviewing tasks, keep the exclusive lock and can still be refused while students are active. A student action can also be refused while a teacher action runs. The student can retry.
- File bytes, a real PDF source file, hosted latency and class-sized production load were not tested.

## Install steps used

All steps are complete.

1. Confirm that no other agent or workflow is releasing and the site is quiet.
2. Check that the seven starting hashes still match.
3. Apply `forward.sql` unmodified once, as migration `sprint18_task_submission_locks_forward`: `b692400ebdc2a751a58a859890e30f10ba8131169adef3a0217a12f2a71fc662`.
4. On `task_submission_lock_install_busy`, nothing changed. Get agreement before another attempt. Stop on any other error. After a timeout, read the migration history and function hashes before doing anything else.
5. Compare all seven function hashes with the `after_hash` values, and confirm 7 Auth triggers and 309 application guards.
6. John opens, saves and submits a teacher task as a student. Check the logs for `curriculum_transition_busy`.

Undo, with separate approval: [restore.sql](../supabase/releases/sprint-18-task-submission-locks/restore.sql), `d162a824595eded7234a554f0c6a710a40e6f3b1a18ed755955be4ff9a48641c`. Run it before the student work undo.

Affected production QA: none of the scripts need changes. After release, a targeted student task run is recommended. Production QA not run (paused by owner). Owner usability acceptance: not given.
