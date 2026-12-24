# Teacher action lock fix, 23 December 2026

**Installed in production on 23 December 2026, 17:49 UTC, with John's approval. Reviewing a submission and sending a writing assignment were then confirmed live. Sending a teacher-made task and simultaneous live use were not.**

## Problem

Everyday teacher actions ask for the global transition lock in exclusive mode and fail at once if anyone else holds it. Any open dashboard or student save, even in another school, can refuse them, and a running teacher action can refuse a student. This was reproduced locally. No refused teacher action was found in the last 24 hours of production logs.

## Change

[forward.sql](../supabase/releases/sprint-18-teacher-action-locks/forward.sql) makes these actions take the shared lock of their own class programme, the route written work already uses.

| Area | After |
| --- | --- |
| Teacher tasks: drafts, source files, sending, review queue, review, cancelling | Own programme, shared |
| Writing and resource assignments: every teacher action | Own programme, shared |
| Class materials: teacher actions, and the student library | Own programme, shared |
| Materials context list and the saved-comments library | Shared read lock used by student work lists |
| Class, roster, account, privacy and platform-material administration | Unchanged, global exclusive |
| Missing, malformed or conflicting class, release or unit | Unchanged, global exclusive |

- The class, release and unit must resolve to one programme. Existing row guards still check every row written, and the installer refuses to run if those guards or the shared entry function have changed.
- One teacher's own draft, source file and sending steps now wait for each other. Without this, opening a source PDF while its draft saves can deadlock; the regression fails with a deadlock when this line is removed.
- Sixteen function bodies change: the public and private forms of eight services. Sixteen recorded binding hashes are updated.
- No table definition, trigger, grant, Edge Function, web page, content or learner data changes. The behaviour is the same for every subject and grade.

## Installation record

At 17:48:41 UTC all sixteen starting hashes and five guard hashes matched and no advisory lock or active client query was present. The last site request was at 17:24:26 UTC. The only running workflow was this pull request's own CI, which does not use production. The installer ran once as migration `20261223174939`, moving the ledger from 224 to 225 entries.

Readback at 17:49:59 UTC matched: 16 of 16 function hashes, 16 of 16 binding hashes, 7 Auth triggers, 309 application guards, no browser role access and no advisory locks left behind. No database errors were logged between 17:45 UTC and the readback. 
## Live check

John used the live site after the installation. Production logs and records show:

- two versions of a review published at 17:59:34 and 17:59:50 UTC, both stored;
- one writing assignment sent to a class at 18:04:16 UTC and stored;
- no `curriculum_transition_busy` error or deadlock between the installation and 18:04 UTC.

Two requests were refused, neither by a lock. At 17:58:52 UTC a student work list returned 403 in the same second as a sign-out, which is the likely cause. At 18:00:07 UTC a further change to the published review was refused because its required reason was empty; the change is stored as an unpublished draft.

No teacher-made task was created or sent after the installation. The review and the sending did not overlap student requests, so simultaneous use is verified locally only.

## Local evidence

[The regression](../tests/teacher-action-locks-integration.py) uses an owned PostgreSQL 17 stack on Auth v2.200.0, the production version. Nine synthetic students worked and loaded dashboards while two teachers authored, sent, cancelled and listed work. Calls were deliberately started together, so these are not expected production rates.

| Same lesson | Before | After |
| --- | --- | --- |
| Teacher actions completed | 0 | 108 |
| Teacher actions refused | 60 | 0 |
| Student actions and page reads refused | 0 | 0 |
| Students who submitted | 9 of 9 | 9 of 9 |

Fewer actions were attempted before the fix because later steps need the earlier ones to succeed. A separate check held a teacher action open: a student save was refused before the fix and accepted after it.

The regression also checks:

- 25 everyday requests are refused during another dashboard before the fix and complete after it;
- the full cycle works: attach a PDF record, send, return, resubmit, review, cancel and withdraw;
- cancelling against saving or submitting, sending twice, publishing twice and saving one draft in two tabs each keep one correct result;
- teacher actions exclude curriculum changes, including all four commit entries, and class, roster, account and privacy writers;
- another teacher's work stays inaccessible, and malformed or platform-material requests stay strict;
- a late failure leaves nothing installed, the undo is exact, and earlier undos refuse to run out of order.

Both earlier lock regressions, the managed Auth integration and `npm test` (2,296 tests) also passed. The new regression is in the CI workflow file.

Read-only production checks on 23 December found that all sixteen starting hashes match. All 64 drafts, 192 materials, 243 teacher assignments and 2 submissions resolve to exactly one programme.

## Remaining limits

- Creating, renaming, activating or archiving classes, joining or leaving a class, account changes and platform-material administration keep the exclusive lock.
- Some learning functions, including lesson audio and older answer and session-start functions, also keep the exclusive lock. They were not analysed for this fix.
- Real PDF bytes, hosted latency and class-sized production load were not tested.

## Install steps used

Step 6 is partly complete; see the live check above.

1. Confirm that no other agent or workflow is releasing and the site is quiet.
2. Check that the sixteen starting hashes and five guard hashes still match.
3. Apply `forward.sql` unmodified once, as migration `sprint18_teacher_action_locks_forward`: `83d108dce4d9e59002c097273ad448bb21dde7732c69835294379824ab36c6aa`.
4. On `teacher_action_lock_install_busy`, nothing changed. Get agreement before another attempt. Stop on any other error. After a timeout, read the migration history and function hashes before doing anything else.
5. Compare all sixteen function hashes with the `after_hash` values, and confirm 7 Auth triggers and 309 application guards.
6. John sends a task as a teacher while a student page loads, then reviews a submission. Check the logs for `curriculum_transition_busy` and deadlocks.

Undo, with separate approval: [restore.sql](../supabase/releases/sprint-18-teacher-action-locks/restore.sql), `8c8070152d2c6cc36e181fca1865c47007d8d8f2d9bf93fb84ccd8b431ed706d`. Run it before the submission and student work undos.

Affected production QA: none of the scripts need changes. After release, targeted teacher task, assignment and materials runs are recommended. Production QA not run (paused by owner). Owner usability acceptance: not given.
