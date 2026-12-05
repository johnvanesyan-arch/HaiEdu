# Connecting actual unit evidence

The manifest points to your actual private packet. It does not replace the packet or generate reviews. Keep original raw service/tool receipts and exact source inputs; do not create a fictional `passed` object to satisfy a gate. When adapting an older format, record the original file hashes, complete row selections and transformation in a reviewed adapter. An adapter may reorganize observed values; it may not invent them or change keys, outcomes or criteria.

## Artifacts and full inventories

Each `artifacts` entry has a unique local ID, a relative `path`, the file-byte `sha256`, and a role from `validate_unit_preparation.py`. `--root` is the common root for all paths. Absolute paths, traversal and symlink paths are rejected. Binary source PDFs/DOCX may be bound as artifacts; select JSON values from actual extraction/review receipts, or quote exact UTF-8 source text. The validator does not OCR, parse Office files or execute any content.

The sources phase needs textbook, programme, national-framework, subject-standard, currentness and source-map roles plus a real nonempty outcome inventory. A currentness document must report what was actually checked. A file hash alone does not establish that an official legal source is still current.

`inventory` and `inventoryBindings` cover all seven kinds: `questions`, `guides`, `outcomes`, `components`, `templates`, `texts`, `controls`. Bind the actual complete source array even when it is empty; an omitted optional binding does not prove that no templates/texts exist.

Each asset has `id`, `version`, `sha256` and `content: {artifact, pointer}`. `sha256` is SHA-256 of the selected **complete source row**, encoded as canonical UTF-8 JSON with sorted keys, no extra spaces and unescaped Unicode. It differs from the containing file's byte hash. Full-array bindings must resolve exactly the same rows, with no omitted, duplicated or extra ID/version. Use `idPointer`/`versionPointer` to select real fields. A genuinely unversioned source can use an explicit `versionLiteral` identifying its frozen revision; do not pretend that value was printed by an official source.

JSON pointers follow RFC6901 (`~1` for `/`, `~0` for `~`). The empty pointer selects the whole document. For example, a binding may select `/questions`, while an individual asset selects `/questions/0`. Optional `identityPointer` selects an ID within that full row.

## Actual grading capability

Every question declares `grading`: `option`, `finite`, `human` or `ungraded`. That value must match the frozen row through `gradingPointer` (default `/grading`). Do not relabel a finite question as human/ungraded to avoid controls. Record the actual supported response-format/version in the D02 capability evidence.

Option items expose their full options array through `optionsPointer` (default `/options`) and option identities through `optionIdentityPointer` (default the whole option value). This lets the validator derive the actual option-case set, rather than accepting an aggregate count.

If your existing authored data stores a different response-kind identifier, a lossless hash-bound inventory adapter can record the explicit mapping to these validation categories while preserving the complete original definitions and references. That mapping itself needs the actual capability review; it is not a runtime or scoring change.

## Frozen finite controls and executed answers

Each finite question version/key needs a positive and a negative control. Controls additionally include applicable alternate, blank, normalization and boundary cases under their actual contract. A validation refusal is not an incorrect graded answer. Existing generic malformed-input/negative-validator evidence may be reused when its dependencies are unchanged; new saved keys still need their own actual probes.

Each control's complete frozen source row must contain the metadata selected by these fields (the default source pointers have the same names):

- `questionId`, `questionVersion`, `questionSha256`: the exact finite question version and canonical complete question row hash.
- `category`, `expectedCorrect`, `expectedScore`, `expectedSchemaVersion`: the actual frozen expectation. Positive cases expect correct; negative cases expect incorrect.
- `input`, `executed`: original answer fields and the actual versioned response envelope. Both remain available as full JSON values.

