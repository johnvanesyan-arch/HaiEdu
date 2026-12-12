# Sprint 18 — curriculum change and reversal rehearsal

Record date: 7 December 2026, Asia/Yerevan. Application source `d4052ce561c652e5eb6ad05990c78db64073aac5`. Local working branch only; no application change or deployed migration.

**Later local checkpoint:** [The explicit compatibility backend is now implemented and locally qualified](sprint-18-baseline-compatibility-20261207.md). This earlier reversal report and its hashes describe the pre-mapping source. Real learner rollout and the remaining gates are still open.

John chose this slice after the [local data/file recovery rehearsal](sprint-18-start-20261207.md) and specified: **keep each original starting-assessment result; require an explicit compatibility mapping before moving the learner.** This is not permission to retest, copy mastery, relabel an old answer or mark a compatibility review passed.

## Existing mechanisms and actual gaps

| Concern | Existing source / reused evidence | Current boundary |
| --- | --- | --- |
| Published release identity and snapshots | `private.guard_curriculum_release_scope`, `private.guard_release_snapshot_immutability`; [Sprint 11K](sprint-11k-curriculum-versioning-provenance-release-gates.md) | Activated identity/snapshots cannot be rewritten, deleted or returned to draft. Status may return from retired to pilot under normal gates; current statuses are not irreversible terminal states. |
| One active release per programme/unit | `private.active_curriculum_release_units`, normal status triggers; [disjoint-release governance](disjoint-release-unit-governance.md), `tests/release-unit-scope.test.mjs`, `tests/release-unit-concurrency.py` | Conflicting claims, retirement rollback and concurrency already have scoped evidence. That evidence did not exercise a populated two-school successor/reversal journey. No direct claim-table write is needed. |
| Pilot / production gates | `private.enforce_curriculum_release_activation_gates` | Six pilot gates stay required. Production additionally requires external SME approval. Deferred human review does not satisfy that gate. |
| Original question versions | `private.preserve_item_version_snapshot`, `tests/item-snapshot-integrity.test.mjs` | Old snapshots remain immutable, but serving also checks the live item version/status. Changing a shared live item can make old work unplayable even after release reversal. Use distinct new question IDs for this narrow rehearsal. |
| Retirement and saved learner work | `private.lock_student_learning_context`, `tests/governed-learning-runtime.test.mjs` | Retired releases deny learner serving, answers, resume and dashboard reads. Records remain stored. Retiring a blueprint alone is a different behavior; its old bound sessions can resume. |
| Existing starting results | Lifetime governed Diagnostic indexes; `private.scoped_chapter_baseline`, `public.service_start_governed_session_atomic` | An R1 baseline is not automatically an R2 baseline. A second governed baseline for that programme/unit is refused with `diagnostic_baseline_requires_governed_mapping`. No governed-to-governed compatibility-mapping service was found. This is an operational gap, not a missing success assertion. |
| Archived teacher history | Exact academic-context resolver and `get-teacher-student` | Authorized teachers support retired-release read-only histories. This does not establish a retired-release learner archive interface. |
| Preview / activation operation | Manual bounded publisher SQL and existing source guards | No general semantic diff, learner migration, atomic transition API or durable transition receipt is delivered by the existing mechanism. The new local readiness assessment is advisory and is not installed in a production activation path. |

The source ledger reuses unchanged scope/concurrency/item-integrity evidence instead of rerunning every subject or production browser suite. No real accepted bank is replayed or approved here. This is subject-neutral test infrastructure, driven by programme/release/unit identities.

## New local readiness assessment

`scripts/curriculum_transition_readiness.py` compares pinned release snapshots, question-version hashes and learner impact. It produces deterministic added/removed/changed identities, input fingerprints, blocking reasons and a manifest fingerprint. It accepts no credentials and performs no SQL, file or network operation.

It blocks incomplete pilot gates, inconsistent programme/unit/predecessor scope, a changed reused live question, completed starting results without an explicit compatibility mapping, and unresolved open sessions. It never copies mastery or executes a migration; `productionPromotionAllowed` is always false. A caller-provided empty learner list cannot establish real operational readiness: inventory completeness must be independently checked. The rehearsal verifies its complete owned target-programme roster before assessment.

The current helper deliberately has no "mapping approved" shortcut. Implementing the actual versioned compatibility record, approval scope, migration service and history presentation remains work. This preserves John's policy while avoiding a fabricated mapping.

## Owned two-school procedure

```sh
python tests/curriculum-transition-readiness-test.py
python scripts/rehearse-curriculum-reversal.py --evidence-dir /tmp/haiedu-curriculum-evidence
```

Use the existing Python/Node dependencies and fixed local Docker socket. The entry point accepts only a result directory; no existing target, imported plan, DSN or credentials. It is not wired into Actions.

The fixture uses the current baseline and four forward updates, real local Auth/PostgREST/Edge services, six original fictional accounts and a shared R1 programme/unit in two schools. It retains the second programme as an unrelated control. R2 is a draft successor with new fictional source/reconciliation records, changed frozen outcome/skill labels and separate question/template/form/model/runtime identities. Synthetic pilot gates test the normal constraints; external SME remains pending.

