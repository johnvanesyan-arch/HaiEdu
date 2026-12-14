# Sprint 18.5 school departures and inter-school transfers

14 December 2026 UTC · Local rehearsal with two synthetic schools

The [transition candidate](../supabase/releases/sprint-18-5/10-transitions.sql) introduces six service-only operations for schools with controlled years. Each human request checks a live AAL2 school administrator and an exact current membership. The private case, receipt and departure tables are unavailable to browser roles. No automatic rollover decision creates an inter-school transfer.

## Departing students and teachers

The administrator chooses an active membership from their own school's directory. A preview reports the reviewed membership, placement, enrollment, assignment, subject authorization, pending invitation, unused join code and unfinished session counts. Confirmation requires the preview revision and a request UUID. A changed scope requires a new review. A repeated identical request returns the committed receipt. An unresolved transfer must be cancelled or expire before a separate departure can proceed.

For a student, active learning sessions in the current school year block the operation. Historical unfinished work already preserved during an earlier cutover stays read-only. For a teacher, an active current classroom requires the existing [reviewed handover](sprint-18-5-classrooms-20261214.md) or separate resolution first. The replacement must retain the classroom, authorship history and valid roster. A confirmed or staged progression plan also blocks a departure until resolved.

The transaction closes the exact membership, current placements and related active enrollment. It ends applicable assignment responsibility and teacher grants and revokes unused recipient invitations, staff provisioning and teacher-issued codes. Consumed grants and prior evidence retain their identifiers. A departure does not remove the person's profile, sign them out platform-wide, change their account status or grant new learning rights. Suspended students can be moved administratively and stay suspended. Their directory entry marks recovery unavailable.

Enabled schools reject legacy membership termination that skips review. A teacher with an active classroom cannot be archived through the old reversible operation. Legacy invitation issuance and new session writes are checked against departure. The school-specific departure record is append-only. Reopening the old membership is disallowed.

## Moving a student between schools

1. The origin administrator previews departure using the exact destination school code. A valid code contains 3–32 uppercase Latin letters, digits or hyphens and starts with a letter or digit. Both schools must have an enabled current year.
2. Confirmation creates a seven-day offer. The origin retains the student and their current access. The receiving school sees a case reference, school code and expiry. No student identifier, name, prior enrollment, grades or work is included.
3. The two schools must independently verify the reference and student identity through their approved institutional process. Knowing a reference does not authorize the operation. A different administrator at the receiving school selects a current group in that school and reviews the placement. Either school can cancel an outstanding offer.
4. Acceptance rechecks the original authority, source revision, case expiry and destination group. The original administrator's institutional approval survives logout. Losing the approving membership or account authority invalidates that approval. One transaction ends the source membership and creates a new membership and placement for the same student at the same effective instant. No subject grants carry over. Each subject still requires the receiving school's approval and the usual delivery checks.
5. A failed write leaves the origin intact. Retrying the same accepted request returns the original receipt. Returning to the original school requires a new pair of approvals and a fresh membership. There is no general standalone readmission operation in this candidate.

The seven-day window is a local implementation choice for review. The two administrator checks are enforced in SQL. Matching references against school records is an external institutional step. The rehearsal does not certify any real identity, consent or production transfer.

## Backend contract

Every service takes `p_actor`, `p_session` and `p_school` UUIDs, supplied from verified identity and requested scope. Additional parameters are listed in order.

| Service | Additional parameters | Result |
| --- | --- | --- |
| `service_transition_directory_185` | None | Own school code, current groups, members and scoped incoming and outgoing cases |
| `service_preview_departure_185` | Membership UUID and nullable destination code | Reviewed counts, blocked state and revision |
| `service_confirm_departure_185` | Same selection, revision and request UUID | Ended membership or offered transfer and case reference |
| `service_preview_transfer_185` | Case and group UUIDs | Case, source code, receiving group and revision |
| `service_accept_transfer_185` | Same selection, revision and request UUID | Accepted case reference |
| `service_cancel_transfer_185` | Case and request UUIDs | Cancelled case reference |

## Evidence

All nine [focused SQL cases](../tests/year-transitions.test.mjs) passed. They exercised reciprocal access checks, AAL2 and receipt rechecks, cancellation and expiry, a failed destination write, a suspended student, independent groups and subjects, a return to the original school, completed evidence, an active teacher handover and cancellation of outstanding staff and classroom invitations.

All seven [committed PostgreSQL 17.6 races](../tests/year-transitions-concurrency.mjs) passed. Duplicate source offers and duplicate receiving confirmations each produced a single result. Cancellation prevented a waiting acceptance. Teacher departure prevented a waiting classroom creation. A new enrollment invalidated an earlier preview. A departure prevented a delayed session insert. Year activation invalidated a waiting transfer without moving the student.

Run both commands from the repository root. The second command uses a cached PostgreSQL image and local Docker with no external network or published port.

```sh
node --test tests/year-transitions.test.mjs
node tests/year-transitions-concurrency.mjs
```

These checks use the [reduced synthetic schema](../tests/fixtures/year-transitions-db.mjs), including school membership, assignment, enrollment and staff provisioning constraints. They do not measure production capacity, establish hosted authentication recovery or prove that every historical writer has been retired. An actual school register, external approval and provider-backed recovery were outside this rehearsal. No production migration, school transfer or notification was performed. Production QA not run (paused by owner).
