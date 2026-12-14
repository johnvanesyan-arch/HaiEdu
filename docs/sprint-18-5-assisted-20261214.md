# Sprint 18.5 school-assisted student recovery

14 December 2026 UTC · Local backend candidate for [policy section 9](academic-year-rollover-localization-policy.md#9-account-access-and-recovery)

The [prior identity rehearsal](sprint-18-5-continuity-20261214.md) kept the entire recovery case inside a test fixture. The [SQL service](../supabase/releases/sprint-18-5/12-recovery.sql) now persists a case for an existing learner, records the school's attestation, checks the authority to proceed, and tracks provider work through cancellation or completion. Only synthetic accounts and a simulated provider were used. The ordinary accessible-email reset path stays unchanged.

## Staff authority

The school verifies the student's identity outside HaiEdu. The [year command adapter](../supabase/functions/academic-year-workspace/year-commands.mjs) supplies the verified actor and session separately from the request. Each action requires a live school administrator session at AAL2, an enabled school, an active current year and an existing active student member of that school. A student sign-in is unnecessary. The service uses permanent profile and membership IDs. It never matches students by name, creates an account or changes an academic record.

| Staff action | Required in addition to the school | Result |
| --- | --- | --- |
| `recoveryStatus` | Student ID | Latest case for that exact membership, or `none` |
| `openRecovery` | Student ID, request ID and explicit `verificationConfirmed: true` | One pending case. Replaying the same request retains the deadline. |
| `cancelRecovery` | Student ID and case ID | Requests cancellation. A provider confirmation is required before cancellation is final. |

Staff receive only a case reference, status, expiry and notification status. They cannot choose a delivery address or receive a handoff. One unresolved case per student prevents overlapping changes across schools. The request key is scoped to the school and actor. A school transfer does not expose a prior school's cases to the receiving school.

## Provider work

The [trusted worker](../supabase/releases/sprint-18-5/year-recovery.mjs) leases one due case at a time. Neither lease, report nor eligibility checks are human actions. SQL execution is service-only and the underlying tables are private. The database stores identifiers and bounded status receipts. No password, contact address, session token or provider link is required by the service.

1. A case has a ten-minute window. The provider must bind a single-use handoff to the verified learner alone. It calls `service_recovery_eligible_185` for the exact case, school and student before delivery and final confirmation. The original administrator and student memberships must remain valid. Suspension, departure, cancellation, expiry or school disablement blocks eligibility.
2. A thirty-second lease identifies a single attempt. A lost acknowledgment can be replayed with that request ID. An expired lease cannot confirm work. The same case and provider operation retain their external identity across retries. Waiting checks use a ten-second delay. Transient failures wait thirty seconds. No worker holds a database transaction open during a provider operation.
3. If the administrator requests cancellation or the case expires, the provider must confirm that outstanding delivery is fenced. If the student already completed the change on the existing account, the worker continues security work even after school authority ends.
4. A completed change enters `securing`. The provider must invalidate earlier sessions and outstanding recovery grants and verify the result. Only then can the worker proceed to `notifying` and request notice to the previous contact. Confirmed delivery and permanent unavailability have distinct receipts. An uncertain response remains retryable.
5. The existing append-only school audit records opening, staff cancellation requests and provider transitions. Individual attempts preserve replay receipts. Pending notification or revocation is visible until resolved.

## Local evidence

All thirteen [service checks](../tests/year-assisted.test.mjs) passed in PGlite. These cover role grants, attestation, school and learner isolation, suspension, expired sessions, request and receipt replay, cancellation, cross-school request keys and continuing revocation after departure. The checks use the actual school, membership, administrator and session gates with synthetic provider tables.

Six [overlapping transaction checks](../tests/year-assisted-concurrency.mjs) passed with isolated PostgreSQL 17.6. Identical requests returned one case, competing requests opened only one case, duplicate leases retained their original subject, concurrent acknowledgments recorded one transition, a cancellation racing an already completed change preserved revocation, and a provider eligibility read waiting on offboarding observed the committed departure.

The ten [provider integration checks](../tests/year-provider-recovery.test.mjs) also passed against the same SQL. The external provider was a test double. These checks include lost responses, incomplete revocation, notification readback, changed authority and one-time delivery.

Run from the repository root with dependencies installed. The concurrency script needs a cached PostgreSQL 17.6 image and local Docker. It starts a disposable instance with no external network or published port.

```sh
node --test tests/year-assisted.test.mjs
node tests/year-assisted-concurrency.mjs
node --test tests/year-provider-recovery.test.mjs
```

## Remaining boundaries

The provider must verify the student independently, enforce single use, recheck authorization immediately before completion, serialize cancellation with account changes, preserve replay receipts and verify actual session and recovery invalidation. These guarantees require a trusted provider integration. The local SQL service cannot make an external identity change atomic with a database transaction. Production scheduling, delivery behavior, retention and exception handling require separate review. No live recovery was attempted, no notification was sent and no hosted account was changed.
