# Sprint 18.5 database recovery rehearsal

14 December 2026 UTC · Isolated PostgreSQL 17.6 with synthetic records

## Scope

The [rehearsal](../tests/year-recovery-postgres.mjs) runs rollover for School 1 while School 3 adopts a reviewed legacy roster. School 2 remains unchanged as a control. The [legacy fixture](../tests/fixtures/year-recovery-mapping.mjs) gives two students the same display name and only one student an existing invitation-backed enrollment. All identities and school records are synthetic.

Run from the repository root with installed dependencies and a cached `postgres:17.6` image.

```sh
node tests/year-recovery-postgres.mjs
```

The test starts a disposable container with no external network, network listener, host port or host volume. It takes no database address, credential or backup path. Data and logical archives stay in the container's memory-backed directories. The test stops the container on exit.

## Restore checks

At each checkpoint, the test exports a custom-format archive with `pg_dump` and restores it to a new empty database using `pg_restore --single-transaction --exit-on-error`. The test compares a SHA-256 digest of the schema dump, excluding only the random psql guard, and the row count and ordered JSON row digest of every table in `auth`, `private` and `public`. Writers in the test are idle during these comparisons.

| Checkpoint | Restored state | Verified result |
| --- | --- | --- |
| Before the enrollment change | 34 fixture tables | All schema and data checks matched. Reapplying the interrupted change on the source produced the same result as clean installation on the restored copy. |
| One of two migration placements and one of three progression decisions staged | 37 fixture tables | Both operation journals survived. The restored copy could withdraw the two incomplete plans. The source could resume and finish both independently. |
| After activation, a completed learning session and teaching handover | 37 fixture tables | Verified the active and historical views, original institutional grant, replacement teacher, access restrictions and exact receipt replay against the restored database. |

A fourth target received a deliberately truncated copy of the second archive. Restore failed and left that database empty. A valid older archive also failed comparison with the later checkpoint containing new work. Neither was substituted for the source.

## Interrupted work and forward recovery

The test disconnected the client at seven points after observing the intended SQL changes inside a transaction and checking deferred constraints, before commit. It compared the committed schema and data with their pre-request state on a new connection each time.

- **Schema and legacy adoption.** Interrupt installation of the enrollment candidate, a mapping batch and enablement. The school stays on the old view until enablement commits. The original invitation-backed enrollment retains its ID and assignment. The other student receives no subject grant.
- **Progression and activation.** Interrupt a staging batch and the current-year switch. The student remains in Grade 7 until successful activation. Reusing the batch key with a different limit fails. An exact retry returns the original receipt. Two batches stage three decisions and a repeated activation leaves one activation audit event. The unfinished prior-year session remains unchanged and read-only.
- **Enrollment and correction.** Interrupt the enrollment worker and a reviewed teacher handover. Retrying the worker enrolls the eligible student once and leaves the suspended student pending. After new work exists, withdrawal of the activated plan is denied. A reviewed handover ends the old assignment and enrollment and links the replacement enrollment to its predecessor. The original classroom creator and learning history are preserved.

The final restored database also rejected a different school's administrator and a direct client role. Replaying six receipts covering mapping, progression, activation and handover caused no data changes. The original account, profile, membership, session, teacher grant and curriculum release unit digests still matched the first backup.

## Limits

This is a logical recovery drill against the [academic identity fixture](../tests/fixtures/year-lifecycle-db.mjs), with selected application migrations and reduced provider, curriculum and learning tables. The restore targets share the disposable cluster's roles and installed PostgreSQL extensions. The exercise verifies transaction interruption, backup integrity and forward correction for the tested flows. Hosted backup availability, point-in-time recovery, storage objects, cluster loss, recovery time and production data parity remain unverified. The rehearsal does not exercise password recovery, restore live sign-in or approve a production migration.

Production QA not run (paused by owner).
