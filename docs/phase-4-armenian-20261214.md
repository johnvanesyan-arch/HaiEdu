# Phase 4 · Armenian Language 7 · Unit 1

14 December 2026 UTC · [Grade 7 requirements](sprint-roadmap.md#grade-7-four-subject-mvp-gate) · [Published scope](armenian-7-unit-01-publication-20261203.md) · [Local tests](../tests/phase4-armenian.test.mjs)

**Hold for the formal pilot.** «Խոսքի մասեր» has a six-question starting snapshot and 22 Practice questions. The publication records no bound Chapter Review or Mastery Check. Repeating a familiar item can end a Practice session. That result cannot establish independent mastery.

## What the records establish

The [source map](content/armenian-7-unit-01-source-map-20261203.json) and [publication manifest](content/armenian-7-unit-01-publication-manifest-20261203.json) passed fresh digest checks. The official programme locations match three unnumbered mandatory paragraphs and one additional paragraph. The six teaching components are editorial groupings. The textbook covers the topic on pages 10–14 with prerequisite support on pages 5–9. The source map records the official documents checked in December. This run did not fetch fresh official documents.

All 28 entries in the [authoring inventory](evidence/armenian-7-unit-01-authoring-20261203.json) map to distinct publication item and version identities, each with one allocated use. The [owner decision](evidence/armenian-7-unit-01-owner-acceptance-20261203.json) and [publication receipt](evidence/armenian-7-unit-01-publication-20261203.json) agree with the manifest. The [earlier local integration](evidence/armenian-7-unit-01-focused-local-20261203.json) retained six matching evidence digests. Of 17 recorded implementation files, nine still match byte for byte, including the typed response module, typed SQL migration and Practice selection update. Eight changed, including the launch, submission and teacher dashboard handlers. The earlier full journey remains historical evidence.

| Component | Starting snapshot | Practice | Distinct Practice items possible in one eight-answer session |
| --- | ---: | ---: | ---: |
| S01 | 1 | 1 | 1 |
| S02 | 1 | 2 | 2 |
| S03 | 1 | 2 | 2 |
| S04 | 1 | 1 | 1 |
| S05 | 1 | 12 | 8 |
| S06 | 1 | 4 | 4 |

Fifteen Practice items and one snapshot item were classified as intentional variants. The sole typed item is in S02 Practice. [Authoring notes](armenian-7-unit-01-authoring-20261203.md) specify explicit lowercase, initial-capital and uppercase alternatives. The earlier publication recorded seven SQL controls on the saved key. The private question file, key, guide bodies and optional teacher templates were absent here. Their exact text and current grading remain unverified in this run.

## Fresh technical results

Four tests passed. The [disposable fixture](../tests/fixtures/phase4-armenian.mjs) applied the recorded distribution to separate synthetic identities, prompts and answers. It used the project’s SQL routines in PGlite. No school or published question data was copied.

- Practice required a completed snapshot. A score of 0/6 then opened Practice. Chapter Review and Mastery Check remained unavailable.
- Seven eight-answer sessions exercised all 22 Practice slots, including two sessions for S05. Together with the snapshot, the dashboard and SQL checks covered 62 answers across 28 distinct slots. All seven sessions showed 4/8. The comparison course’s history remained empty.
- Four typed responses survived save and resume. Two earned credit, two failed, and no drafts remained. Grader controls with substitute data covered 81 choice options and seven typed cases. Removing a required case alternative failed the check. The separate [compiled Chromium test](../tests/browser/phase3-subjects.browser.test.mjs) passed with its own two-field synthetic example.
- In a separate transaction, six correct responses to the same S01 item ended Practice early with the internal reason `mastery_reached`. The dashboard recorded no chapter mastery result. The transaction was rolled back before running the 62-answer sequence. This demonstrates why a repeated item should only count as familiar Practice when assessing readiness for a school pilot.

## Reproduce locally

Use the repository root, locked dependencies and local Chromium.

```sh
npm run build:core
node --test tests/phase4-armenian.test.mjs
npm run build:web
YEAR_COMPILED=1 node --test --test-name-pattern='Armenian typed fields' tests/browser/phase3-subjects.browser.test.mjs
```

The [optional packet checker](../tests/fixtures/phase4-armenian-packet.mjs) takes the original 65,719-byte `question-candidates.json` from the accepted Unit 1 packet outside the repository. It requires the exact SHA-256 from both public records before parsing. It checks all choice options, explicit Armenian case variants and wrong answers with local grading functions. Only aggregate counts or a generic failure are printed. A same-size file with a different digest failed as expected. The original packet was unavailable, so the command below remains pending.

```sh
node tests/fixtures/phase4-armenian-packet.mjs /absolute/private/path/question-candidates.json
```

## Remaining qualification

1. Replay the exact accepted questions, guides and feedback-only teacher work in a disposable school. Check learner progress against teacher and school views on the current build.
2. Define and review the missing Review and Mastery evidence, including genuinely independent tasks where needed, exposure controls and approved scoring rules. No numerical quota is established. The empty Mastery placeholder has no active policy.
3. Keep written production, oral performance and independent work with teacher evidence. Listening remains unassessed while recordings are deferred. Human subject review, exposure review and hands-on usability acceptance remain open.

Affected production QA: none. This is an offline subject-specific test and evidence change.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
