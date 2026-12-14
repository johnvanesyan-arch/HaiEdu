# Sprint 19 school support and escalation

14 December 2026 UTC · Isolated rehearsal with fictional schools

The [support service](../supabase/releases/sprint-19/02-support.sql) gives each school a case queue. The [platform inbox](../supabase/releases/sprint-19/03-inbox.sql) shows schools that need operator action. The [beta command adapter](../supabase/functions/institutional-beta/commands.mjs) checks the request shape before dispatch. Schools can ask for help before they configure an academic year. A case never changes access, curriculum, enrollment or beta approval.

## Handling an issue

1. A student, guardian or teacher contacts their school through its approved private channel. A school administrator verifies the report and checks for a matching active case. Keep identifying details, screenshots, grades, sign-in links, codes and credentials out of the queue. If nobody at the school can sign in, use the prearranged independent incident contact. Record the case once access returns.
2. Open one case for each distinct issue. Use `access` for sign-in trouble, `enrollment` for placement or class access, `content` for an academic concern and `technical` for a service fault. Use `privacy` for suspected exposure of personal information and `outage` for loss of service. These last two categories immediately enter the urgent platform queue.
3. For a routine issue, a school administrator claims the case, verifies the scope and checks the applicable school process. Use the existing school-assisted recovery process if needed. A support case cannot authorize an account change. Escalate unresolved issues and any issue requiring platform intervention. Another active school administrator may escalate an existing local case.
4. For an urgent issue, contact the designated incident responder immediately through the separately approved channel. The inbox requires an operator to check it. It sends no alert. For a potential privacy incident, stop the affected sharing activity, preserve necessary evidence under restricted access and notify the responsible privacy lead for assessment. For a service outage, record impact and timing with the incident lead and agree on an alternative lesson plan. Do not reproduce an incident with real learner accounts or move evidence into public issue trackers.
5. The platform administrator checks the school inbox, selects the exact school and claims the escalation. Confirm scope with the school using the case reference. Route privacy decisions to the privacy lead, service faults to the technical lead and academic decisions to the appropriate subject reviewer. Any separate operation still needs its own approval and audit.
6. Only the current assignee can record an outcome. Use `guidance` for instructions provided, `corrected` for a corrected condition, `restored` for restored operation or `duplicate` after confirming a previously recorded issue. The school independently checks the result. It closes a verified resolution or reopens an unresolved case for platform review. A new incident after closure needs a new case.
7. At handover, reconcile every open case and confirm who is responsible for each escalation. Urgent cases come first. Review the remaining pages too. If an assignee leaves the school or loses eligibility, a qualified colleague can claim the case using the latest revision. Signing out alone preserves an assignment.

The institution still needs to name its operators, privacy lead, alternative contact, monitoring schedule, response targets, notification procedure and retention policy before relying on this workflow. The local test uses no external ticket system, pager, email or identity provider. No response time or legal deadline is implied.

## Transitions

| Current status | Actor and action | Result |
| --- | --- | --- |
| New routine report | School opens | `open` |
| New privacy or outage report | School opens | `escalated`, urgent |
| `open` | School claims | `triaged` |
| `open` or `triaged` | School escalates | `escalated` |
| `escalated` | Platform claims | `investigating` |
| `triaged` or `investigating` | Eligible replacement claims an inactive assignment | Same status, new assignee and revision |
| `triaged` or `investigating` | Assignee records an outcome | `resolved`, awaiting school confirmation |
| `resolved` | School reopens | `escalated`, outcome cleared |
| `resolved` | School confirms | `closed`, final |

Each transition appends an immutable event in the same transaction. A failed audit insert rolls back the change. The private event includes the actor's internal identifier, role, applicable membership, case and request identifiers, action, revision, time, request digest and returned receipt. These internal identifiers are sensitive administrative data. Staff responses omit assignee identifiers and contact details. There is no text or attachment field. A recorded resolution documents the assignee's report. It cannot establish that a provider action occurred.

## Access and requests

The service checks a live AAL2 session for both administrative roles and rechecks after waiting. The school role requires the exact current membership. The platform role can see only escalated cases, including their later resolution and closure. Local-only cases stay within the school. The platform's school selector contains only escalated or investigating work and reports the number pending, urgent count and earliest escalation time. It omits schools without pending platform work. The original escalation time stays on a reopened case.

Every command carries an explicit `schoolId`. Only `supportSchools` uses null. The caller's actor and session are obtained by the server. The two private case tables have row security enabled and deny direct application access, including the service role. The two public SQL entry points allow only service-role execution among API roles.

| Action | Additional fields |
| --- | --- |
| `supportSchools`, `supportList` | `offset`, a nonnegative integer through 100000 |
| `supportOpen` | `requestId`, `category` |
| `supportClaim`, `supportEscalate`, `supportReopen`, `supportClose` | `caseId`, `revision`, `requestId` |
| `supportResolve` | `caseId`, `revision`, `requestId`, `resolution` |

Lists return at most 20 entries with `offset` and `hasMore`. Restart from the first page after changes. Each case returns its reference, category, priority, status, revision, outcome, opening and update times, first escalation time, `canClaim` and `assignedToMe`. Only the school and operator services decide whether a change is permitted.

Use one new request UUID per decision. Retry an uncertain result with identical fields and the same request ID. An exact replay returns the original receipt, including its original revision. Refresh the queue for current status. A changed payload or stale decision returns a conflict. Review the refreshed case before a new decision. If access ends, even a previous receipt is unavailable. Lost permissions, invalid inputs and stale changes do not disclose provider details.

## Verification

Run from the repository root with the project dependencies. The last two commands use a cached `postgres:17.6` image and a local Docker socket. Both use disposable offline clusters.

```sh
node --test tests/beta-support.test.mjs
node tests/beta-support-concurrency.mjs
node tests/beta-support-full.mjs
```

- All 13 [isolated service tests](../tests/beta-support.test.mjs) passed. They cover pre-year setup, grants, role and tenant isolation, stale permissions, strict input fields, both queues, replacement, replay, audit rollback and paging.
- All seven [PostgreSQL contention tests](../tests/beta-support-concurrency.mjs) passed. They exercise overlapping identical and conflicting reports, competing claims, escalation during resolution, conflicting school confirmation, session expiry while waiting and receipt replay during membership termination.
- The [combined rehearsal](../tests/beta-support-full.mjs) installed the checked application baseline, technical seed and ordered updates, the Sprint 18 Auth candidates, Sprint 18.5 and all five beta steps on PostgreSQL 17.6. Provider tables and cron relations were synthetic. The platform administrator saw only escalations for two schools and lost inbox access at AAL1. A school confirmed one resolution while the other investigation remained open. The configuration review matched the two approved seats, year, programme, release and unit, with launch disabled. A late admission was approved then cancelled without creating membership or enrollment.
- A separate cluster restored all 197 table counts and ordered row digests. Checks covered all four private beta tables and five public service grants, role denials, both schools' queues, current configuration and receipt replay. Replaying the earlier approval left the admission cancelled. The SHA-256 of [beta steps 00–04](../supabase/releases/sprint-19/) concatenated in file name order was `d49a672b820b239adb288463056951a6364432ccdda91439f650950b91b17276`. No live school, hosted backup, delivery, sign-in, paging or response times were verified.

Production QA not run (paused by owner).