Both existing learners complete R1 Diagnostic, answer one Practice question and save the next exact question/options. The control programme receives its own saved work. The readiness check must block cutover. Negative checks cover draft launch, ordinary student/teacher/school-admin governance writes, immutable snapshots and item versions. Missing-gate activation and an intentionally rolled-back status swap must leave R1 delivery and captured evidence intact. Production promotion must fail without SME approval.

Only inside this newly owned disposable fixture, the runner then **fault-injects** a committed status switch despite the negative readiness result. This measures actual current behavior; it is not a deployable release plan. It checks R2 navigation, R1 retirement denials, unmapped baseline refusal and unchanged original records. Two fresh learners create genuinely separate R2 starting/Practice records.

Reversal retires R2 and reactivates unchanged R1 in a READ COMMITTED transaction through the normal gates/triggers. R1 must resume its same session/item/options, preserve its original contracts and complete normally. R2 evidence must stay unchanged and remain visible to authorized teachers as retired history; R2 learners remain paused. Reciprocal foreign-school access is denied and the unrelated programme remains unchanged.

Captured evidence uses exact row multiplicities/hashes of release-, question-, session- and attempt-linked public/private rows plus frozen release-header fields. Expected release status/timestamp and trigger-maintained active-claim changes are checked separately. This is not a whole-database all-row preservation claim. Account credentials, tokens, contents and raw diagnostics remain private; temporary fixtures are removed.

## Results and remaining work

**Passed locally: nine end-to-end check groups and 18 offline readiness tests.** [The current receipt](evidence/sprint-18-curriculum-reversal-20261207.json) binds the unchanged runner/fixture/validator sources, all 38 locally bundled functions and their input hashes, pinned components, exact preservation fingerprints and the original failed-attempt summaries.

- Eight fictional accounts represent four learners, two teachers and two school admins. Two original learners use the same programme/unit in separate schools; two fresh learners create independent successor evidence. A separate programme remains an unchanged control.
- Ten learning sessions contain **17 answers for 17 distinct session items**. Failed activation and deliberate transaction rollback restore the original delivery claim. The committed local cutover preserves the captured original records and explicitly confirms the unmapped-baseline refusal, retired learner denials and read-only teacher history.
- Reversal reactivates the unchanged original release and resumes the same saved Practice session, question, options and bound contracts for both original learners. Their work completes normally. Successor records stay exact, with authorized retired-history reads and reciprocal foreign-school denials. The separate programme's captured records stay exact.
- The current readiness manifest remains **blocked**: `existing_baseline_transition_unmapped` and `open_work_disposition_required`. This pass does not override either blocker or implement a compatibility mapping. The SME production gate remains effective.
- The application catalogue exactly matches the current four-update head. Application functions, migrations, baseline SQL/seed, update contracts, browser assets, package files, QA scripts and workflows have no source change. The browser QA trigger guard passes; no full CI run is claimed.
- All eight local Auth sessions are closed and owned containers/network/temporary bundles are removed. Independent successful Docker listings confirm zero remaining fixture-labeled containers, networks or volumes. Diagnostic logs stay private.
- Final execution: **7 December, 02:10:53–02:11:58 Asia/Yerevan**. The receipt retains its actual UTC timestamps and microseconds. Runner files were unchanged during execution.

Five earlier attempts remain failed in the receipt. They exposed setup/reporting issues in the new harness: missing assignment validity fields, double JSON adaptation, inconsistent pending-gate timestamp metadata, a catalogue comparison outside its required transaction, and unqualified reporting queries after the catalogue's `pg_catalog` search path. All were corrected under the existing constraints. Review also separated the deliberately changed active pointer from frozen evidence and retained the exact immutable-snapshot SQLSTATE. These are local harness corrections; no production defect or production fix is claimed.

Current operational cutover remains blocked for existing learners pending the explicit compatibility mechanism and unfinished-work policy. The successful narrow reversal and preserved histories do not close Sprint 18 or that transition gap.

The next implementation must retain these boundaries:

1. Record compatibility explicitly against the exact source/target release, unit, source starting session, affected learner/context and reviewed change fingerprint. Do not infer compatibility from shared skill IDs, matching question counts or a successful technical rehearsal. Preserve the original session, score and provenance; do not manufacture an R2 assessment result.
2. Use the mapping only for its explicitly approved transition purpose. Do not transfer mastery, a Mastery pass or school marks. Changed or unsupported outcomes remain unresolved until a bounded compatibility decision exists; the user's policy does not authorize a new starting assessment as a shortcut.
3. Give every open session an explicit disposition. Retirement currently pauses it. Restoring R1 can resume original learners, but learners who began R2 also need a disposition if delivery reverses. Reversal is not uninterrupted delivery for both populations.
4. Revalidate the plan, current roster, authorization, original result, candidate fingerprints and active claim at the commit boundary. Preserve the normal transaction/isolation/gate controls and record a durable transition receipt. The offline manifest alone supplies none of those application-enforced guarantees.
5. Provide a separately authorized read-only history path for learners if retired work must remain directly accessible. The teacher archive check does not cover that learner interface. Any UI design or production rollout remains a separate bounded delivery.

Production QA not run (paused by owner); affected production QA: none. Human/SME/language review deferred. No source push, PR, merge, GitHub Actions, production read/write, settings change or release synchronization is claimed.
