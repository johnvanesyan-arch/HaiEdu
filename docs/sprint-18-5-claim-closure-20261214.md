# Sprint 18.5 classroom conflict closure

14 December 2026 UTC · Local database candidate

A pending teaching claim used to block additional student enrollments even after a claimant left the school. Rollover also left older claims in the administrator's open list, where the current-year review correctly refused to resolve them.

[Step 13](../supabase/releases/sprint-18-5/13-claim-closure.sql) checks both teachers against the exact school, class, assignment, subject grants and year. Use the current [step 3](../supabase/releases/sprint-18-5/03-classrooms.sql) and [step 9](../supabase/releases/sprint-18-5/09-worker.sql) from this branch when installing the disposable candidate. Step 3 names the constraints used at step 13. Step 9 includes the private expiry hook.

- Activating the next year supersedes open cases for the outgoing year. Loss of the relevant membership, teacher profile eligibility, subject authorization, classroom or assignment also closes an affected case. Another school's matching grade, letter and subject remain independent.
- The case and audit remain readable. A lifecycle event records the class, case, assignment and cause. Only a system supersession can omit the human decision maker. Human decisions and the original applicant's audit record retain their actor. A newly eligible teacher may submit a fresh case after automatic closure.
- A successful handover records the administrator's decision before deferred assignment checks run. Replaying an old confirmation cannot turn a superseded case into a handover. A contested lifecycle write fails atomically if another transaction holds the claim. Retry after checking the current state.
- When a case closes in the current year, enrollment is queued for another check. All existing approval and delivery requirements still apply. The worker checks at most one due claim deadline per RPC, skips locked cases and commits separately before attempted enrollment. A clock-only expiry therefore depends on the worker running.
- Private recheck functions are inaccessible to the API roles. No trigger was added to provider-managed authentication tables.

## Local evidence

All 15 [focused tests](../tests/year-claim-closure.test.mjs) passed against the isolated school fixture. The tests cover activation and rollback, both parties' loss of eligibility, a scheduled deadline, reauthorization, preserved human handover, claim history, denied direct calls, a failed audit insert and separation between two schools. The 48 earlier classroom, worker, enrollment and workspace tests also passed with the supporting changes to steps 3 and 9.

```sh
node --test tests/year-claim-closure.test.mjs
node --test --test-concurrency=2 tests/year-classrooms.test.mjs tests/year-worker.test.mjs tests/year-enrollment.test.mjs tests/year-workspace.test.mjs
```

This rehearsal used synthetic records. No hosted job, live conflict decision or enrollment was created.

Production QA not run (paused by owner).
