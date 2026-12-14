# Phase 4.5 · Grade 7 Algebra, Chapter 1

14 December 2026 · [Local examples v1](../local/grade7/algebra.mjs) · [Phase 4 findings](phase-4-algebra-20261214.md) · [Source map](content/algebra-7-chapter-01-source-map-20261128.json)

**Local rehearsal only.** The [existing publication](content/algebra-7-chapter-01-launch-manifest-20261129.json) still covers Diagnostic and Practice. The rehearsal uses original Armenian examples and synthetic identities. Its questions and author keys are visible in the repository. Keep them out of real assessments.

## What changes in the rehearsal

One 14-question Diagnostic and three separate 14-question Mastery forms each pair one exact number with one single-choice task per required lesson. Each of the eight lessons has four Practice questions. Chapter Review reuses the first two Practice examples from each required lesson. This gives 14 guided review tasks and **88 distinct local prompts** overall, split equally between exact numbers and single choices. Review supplies no independent assessment evidence.

Practice and Chapter Review offer three hints before the learner answers. The first addresses the current question. The second describes a strategy for the lesson, and the third works through a different example. The full solution to the current question stays offline for local author checks. Diagnostic and Mastery offer no hints.

The provisional Mastery rule requires at least 75% and one correct answer in every required pair. For equal weights, 10/14 falls short and 11/14 clears the total. Even 12/14 fails if both errors concern the same lesson. This exercises occasional errors across skills and a concentrated gap requiring further work. The cut score and three-form budget have no calibration or release approval. Lesson 1.6 can be practised independently and never gates readiness or passing.

## Lesson boundaries

The lesson titles, sections and page ranges come from the recorded Chapter 1 map for **Թվային և տառային արտահայտություններ**. These examples cover selected concepts in Themes 1 and 3. The supplementary pages and full programme outcomes remain outside this exercise.

| Local skill | Section and printed pages | Example reasoning and recovery focus |
| --- | --- | --- |
| S01 | 1.1 · 10–12 | Read a base and exponent, use parity for signs and distinguish squaring from doubling. Missing bases specify a natural number. |
| S02 | 1.2 · 13–15 | Apply precedence and parentheses. Identify division by zero and correct premature subtraction. |
| S03 | 1.3 · 16–18 | Decompose natural numbers, combine powers with the same base and recognise unfinished factorisation. |
| S04 | 1.4 · 19–20 | Compare exact large values, count powers of ten and correct scaling errors. No normalised scientific notation is required. |
| S05 | 1.5 · 21–24 | Substitute signed values and interpret a quantity or equation in context. Selecting a model does not demonstrate independent construction. |
| S06 | 1.6 · 25–26 | Optional distribution, like terms, signs before parentheses and restrictions on division by a variable. |
| S07 | 1.7 · 27–30 | Check a candidate, preserve equality and solve for exact roots, including fractions and negative numbers. |
| S08 | 1.8 · 31–34 | Distinguish zero, one and infinitely many solutions. Examine parameters and whether a root represents a whole number of objects. |

## Checks and limits

Run `node --test tests/phase45-algebra.test.mjs` from the repository root. All five checks passed locally. They cover lesson mapping, optional status, form composition, normalised prompt uniqueness, feedback placement, all 44 exact values against separate calculations and intended choice keys. For 13 numeric choice tasks the tests also evaluate each option to check that only one satisfies the stated condition. The [local compiler](../local/grade7/compile.mjs) supplies disposable identifiers and policy bindings.

Repeated mathematical procedures are intentional practice and test variations. Distinct prompts and synthetic family identifiers establish no claim of independent reasoning coverage. The restricted originals were unavailable for comparison. No protected forms were reconstructed. Qualification still requires source and standards rechecks, a whole-bank and exposure review across versions and related skills, Armenian and mathematics review, assessment and retry policy approval, and a separately accepted candidate set. The [Phase 4 inventory](phase-4-inventory-20261214.md) remains the publication baseline.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
