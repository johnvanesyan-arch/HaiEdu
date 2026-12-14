# Sprint 18.5 application database rehearsal

> Earlier checkpoint at `f106bf7`. The [extended rehearsal](sprint-18-5-continuity-closeout-20261214.md) supersedes the installation order, SQL digests and test counts below. Its candidate revises steps 03 and 09 and adds 10–13.

14 December 2026 UTC · Isolated PostgreSQL 17.6 · Two fictional schools

## Scope

The [standalone check](../tests/year-full-schema.mjs) runs from the repository root with the repository dependencies and an already cached `postgres:17.6` image. It creates a disposable database on a local Docker socket. The server has no external network, published ports or TCP listener. The runner accepts no target, connection string or provider credentials.

```sh
node tests/year-full-schema.mjs
```

The runner verifies the [BF-20 baseline](../supabase/baseline/README.md) and seed hashes against the [ordered update plan](../supabase/updates/plan.json), installs the application schema and applies the four pinned updates. It seeds the [synthetic school records](../tests/fixtures/year-full-schema-seed.sql) under the existing account, curriculum and academic provenance guards. The exact Sprint 18 [managed Auth package](../supabase/releases/sprint-18-managed-auth/forward.sql) and [lock change](../supabase/releases/sprint-18-auth-locks/forward.sql) then run with their original checks. The [year candidates](../supabase/releases/sprint-18-5/) follow in filename order. Step 00 is a read-only inventory. The two step 02 files are both required.

This test covers all application definitions with [minimal provider tables](../tests/fixtures/year-full-schema-providers.sql). The stock image lacks pg_cron, so the runner omits just that extension loader and supplies empty cron relations for the existing health view. The Auth and Storage schemas are test doubles. Installation uses the local database owner. Application calls run as `service_role`, with separate browser-policy checks as `authenticated`. A synthetic session row models an already verified identity. No provider processes, genuine sign-in, mail delivery, production access, hosted upgrade or scheduled job are exercised here. This rehearsal cannot establish recovery of the hosted sign-in service.

## Results

- The ten installable files preserved both schools' existing inventory digests with school enablement off. All 16 new private tables had row security enabled and no direct read or write grants to the three application roles. All 19 new public service functions allowed the service role and refused execution by anonymous and authenticated clients.
- School A started with three existing placements including one suspended student. A school administrator prepared a class continuation, staged two decisions and then one more, and replayed the first receipt. Rolling back the activation after immediate constraint checks retained the staged plan and the old grade. Committing and replaying activation produced one audit event. The student saw Grade 8 and read-only Grade 7. A pending placement stayed explicit.
- The teacher created a classroom after activation. A repeated request returned the same classroom. The enrollment worker added one eligible student and then reported no due work. The existing `service_student_learning_navigation` and `service_teacher_dashboard_directory` functions agreed on the current class, year and assignment. The student with a pending placement saw no units. The administrator resolved a competing claim by handing the class to a second teacher. The original teacher lost the current view, and the learner saw the same classroom through the new assignment and enrollment. The separate school's inventory remained unchanged.
- School B started with a legacy classroom, an assignment, a redeemed invitation, an enrollment and an open diagnostic with server-stamped curriculum, academic, model and runtime provenance. An explicit mapping went through preview, confirmation, staging, replay and enablement. The existing student and teacher dashboards returned the same classroom data before and after mapping, including the original title, assignment and enrollment IDs. The student saw the existing subject as enrolled. All six cross-school reads across the three roles were refused.
- School B prepared a repeat placement. Confirmation without preserving the open diagnostic failed. The school then approved read-only preservation and activated the next year. The existing student and teacher dashboards no longer listed the closed classroom as current. The original classroom appeared in the teacher archive and School A retained its current access. A stale update failed with `year_read_only`. The original diagnostic, assessment blueprints, school B classroom, assignment, invitation, global profiles and memberships retained their complete row digests. The selected account and session identities and four synthetic callers' original class and learning-session policy results were unchanged.

## Fresh cluster restore

After both schools switched, the runner took a logical archive with `pg_dump`. It initialized a second PostgreSQL process with a new data directory, a different system identifier and a separate Unix socket inside the same offline container. It recreated only the test roles and restored the archive in one transaction. All 188 table counts and ordered row digests matched the source. The policy checks, dashboard reads, current context and activation receipt still matched. Activation replay left the restored data unchanged. The [checkpoint recovery rehearsal](sprint-18-5-recovery-20261214.md) separately covers interruption, withdrawal and damaged archives.

The SHA-256 digest of the SQL sources concatenated in rehearsal order, including the read-only inventory, was `37d532b7ffed7a630c6584e4e3e57661399f2df7906da0fea70ab42ffd7d2234`.

The synthetic pilot is structural test material. No questions were answered, no scoring was simulated and no actual curriculum approval is recorded. A real school still needs its own reviewed mapping and provider-specific acceptance before enablement. Production QA not run (paused by owner).
