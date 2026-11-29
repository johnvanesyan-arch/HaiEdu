# Algebra 7 Chapter 1: source and grading plan

**Later local implementation:** the owner authorized the capability and content work after this preparation. See the [28 November delivery](algebra-7-chapter-01-delivery-20261128.md); the preparation decisions below remain the scope reference.

28 November 2026. **Preparation complete; implementation, bank acceptance and release pending.** John supplied the textbook and authorized the first-chapter curriculum/answer-format preparation. This record does not authorize production writes or establish subject-expert acceptance, learner usability acceptance, or Mathematics MVP completion.

The eight textbook lessons on printed pages 10–37 can form the first Algebra slice. They span parts of two current official themes. They are not the whole first official theme, the complete Algebra course, or the separate Geometry course. Existing Mathematics navigation fixtures remain non-normative and must not be promoted as this curriculum.

## Sources and provenance

The supplied book is **Հանրահաշիվ 7**, Սմբատ Գոգյան and Վաչագան Դիլանյան, «Մասնակցային դպրոց» ԿՀ, 2023, ISBN 978-9939-1-1724-9. Its PDF has 170 pages; printed page 10 is PDF page 11. SHA-256: `c65064d0b04fddf1779b0fc99290568e48d1141e77808d01b4c96131299a578a`. The original PDF and full text remain private; neither is copied into the repository. Powers, fractions and diagrams require the original layout when authoring and checking keys.

Use the legislation current on 28 November 2026, rather than assuming the book's 2023 references are still current:

