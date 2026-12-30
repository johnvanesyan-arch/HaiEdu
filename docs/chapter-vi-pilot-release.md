# Chapter VI knowledge-only provisional pilot — 15F.6

John explicitly directed “Chapter 6 is all approved. Deploy it.” on 2026-10-20. Activation committed at **2026-10-20T08:33:35.863599+00:00**. Authenticated six-chapter production acceptance passed **231/231**, with two-school isolation **54/54**, desktop/mobile chapter switching and all 59 tracked tables unchanged through QA.

## Active assessment contract

All 242 current questions are published and approved with passing version-bound QA: 146 Practice, 38 Diagnostic and 58 Mastery. All 146 guides are published and 158 misconception definitions active. No approved prompt, option, key, explanation, hint, image or definition changed during release.

Diagnostic 19 / Practice 8 / Mastery 17 / Chapter Review 12. Mastery passes with **14/17 correct and at least one correct in each of twelve required skills (S01–S12)**. The existing 80% threshold, three-attempt lifecycle, review after failures one/two and numerical readiness model are retained. S13–S16 are Practice/Review only and do not gate readiness or passing. Seven one-question Mastery skills have a strict minimum: missing that question fails the skill condition even with a high total. These are provisional checks, not independently validated certification.

**Since 30 December 2026** a skill with one final-check question counts only in the total; see [the new pass rule](physics-7-units-04-06-pass-rule-20261230.md).

| Required skills | Diagnostic per form | Mastery per form |
| --- | ---: | ---: |
| S01, S09 | 2 | 1 |
| S02, S03, S04, S08, S12 | 1 | 1 |
| S05, S06, S07, S10, S11 | 2 | 2 |
| **Total** | **19** | **17** |

Two Diagnostic forms use all 38 Diagnostic questions. Three Mastery forms use 51 questions; seven other approved Mastery questions remain retained and unallocated. Five forms contain 89 distinct exact-version question identities. Per-skill distributions and selected close-case separations are checked; unchanged authoring whole-bank comparisons are reused. Same-skill and cross-skill taught procedures remain dependent. No independent qualification, empirical equivalence, historical non-exposure or automatic-reserve capacity is claimed.

The forms sample M1–M8/M10–M11 knowledge across S01–S12; they do not test every subclause on every form. Practical components of M6/M9 remain unassessed. The five practical records are separate from the fifteen programme outcomes. The gas-buoyancy procedure exclusion remains the accepted scope decision. Learners see «Գիտելիքներ․ գործնական աշխատանքների կատարումը չի գնահատվում»։

## Release verification

The signed-in Supabase SQL editor executed the bounded transaction after connector submissions returned `invalid_request_state`. All seven UPDATE statements were inspected and have explicit Chapter VI UUID predicates. There are no DELETE, TRUNCATE, DROP, ALTER, GRANT or REVOKE statements. The full rollback rehearsal passed, and an independent readback confirmed all 59 tracked table fingerprints restored. The committed transaction passed 61 preservation scopes; readback matched all **719 rows across eight configuration tables**, four policy bindings and six disjoint active chapters. Chapters I–V, approved content and learner history are preserved. No shared-core, schema, authorization or Edge runtime changes were made.

The release baseline is main `c3204820cc3282b6799b45c64f8a5e7c2cbfc151`; frozen contract and form hashes accompany the generator/evidence. The original deployed v2 runtime is reused. The SME gate remains pending; no independent reviewer was fabricated. Four SQL contract validations, five scoring cases and ten isolated acceptance/generator tests pass. The main-only fixture workflow passed 231/231 checks on exact frontend `92ea97291d1d701605f563e8c396c486b89c3206`, including desktop/mobile switching through Chapters I–VI and back to I. The separate reciprocal two-school suite passed 54/54. No browser page errors or attempted learning mutations occurred; all 59 tracked tables stayed unchanged. CI [39394859122](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/39394859122) passed all five required jobs, including the aggregate release gate. [Production acceptance run](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/39394859124). The read-only checks do not represent a completed learner attempt, empirical calibration or specialist approval.

[Production acceptance](evidence/chapter-vi-pilot-read-acceptance-20261020.json) · [Database preservation](evidence/chapter-vi-pilot-database-preservation-20261020.json) · [Activation](evidence/chapter-vi-pilot-activation-20261020.json) · [Configuration](evidence/chapter-vi-assessment-v2-configuration-20261020.json) · [Review closure](evidence/chapter-vi-review-closure-20261020.json) · [Verification](evidence/chapter-vi-release-verification-20261020.json).

## Next work

English Grade 7 is the next subject by the owner's October 20 direction. Its textbook can be uploaded now; verify edition/source and official-programme alignment before mapping and authoring. Sprint 16 Physics course integration remains open. Subject slices are now English 16.1, Mathematics 16.2 and Armenian Language 16.3; four-subject integration, design acceptance and formal school pilot gates are unchanged.
