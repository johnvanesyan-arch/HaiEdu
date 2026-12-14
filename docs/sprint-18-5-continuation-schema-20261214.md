# Sprint 18.5 school transfer and recovery rehearsal

14 December 2026 UTC · PostgreSQL 17.6 · Two fictional schools

The [integration test](../tests/year-transition-full.mjs) follows the same nine synthetic accounts from the [application schema rehearsal](sprint-18-5-schema-20261214.md). It installs the hash-checked BF-20 baseline, seed and ordered updates, the two Sprint 18 Auth changes and the [Sprint 18.5 SQL candidates](../supabase/releases/sprint-18-5/) through step 13. Step 00 runs as a read-only inventory. Both step 02 files are included.

Run from the repository root with the project dependencies installed, a local Docker socket and a cached `postgres:17.6` image.

```sh
node tests/year-transition-full.mjs
```

The [runner](../tests/fixtures/year-races.mjs) uses temporary storage, an offline container and Unix sockets. It accepts no target or credentials. The [provider fixture](../tests/fixtures/year-full-schema-providers.sql) supplies local Auth, Storage and cron relations. The stock image lacks pg_cron, so the runner omits only that extension loader. Application commands execute as `service_role`. The browser policy checks use `authenticated` with synthetic identities.

## Results

- All 21 new private tables had row security enabled. No application role could directly read, insert, update or delete their rows. All 32 public year service procedures allowed the service role and denied anonymous and authenticated callers. Both browser roles lacked execute rights on the private year helpers.
- School A promoted two eligible students and enrolled them in a new subject classroom. The suspended student could not request analytics. School B migrated its existing class by reviewed mapping. Its original assignment, enrollment and unfinished diagnostic stayed intact. The student, assigned teacher and school administrator each saw one diagnostic, with zero completions and zero mastery results.
- An active class blocked teacher offboarding. A reviewed handover moved both seats. The outgoing teacher lost access to current results. A later claim by that teacher closed automatically on departure, with one lifecycle audit record. The original handover carried no automatic supersession event.
- A stale approval from before the handover failed. With a fresh review, one student withdrew. The student lost the active workspace and kept read-only personal history for both school years. A pending recovery case went to cancellation when school authority ended.
- The other student could not transfer during an active diagnostic. Once the synthetic session ended, the source school offered a transfer. The receiving school cancelled the first offer. For the second offer, a stale acceptance failed. The test then forced all constraints immediate and rolled back an otherwise successful acceptance. The offer and original seat remained available.
- After acceptance and receipt replay, the same student had one active membership at School B. School A lost recovery authority. School B had to approve the subject separately before the enrollment worker provided current access. The student could still see personal history at School A and could not see the other student's diagnostic at School B. The receiving administrator could not read School A's results.
- The directory listed active students as eligible for recovery and marked the suspended student ineligible. It removed the transferred student from the source list and showed the same person at the destination. The recovery worker consumed simulated issuance, completion, session revocation and notification results. Eligibility was limited to the intended student, school and recovery stage. Removing the old synthetic session blocked its next analytics request. A fresh session for the same account retained the new classroom and the original personal history. An explicit cancellation for another student also completed.

## Recovery evidence and limits

A logical backup was restored into a second PostgreSQL process with its own cluster identity, data directory and socket. All 193 table counts and ordered row digests matched. Private table protections, function grants, browser policy results, workspaces, history, transition directories and recovery status matched. Replaying transfer and recovery receipts left the restored data unchanged. The old session remained invalid.

## Verified SQL

The runner compares the candidate sources before and after the rehearsal. Group digests use the concatenated files in filename order, including the read-only inventory and both step 02 files. The first group reflects the revised classroom and worker definitions used with claim closure.

| SQL input | SHA-256 |
| --- | --- |
| Steps 00–09 | `aea67a74591131e9b1e31e4e45e400fa684e0cd602ec9129a0b1124358c5c6cb` |
| 10-transitions.sql | `634d64ed9fc5e1e78d0b532ce74e4630c237944b40643fedcd2c8c0684aea6c0` |
| 11-history.sql | `05d198a2bc353987e4270d4523ce1cde4c53a75490f3129366345faacf405bdd` |
| 12-recovery.sql | `be9a2853b8be1658f1a87f9a017631b1befb36fb7cdd12af233c9013c22e6f82` |
| 13-claim-closure.sql | `80f41c1fa7638a8a4943a5dfe04a6acb37c410634ed75c52b8f778b9883174c4` |
| All steps 00–13 | `04e05dc5fb54fdf955f4be49b5e55de0f852336c41df4263006f21e3c0da52ab` |

The run used synthetic data and simulated provider outcomes. It exercised database behavior only. Live identity verification, password changes, session revocation by the provider, notification delivery and hosted service availability remain unverified. Production QA not run (paused by owner).
