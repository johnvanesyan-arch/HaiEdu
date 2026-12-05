# HaiEdu unit preparation: mandatory new-chat runbook

Version: 2026-12-05. Apply to any subject, grade and bounded unit; derive counts and contracts from its sources.
Preparation ends with an evidence-bound review packet. Publication readiness and production execution are separate scopes.
Reading this document, generating a template, or obtaining a validator pass grants no authoring or production authority.

## Copy this instruction into every new unit-preparation chat

> Read UNIT-PREPARATION-RUNBOOK.md first, then the current repository AGENTS.md, project-status.md and applicable policies.
> Identify the authorized subject, grade, unit, sources, learning contract and work boundary before authoring.
> Show a gate ledger with required gates, actual evidence paths/locators, verification status, gaps and next actions.
> Work through sources → design → authoring and review → focused owned-local verification → complete review packet.
> Do not skip a required step because another unit completed it. Reuse only evidence whose relevant inputs still match.
> Do not label preparation done while any required preparation gate is pending, missing, stale or unverified.
> Keep specialist review, any exact-version waiver, owner acceptance and publication decisions explicit and separate.
> Keep recordings deferred, preserve older content/activity, and avoid redundant full test or production QA runs.
> Use the offline validator and include its report; a pass does not prove semantic correctness or authorize production.

## Start with the actual current state

1. Read the current checkout's `AGENTS.md`, `docs/project-status.md`, `docs/sprint-roadmap.md`,
   `docs/subject-neutral-core.md` and `docs/assessment-evidence-blueprint-policy.md` before designing the unit.
   Evidence: `context/current-state.json` with inspected paths, source revision, dates and exact relevant section locators.
2. Read the most recent completed unit's preparation, acceptance and actual closure, resolving superseded checkpoints.
   Evidence: `context/predecessor-state.json` linking the final closure and distinguishing historical pending statements.
3. Save the user's actual task and authorized boundary; identify preparation-only work and any separately authorized action.
   Evidence: `context/task-scope.json` with instruction locator, unit identity, permitted actions and outstanding decisions.
   A prior unit's bank approval, manual-review waiver, specialist deferral or activation permission never transfers.
4. Create one private evidence root and a manifest using the bundled CLI from its directory:

   ```bash
   python3 validate_unit_preparation.py template --out unit-manifest.json
   ```

   Evidence: the populated `unit-manifest.json`; preserve the template's gate/schema identifiers and bind real artifacts.
   Paths must resolve under the selected root. Keep protected bank text, keys and fictional credentials out of public logs.
5. Show the initial ledger before authoring and update it after every phase or material change.
   Evidence: `review/gate-ledger.md`; every row names a gate, required phase, status, artifact path plus precise locator,
   verifier/provenance, remaining gap and next action. A checkbox or “reviewed” sentence alone is insufficient evidence.
   Use the validator's gate IDs. Record failed, unverified and inapplicable cases honestly with the applicable contract.

## Wire actual evidence into the manifest

The step filenames below are suggested organization, not a requirement to rename or recreate existing receipts.
Use the original actual evidence and its precise locators; preserve raw receipts and errors. Do not fabricate normalized
receipts or create a root `passed: true` object to stand in for every source, review, control and preservation check.

- `schemaVersion` is `haiedu-unit-preparation-manifest-v1`; `unit` declares id, subject, grade, title and
  `profile` (`learning_only` or `assessed`). `contract` records the actual versioned unit contract and explicit exclusions.
- `artifacts` maps artifact IDs to `path`, `sha256` and `role`: paths are relative to `--root`; hashes bind actual file bytes.
  Use actual accepted role names, for example `textbook`, `programme`, `national_framework`, `subject_standard`,
  `source_currentness`, `configuration`, `runtime`, `bank_snapshot`, `local_run`, `authority`, `review` and `documentation`.
  Missing files, changed bytes, path traversal and symlink paths fail validation. Private content stays in the private root.
- `inventory` lists actual `questions`, `guides`, `outcomes`, `components`, `templates`, `texts` and `controls`.
  Each asset declares `id`, `version`, canonical `sha256` and `content: {artifact, pointer}` selecting its COMPLETE source-array row.
  All seven `inventoryBindings` are mandatory: bind each actual full source array, including genuinely empty optional arrays.
  A whole-file hash and a canonical selected-asset hash serve different purposes; never substitute one for the other.
  An optional `identityPointer` verifies the selected content's real ID. Inventory every version rather than aggregate counts.