The control inventory points `inputContent` and `executedContent` to those same values, with separately computed `inputSha256` and `executedSha256`. `inputPointer`/`executedPointer` can locate the fields within a differently organized full row. `schemaVersionPointer` defaults to `/schemaVersion`; `executedFieldsPointer` defaults to `/fields`. The entire frozen input must canonical-equal the executed answer fields. Only the separately recorded response envelope may differ; an adapter cannot replace the answer and still call the original control executed.

Alternative source field names use `<field>Pointer` (for example `expectedScorePointer`), not invented replacement values. If the original fixture lacks the actual executed envelope, retain it and bind the real execution record through a reviewed immutable combined row; do not overwrite the frozen case or fabricate an executed response.

## Dependency groups and coverage

Run `fingerprints` after binding the actual inputs. It prints group fingerprints and exact `coverageByGate`; it does not update the manifest or pass a gate. Copy those values into the appropriate gate's `bindings` and `covers`.

Coverage hashes are computed **asset contract hashes**, including the canonical source-row hash and validation-relevant identity, grading/control metadata and selectors. They are not interchangeable with the raw asset `sha256`. Changing content, a saved key, question version, grading classification or control expectation therefore invalidates the relevant bindings. Source-map file changes also invalidate outcome alignment.

Groups separate source/outcome, question, material, configuration, runtime, bank, local, authority, source-release, production and documentation dependencies. Reuse unchanged evidence with its original scope/limitations. Changed guide wording does not authorize an automatic blanket rerun of unrelated audio, writing or old-course journeys. The tool only reports invalidated evidence; an agent must decide and perform the affected actual checks.

## Gate records and evidence assertions

Each catalog gate needs a specific `note`, actual input `bindings`, exact `covers`, and every required `checks` entry. Each check contains one or more real evidence assertions. Required gates cannot be skipped by calling them inapplicable. Conditional A03/I03/F01 need an explicit `not_applicable` reason only when their actual inventory/profile makes them inapplicable.

Typical evidence assertions select a JSON value with `artifact` and `pointer`, then use:

- `equals` with an exact typed `expected` JSON value. Boolean true is not numeric1.
- `nonempty`, `zero`, `positive`, `all_true` for the appropriate actual observation.
- `quote` with an exact nonempty UTF-8 passage in the cited artifact.

A root `/passed`, `/success` or `/status` aggregate cannot stand in for a specific check, and repeating one receipt field for every check is rejected. Separate actual review findings and specific observations are required. This does not make an invented receipt trustworthy: never fabricate observed values, dates, review methods or success records.

Review gates include `reviewer.kind` (`automated`, `human`, `technical`), actual `identity`, `method`, `keyAccess` and a `limitations` array. Key visibility is `visible`, `blind_before_comparison`, `mixed` or `not_applicable`. Reading keys before solving is not a blind solve. Automated reviewers do not become independent human specialists.

Reused gates add `reuse.reason`, `originalScope`, `unchangedInputs`, `originalLimitations`, `rerunPerformed: false` and `originalEvidence` pointing to the unchanged original receipt. Do not describe reuse as a fresh test or infer unchanged inputs from a summary alone.

## Exact technical result operators

I02 `item_versions` and `guide_versions`, and I03 `control_ids`, use `inventory_ids`. Set `kind`, `idPointer`, `versionPointer`, mandatory `hashPointer` and, for item/guide results, `passedPointer` (default `/passed`). Every expected ID/version appears exactly once. Every question/guide result must actually pass. The fingerprint normally matches the canonical asset hash. For a distinct saved service fingerprint, declare `evidenceFingerprint`, its `evidenceFingerprintPointer` **inside the full current asset source row**, and `evidenceFingerprintDerivation` pointing to an actual content-bound derivation record. That record has `schemaVersion:haiedu-source-fingerprint-derivation-v1`, current `sourceAssetSha256`, `savedFingerprint` and a specific `method`. An old QA receipt cannot vouch for its own old fingerprint; current content and the source algorithm need an explicit binding.

