# Practice help fixes — 23 December 2026

John approved preparing these fixes after a review of the student journey. **The English Unit 1 help is live since 19:53 UTC on 23 December 2026.** The practice page change has been live since about 06:07 UTC on 24 December 2026 ([release evidence](teacher-screen-clarity-20261223.md#release)); it has not been checked with a signed-in student.

## Findings (read-only production check before the installation)

| Finding | Scope |
|---|---|
| No published help, so “Explain the mistake” ends in a retry message that can never succeed | 157 of 157 active practice questions in English 7 Units 1–3 (58, 47, 52) |
| The strategy sentence is identical to the first hint, so students see it twice | 718 of 718 active practice questions with template help in Algebra, Armenian and English 4–6 |
| The second hint is a long guide extract (median 645–1,423 characters; Physics 57) | The same 718 questions |
| “Adapted from the textbook for clarity…” is visible inside the question | 56 practice questions (English 5: 26, English 6: 30) and 16 English 6 starting-check questions |

## Prepared in this change

1. **Shared practice page (all subjects).** `web/learning-player.mjs` and the older `web/remediation.js` show a repeated sentence once. When a question has no help, `web/learning-player.mjs` says so, removes the button and offers no retry. Grading, hint levels and hint records are unchanged.
2. **English 7 Unit 1 help.** `docs/content/english-7-unit-01-practice-help-20261223.json` holds a title, strategy, two hints and a similar example for each of the 58 active practice questions, in Armenian with English examples. John approved the wording on 23 December 2026. Questions, answers and scoring are unchanged.

3. **Unit 1 install script, run once.** `supabase/releases/english-7-unit-01-help/forward.sql` adds and publishes the 58 entries in one step. It stops without writing if any question changed, left the practice set already has help, or the help text differs from the approved text. `restore.sql` withdraws the entries and keeps their history. It has not been run and needs separate approval.

## Not included

- Help for English Units 2 and 3 (99 questions).
- Shorter second hints for Algebra, Armenian and English 4–6.
- Removing the “Adapted from the textbook” note: it is part of approved question text, so it needs new question versions and John's decision.

## Production evidence

- John approved the installation. `forward.sql` was applied at 19:53:28 UTC through the SQL connection. It is a content change, so the migration history is unchanged.
- Readback: 58 published entries for 58 questions; the text passed through the live hint display function matches the approved packet (SHA-256 `95d649882309a201c279cf051896f565be6188a3246d2fc47beb8833f9af0327`); 116 history records carry the approval note.
- No student has yet been confirmed opening this help on the live site.

## Verification

- Browser regressions: 19 of 19 pass in `tests/browser/pre-answer-help-draft.browser.test.mjs`; four of the five new cases fail on the previous source, and the fifth guards that two different sentences both stay visible.
- `tests/english-7-practice-help-packet.test.mjs`: complete coverage, the platform's authoring validator, length limits, mixed-script words, and typed answers not given away by the hints.
- The listening help was checked against the recorded script for the three-speaker recording, and only against the script summary for Emmie, Gordon and Miriam. The recordings were not listened to.
- `tests/practice-help-install.test.mjs`: exact text, history, repeat refusal, undo and changed-question refusal, in an isolated database with synthetic question text. The live question set matched the approved set in a read-only check.
- Installing does not use the reviewed authoring screens. It is an owner-approved script, and the history records that no separate teacher or language review took place.
- The Armenian wording has not been reviewed by a language specialist or teacher.

Affected production QA: `mobile-browser-qa`, `teacher-feedback-acceptance`, `english-unit1`, `english-unit2`, `english-unit3` and `chapter-iii` to `chapter-vi` pilot read acceptance (they load the shared course page). No acceptance script matches the changed wording. Production QA not run (paused by owner).

Owner usability acceptance: not given.