- Question `grading` (`option`, `finite`, `human` or `ungraded`) must match its source `gradingPointer` (default `/grading`).
  Optional `requiresControls` must agree. Asset selections cannot omit validation-relevant fields from their complete source rows.
  Option items expose actual options through `optionsPointer` and optional `optionIdentityPointer`.
  Controls source-bind `questionId`, `questionVersion`, `questionSha256`, `category`, `expectedCorrect`, `expectedScore`
  and `expectedSchemaVersion`; retain `inputContent`/`executedContent` references and `inputSha256`/`executedSha256`.
  The complete original input must equal executed `/fields` (`executedFieldsPointer` configurable); matching two hashes alone
  is insufficient. `schemaVersionPointer` defaults to `/schemaVersion`. Categories are `positive`, `negative`, `alternate`,
  `blank`, `normalization` or `boundary`; each finite question version/key needs positive/negative and applicable variant cases.
- `gates` uses catalog IDs with `status`: `complete`, `reused`, `pending`, `blocked` or genuinely `not_applicable`.
  Copy computed fingerprint groups into `bindings` and computed asset-key/contract-hash maps into `covers` from `fingerprints`.
  Coverage uses the complete asset body plus validation metadata contract, not the raw selected-asset `sha256` alone.
  The `fingerprints` command prints these values; it does not complete gates, mutate the manifest or perform the referenced work.
- `checks` maps every catalog check ID to assertions selecting an actual artifact and JSON pointer, or an exact quoted passage.
  Assertion operators include `equals`, `nonempty`, `zero`, `positive`, `all_true` and `quote`; choose the actual observed fact.
  Exact-set checks use `inventory_ids` with `kind`, ID/version pointers and mandatory `hashPointer` over actual result rows.
  Question/guide QA rows must have `passedPointer` (default `/passed`) equal to true. A saved `evidenceFingerprint` override
  needs `evidenceFingerprintPointer` inside the complete source asset and `evidenceFingerprintDerivation` referencing JSON with
  `schemaVersion: haiedu-source-fingerprint-derivation-v1`, current full-row canonical `sourceAssetSha256`, `savedFingerprint`
  and actual `method`; a QA receipt cannot vouch for its own source fingerprint.
  I02 requires the exact question and guide result sets; I03 requires the exact control set. Aggregate totals cannot replace them.
  I02's `every_choice_option` uses `option_cases` for every actual option/version; I03's `actual_grades_vs_expected` uses
  `graded_controls` to verify frozen expectations, actual grades, zero refusals and original/executed response hashes per control.
  Actual result rows must also match question ID, version and canonical question hash or its properly source-bound service fingerprint.
  S05's `per_outcome_national_links` and `per_outcome_subject_links` require `outcome_links` over every complete outcome row.
  `nationalRefs`/`subjectRefs` (pointers configurable) cite a `national_framework`/`subject_standard` artifact, locator and relation.
  Partial/editorial links need rationale and limits; top-level “aligned” flags cannot establish per-outcome alignment.
  R04's `meaningful_disposition` requires `semantic_dispositions` over the actual matrix for every question ID/version/canonical hash.
  Each row needs disposition/rationale, demandProfile for scenario/solutionSteps/inference/answerReasoning/distractorReasoning/illustration,
  and nearestMatches or noNearestRationale. “Whole bank reviewed” flags are blocked; see `EVIDENCE-FORMAT.md` for field details.
- Review gates declare actual `reviewer.kind`, `identity`, `method`, `keyAccess` and `limitations`.
  `keyAccess` distinguishes visible keys, blind-before-comparison, mixed access and inapplicable cases; retain every limitation.
- Reused gates additionally declare `reuse.reason`, `originalScope`, `unchangedInputs`, `originalLimitations`,
  `rerunPerformed: false` and an `originalEvidence` assertion referencing the original raw receipt.

The catalog is pinned; do not relax checks or backfill passing receipts. The template starts pending and validates as blocked.
The engine reads evidence/hashes/assertions without executing scripts, SQL, project tests, browser, network or production actions.
Phases are cumulative: `sources` → `authoring` → `preparation` → `publication_ready` → `released`.
Sources require all official source roles, `source_map`, nonempty outcomes and seven array bindings, but no authored questions/guides; preparation excludes U01/SME acceptance.
A03 applies only with supplementary texts/templates; I03 only with finite typed questions; F01 only to an assessed profile.
For inapplicable conditional gates, record `not_applicable` and the true reason; required gates cannot be waived this way.
For assessed units, F01 needs the explicit pass rule/denominator, qualified form capacity, unseen-exposure rules, retry/Review
and per-attempt transition contract in actual evidence. Do not apply learning-only exclusions to an assessed contract.

