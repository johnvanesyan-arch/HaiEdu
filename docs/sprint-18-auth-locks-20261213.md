# Sprint 18 sign-in locking fix, 13 December 2026 UTC

**Tested locally. Production still uses the original Sprint 18 locks.** This shared database change covers every school, subject and account role. It addresses a reproducible collision between unrelated accounts. The [production sign-in incident](auth-timeouts-20261213.md) remains open.

## What failed

The original six Auth guards classified every changed user and session as having unknown programme scope. They took the same exclusive advisory lock as broad application operations, including a student's inbox. A second login could lose the lock immediately and fail with HTTP 500. A password grant only needs to record login times and create a session. It should not be competing with an unrelated dashboard.

In a read-only comparison against production, all ten expected function bodies, owners, security-definer flags and search paths matched. The database had seven ordinary Auth triggers including profile creation, 309 application coordination guards and the expected two Auth table owners. Neither new object was present. No production operation was replayed.

## How the fix works

The [follow-on SQL](../supabase/releases/sprint-18-auth-locks/forward.sql) replaces three private function bodies in place. It preserves their identities, privileges, restricted search paths and the original trigger definitions. The old release and its twelve inputs stay frozen.

| Operation | Lock behaviour |
| --- | --- |
| Record login timestamps, insert an AAL1 session without a factor, refresh session timestamps and request metadata | Take `ROW EXCLUSIVE` on a new empty private table. Independent Auth transactions can hold this mode together. |
| Commit a forward transition, rollback, first activation or promotion | Take `SHARE` on that table and retain the programme lock. This conflicts with sign-ins in either order. Distinct programme gates can still coexist. |
| Change authority, ban, revoke, erase or change other protected values | Keep the global exclusive requirement for changed rows and exclude concurrent login writes through the new table. Truncation remains protected. |
| Read an inbox or run another application operation | Keep the existing application guards. The inbox retains its own account and session row locks. |

Both new lock modes use `NOWAIT`. The database signals a real collision with `55P03 curriculum_transition_busy`. The statement guard acquires the lock before recording proof for this backend and transaction. The row guard compares old and new values, checks the original permitted write set and rechecks final scope after other triggers have run. An unexpected authority change needs the stronger proof. No lock is acquired retroactively in the AFTER check.

The fence cannot store rows. It has row-level security enabled and grants no application or Auth runtime access. Auth tables keep their managed owner and ordinary origin/local trigger mode. Privileged replica-mode writes remain outside the original guarantee. No browser, Edge Function, API payload, role, curriculum content or student data change is included.

## Local results

The [aggregate evidence](evidence/sprint-18-auth-locks-20261213.json) covers eight synthetic students on PostgreSQL 17.6 and GoTrue v2.197.0 using the restricted Auth role. Each state had 24 sequential password grants and 100 synchronized grants in waves of two, four and eight. Each held transaction stayed open across three sign-ins by another student. The same database went through all five states.

| State | Sequential | Pairs | Groups of four | Groups of eight | Inbox held | Other login held | Unrelated profile statement held |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Before Sprint 18 | 24/24 | 20/20 | 32/32 | 48/48 | 3/3 | 3/3 | 3/3 |
| Released Sprint 18 | 24/24 | 6/20 | 11/32 | 14/48 | 0/3 | 0/3 | 0/3 |
| Fix installed | 24/24 | 20/20 | 32/32 | 48/48 | 3/3 | 3/3 | 3/3 |
| Original restored | 24/24 | 10/20 | 8/32 | 13/48 | 0/3 | 0/3 | 0/3 |
| Fix reapplied | 24/24 | 20/20 | 32/32 | 48/48 | 3/3 | 3/3 | 3/3 |

All 69 concurrent failures in each original Sprint 18 run matched 69 Auth lock errors. Both fixed runs had zero. The held cases checked committed sessions and successful recovery after release. These counts illustrate one controlled experiment. They do not estimate a production failure rate.

The [permanent regression](../tests/fixtures/managed_auth_locks.py) runs inside the [managed Auth integration job](../tests/managed-auth-profile-integration.py). A separate local run of this regression reproduced the old failure, verified 12 simultaneous-wave sign-ins and a token refresh during another student's inbox, and checked both lock orders. It exercised all four commit refusals, different programme admission, same-programme exclusion, a late trigger changing expiry, the same-transaction write restrictions, ban and revocation handling, savepoint release, installer refusal, forced failure before commit and exact restoration. The CI runner keeps the fix installed for its real MFA, two-school transition, receipt recovery and account erasure checks before restoring the original catalogue.

### Remaining timeout risk

A deliberately held inbox for the **same student** blocked the update to that student's own user row. Releasing the hold after 150 ms allowed sign-in to finish on both the pre-Sprint 18 and fixed databases. Holding through Auth's ten-second deadline produced HTTP 504 on both. The underlying `private.supplementary_session` check predates Sprint 18 and protects account and session validity. We preserved it. The experiment demonstrates how a long transaction could cause a timeout. It does not establish that this happened in production.

The observed production password timeouts and duplicate CAPTCHA responses had a different signature from the fast lock failures. The local lab used loopback HTTP with CAPTCHA off and inert scheduler and Storage components. It cannot establish hosted capacity, CAPTCHA handling or live recovery. Supabase support follow-up remains open.

## Release and recovery

1. Review this separate SQL change, pass required CI and get explicit approval for the merge and database operation. Merging code alone does not install it. Arrange a quiet window with Auth and curriculum writes drained before replacing shared functions.
2. Match the installer hash in the evidence. Apply the complete forward package once as the normal application owner through the approved migration channel. It checks the managed profile and prior function hashes, refuses contention and bounds the transaction to 15 seconds. Stop on drift or a busy result. Verify migration history and catalogue state before any retry after an ambiguous transport failure.
3. Check the four function hashes pinned by [restore.sql](../supabase/releases/sprint-18-auth-locks/restore.sql), unchanged trigger modes and counts, owner and privileges, and the empty fence. Observe sign-in outcomes separately for lock errors, provider timeouts and CAPTCHA. A targeted manual mobile and student inbox check needs the owner's authorization.
4. If a regression requires restoration, obtain separate approval and drain writes again. Apply the full restore package only against the matching candidate. It reinstates the three original definitions and removes only the new helper and empty table. It deliberately restores the old concurrency problem. Verify the original catalogue and six Auth guards again.

Affected production QA: none. The browser dependency map, routes, locators and fixture requirements are unchanged. All authenticated workflows can encounter the database behaviour after a future rollout.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
