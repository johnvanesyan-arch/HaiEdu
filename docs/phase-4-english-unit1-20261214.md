# Phase 4 · English 7, Unit 1

14 December 2026 UTC · [Grade 7 requirements](sprint-roadmap.md#grade-7-four-subject-mvp-gate) · [Unit 3](phase-4-english-20261214.md) · [Historical Unit 1 learner exercise](english-7-unit-01-learner-acceptance.md)

**Why include another English unit?** The Unit 3 release records support a detailed policy rehearsal. Unit 1 also has the original authoring and reading files in this checkout. We used them to check actual English prompts, scoring, guides and passages. The results apply only to the named unit. A working Unit 1 question says nothing about the corresponding Unit 3 question.

## Evidence by layer

| Check | Fresh local result |
| --- | --- |
| [Authoring records](../tests/phase4-unit1-inventory.test.mjs) | All 200 authored questions matched the recorded identities and skills. The 141 original versions and 59 revised versions account for the entire set. The revised attachments retain their original prompts, responses and scoring rules. The saved records contain 13 reading passages with 29 linked questions and 14 recording references with 30 linked questions. |
| [Release configuration](content/english-7-unit-01-release-configuration.json) | Five distinct 28-question forms account for 140 questions. Another 58 belong to core Practice. Two optional questions remain outside the core allocation. Form slots and versions match the recorded release. These are historical configuration checks. The test did not read live snapshots or requalify the forms. |
| Scoring | The TypeScript grader checked all 422 options across 140 choice questions. SQL exercised 87 accepted responses in 82 fields across 50 typed questions, plus eight matching and two ordering tasks. Negative controls included incomplete responses. |
| [Course player](../tests/browser/phase4-practice.browser.test.mjs) | Chromium and the local handlers delivered and graded 39 distinct standalone core Practice questions. These comprised 23 typed, ten choice, five matching and one ordering item. Stored scores and item IDs agreed with the submitted responses. |
| Linked reading | All three original Practice passages appeared with their nine registered questions. Each passage kept its membership and order through a reload at question two. The database showed exactly three correct submissions per passage. |
| [Teaching materials](content/english-7-unit-01-materials.json) | All nine guides stayed closed before the starting check. After it, the learner could open each guide with the keyboard. Titles, explanations, examples and order matched the records. The guide and writing checks rejected unrelated outcomes. |
| [Writing](../tests/browser/written-work.browser.test.mjs) | A fictional learner submitted 81 words under the accepted Unit 1 task. The teacher awarded two points per criterion. Reload showed 8/12 without changing the automatic evidence. A separate revision test covered return and resubmission. |

### What the player results mean

The [fixture](../tests/fixtures/phase4-practice.mjs) uses a disposable school, a synthetic baseline, the original item identities, definitions, options and scores, and the reporting groups for the selected skills. It narrows the pool to the skills present and remaps school and course identifiers. Each classroom can end Practice early under the existing selection rules. Three independent classrooms gave coverage of all 39 standalone core items. They had overlapping pools, so unique IDs determine coverage. Three additional classrooms each exercised one intact reading set. The test verifies the first three linked responses, without making a claim about finishing an entire session on those three responses.

**48 of 58 core Practice questions were exercised through the browser.** The ten remaining questions require recordings. The four screen and text combinations checked for each distinct Practice prompt and guide were 1280 px with normal and doubled text, 390 px with normal text, and 320 px with doubled text. These checks measure page width. They do not measure reading effort or certify accessibility.

The recorded lesson data remains in its original files. The tests create no copy of the questions or answer keys in the report. Reproduction uses the [local runner](../scripts/check-grade7-pilot.mjs) with locked dependencies and Playwright Chromium.

## Before using this unit for the pilot

Verify the original recordings against the registered digests. Exercise listening and the complete assessment forms in a single authorized school context with the original classroom assignments and progression rules. Verify the resulting teacher and school views and record independent review, including speaking and writing. Historical exposure and eligibility decisions still apply.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