## Catalog-to-step index

The authoritative 41-gate definitions and required check IDs are in `gate-catalog.json`; step numbers are workflow references.

| Phase | Gate IDs and subject | Workflow steps |
| --- | --- | --- |
| sources | S01 current scope; S02 complete textbook; S03 current programme; S04 framework/annual standard | 1–9, 18 |
| sources | S05 literal outcomes/alignment; S06 errata and unavailable sources | 9–13 |
| authoring | D01 component trace; D02 supported capabilities; D03 teaching sequence; D04 allocation contract | 13–18, 25 |
| authoring | A01 guides; A02 question definitions; A03 supplementary materials; A04 illustrations/access/leakage | 14, 17, 19, 23, 25 |
| authoring | R01 subject review; R02 natural language; R03 full corpus; R04 semantic dispositions | 20–24 |
| authoring | R05 protected separation; R06 reviewer and key visibility | 20–24 |
| preparation | I01 guarded imports; I02 exact QA; I03 saved-key typed controls | 25–29 |
| preparation | I04 learner flow; I05 teacher/isolation; I06 old-row preservation | 28, 30, 32 |
| preparation | I07 native rendering; I08 completed run/errors/cleanup | 31, 33–34 |
| preparation | P01 frozen packet; P02 final evidence review; P03 record/decisions; P04 private handoff | 35–37 |
| preparation | F01 assessed contract and qualified capacity, conditional on `assessed` | 16, 20–21, 29 |
| publication_ready | U01 exact owner authority; U02 safe packet; U03 fresh fences; U04 approved source release | 38–40 |
| released | L01 actual import/QA/approval; L02 rollback; L03 activation/readback; L04 final records/delivery | 40 |

## Phase 1 — sources, currentness and exact outcomes

6. Identify the official current programme, annual subject standard and national framework; inspect their legal/version pages.
   Evidence: `sources/currentness.json` with official URLs, exact versions, annex links, actual retrieval/inspection dates,
   qualified local copies and hashes. Retained unchanged large documents may be rehashed instead of downloaded again.
   An offline file proves its bytes, not that an official source is still current; record unavailable currentness as a gap.
7. Verify the complete textbook is available with edition, original hash and any split/extracted-copy provenance.
   Evidence: `sources/textbook-provenance.json`; for derived PDFs, retain original page ranges and equivalence evidence.
   Do not describe a derived PDF as byte-identical to the original. Verify printed/PDF numbering rather than assuming offsets.
8. Read every page in the applicable unit, its contents entry and boundaries; inspect critical pages visually.
   Evidence: `sources/page-coverage.json` enumerating every printed/PDF page and its actual read method/receipt.
   Bind critical tables, figures, exceptions, worked examples and unit boundaries to page images and inspection notes.
   OCR/text extraction is useful evidence of reading but cannot establish visual table/figure correctness.
9. Inventory QR codes, appendices, audio, external links and other referenced dependencies.
   Evidence: `sources/external-dependencies.json` with each locator and reviewed, unavailable or unknown status.
   Do not invent content from an unreviewed QR appendix or claim it supports a paradigm, rule, exercise or answer.
10. Extract every applicable programme outcome verbatim, including whitespace-sensitive identifiers and its source locator.
    Evidence: `sources/outcomes.json` with table/row/cell or paragraph locators and source hashes for each outcome.
    Unnumbered official outcomes keep actual JSON `null` official codes; editorial references are separate fields.
    Preserve literal printed codes exactly, including punctuation/scripts. Never fabricate H-codes or renumber source outcomes.
11. Map each outcome individually to the current national framework and annual subject standard.
    Evidence: `sources/outcome-alignment.json` with normative identifier, exact locator, rationale and explicit limits per link.
    Mark partial/editorial mappings; top-level alignment prose does not replace populated per-outcome references.
    Recognition or finite written answers cannot certify complete speech, listening, writing, collaboration or social attainment.
