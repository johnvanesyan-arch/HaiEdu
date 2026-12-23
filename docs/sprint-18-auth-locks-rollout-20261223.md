# Sign-in lock fix: production rollout runbook, 23 December 2026 UTC

**Installed in production on 23 December 2026, 14:18 UTC, with John's approval. One real student sign-in succeeded afterwards. Simultaneous sign-ins are not yet verified.** Background: [Sprint 18 sign-in locking fix](sprint-18-auth-locks-20261213.md).

## What was installed

One database change, [forward.sql](../supabase/releases/sprint-18-auth-locks/forward.sql), merged in [PR #591](https://github.com/johnvanesyan-arch/HaiEdu/pull/591). SHA-256 `834e7257497b6c9bd97b0bb9d0af6e6fe830fd6b35a834919f6e6f426ab6c956`. It replaces three private functions and adds one private function and one empty private table. It changes no learner data, curriculum content, Auth table, permission, Edge Function or browser file.

It applies to every school, subject and role. It does not address the unexplained timeouts of [13 December](auth-timeouts-20261213.md).

## Installation record

Preconditions were repeated at 14:14 UTC and matched. No release workflow was running or queued and the 14:15 scheduled jobs had passed. The installer ran once and Supabase recorded migration `20261223141813`, moving the ledger from 221 to 222 entries.

Readback at 14:18:25 UTC matched the expected result: 4 of 4 function hashes, the empty fence table with row-level security, 7 Auth triggers, 309 application guards, no runtime role access to the new objects and no advisory locks left behind.

The owner reported a working sign-in. Logs show one student password grant at 14:20:01 UTC returning 200 in 1.2 seconds, followed by the dashboard, a question read and sign-out, all successful.

Still open: several people signing in at the same moment.

### Separate student work conflict

At 14:20:05 UTC, four database calls made while loading the student page failed with `55P03` / `curriculum_transition_busy`: `service_teacher_task_student_work`, `service_writing_assignments`, `service_resource_assignments` and `service_student_assignment_activity`. The outer `get-student-work` request seen in the logs still returned 200, so the page may show work as unavailable.

All four errors come from `private.ct_native_entry` requesting the global exclusive lock. This installer does not change that function or `private.ct_gate_global`, and the [13 December investigation](student-loading-20261213.md) recorded the same error on the inbox. All four calls overlapped the same student's 898 ms dashboard call. That call is the likely competitor, but the lock holder was not captured. The sign-in fix does not address this conflict.

## Evidence before installation, 23 December

| Check | Result |
| --- | --- |
| Package hashes against the [recorded evidence](evidence/sprint-18-auth-locks-20261213.json) | Match |
| Installer preconditions, read-only in production | All catalogue checks pass: `postgres` on 17.6, 10 of 10 pinned functions, 7 Auth triggers, 3 guard types at 2 Auth and 103 application each, new objects absent, no advisory locks held |
| Auth version | Production runs v2.200.0. The 13 December evidence used v2.197.0 |
| Local rehearsal on v2.200.0 | [Managed Auth integration](../tests/managed-auth-profile-integration.py) passed all ten groups in a scratch copy, changing only the pinned Auth image |

The rehearsal reproduced the original conflict, then passed 12 concurrent sign-ins and a token refresh with the fix. It also verified refusal of all four curriculum commit paths, rollback of a failed install and exact restoration. The larger 100-sign-in comparison was not repeated on v2.200.0. CAPTCHA, hosted load and hosted capacity were not simulated. The repository still pins v2.197.0.

## Before installing

1. John approves this exact SQL hash for production and confirms that no other agent is merging or releasing.
2. Choose a quiet time with no class, content or administrator activity. Avoid the first two minutes after :00, :15, :30 and :45, when the two scheduled database jobs run.
3. Repeat the precondition checks. Stop on any difference.

## Install

Apply the unmodified file once through the Supabase migration channel, named `sprint18_auth_locks_forward`. It is one transaction limited to 15 seconds and refuses to run if a writer is active or the functions have changed.

- `auth_lock_install_busy`: nothing changed. Wait for a quieter moment and get John's agreement before another attempt.
- Any other error: stop and report.
- Timeout or no response: do not retry. Run the check below and read the migration history first.

## Verify

```sql
WITH pins(sig,h) AS (VALUES
 ('private.ct_gate_programme(uuid,boolean)','f5e418324d47871c701728a203e0858452e1bf2dbe4e25d27c9647263a6bb531'),
 ('private.ct_writer_statement_guard()','678008997df1de4f2a9beb46f6fbc61f9b49caea996f0aef1c7acb6f5c6314a0'),
 ('private.ct_writer_row_guard()','4648908f1c8c7db07c1bc74ca19a528cb1640b05a0c49603a80b881abe49b2de'),
 ('private.ct_gate_auth(boolean)','a9102b1ee4e345a391b99d4940866c0c5081ef1fd713aac76560defd20669adb'))
SELECT
 (SELECT count(*) FROM pins JOIN pg_proc p ON p.oid=to_regprocedure(sig)
   WHERE p.proowner='postgres'::regrole AND p.prosecdef AND 'search_path=""'=ANY(p.proconfig)
   AND encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')=h) AS functions_expect_4,
 (SELECT count(*) FROM pg_class WHERE oid=to_regclass('private.ct_auth_transition_fence')
   AND relrowsecurity AND relowner='postgres'::regrole) AS fence_expect_1,
 (SELECT count(*) FROM pg_trigger WHERE tgrelid IN ('auth.users'::regclass,'auth.sessions'::regclass)
   AND NOT tgisinternal AND tgenabled='O') AS auth_triggers_expect_7,
 (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgenabled='A'
   AND tgname IN ('000000_ct_gate_statement','000000_ct_gate_before','zzzzzz_ct_gate_after')) AS app_guards_expect_309,
 (SELECT count(*) FROM supabase_migrations.schema_migrations
   WHERE name='sprint18_auth_locks_forward') AS migration_expect_1;
```

Then John signs in with one normal account and confirms the dashboard loads. Next, several people sign in within a few seconds of each other. Check the logs for HTTP 500 or `curriculum_transition_busy`, separately from HTTP 504 timeouts. Do not use the designated QA students by hand.

## Undo

[restore.sql](../supabase/releases/sprint-18-auth-locks/restore.sql), SHA-256 `246fa1ac516bf2bdc5e5df88f7315aca0a7c67faaec92aed15148150b131c059`, returns the exact original functions and removes the two new objects. It needs separate approval and brings back the lock conflict. If nobody can sign in after installation, request that approval immediately.

Affected production QA: none. Production QA not run (paused by owner). Owner usability acceptance: not given.