I02 `every_choice_option` uses `option_cases`. Defaults are `questionIdPointer:/questionId`, `versionPointer:/version`, `optionIdPointer:/optionId`, `passedPointer:/passed`. All actual question/version/option combinations appear once and pass. With no option-graded questions, give actual zero-case evidence instead of fabricating cases.

I03 `actual_grades_vs_expected` uses `graded_controls`. Defaults select each result's `/id`, `/version`, `/validationRefused`, `/actualCorrect`, `/actualScore`, `/inputSha256`, `/executedSha256`. Overrides use `idPointer`, `versionPointer`, `refusedPointer`, `correctPointer`, `scorePointer`, `inputHashPointer`, `executedHashPointer`. Actual result rows also identify the **question/key used by the grader** through `/questionId`, `/questionVersion`, `/questionSha256` (overrides: `questionIdPointer`, `questionVersionPointer`, `questionHashPointer`). They must match the exact current question version and its canonical or properly source-bound saved fingerprint. Declaring the target only in the control plan is insufficient. Every frozen control appears once, matches the expected grade and both input hashes, and has `validationRefused:false`. Reported errors are not successful grades.

L01 `production_saved_key_controls`, where finite controls apply, uses `production_graded_controls`; earlier local results cannot stand in for production execution. Add `executionBinding:{artifact,pointer}`, `queryArtifact`, and the intended `unit.productionProjectRef`. The actual binding must match that project, a read-only connector execution, the graded-result file hash, exact query-byte hash and a timezone-aware actual execution time. This validates retained evidence; it does not execute a production probe or authorize one.

## Structured alignment and semantic review

S05's two per-outcome link checks require `outcome_links` over the complete actual outcome array. Specify `idPointer` and either `versionPointer` or its explicit source `versionLiteral`. Every retained outcome appears exactly once and equals its complete bound source row. Each has nonempty `nationalRefs` and `subjectRefs` arrays (override with `nationalPointer`/`subjectPointer`). Every citation names an existing official-role `artifact`, precise `locator`, and `relation`: `direct`, `partial`, `editorial_partial` or `supporting`. Partial/editorial/supporting links also contain nonempty `rationale` and `limits`. Citation field selectors can be set with `citationArtifactPointer`, `citationLocatorPointer`, `citationRelationPointer`, `citationRationalePointer`, `citationLimitsPointer`. Top-level alignment prose cannot replace per-outcome arrays. The machine checks structure and binding; the actual interpretation still needs source review.

R04's `meaningful_disposition` requires `semantic_dispositions`, an actual matrix for every retained question ID/version/canonical question hash. Defaults are `/id`, `/version`, `/questionSha256`, `/disposition`, `/rationale`, `/demandProfile`, `/nearestMatches`, `/noNearestRationale`; selector overrides use `idPointer`, `versionPointer`, `hashPointer`, `dispositionPointer`, `rationalePointer`, `profilePointer`, `nearestPointer`, `noNearestPointer`. Dispositions are `new_reasoning`, `intentional_practice_variant`, `authorized_protected_parallel`; an unreworked rework/omit item cannot remain in the retained packet. A protected-parallel disposition does not itself supply pilot authority. Every demand profile covers `scenario`, `solutionSteps`, `inference`, `answerReasoning`, `distractorReasoning`, `illustration`. Empty nearest-match lists require a specific corpus-bound explanation. The validator checks each record exists and matches its content; a reviewer must still judge whether the reasoning is useful, comparable and educationally defensible.

## Completion claims

Read the report's `phase`, `passed`, all blockers and limitations. Preparation uses 33 gates including conditionals; the full released phase contains41. A complete preparation report still grants no future bank acceptance, specialist validation or permission to mutate production. Follow the separate U/L gates only when their actions are authorized.

The pinned catalogue cannot be weakened to clear a failure. Reports identify the validator, catalogue and manifest hashes. Keep the report from each attempt, fix actual evidence, and write a new report filename. The provided Unit6 pending report is intentionally blocked and does not assess actual work in another chat.
