# Sprint 25 database rehearsal

14 December 2026 UTC · PostgreSQL 17.6 · Two fictional schools

## Reproduce locally

With the project dependencies, a local Docker socket and a cached `postgres:17.6` image, run `node tests/ai-full.mjs` from the repository root. The [test](../tests/ai-full.mjs) extends the [Sprint 24.5 rehearsal](../tests/intervention-full.mjs) with two completed assignments, an active assignment and two teaching contexts. The [offline runner](../tests/fixtures/year-races.mjs) accepts no connection string. The transient container runs without a network, host ports or persistent volumes. Both PostgreSQL processes listen only on local sockets.

The fixture loads the checked application schema, technical seed, updates and prior sprint candidates through Sprint 24.5. PostgreSQL enforces the application's grants, constraints, triggers and version history. Local fixtures stand in for hosted identity, storage and scheduling. The test supplies simulated response text directly to the service procedures. It does not evaluate model quality, contact a provider or incur API charges.

## Installation and recovery

In the disposable database, apply [00-context.sql](../supabase/releases/sprint-25/00-context.sql) then [01-ledger.sql](../supabase/releases/sprint-25/01-ledger.sql). Both depend on the [Sprint 24.5 package](sprint-24-5-database-20261214.md). The service entry points are `public.service_ai_context_25` and `public.service_ai_ledger_25`. The private policy, daily counters, scoped requests and teacher review history occupy four tables.

The SHA-256 digest of the two SQL scripts concatenated in installation order was `b454b36f32c859a7ded6f084c51b31139b105b7381d17f1f1e367134185ef17b`. The runner checks that neither script changes during the rehearsal.

Installation preserved row counts and SHA-256 digests across all 204 pre-existing tables. The test established a fresh comparison point after a simulated content administrator published a synthetic guide through the existing AAL2 workflow. AI requests, retries, failures and review decisions then left those 204 tables unchanged. Reapplying both scripts preserved the populated ledger and its nondefault policy. A custom-format dump restored into a second cluster with a different PostgreSQL system identifier. Row counts and digests matched for all 208 tables. The access checks, current hint, kept draft, completed receipt and usage totals passed again after recovery.

## Workflow and isolation

| Check | Observed result |
| --- | --- |
| Service boundary | Anonymous and authenticated database roles could not call either function. All four private tables had row security enabled. The service role lacked direct table access. |
| Membership and scope | Expired sessions, mismatched session owners, the wrong school or year, an unrelated teacher, an unavailable skill and a disabled school were denied. |
| Student evidence | The submitted practice returned one correct answer out of two. Its reassessment returned one out of one. An open, unsubmitted assessment gave no explanation or teacher feedback. The context omitted raw responses, questions, option text and direct identifiers. Cancelling a completed assignment in a rollback transaction blocked the student and teacher from replaying previously completed requests. |
| First hint | The synthetic guide in review supplied no hint. Publishing the reviewed version exposed its first hint only. Archiving the guide invalidated the previous hint receipt. |
| Human review | A generated activity began as a pending private idea. A teacher edit retained the original and created a second revision. The third revision recorded the decision to keep it. Another classroom saw no draft, and no question, course, assessment, assignment or grade changed. |
| Failure handling | A suspended teacher could not complete a reservation. A disabled policy blocked access and receipt replay. A reservation aged beyond 120 seconds could not be completed. |

## Limits and concurrency

The simulation defaults to 24 reservations per actor across schools and 200 per school per UTC day. Each reservation costs two fictional units against the school's daily ceiling of 300, so the default expense ceiling allows at most 150 requests across the school. A failed or expired reservation consumes budget. A successfully replayed request adds no cost. The private usage view exposes day, task, state, calls and cost only.

The runner observed seven Sprint 25 lock waits on independent PostgreSQL connections, in addition to six from Sprint 24.5. Duplicate reservations charged once. Concurrent identical completions returned the same pending draft. A competing decision based on the previous draft revision conflicted. At the actor, school and simulated expense limits, only the first of each pair obtained the final slot. The refused call left both counters unchanged. Lowering the actor limit while a request waited on an existing counter also invalidated that pending charge.

The main school recorded four reservations costing eight units, including a failure. A different school still admitted one reservation after the unit price increased to three. Across both schools the usage view recorded five requests, two failures and eleven simulated units.

## Rollback and remaining checks

For a rehearsal rollback, disable the assistance feature, retain the private review history and check the original assignment and report flows. A fresh local restore does not establish a hosted recovery objective. Any future release requires a separate deployment decision, retention policy for private drafts and receipts, realistic capacity testing and review of real provider controls. Live provider evaluation remains in phase 25.7.

Production QA not run (paused by owner).
