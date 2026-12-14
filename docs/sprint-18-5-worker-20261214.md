# Sprint 18.5 background subject enrollment

14 December 2026 UTC · Isolated backend rehearsal

A school can approve a student's subject before a teacher creates the classroom. The [enrollment service](sprint-18-5-enrollment-20261214.md) already verified whether a student could join. A worker previously had to be told exactly which school's year, class and subject to check. The [new queue](../supabase/releases/sprint-18-5/09-worker.sql) discovers this work and the [scheduler](../supabase/releases/sprint-18-5/year-worker.mjs) runs bounded passes.

## Operation

Install the SQL candidate after step 4 in an isolated database. The installer picks up previously pending subjects and initial classroom checks. A newly approved subject, classroom creation or a reviewed classroom decision wakes the relevant group. A classroom becoming available during a long sweep also wakes the students already checked. Disabled schools, draft years and inactive years are excluded. A waiting subject alone never grants access.

Only the server's service role can call `service_run_year_enrollment_185`. The request accepts one optional batch size `p_limit` from 1 to 100, default 50. It accepts no school, learner, teacher, account or programme choice. The queue is private with row-level security enabled. The same approval, assignment, membership, publication and commit checks used by the enrollment service still apply. Existing audit events record delivery and changes in pending reasons.

Each RPC must commit independently. A call locks one due class and subject in one school. Concurrent workers skip claimed entries. A long sweep returns to the queue behind other due work between batches. Ineligible grants remain pending and are checked again after five minutes unless a new event wakes the group sooner. A skipped locked grant can be retried after 15 seconds. An error inside the delivery batch rolls back its enrollment and audit writes together. The failed scope is delayed for 15 seconds, doubling on consecutive failures up to eight minutes. A failed commit also rolls back the queue change.

The SQL response contains `status`, `checked`, `enrolled` and `pending`. An idle result means no eligible unlocked work was due at that instant. Other scopes may be sleeping, inactive or already being processed. A retry result records a deferred batch. Only counts return to the scheduler.

The server passes a trusted `rpc(name, args)` callback returning `{data, error}` to `runYearWorker` for a single pass or `scheduleYearWorker` for periodic execution. The latter requires an abort signal. The default pass runs up to eight separate batches and waits 30 seconds after completion. A missing or invalid reply stops the pass with an uncertain result. The next pass rediscovers committed state. A stop request lets an in-flight call finish. No timer starts on import.

## Reproduction and evidence

```sh
node --test tests/year-worker.test.mjs
node tests/year-worker-postgres.mjs
```

All 11 [focused tests](../tests/year-worker.test.mjs) passed with synthetic school records. They exercised service permissions, existing work, late approval, mid-sweep classroom creation, suspended students, unpublished programmes, grant revocation, claim resolution, staged and disabled schools, partial batch rollback, a failed commit check, lost responses, scheduler bounds and cancellation.

The [PostgreSQL 17.6 rehearsal](../tests/year-worker-postgres.mjs) used a cached image, disabled external networking and two connections over the container's local socket. A second worker skipped a locked school and served another. The first batch resumed after rollback. A concurrent late approval waited for the preceding delivery, then woke the drained queue. A locked student profile caused a bounded retry. A locked intent was skipped and remained due for a later pass. The five delivered grants produced exactly five enrollment records and five enrollment audit events.

These checks used synthetic fixtures. The scheduling intervals and batch sizes are starting values for rehearsal. Capacity and retry monitoring still require evaluation with the intended environment. No hosted scheduler, browser endpoint, production job or plan change was enabled.

Production QA not run (paused by owner).
