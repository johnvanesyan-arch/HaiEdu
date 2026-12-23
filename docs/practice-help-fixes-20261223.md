# Practice help fixes — 23 December 2026

John approved preparing these fixes after a review of the student journey. **Nothing here is live.** No production data was changed.

## Findings (read-only production check)

| Finding | Scope |
|---|---|
| No published help, so “Explain the mistake” ends in a retry message that can never succeed | 157 of 157 active practice questions in English 7 Units 1–3 (58, 47, 52) |
| The strategy sentence is identical to the first hint, so students see it twice | 718 of 718 active practice questions with template help in Algebra, Armenian and English 4–6 |
| The second hint is a long guide extract (median 645–1,423 characters; Physics 57) | The same 718 questions |
| “Adapted from the textbook for clarity…” is visible inside the question | 56 practice questions (English 5: 26, English 6: 30) and 16 English 6 starting-check questions |

## Prepared in this change

1. **Shared practice page (all subjects).** `web/learning-player.mjs` and the older `web/remediation.js` show a repeated sentence once. When a question has no help, `web/learning-player.mjs` says so, removes the button and offers no retry. Grading, hint levels and hint records are unchanged.
2. **English 7 Unit 1 help.** `docs/content/english-7-unit-01-practice-help-20261223.json` holds a title, strategy, two hints and a similar example for each of the 58 active practice questions, in Armenian with English examples. It is a draft pending owner approval. Questions, answers and scoring are unchanged.

## Not included

- Help for English Units 2 and 3 (99 questions).
- Shorter second hints for Algebra, Armenian and English 4–6.
- Removing the “Adapted from the textbook” note: it is part of approved question text, so it needs new question versions and John's decision.
- The production script that installs the Unit 1 help. It is written after the wording is approved, and needs separate approval.

## Verification

- Browser regressions: 19 of 19 pass in `tests/browser/pre-answer-help-draft.browser.test.mjs`; four of the five new cases fail on the previous source, and the fifth guards that two different sentences both stay visible.
- `tests/english-7-practice-help-packet.test.mjs`: complete coverage, the platform's authoring validator, length limits, mixed-script words, and typed answers not given away by the hints.
- The listening help was checked against the recorded script for the three-speaker recording, and only against the script summary for Emmie, Gordon and Miriam. The recordings were not listened to.
- The Armenian wording has not been reviewed by a language specialist or teacher.

Affected production QA: `mobile-browser-qa`, `teacher-feedback-acceptance`, `english-unit1`, `english-unit2`, `english-unit3` and `chapter-iii` to `chapter-vi` pilot read acceptance (they load the shared course page). No acceptance script matches the changed wording. Production QA not run (paused by owner).

Owner usability acceptance: not given.