12. Record source contradictions and proposed teaching corrections without rewriting the source record.
    Evidence: `sources/source-issues.json` with printed wording/locator, corroborating source and visible guide correction.
    An unresolved material contradiction blocks affected content; disclose narrower support and pending decisions.

## Phase 2 — teaching design and bounded learning contract

13. Decompose taught content into editorial components, preserving mandatory versus additional content/outcomes separately.
    Evidence: `design/component-map.json` linking each component to textbook pages and exact programme outcomes.
    Components are teaching aids, not newly official outcomes. Mandatory content may support an additional outcome.
14. Design guides around an explanation, guided worked examples, visible reasoning and a short supported application.
    Evidence: `design/guide-plan.json` with each guide's pages, outcome links, example demands and author-created assumptions.
    Include the actual final guide locator later; an inventory of titles does not prove examples teach the required reasoning.
15. Specify proposed inventory, item purposes and expected coverage; justify counts from defensible content.
    Evidence: `design/bank-plan.json` with per-component purposes, planned versus supported counts and shortfalls.
    Do not inherit another unit's sizes, fill a numeric target with redundant tasks or invent untaught procedures.
16. Freeze the learning contract and distinguish its proposal/acceptance status from technical implementation.
    Evidence: `design/learning-contract.json` with version, starting coverage, unlock rule, Practice scope, session behavior,
    supported response types, help/recovery, scoring and exclusions, each bound to governed configuration/runtime locators.
    For an authorized learning-only design, prove Diagnostic completion at any score opens the declared guides/Practice.
    Keep additional components out of hidden initial gates; prove no Mastery/Review binding, formal pass rule or school mark.
    Other units must follow their own explicit contract; this runbook does not impose one universal scoring/unlock model.
17. Plan productive work separately when the source requires it, even if automated coverage is intentionally partial.
    Evidence: `design/productive-work.json` identifying supported teacher-feedback tasks, unassessed outcomes and limitations.
    A private optional delivery template does not make mandatory programme productive/social work optional.
    Templates create no real class, assignment, recipient or submission during preparation.
18. Identify shared-core versus subject-extension scope and unchanged dependencies before implementation.
    Evidence: `design/change-scope.json` listing actual changed files/data, extension/version contracts and affected consumers.
    Subject, grade, language, response format, unit size and learning rules must not become shared-core defaults.

## Phase 3 — authoring, complete-bank comparison and review

19. Author immutable, versioned questions, keys, options, hints, explanations, guides and any private feedback definitions.
    Evidence: `content/inventory.json` mapping every exact item/material version to its private artifact and hash.
    Bind every premise, answer, distractor rationale, example and solution step to source-supported concepts and assumptions.
    Record illustration provenance/reuse, or an explicit no-image rationale, in `content/source-trace.json`.
20. Freeze the entire applicable skill bank, relevant immutable history and proposed batch before semantic review.
    Evidence: `comparison/corpus.json` with codes/versions, status, exposure history, snapshot time, source revision and hashes.
    Include draft, approved, published, retired and historically exposed versions across families, releases and purposes.
    Inspect related/equivalent skill/outcome mappings. Missing protected content is a blocking gap, never an omitted bank.
21. Compare each candidate with that corpus and within the batch for actual educational substance.
    Evidence: `comparison/per-item-review.json` with scenario/stimulus, demand, solution/inference and distractor profiles,
    nearest matches, illustration reuse, exposure findings, disposition and reasons for every proposed version.
    Use new reasoning coverage, intentional practice variant, or redundant—rework/omit. Do not count practice as independence.
    Protected parallel variants require a fresh explicitly bounded authorization and all pilot criteria; never inherit that exception.
    Pair counts and exact-text/metadata checks alone do not establish semantic review or deep manual inspection of every pair.
22. Review subject meaning/source fidelity separately from natural, age-appropriate Armenian.
    Evidence: `review/source-subject-review.json` and `review/armenian-review.json`, each enumerating exact reviewed versions,
    findings, corrections, unresolved issues and reviewer identity/provenance, including automated-author/reviewer involvement.
    Check stems, options, keys, hints, guides and feedback for natural terminology, ambiguity and unnecessary reading burden.
23. Record answer-solving conditions accurately and review every guide, worked example and private teacher template.
    Evidence: `review/solve-and-material-review.json` stating which items were solved before keys and which had keys visible.
    Automated review is not independent human specialist validation. Source review is not owner usability acceptance.
