# Sprint 18.5 school-assisted student recovery

14 December 2026 UTC · Server orchestration tested locally with a simulated provider

Students who still have access to their email use ordinary password reset. When email is inaccessible, the [recovery policy](academic-year-rollover-localization-policy.md#9-account-access-and-recovery) requires an authorized school identity check first. A school administrator can record the completed check, open a case, see its status and request cancellation. A case ID is an audit reference. It grants no access to the account.

## Internal contract

The [server worker](../supabase/releases/sprint-18-5/year-recovery.mjs) exports `runYearRecovery(rpc, provider, options)`. Invoke it only from a trusted scheduler with a server-side RPC client and provider bridge. Each call handles up to eight steps by default, with a hard limit of 20. Each RPC uses its own transaction. The [case service](../supabase/releases/sprint-18-5/12-recovery.sql) chooses the next due case under a 30-second lease. No student, school or delivery destination can be selected through the worker's options. The worker returns status and aggregate counts.

The provider receives an action, case, school and permanent subject identifier. Each write carries a stable operation ID based on the case and action. The provider must bind that ID to the original request and replay the same result after an uncertain acknowledgment. It must enforce the supplied deadline and cancellation, keep completed changes immutable and return a matching receipt. All contact details and authentication material stay inside the provider.

| Action | Provider responsibility |
| --- | --- |
| `issue` | Capture the former contact privately. Recheck eligibility, then deliver a single-use handoff exclusively to the verified student. The ten-minute deadline starts when the case opens. Retries keep the same deadline. |
| `inspect` | Read current state directly. Confirm completion only on the original identity after student confirmation, verified new contact, changed password and one-time consumption. Keep an immutable change ID and completion time for later checks. |
| `cancel` | Prevent later delivery or use, even when a delivery result is unknown. If the student already completed the change, report its ID so the worker can confirm it and continue revocation. |
| `revokePreviousSessions`, `revokePriorGrants` | Invalidate prior sessions and unused recovery grants for that change. Repeated calls must preserve later sign-ins. |
| `inspectRevocation` | Confirm that both remaining counts are zero. The worker checks again before notification. |
| `notifyPrevious` | Send one notice to the captured former contact only. A missing contact or permanent delivery failure can be recorded as unavailable. Temporary errors remain pending for retry. |

The worker checks eligibility before issuing a handoff. The provider must repeat the check immediately before delivery and again at the student's final confirmation. The issue callback supplies a case-bound `eligible()` function for the trusted provider. After a restart, the provider can use `isYearRecoveryEligible(rpc, binding)` with the original binding from its own records. An unavailable eligibility check denies the action. The provider must serialize cancellation and completion and protect the account during revocation delays. A SQL check and a separate external write cannot provide a shared atomic commit.

Provider exceptions and ambiguous replies leave the case recoverable. The worker retries a lost SQL acknowledgment once with the original request ID. If the result remains unknown it stops that pass. The next pass uses the persisted case state after the lease expires. A provider outage schedules another attempt through SQL. The worker neither logs provider diagnostics nor returns them to staff.

## Local evidence and limits

Run from the repository root with installed dependencies.

```sh
node --test tests/year-provider-recovery.test.mjs
```

All ten checks passed. The [integration suite](../tests/year-provider-recovery.test.mjs) uses the local academic-year HTTP handler, a synthetic identity client, admission checks, independently committed PGlite transactions and the [simulated provider](../tests/fixtures/year-provider-recovery.mjs). Its private student inbox uses an in-memory capability. Contact and password changes are represented by version counters. The fixture checks earlier and later synthetic sessions using the application session validator.

The tests cover simultaneous confirmation, wrong-subject and incomplete receipts, lost SQL and provider acknowledgments, interruption before delivery, cancellation during delivery and after completion, expiry, verified school departure, partial revocation, previous-contact notification and unavailable contact. They compare account, membership, placement, assignment, enrollment and learning-session records before and after success. Staff responses contain only the case reference, deadline, status and notice state.

The bridge to a real identity provider, secure delivery channel and recurring scheduler remain unconfigured. The provider contract requires verification against the chosen provider before any live enablement. No real credential, sign-in, email, account recovery or production deployment was involved. This evidence is separate from [database backup and recovery](sprint-18-5-recovery-20261214.md).

Production QA not run (paused by owner).
