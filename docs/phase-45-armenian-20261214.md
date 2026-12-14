# Phase 4.5 · Armenian Language 7 · Unit 1

14 December 2026 UTC · [Phase 4 findings](phase-4-armenian-20261214.md) · [Local examples](../local/grade7/armenian.mjs) · [Subject tests](../tests/phase45-armenian.test.mjs)

**Local rehearsal only.** Version 1 adds a complete Review and Mastery path to the disposable classroom for «Խոսքի մասեր». The [published unit](armenian-7-unit-01-publication-20261203.md) still has its original starting snapshot and Practice. Its policies and materials are unchanged.

## Scope of the questions

The [source map](content/armenian-7-unit-01-source-map-20261203.json) records the programme's Theme 1, three mandatory paragraphs, one additional paragraph and the 2023 Zangak textbook. The [authoring inventory](evidence/armenian-7-unit-01-authoring-20261203.json) maps the six editorial components to the following page ranges. This work used those local records. The original textbook and private packet were unavailable for fresh verification.

| Component | Printed pages | What the learner does |
| --- | --- | --- |
| S01 | 5 | Distinguish morphology from syntax when examining word forms and sentence structure. |
| S02 | 5–6 | Identify a base or a plural marker and correct a misplaced boundary. |
| S03 | 5–7 | Distinguish a new word from a grammatical change to the same word. |
| S04 | 10 | Recognize parts of speech and group familiar words by a shared property. |
| S05 | 10–14 | Classify a word in context, identify a pronoun's referent or select a complete verb form. |
| S06 | 10–14 | Read short passages for meaning, audience, grouping and bounded word frequencies. |

S01–S03 are prerequisite support. S04–S06 sample the main topic. The six labels are editorial and have no status as official outcome codes.

## Rehearsal model

Each component has one starting question, four Practice examples with hints and explanations, and two questions on each of three Mastery forms. This yields **66 original examples**, comprising 58 choices and eight short written responses. Review uses the first two Practice examples per component, for 12 familiar questions. It introduces no additional questions. Four examples allow the recovery logic to see four distinct items. A learner can still encounter the same procedure more than once.

In Practice and Review, the first hint addresses the current question. The second suggests a strategy for the component. The third demonstrates that strategy in a different context. Each question’s worked solution stays offline for author checks. The starting snapshot and Mastery have no hints.

Each 12-question Mastery form has ten choices and two finite written answers. The proposed **9/12 overall and at least one correct answer per component** lets the learner miss three answers across different components. A score of 10/12 with both misses in one component requires further work. This exercises both controls in the local model. The source prescribes no such cutoff. Requiring all six components, including prerequisites, remains a design choice for review. No calibration, school mark or certification follows from this score.

## Verification and limits

Run `node --test tests/phase45-armenian.test.mjs` after installing the locked dependencies. Five tests passed. They checked source alignment, allocation, prompt distinctness and help boundaries, retained choice keys, and recomputed the passage frequencies and ranking. The SQL grader in PGlite handled 64 probes across eight written tasks. It accepted lowercase, initial capitals, uppercase and outer spaces. It rejected four near misses per task, including mixed case and added punctuation. This uses explicit spellings under the existing finite response contract.

Repeated classification, inflection and reading procedures are intentional rehearsal variants. Distinct prompts do not establish independent reasoning coverage, unseen content or equivalent difficulty. The examples and keys live in the development repository and are unsuitable for protected assessment. Formal qualification still requires the full bank and exposure comparison, protected materials, specialist review, accepted criteria and learner trials. Listening remains deferred. Oral communication, sustained writing, construction of frequency tables and independent work need teacher evidence. The additional storytelling and argumentation outcome remains outside the automated threshold.

Affected production QA: none for this local subject extension.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
