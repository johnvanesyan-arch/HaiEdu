# Sprint 26.6 · Support and recovery monitoring

14 December 2026 UTC · Local rehearsal with synthetic institutions

The [monitor](../supabase/releases/sprint-26/03-operations.sql) reads the [Sprint 19 case queue](sprint-19-support-20261214.md). A regional or national operator can coordinate a response without seeing a case, a claimant or an account. The existing case owner retains responsibility for investigating the report and verifying the outcome.

## Read the monitor

Refresh the view after a change. Compare its `asOf` time with the current time. The monitor reads the database on demand. It cannot signal its own outage. If reading fails, treat the state as unknown. The rehearsal sends no alerts to people or outside services.

| Signal | Meaning | Response |
| --- | --- | --- |
| Open | Cases in the platform queue awaiting a claim or under investigation | Follow the existing support workflow. School-only and resolved cases stay outside this number. |
| Urgent | Open privacy and outage reports | Notify the designated responder immediately through the approved channel. Do not wait for a timer. |
| Overdue | Urgent and unclaimed for at least 15 minutes, or still under investigation 4 hours after the latest claim | Check staffing, claim or reassign in the case queue where authorized, and escalate outstanding risk. |
| Recovery | Latest operator record of a local database restore | Investigate a failure immediately. Schedule another drill if no result exists or a successful result is at least 30 days old. |

The thresholds are local planning choices. They do not establish an agreed response time or recovery objective. The clock follows the latest case transition, so a reopened report begins a new waiting period. The count measures current conditions. Resolved cases that once breached a threshold do not appear in it.

National counts include schools awaiting regional assignment. A region includes only its mapped schools. Recovery records appear only at national scope. Urgency and timeliness overlap, so adding the counters would double count some cases. No per-school student measure enters this view.

## Coordinate an incident

1. Check the selected scope and current signal. Acknowledge an urgent queue or a missing, failed or stale recovery drill. Use revision 0 for this new incident.
2. If the risk continues, escalate using the returned revision. A regional escalation appears in the national queue. The national view includes its own open incidents and up to 20 forwarded incidents, oldest first, with the total number forwarded. Check individual regions for remaining entries.
3. Address school cases through the existing [case process](sprint-19-support-20261214.md). Recovery requires a successful drill. Recheck the source before resolving. An operator may resolve an acknowledged incident only after the corresponding signal clears. Only a master administrator can resolve an escalated incident.
4. Recheck the queue after closure. A later urgent report can reopen a previously resolved scope with a higher revision. Closing an aggregate incident never changes a school case. Regional and national incidents are separate decisions even if their counts overlap.

Use the same request UUID and identical fields for an uncertain retry. Refresh after a conflict or changed authorization. The [service](../supabase/releases/sprint-26/05-api.sql) records the actor, authority, decision receipt and time. Do not put contact details, student data, credentials or free-text descriptions into this process.

## Rehearse recovery

Run the [isolated restore](sprint-26-recovery-20261214.md) on a separate copy. Confirm data digests, grants and representative reads and writes before recording success. A master administrator may record the outcome, elapsed seconds (1 through 86,400) and table count (0 through 1,000,000, at least one for success). Record a failure if the copy is incomplete. Keep the original intact, investigate the failed step and repeat from a verified copy. Each attestation is append-only. A newer failure supersedes a previous success on the monitor. A future-dated success is treated as stale.

A drill record is an operator attestation. It cannot certify a hosted backup, storage recovery, sign-in availability or production failover. Before 26.7, agree on acceptable downtime and data loss, independent probes, on-call routing and data retention. Verify the chosen hosted topology and recovery procedures separately before relying on them.

## Local verification

Run `node --test tests/national-operations.test.mjs`. The [tests](../tests/national-operations.test.mjs) cover service permissions, both scopes, timeliness boundaries using a synthetic clock, escalation, stale decisions, withdrawal of access, immutable drills and a queue larger than one page.

All eight local operations checks passed. The [HTTP rehearsal](../tests/national-postgrest.mjs) also exercised all 15 national operations across 227 isolated PostgREST requests, including the existing Sprint 19 claims and resolution process. It used simulated authentication and the actual handler code with PostgreSQL 17.6 and PostgREST 14.1. Run `node tests/national-postgrest.mjs` with the cached images to repeat the exercise.

Production QA not run (paused by owner).
