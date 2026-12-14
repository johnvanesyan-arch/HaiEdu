# Sprint 18.5 academic-year lifecycle rehearsal

14 December 2026 UTC · Isolated candidate on top of [Sprint 18 localization](sprint-18-localization-20261214.md) at `fc90850`

**Follow-up on 14 December 2026.** The [role screens](sprint-18-5-role-screens-20261214.md) add a seventh installable SQL file after step 5 and a fifteenth adapter action. The evidence below describes the earlier six-file rehearsal.

## What changed

The legacy setup path opens an active year immediately. Subject rosters alone cannot establish a school's permanent student placements. The [approved policy](academic-year-rollover-localization-policy.md) requires the school to stage and approve placements before activation. Teachers then create the subject classrooms. This candidate models those steps in a disposable database. No existing school was switched to it.

The [candidate directory](../supabase/releases/sprint-18-5/) lives outside active migrations. Use the test fixtures for rehearsal. The query in step 0 requires two bound parameters. The remaining six SQL files install in the order listed.

| Step | File | Scope |
| --- | --- | --- |
| 0 | [Legacy inventory](../supabase/releases/sprint-18-5/00-legacy-inventory.sql) | Read-only comparison of counts and ordered identity digests for an exact school and year, or a separate unbound partition |
| 1 | [Foundation](../supabase/releases/sprint-18-5/01-foundation.sql) | School context disabled by default, permanent placements, explicit continuations, progression records and append-only audit |
| 2a | [Progression](../supabase/releases/sprint-18-5/02-progression.sql) | Preview, review, confirm, batch, withdraw and activate |
| 2b | [Setup](../supabase/releases/sprint-18-5/02-setup.sql) | Draft years, fixed class groups, continuation choices and protection against direct changes |
| 3 | [Classrooms](../supabase/releases/sprint-18-5/03-classrooms.sql) | Teacher creation after activation, duplicate claims and reviewed handover |
| 4 | [Enrollment](../supabase/releases/sprint-18-5/04-enrollment.sql) | Explicit subject approvals, queued reconciliation, eligible delivery and termination |
| 5 | [Year context](../supabase/releases/sprint-18-5/05-year-context.sql) | Role-specific summaries for active and archived years |

Further evidence covers the [foundation and setup](sprint-18-5-foundation-20261214.md), [classroom conflicts](sprint-18-5-classrooms-20261214.md) and [enrollment](sprint-18-5-enrollment-20261214.md).

## Request and database boundaries

The [internal request adapter](../supabase/releases/sprint-18-5/year-commands.mjs) takes an independently verified identity, a plain request body and an internal RPC client. It validates 14 actions, limits their arguments and translates known database results into stable codes. SQL checks the live actor, session, role and exact school again. Human routes cannot invoke the reconciliation worker. No HTTP listener or live authentication integration is installed.

| Role | Actions | Result |
| --- | --- | --- |
| School administrator | `setupYear`, `setupClass`, `preview`, `page`, `confirm`, `stage`, `withdraw`, `activate` | Review the outgoing placements, monitor batches and approve the new school year |
| School administrator | `approveSubject`, `claims`, `reviewClaim`, `resolveClaim` | Authorize one late subject or decide a competing teaching claim after review |
| Teacher | `createClassroom` | Confirmed subject programme and uppercase Latin A–E group in the active year, without a custom title |
| All three roles | `context` | Own placement and subjects for students, assigned classrooms for teachers, counts for administrators. An explicit historical year returns a read-only summary. |

The school administrator needs a live AAL2 session. Each preview follows only explicit group continuations. A missing continuation leaves a student pending. Promotion, repetition, internal transfer, leaving, graduation and pending outcomes preserve the person and existing evidence. Subject intentions are separate. The preview records current assignments to school classes, eligibility, relevant year state, choices and open learning sessions in a SHA-256 revision. Review pages contain at most 100 decisions.

