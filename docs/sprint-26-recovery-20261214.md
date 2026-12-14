# Sprint 26 local recovery rehearsal

14 December 2026 UTC · PostgreSQL 17.6 · Two fictional institutions

## Reproduce

From the repository root with dependencies installed and a cached `postgres:17.6` image, run `node tests/national-full.mjs`. The [rehearsal](../tests/national-full.mjs) extends [Sprint 25](sprint-25-database-20261214.md). The [runner](../tests/fixtures/year-races.mjs) uses an isolated container without networking, published ports or persistent volumes. The two clusters use separate processes, system identifiers, data directories and local sockets. The runner accepts no address or credentials. It stops and discards both databases at the end.

The fixture builds an empty database from the checked project schema, technical seed, updates and candidates through Sprint 25. Local tables stand in for hosted identity, storage and scheduler services. School setup, membership, releases, classroom work, support, publication and recovery use real PostgreSQL constraints, triggers and privileges. The fixture opens one outage and one local support case before installing Sprint 26.

## Apply and compare

Apply [00-hierarchy](../supabase/releases/sprint-26/00-hierarchy.sql), [01-analytics](../supabase/releases/sprint-26/01-analytics.sql), [02-curriculum](../supabase/releases/sprint-26/02-curriculum.sql), [03-operations](../supabase/releases/sprint-26/03-operations.sql) and [05-api](../supabase/releases/sprint-26/05-api.sql) in order. The [installer](../tests/fixtures/national-full.mjs) checks the file set. The rehearsal hashes the source in installation order, joined with a newline, and verifies it again at the end.

The package SHA-256 digest was `983e0b2116c55a2f6098a1a06d2729c53b9b83c46c3cbd63df06463657061f8b`.

Installation and normal operation preserved the contents of all 208 existing tables. Sprint 26 added ten private tables with row security enabled. Its 16 committed decisions include two regional assignments, delegation changes, one suppressed census, five curriculum decisions and two support actions. In a separate test the fixture explicitly expired then renewed an Auth session. Those two writes created the expected Sprint 18 lock attestations. Only `private.ct_gate_registry` changed in that test, and the blocked region write left no receipt.

Reinstalling on a populated database preserved all 218 tables. After the subsequent transfer and departure, restoring the dump into another cluster matched row counts and full-row hashes for all 218 tables again. The synthetic service checks passed before and after recovery. The timed interval from the source governance check to the restored governance check was 20 seconds, rounded up. It included the remaining source checks, dump, cluster initialization, restore and readback. It excluded the final rolled-back writes. This single local observation establishes no production recovery objective.

## Concurrency checks

Each test starts a second PostgreSQL session while a first transaction remains open. It confirms a lock wait in `pg_stat_activity` before allowing the first transaction to commit.

| Overlap | Required result |
| --- | --- |
| An administrator's session expires during a directory write | No region or receipt survives. |
| A second request creates the same region with the same request ID | Both responses identify one region. A different body with that ID conflicts. |
| Two grants target the same membership | Exactly one delegation takes effect. |
| Two snapshot publications target the same start year | Only one census is recorded. A retry of its winning request returns the original timestamp. |
| A pause competes with promotion on the same curriculum revision | The stale promotion fails. A fresh resume and promotion make the same baseline effective in both schools. |
| Two requests from one administrator acknowledge the same open incident | A single revision wins. The incident can then be escalated nationally. |
| A revoked administrator retries an escalation | The waiting request is refused. A replacement grant cannot replay the previous grant's receipt. |

## Recovery checks

1. Compare permissions and scoped calls. Only the service role can invoke the public entry point among the three application roles. The caller must present a current AAL2 session and the required authority. A national grant cannot open another administrator's school workspace. The regional administrator sees just the assigned region. The sole master and both schools’ sole administrators remain protected against suspension. Both the regional and national reports withhold the small cohort's figures.
2. Transfer one learner, then close the receiving placement. Recheck the frozen report and escalation. Dump the database in PostgreSQL custom format. Initialize another cluster and provision only the synthetic roles. Restore the dump in one transaction with `pg_restore --exit-on-error`.
3. Compare all row counts and SHA-256 hashes of full rows in stable order, then compare Sprint 26 function, constraint, trigger and index definitions. Repeat role, directory, report, baseline, receipt and support checks. Confirm that the earlier practice, learner history and private teacher review remain available under their original access rules.
4. On the restored copy, attempt to close the escalation while the outage is open. After that fails, claim and resolve the underlying case through the existing school support workflow. Verify only the master can close the escalation. Record the completed rehearsal through the master service and read the updated recovery status. Roll back these smoke writes and compare all table hashes again. The private drill sequence may advance even when its row is rolled back.

PostgreSQL expands `BETWEEN` to two comparisons when dumping a constraint. The parser then removes redundant parentheses around those two comparisons in a larger `AND` group. This affected only the region name and drill table count checks. The comparison uses PostgreSQL's own `pg_get_constraintdef(oid,true)` formatter to normalize those expressions. No constraints are excluded.

## If a check fails

Keep the original database authoritative. Stop rollout, preserve the original history and identify the first failed installation, data, grant or service check. A failed comparison disqualifies that restored copy. Repeat against a new isolated cluster after correcting the cause. An unavailable rehearsal route should leave ordinary learning, school administration and support usable. A drill receipt represents the operator's assertion and does not create a backup.

Phase 26.7 is deferred. Multi-host failover, production backup retention, encryption and access procedures, provider-level recovery, real identity and storage restoration, production recovery objectives and traffic cutover remain unverified. The two local processes share one machine.

Production QA not run (paused by owner).
