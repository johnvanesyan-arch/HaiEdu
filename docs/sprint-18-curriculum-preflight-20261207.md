# Sprint 18 — local curriculum-change preflight

Record date: 7 December 2026, Asia/Yerevan. Unpublished local candidate on `codex/sprint-18-local-recovery-20261207`, base `d4052ce561c652e5eb6ad05990c78db64073aac5`. John authorized this local preflight after the unfinished-work safeguards. Existing evidence is reused; GitHub Actions and production access are outside this task. Production QA remains paused and human review deferred.

Owner usability acceptance: not given.

**Later local checkpoint:** the [service-only commit-time guard](sprint-18-curriculum-commit-20261207.md) now has isolated atomicity/concurrency evidence. This earlier read-only preflight and its hash remain advisory; the executor uses its own freshly locked state contract.

## What the report answers

The report separates three questions that the older readiness helper combined:

1. **Release activation prerequisites:** current delivery claims, complete release/unit scope, forward or rollback lineage, pilot/production gates, reconciliations and blueprint status. These are observations of the existing release rules. Learner barriers are not installed in the global activation path.
2. **Learner transition:** each affected learner/school/enrollment/unit context, its original-result prerequisite, unfinished sessions and pending writing. An accepted definition alone is not a learner grant. A hold preserves work and clears no blocker.
3. **History and delivery consequences:** hashes of stored history, live item-reference hazards, departing work that would pause and returning work that still needs normal authorization/serving checks. A read-only snapshot does not certify that a later transaction will preserve data.

Forward activation and rollback are distinct operations. Rollback restores an already activated predecessor; it does not manufacture a reverse compatibility decision for learners who started only on the newer release. Original target-release results, registered legacy-adapter results (including adapters within the same release) and existing exact forward grants remain separate prerequisite observations. An existing R0→R1 grant may still be relevant when restoring R1 from R2; this does not infer R2→R1 compatibility.

The current contract is deliberately bounded to one programme and the complete, identical unit set of both releases. Retiring a release changes all of its unit claims, so a partial scope is blocked. More distant lineage, split/merged unit sets and exceptional unfinished-work clearance require separate policies rather than guessed mappings.

## Sources and local use

- [Offline evaluator and CLI](../scripts/curriculum_change_preflight.py): `assess_preflight(snapshot)` validates schema version 2 and returns a deterministic, fingerprinted report. JSON and Markdown output contain identities, counts, fixed status codes and hashes; they copy no saved answers, scores, writing text, hold reasons, feedback, bank contents, email addresses or credentials.
- [Read-only collector](../scripts/curriculum_preflight_snapshot.py): captures release and population observations in one repeatable-read, read-only transaction. The transaction mode is read back. It does not call actor/mutation RPCs or helpers that take row/advisory locks.
- [Offline regressions](../tests/curriculum-change-preflight-test.py) and [owned local integration](../tests/curriculum-preflight-integration.py): new coverage is separate from the unchanged earlier readiness, reversal, compatibility, history and unfinished-work receipts.

The collector includes active affected enrollments and historical learners referenced by either release, mappings, holds and known-programme unbound work. Contexts retain exact enrollment/school identity instead of assuming one learner has one school. Pending work is checked across the learner's programme/unit, matching the existing compatibility barrier; its own original school/enrollment is retained in the report so that it is not relabeled as another context's work. Empty writing placeholders do not become blockers; saved drafts, submitted work awaiting review and returned work do.

The exported coverage counts and hashes are reconciled by the evaluator. Reordering equivalent rows does not change the report, while altered facts change its fingerprint. Unknown fields, inconsistent identities/provenance, duplicate contexts, contradictory activation facts and malformed JSON are refused or reported blocked. Current gates/nonempty snapshot facts are derived rather than trusted from caller-supplied booleans. `collection.configurationSha256` additionally binds the existing compatibility-validator packages for every unit in both complete release footprints, including blueprint/runtime/model configuration. It is a scoped package fingerprint, not a complete platform-rule fingerprint or semantic-equivalence judgment. Accepted, stale, revoked, missing and unsupported mapping observations remain distinct.

Item-reference checks conservatively require current published, approved, unretired items with matching frozen versions/content. These combine lifecycle and content-gate observations; they do not claim every generic delivery path independently enforces that same conjunction. Normal delivery still has its own context, pool and media checks.

The offline CLI reads an already collected local file. It has no database URL, SQL, credentials, activation or rollback command:

```sh
python scripts/curriculum_change_preflight.py --snapshot /path/to/local-snapshot.json --format markdown --output /path/to/new-report.md
```

Outputs are created exclusively with private file permissions; an existing output or input/output collision is refused. No output option prints the report locally to standard output. Exit code zero means a report was generated, including when it lists blockers; malformed input or output refusal returns two. Imported JSON cannot prove its own live-database provenance or completeness, even when its internal counts agree. Every report has `executionAllowed: false`, `productionPromotionAllowed: false`, `executesMigrationWrites: false` and `requiresFreshExecutionTimeRecheck: true`. It is not a commit lease, approval, migration or executable release plan.