24. Apply bounded corrections as new versions where required; refresh only affected source/comparison/review evidence.
    Evidence: `review/correction-log.json` linking old/new versions, reasons, dependent gates and refreshed artifacts.
    Preserve original approved wording/history when unchanged; re-read relevant bank fingerprints before the later deployment.
25. Prepare typed-response controls for every typed version using the runtime's exact supported response envelope.
    Evidence: `controls/typed-vectors.json` with source item/key hash, case ID, frozen fields and exact executed response hash.
    Include positive, negative, each accepted variant, blank/missing-field and relevant normalization/boundary cases.
    Preserve required `schemaVersion` and field structure; do not add an unsupported inflector or new normalization behavior.
    Define expected graded/correct/incorrect separately from expected validation refusal; invalid envelopes never count as graded.

## Phase 4 — one focused, owned-local backend and native journey

26. Freeze exact inputs and prepare guarded local imports against the current actual schema/services.
    Evidence: `local/input-bindings.json`, compiler review and emitted-artifact hashes; bind source, content, model and contracts.
    Guards identify the owned local host/resources and preserve existing rows; local SQL is not production publication SQL.
    Keep proposal/import bindings inactive except the explicitly marked fictional local copy used by this run.
27. Qualify unchanged runtime, schema, API, function and browser dependencies for evidence reuse.
    Evidence: `local/dependency-qualification.json` with relevant source/bundle/function identities and prior evidence hashes.
    Reuse only when all relevant inputs and contracts match. Explain migration debt or missing dependencies explicitly.
    Changed inputs invalidate affected evidence; a current filename or old passing receipt does not prove equivalence.
28. Inventory every existing application table/old-row scope and establish older-unit learner/teacher baselines.
    Evidence: `local/before-inventory.json` with counts and deterministic row hashes, plus `local/old-unit-baselines.json`.
    Distinguish exact restored historical fixtures from new minimal synthetic baselines and separately reused old journeys.
29. Run current question/guide QA and actual saved-key typed grading on the exact imported versions.
    Evidence: `local/content-qa.json`, `local/guide-qa.json`, `local/typed-results.json` and actual command/SQL receipts.
    Reconcile every control ID to its actual response, score and graded/refused status; summarize expected versus observed counts.
    Positive/negative answer controls must reach grading. Unexpected refusals or unexercised cases leave the gate open.
    Optional misconception advisories remain advisories when the current contract says so; never invent categories to silence them.
30. Complete one fictional learner–teacher flow through actual local Auth/API/backend services.
    Evidence: `local/journey.json` with ordered requests, response locators, fictional identity/tenant scope and persisted readbacks.
    Exercise the starting contract, guide/Practice unlock, supported typed saving, help, selection, reload/resume and teacher visibility.
    Verify own-teacher access and wrong-subject/wrong-tenant denials using the actual authorization surface.
    State precisely which items/variants the learner used; exhaustive control coverage is separate from a short learner journey.
31. Inspect necessary new content in actual native local pages at desktop/mobile and 200% text.
    Evidence: `local/native-check.json` with page/material versions, viewport/text settings, captures and actual observations.
    Cover all new guides and relevant item/teacher states, saved resume and unexpected browser/service errors.
    Record any content overflow or missing explanation. Screenshots alone do not prove interaction, real-device or accessibility testing.
    Reuse unchanged shared chrome/layout evidence; these captures do not establish owner usability acceptance.
32. Independently compare after-state with all old-row inventories and the selected older-unit surfaces.
    Evidence: `local/preservation.json` and actual readback receipts for old releases, answers, sessions and teacher scopes.
    Enumerate every permitted fixture-only coordination change by table/row/column, exact before/after and reason.
    A broad allowlist is insufficient. Older answers/history may not change; unexplained differences block completion.
33. Close the owned run and independently verify cleanup of only its created resources.
    Evidence: `local/run-receipt.json` with actual exit/status and `local/cleanup.json` with owned container/network checks.
    Report fictional task/session creation exactly. Never reset production learners or clean up unrelated resources.
34. Preserve original failures, refused calls and incomplete attempts, then bind any narrow harness repair.
    Evidence: `local/failures/` plus `local/repair-binding.json` retaining original source/error/start receipt, reviewed diff,
    original frozen case hashes and executed-envelope hashes. Distinguish transport repair from content/runtime changes.
    Resume the same owned stack when safe; do not erase the failure or rerun already passed stages merely for a clean narrative.

## Phase 5 — freeze, validate and deliver the preparation packet