Confirmation checks the revision. Unfinished sessions require a recorded choice to preserve the work read-only or completion before a fresh preview. Staging processes 1–250 decisions per call. A repeated request ID and size return the original receipt. A changed payload fails. Withdrawn plans keep their audit and staged history. Activation rechecks the revision and exact staged placements under a school-specific lock. It closes the outgoing context, enables the next year and records the decision in one transaction. The current-year read switches only at activation. Pending subjects do not reopen the prior grade.

The write checks cover learning sessions, institutional invitations, join codes and institutional enrollments. They need further review alongside every other writer, including assignment submissions, grades and evidence. No new lock is installed on hosted Auth tables.

## Offline verification

All 60 focused Node checks passed with synthetic accounts for two schools. The full repository run passed all 2,370 tests it discovered, with no skips or cancellations. The five adapter checks were added after that run started and passed separately within the 60 focused checks. These totals overlap. They install selected existing migrations with simplified provider, curriculum and learning tables. They cannot establish production schema parity, capacity or sign-in recovery.

- The [inventory rehearsal](../tests/year-legacy-inventory.test.mjs) kept three same-name rooms distinct and identified competing and missing assignments. It returned no rows for mismatched schools and years. It detected changed account, classroom and session identity with unchanged totals. Installing the remaining candidates with contexts disabled preserved the selected digests. The inventory emits counts and digests only. It does not approve a mapping or change a record.
- The [progression test](../tests/year-progression.test.mjs) paged 503 synthetic placements, staged 250, 250 and 3, and replayed the second receipt. The target year stayed hidden until activation. All 503 identities matched after activation. This checks correctness at one roster size. It is not a production latency benchmark.
- [Context tests](../tests/year-context.test.mjs) verified personal placement, restricted historical reads, missing or unpublished subjects, teacher assignments, school counts and tenant denials. The [request tests](../tests/year-commands.test.mjs) called all human operations as the service role with named arguments, checked invalid fields and role rejection, and kept unknown server diagnostics out of responses.
- PostgreSQL 17.6 passed 22 overlapping transaction cases across progression (5), teacher creation and claims (6), and enrollment (11). A separate [committed transaction rehearsal](../tests/year-lifecycle-postgres.mjs) installed all six SQL candidates together. Repeating the batch and activation produced one activation audit entry. The student saw Grade 8 and retained read-only Grade 7. No new classroom or subject enrollment was required.

Run from the repository root with installed dependencies. The four independent PostgreSQL commands require the cached PostgreSQL 17.6 image and local Docker. They use disposable instances without published ports or an external network.

```sh
node --test --test-concurrency=1 tests/year-*.test.mjs tests/sprint-18-5-*.test.mjs
node tests/year-lifecycle-postgres.mjs
node tests/year-progression-concurrency.mjs
node tests/year-classrooms-concurrency.mjs
python3 tests/year-enrollment-concurrency.py
```

## Design and remaining release work

The current role pages were checked locally with synthetic data at phone and desktop widths and enlarged text. John subsequently approved all three changes for local implementation.

1. School administrators get setup and progression review, unresolved decisions and a separate classroom conflict list.
2. Teachers get subject, grade and A–E selectors for the current year and a previous-classes view.
3. Students get their current placement, pending subjects and previous years. Their view has no rollover controls.

Before any live enablement, rehearse the full schema, review legacy links with the school, migrate only explicitly verified mappings, verify permissions and evidence parity, and prove pre- and post-activation recovery. Check offboarding, school transfers, assisted account recovery, analytics, legacy readers and all historical write paths. Connect authenticated and rate-limited request handling, role screens and the background worker. Perform two-school browser tests, review the Armenian labels and obtain release approval. The production sign-in incident and database change from PR #591 remain separate.

No production QA suite consumes the isolated candidate. The existing browser dependency check passed. Production QA not run (paused by owner). There was no live data access, database migration, plan change, deployment, merge or mail delivery.

Owner usability acceptance: not given.