## Qualification and evidence

All **43 new offline regressions** pass on the final evaluator. They cover contradictory gates/lineage, complete unit scope, exact versus registered-legacy prerequisites (including a same-release legacy result), accepted definitions versus actual grants, stale/revoked/missing mapping observations, both rollback populations, pending writing and holds, ended-enrollment work on a third release, strict identity/privacy validation, deterministic/configuration hashes and CLI refusal/output behavior. The [offline receipt](evidence/sprint-18-curriculum-preflight-offline-20261207.json) binds final source and the raw captured output.

The final [owned provider receipt](evidence/sprint-18-curriculum-preflight-provider-20261207.json) passes **six named groups**, including cleanup. Thirteen ordinary read batches compare complete public/private application-table hashes before and after the collector/report and remain unchanged. Each independently recomputes the configuration-package checksum in another read-only transaction. A separate controlled writer commits a fixture gate change after the collector's first SELECT: the ongoing repeatable snapshot retains the original gate, while a later recapture sees the change. That deliberately concurrent write is excluded from ordinary before/after equality batches; server-enforced READ ONLY applies to both reader modes.

Fresh normal Auth/REST/Edge setup creates original starting results and partial Practice in two fictional schools, saved writing, a submitted/assessed task and an observational hold. The collector distinguishes accepted definitions from actual exact grants, observes revocation, keeps both rollback populations and refuses to infer reverse compatibility for a successor-only learner. A completed Diagnostic mutation is correctly refused by the existing immutability guard; a permitted unfinished-Practice metadata change alters the history digest. Current lifecycle/reference failures and production's unmet SME gate are reported. This is not a fresh active-mapping source-evidence-drift journey or an execution of every mapping-failure branch.

Three explicitly synthetic constrained imports exercise an older-release draft on an ended enrollment, an active session without original enrollment and a completed registered-legacy result/adapter. The last retains its unknown original enrollment and is observed through both same-release and cross-release legacy resolution. These are reader fixtures, not normal governed assessment delivery or new real-content acceptance. Item review flags are controlled fictional fixture state; no human approval is inferred. New actual fixtures cover one governed unit; multiple-unit boundaries and unsupported scope are qualified offline/source-wise.

The final captured negative-control fixture contains four contexts, two active enrollments, two history-only contexts, one unbound context and five unfinished records. It deliberately remains blocked; it is not a production learner assessment. The [snapshot](evidence/sprint-18-curriculum-preflight-snapshot-20261207.json), [JSON report](evidence/sprint-18-curriculum-preflight-report-20261207.json), [Markdown summary](evidence/sprint-18-curriculum-preflight-report-20261207.md) and [source/evidence ledger](evidence/sprint-18-curriculum-preflight-ledger-20261207.json) retain exact artifacts and scope. Provider receipt SHA256: `b2c6424a4627920b469ad2935b4f09eabfb585d99da371215d7267a748185067`.

Earlier source-bound receipts are retained in the ledger. Attempts 1–6 remain failed: fixture release-key duplication, a missing fixture context key, a correctly enforced Diagnostic immutability guard that the harness initially tried to mutate, pending-gate timestamp constraints, an invalid item-status enum and initially unapproved synthetic item review flags. Their corrections preserve normal constraints. Attempt 7 passed the prior exported scope before the configuration checksum addition; it is not substituted for final-source attempt 8. Source review also corrected omitted older-release work, cached-context misclassification, unknown-history digest omissions and binding-based legacy provenance. No failed attempt is counted as a passing final qualification.

Earlier [reversal](sprint-18-curriculum-reversal-20261207.md), [compatibility](sprint-18-baseline-compatibility-20261207.md), [history](sprint-18-learner-history-20261207.md) and [unfinished-work](sprint-18-unfinished-work-20261207.md) evidence is reused within its exact source scope. The earlier v1 readiness helper remains unchanged; its old limitation that every completed baseline is unmapped is preserved as a historical checkpoint rather than silently rewritten. No backup/destroy/restore, uploaded-file lease, browser matrix or production QA is replayed for a Python-only local reader.

## Remaining release boundaries

This implements a local observation/report workflow. It adds no global activation guard, learner migration writer, durable transition execution receipt, commit-time reservation, automatic rollback or reverse compatibility policy. A future execution path must revalidate the exact current roster, mappings, unfinished work, source/target fingerprints, authority, normal release gates and active claims under its own serialization before committing. Real-content compatibility and human/SME decisions are not supplied by fictional fixtures.

Required CI, browser assets, application/Edge sources, baseline schema, update plan and prior proposals remain unchanged by this slice. No source push, PR, merge, deploy, hosted migration, Notion synchronization or production access occurred.

Production QA not run (paused by owner); affected production QA for this slice: none. Human review deferred. GitHub Actions not triggered.