35. Bind actual evidence files and exact source/content/asset dependencies in the manifest, using relative portable paths.
    Evidence: `unit-manifest.json`, content/material inventory and explicit reused-evidence qualifications.
    Then record fingerprints and validate from the bundle directory, replacing `/path/to/unit-evidence` with the actual root:

    ```bash
    python3 validate_unit_preparation.py fingerprints --manifest unit-manifest.json --root /path/to/unit-evidence
    python3 validate_unit_preparation.py validate --manifest unit-manifest.json --root /path/to/unit-evidence --phase preparation --report report.json
    ```

    Evidence: the actual `report.json` and command exit status. Inspect every failure/unverified gate and fix its evidence.
    Outputs refuse overwrites; choose a new report filename for a later validation and retain the earlier result.
    Missing, changed or unverified required evidence must exit nonzero. Do not relabel missing work as passed or optional.
    Fingerprinting records bytes; it cannot turn an unsupported claim into verification or prove semantic correctness.
36. Review the completed receipts and their bindings without replaying completed tests.
    Evidence: `review/final-packet-review.json` with checked manifest/report hashes, exact coverage, limitations and remaining gates.
    An independent reviewer must disclose its provenance; do not manufacture human independence or approval.
37. Deliver the complete private packet and a sanitized, self-contained preparation report.
    Evidence: `packet/index.json`, `packet/preparation-report.md` and `packet/remaining-decisions.json` with portable paths/hashes.
    Include sources/maps, exact materials, source/language/semantic reviews, controls, local receipts, failures, preservation,
    cleanup, reused-evidence qualifications, manifest, validator report and final gate ledger. List any intentionally omitted file.
    Public reports contain identifiers, aggregate results and restricted evidence references, never original private bank prompts/keys.
    State what is prepared, actually verified, reused, not exercised, deferred and still blocked; keep recordings deferred.
    “Preparation complete” requires every required preparation gate verified; publication and specialist status remain separate.

## Optional later phase — publication readiness, then separately authorized execution

38. Only when requested, prepare exact-version bank/material/model acceptance and any bounded manual-review waiver request.
    Evidence: `publication/decision-packet.json` with exact manifest hash, owner instruction locator, permitted scope and pending gates.
    Specialist review remains pending unless actually performed or explicitly deferred for this exact unit by the owner.
    Technical QA, automated review and another unit's waiver cannot supply that decision or certify full productive attainment.
39. Prepare separately reviewed production-safe inactive imports and fresh currentness/preservation/runtime qualifications.
    Evidence: `publication/readiness.json` with emitted hashes, version/family QA, normal approval requirements and restoration plan.
    Include actual rollback/restoration and independent final-readback requirements; do not execute them from preparation authority.
40. Execute production mutations, release/merge and synchronization only under their specific current authorization and gates.
    Evidence: actual execution journal, rollback/restoration receipts, activation/readback, exact-commit required CI and source checks.
    With finite questions, L01 requires `production_graded_controls` with its own actual project/query/result-byte/executedAt
    execution binding; local grading controls cannot substitute for the actual production read-only saved-key probes.
    Preserve all earlier rows/activity; create no real learner session/task as a side effect. Align current status and delivery records.
    Production browser QA remains “not run (paused by owner)” unless specifically requested; identify affected suites accurately.
    Do not dispatch broad QA, repeat old unit releases, recordings, audio/writing suites or full journeys because a chat changed.
    Run focused checks for changed inputs plus genuinely mandatory release checks; never replace a required gate with reuse.

## Historical anchor and next-unit context

At the 2026-12-05 handoff, Armenian Language 7 Unit 5 is live and fully closed at
`db8e08758928058fd579489cf8ddc989e8c05829`; earlier preparation/acceptance pending text is historical.
Reference: `docs/armenian-7-unit-05-{preparation-20261204,publication-review-20261205,publication-20261205}.md`,
their evidence JSON, and the final handoff's `HANDOFF.md`/publication closure. Read current main if it has advanced.
Do not replay Unit 5's publication, local stack or completed checks. Its scoped waiver does not approve a new bank.
The next planned unit is Armenian Language 7 Unit 6 «Բայ» (Verbs), printed textbook pp.125–174;
Grade 7 programme `programme-current-tables.json` table31 continues in table32; table39 is another grade.
These locators are context for an explicitly authorized Unit 6 task, not defaults for other subjects or permission to start it.
