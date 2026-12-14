# Sprint 18.5 student identity continuity

14 December 2026 UTC · Isolated rehearsal for [account access and recovery](academic-year-rollover-localization-policy.md#9-account-access-and-recovery)

Five checks passed in a disposable PGlite database with two synthetic schools. A student with no live session progressed from Grade 7 to Grade 8. After a simulated recovery and a fresh synthetic session, the student could see Grade 8 and read-only Grades 7 and 6 under the same account. A suspended classmate also progressed and remained suspended.

## What ran

Run the [continuity tests](../tests/year-continuity.test.mjs) from the repository root with dependencies installed.

```sh
node --test tests/year-continuity.test.mjs
```

The [school fixture](../tests/fixtures/year-browser-backend.mjs) installs selected migrations, simplified provider tables, a previous year, an active enrollment and the year candidates through step 6. The test uses the actual SQL checks for school administrator authority, AAL2, membership, live sessions, current placement, progression, audit storage and historical reads. The school administrator calls the four progression operations under the service role. No student session is required for those operations.

| Scenario | Observed result |
| --- | --- |
| Open a case | An institutional verification record had to match the administrator, school, student and membership. A different school, teacher, student, unverified account, expired session or insufficient assurance could not open the case. |
| Interrupt and retry completion | Reopening returned the original deadline. An interruption before the audit receipt rolled back the fixture changes. One successful completion invalidated two earlier synthetic sessions and a second outstanding case for the same learner. Cases for other learners remained open. Reusing either consumed or revoked approval failed. |
| Change learner eligibility | Expiration, suspension and membership revocation each prevented completion. A suspended student could not open a case through the administrator. |
| Withdraw administrator authority | The original administrator still had a valid session but could no longer complete the outstanding case after school membership revocation. |
| Progress without student sign-in | Account IDs, profiles, memberships and completed learning-session rows matched before and after activation. Recovery preserved those rows, placements, subject intentions, teacher assignments and enrollments. A stale session failed the year read. A fresh synthetic session returned the correct current and archived grades. |

## Limits

The recovery case and provider response are test doubles contained in the test file. The rehearsal models an external identity check, a ten-minute case lifetime, single use, previous-session invalidation and a notification outcome. Ten minutes is a fixture value. The test stores no password, address or bearer secret. No provider was contacted and no mail was sent. The fixture rolls simulated provider effects and database writes back together. An external provider cannot be assumed to share that transaction.

The ordinary accessible-email reset flow remains unchanged. Implementing school-assisted recovery still requires a reviewed identity verification process, a restricted case service and interface, provider-backed single use, actual prior-session and recovery invalidation, notification handling and reconciliation after partial provider failures. This rehearsal gives no evidence of hosted sign-in recovery or release approval.