| Source | Current authority | Locator |
| --- | --- | --- |
| National education framework | Government N439-Ն, 8 April 2010, as amended by N699-Ն, 21 May 2026; current incorporation effective 22 May 2026 | [ARLIS 225446](https://www.arlis.am/hy/acts/225446), section 4, paragraph 10, basic-school outcomes |
| Mathematics subject standard | Ministerial N41-Ն, 30 March 2023, appendix replaced by N54-Ն, 28 July 2026, effective 14 August 2026 | [Current incorporation 229330](https://www.arlis.am/hy/acts/229330); [amendment 229257](https://www.arlis.am/hy/acts/229257); [current appendix](https://www.arlis.am/acts/files/366114/57b47e56a2e89167e61958bbbf3770000414d2c751490a2a504507db80a50490) |
| Mathematics Grades 1–12 programme | Ministerial N33-Ն, 7 May 2024, appendix replaced by N53-Ն, 28 July 2026, effective 14 August 2026 | [Current incorporation 229440](https://www.arlis.am/hy/acts/229440); [amendment 229315](https://www.arlis.am/hy/acts/229315); [current appendix](https://www.arlis.am/acts/files/366181/dfda6284927de196b19bff99763f3eb4364ccbfb29460b9f018eeb166ecb77e3) |

The older Grade 7 programme N60-Ն of 24 November 2022 is repealed from 14 August 2026. Do not use it as the current authority. The current standard covers a grade band: its references to quadratic/irrational equations and integer exponents do not put those procedures into this first Grade 7 chapter.

The [source map](content/algebra-7-chapter-01-source-map-20261128.json) preserves exact selected official outcome text, mandatory/additional status, appendix hashes and source coordinates. Coordinates are **zero-based top-level DOCX table, row, cell**, with no nested-table flattening. Planning identifiers in that file are local labels, not official outcome codes or registered curriculum IDs.

### Printed framework references need reconciliation

Preserve the programme's printed `(Հ…)` references exactly. Some do not describe the corresponding outcome in the current national framework: for example, programme numerical evaluation prints `Հ4`, while current basic-school outcome 4 concerns foreign languages; linear equations print `Հ6`, while current outcome 6 concerns geometry. The finance outcome prints `Հ19, Հ28`; current finance/budget descriptors are 20–21, whereas 19 is sustainability and 28 concerns learning confidence.

This is a source-reference discrepancy, not permission to rewrite the programme or invent replacement official IDs. Store the subject outcome text/status as published; keep any proposed national-framework alignment separate and explicitly editorial. Current outcomes 5 (measurement/calculation), 7 (mathematical models/algorithms/reasoning), 8 (problem-solving information), and 20–21 (financial contexts) are relevant candidates for that separate alignment. Do not silently relabel them as the programme's printed references. The [29 November recheck](algebra-7-standards-reference-recheck-20261129.md) confirms historical numbering correspondence. Preserve the published source reference and record current semantic links separately within ordinary curriculum mapping/review; the discrepancy adds no separate registration blocker.

## Chapter coverage and proposed evidence

These are content families, not final database skill IDs or an approved assessment blueprint. Coverage means the inspected book teaches or exercises the stated part; it does not mean learners have demonstrated it.

| Book lesson; printed pages | Current programme relationship | Evidence to prepare |
| --- | --- | --- |
| 1.1 Powers; 10–12 | Theme 1 mandatory natural powers, partial | Base/exponent meaning, evaluation, negative bases, sign/parity; distinguish `(-2)^2` from `-2^2`. State the allowed base/domain in missing-base questions. |
| 1.2 Numerical expressions and operation order; 13–15 | Theme 1 evaluation and supporting arithmetic | Evaluate with parentheses/powers and fractions; identify an invalid division by zero. Do not require an arbitrary order between independent operations. |
| 1.3 Prime factorization notation; 16–18 | Supports Theme 1 powers; does not complete its monomial operations | Factorization structure, repeated factors, same-base products and comparisons. Factorial/proof enrichment stays separate from core gating. |
| 1.4 Large numbers using powers of ten; 19–20 | Supports Theme 1 powers and numeric evaluation | Interpret and construct `a·10^n`, retain exact large values, explain the supplied model. The book allows non-normalized coefficients; require `1 ≤ a < 10` only in an explicitly taught, explicitly specified task. |
| 1.5 Literal expressions and equations; 21–24 | Theme 1 evaluation; supports Theme 3 modelling | Substitute values; distinguish an expression from an equation; construct a situation's equation; state units and variable meaning. Recognition alone does not establish independent construction. |
| 1.6 Identical transformations; 25–26 | **Theme 1 additional outcome**, also a prerequisite technique used in solving equations | Distribution, like terms and equivalence with domains. Teach and report the additional outcome separately; do not make its separate classification silently block first-check readiness or passing. Necessary transformations in a required linear-equation task remain part of that task. |
| 1.7 Roots and solving equations; 27–30 | Theme 3 mandatory linear equations; partial word-problem coverage | Test a candidate root, preserve equality, solve including exact rational roots, model a situation and check its result. Candidate checks involving a squared expression are not a general quadratic-solving objective. |
| 1.8 Number of linear-equation solutions; 31–34 | Theme 3 linear-equation reasoning and applications | One/no/infinitely many solutions; `a*x=b` cases; parameter/domain reasoning; distinguish an algebraic root from an admissible count of pupils. |
| Supplementary work; 35–37 | Consolidates these same scopes | Reuse the same family/disposition rules; preserve explanation and proof tasks as teacher-reviewed evidence. Do not count extra exercises as new coverage automatically. |

Formal monomial arithmetic and further power properties continue in **book Chapter 2**. Chapter 1 alone must not close all of official Theme 1. Theme 3's motion, fractions, percentages, proportionality and financial/project outcomes require an explicit task-level coverage ledger: a loan example or one word problem does not establish the complete outcome. The source map records those parts as partial rather than inventing full coverage.

## What HaiEdu can grade now

Source audit base: `ae26a402f9ecbe8d2073e98716b0237f51be5f03` (`main`). The relevant grading/player/task files match the separately audited `9dee816caff2307841be200e6d4dd0fcd9423c6e` snapshot. This is repository evidence, not a fresh deployed-runtime or signed-in check.

- The governed lesson player and governed policy currently accept choice, true/false, typed fields, matching and ordering. Numeric and quantity branches in the **older** grader do not connect those capabilities to governed lessons. See `web/learning-player.mjs:45`, `supabase/migrations/20261021220954_sprint_16_1c_assessed_listening.sql:393` and `backend/core/grading.ts:96`.
- Typed fields compare explicitly listed strings; they are not a mathematical-equivalence grader. The local normalizer probes distinguish `1/2` from `2/4`, `0.5` from `0,5`, and `x+1` from `x + 1`. A finite answer list is appropriate only for an explicitly bounded representation. See `supabase/functions/_shared/typed-fields.mjs:23` and `supabase/migrations/20261020140928_sprint_16_1b_typed_fields.sql:102`.
- Matching/ordering can assess well-specified relationships/sequences. They must not reject commuting factors or independent calculation steps purely for a different valid order. Multi-field/matching partial scores also need an intentional item-scoring decision; several fields do not become several independent skill observations.
- Current prompt rendering does not turn raw LaTeX into mathematical layout. Use legible reviewed notation and explicit multiplication/brackets. Fractions, powers, diagrams and numeric entry need phone/keyboard/enlarged-text checks for the new content or capability, not another full teacher–student journey.

### Recommended first capability: exact numeric/rational answers

Before an automatic open-answer bank, implement **one bounded, versioned, subject-neutral exact-number response capability**. This is the next implementation recommendation, not a capability delivered by this planning change.

1. Transport canonical integers/rationals as strings, with bounded digit/exponent/input lengths and exact comparison. Do not reuse unbounded JavaScript `Number` parsing: a direct local probe currently grades `9007199254740993` equal to `9007199254740992` in the legacy grader. This is a reuse limitation, not an existing live Algebra course defect.
2. Specify accepted signed integers, finite decimals and simple fractions, decimal comma/point, Unicode minus and permitted grouping spaces. When the task asks for a **value**, `1/2`, `2/4` and `0.5` should compare equal. A mixed number or power notation must be either explicitly supported and tested or clearly excluded by the entry instructions. Exact `80/3` must not require a rounded `26.67`.
3. Keep mathematical form requirements distinct from numeric value: `12` is not a demonstrated prime factorization, and an equivalent number is not necessarily an answer in the requested power-of-ten representation. Use a deliberately structured representation or teacher review for those tasks; do not pretend value comparison checks the working.
4. Reject zero denominators, ambiguous/malformed input, non-finite numbers and excessive resource demands. Never execute learner expressions with `eval`, and do not introduce a general CAS as part of this bounded slice. Invalid input needs an actionable correction message and a declared attempt-consumption policy, rather than an accidental wrong-answer event.
5. Register the response contract through the governed content/policy, server grader, learner renderer, persistence and result readers. Declare exact version compatibility and retain historical scoring. No hardcoded Algebra/grade/unit branch in shared code; no change to existing Physics or English keys or mastery rules.
6. Check rendering, input and server-authoritative grading together with a small synthetic curriculum fixture. Cover exact fractions, signs, large integers, invalid cases, saved/reloaded answers and release isolation. Audit and verify each changed consumer. Run required release CI once the bounded implementation is ready; do not repeat unchanged course journeys during preparation.

General symbolic equivalence, proof grading, arbitrary units and handwritten/photo auto-marking are **not** part of this first capability. Whole-equation solving can initially ask for a numeric root plus teacher-reviewed working. Zero/one/infinite solution classification uses a separate explicit category; an empty numeric field must not mean “no solutions.”

### Worked solutions use the existing teacher-created task route

The existing `teacher-task-v1` route accepts short nonempty text up to 20,000 characters, PDF/DOCX up to 10 MB, or an HTTPS link. It has **no essay minimum word count**. It can support derivations, modelling, proofs and explanations with teacher feedback or teacher-defined criteria. A scanned solution saved as PDF fits; a photo/camera uploader is not currently promised. See `supabase/functions/_shared/teacher-task-definition.mjs:19`, `teacher-task-response.mjs:2` and `teacher-task-review-handler.mjs:6`.

These records do not automatically contribute to skill mastery/readiness/pass in the inspected paths. They also need an authorized class and published curriculum context; this preparation has not created an Algebra class/release. Recognition items, independent automatic answers, and teacher judgments must remain labelled as different evidence. Do not import English essay requirements or claim a custom task already supplies a course mastery gate.

## Source issues to resolve during authoring

Original printed pages 12, 18, 20 and 24 were visually checked, as well as the Chapter 1 extracted text. These are bounded dispositions, not a wholesale textbook correction:

| Locator | Issue | Authoring disposition |
| --- | --- | --- |
| p18, exercise 25(d) | Uses `7^0` before the inspected opening explanation establishes the zero-exponent convention | Teach the convention explicitly first or keep the item out of an initial readiness/pass gate. Do not imply the mathematical identity is false. |
| p20, exercise 36 | Gives Saturn's solar distance as roughly 80 times Earth's; the physical claim needs checking before reuse | Do not carry it into a live question as a verified fact. Use an explicitly hypothetical ratio/context, or a separately verified correction, while preserving the powers-of-ten objective. No corrected astronomical datum is approved here. |
| p20, exercise 37 | Converting years to days needs a year-length convention | State the approximation in the task and key. |
| p20, exercise 38 | Describes a football as containing 450 g of air | Do not reproduce that as verified physics. An explicitly supplied sample of air can retain the arithmetic without the misleading ball claim. |
| p20, exercise 39 | Idealized bacteria doubling and no mixing need precise assumptions | State constant doubling/no losses and the requested time interval; assess the supplied model rather than biological knowledge. |
| p24, exercise 59 | Adult BMI table and collecting people's height/weight invite health judgments irrelevant to the algebra objective | Use supplied fictional adult values for formula substitution only, with no personal measurements or health classification; another supplied formula context is also possible. This does not authorize a medical assessment feature. |
| p27–30, roots and worked examples | Fraction layouts flatten in extracted text; exact rational roots occur | Check every authored expression/key against the original PDF. Preserve exact fractions and domain restrictions. |
| p31–34, contextual equations | A valid algebraic value need not be a possible number of pupils | Require interpretation/units/contextual admissibility separately; do not simply mark the algebraic root wrong. |

Where wording or facts are changed later, record the source exercise, exact authored version, reason and substantive review. Do not silently claim a correction is a quotation from the book. No amended learner question, public correction label or new Armenian UI wording is approved by this plan alone.

## Delivery sequence and open decisions

1. **Done here:** source identity; current 2026 legal references; eight-lesson crosswalk; mandatory/additional distinction; source issue dispositions; response-format audit and a bounded capability recommendation.
2. **Next implementation slice:** exact numeric/rational response capability and its focused connected checks. Review the concrete contract and input design before building it. No need to redesign the teacher dashboard or repeat unchanged writing/assignment journeys.
3. **Then prepare Chapter 1 content:** small source-backed skill/guide map and question families, with recognition, independent answers and teacher-reviewed work differentiated. Keep full expressions/proofs from being disguised as exact-string answers. Privately compare the whole applicable bank/history and proposed batch before bank acceptance; no numeric padding target is set here.
4. **Approve a concrete assessment plan:** counts/forms, mandatory coverage, additional reporting, readiness, review, attempts, partial scores and pass threshold remain unapproved. Do not inherit Physics's 80%/three-attempt rule merely because it exists. Unsupported mandatory coverage must be filled or explicitly left open, not hidden by calling the first available bank a complete unit.
5. **Release only the reviewed scope:** versioned curriculum/capability/policy registration, immutable keys/provenance and explicit production approval. Verify changed contracts once and reuse unchanged evidence. Geometry, later Algebra chapters and the four-subject MVP remain separate.

John's instruction to move to Mathematics now authorizes this preparation despite the older English-first sequence. It does not close deferred English recordings/listening, Mastery/Review, or the pending Unit 6 frontend release record. Keep those statuses separately recorded; do not treat the remaining English work as a blocker to this authorized plan.

## Verification and limits

Performed: official ARLIS pages and exact appendices retrieved with hashes; selected table cells checked against their source; chapter text read and four printed pages visually inspected; relevant repository consumers audited; small direct local grader/normalizer probes; exact equality of the audited runtime-source files against this `main` base; source-map/lesson/reference/hash validation and `git diff --check`.

Not performed or claimed: complete mathematical answer-key review, new-bank semantic comparison, subject-expert approval, learner empirical validation, browser/runtime integration for a new capability, account sign-ins, production SQL, migrations, deployments or publication. No full test suite, repeated teacher–student journey, new GitHub Actions run, PR or push is needed or started for this preparation. Production QA not run (paused by owner). Affected production QA: none for this documentation-only change.
