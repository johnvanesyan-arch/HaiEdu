# Algebra 7 Chapter 1 final check: 48 hidden drafts

**29 December 2026 UTC · Phases 3 and 4 of the [plan](algebra-7-chapter-01-final-check-plan-20261228.md).** The 48 questions are on production as unpublished drafts. Pupils cannot see them, and the final check is still not available.

This repository is public, so no question, option, answer or textbook text is recorded here. John holds the private review sheet and data file.

## Decisions

- John accepted all 48 questions on 29 December, including seven that are close to existing questions, and then approved loading them as hidden drafts.
- This is owner acceptance. It is not an individual or specialist review. On 29 December 2026 John decided that a mathematics teacher reads the questions before pupils do. A private Armenian review document was prepared; the review has not started, and release waits for it. Any corrected question needs a new version, checks and acceptance.

## Content

- Three forms of 16. Each form has 2 questions for lessons 1.1 to 1.4, 3 for 1.5 and 1.7, and 2 for 1.8. Lesson 1.6 is excluded.
- 23 exact-number and 25 single-choice questions, written from Chapter 1 of the registered textbook file (the same file fingerprint as the November record).
- Comparison: all 80 existing Chapter 1 questions, the questions of Chapters 2, 5 and 6, the 88 public rehearsal questions, and the batch itself. Two drafts too close to public questions were replaced. Chapters 3 and 4 were not compared.
- Close to existing questions (accepted): two in 1.3, two in 1.4, two in 1.5 and one in 1.8.
- Not tested by this check: whether an answer makes sense in its context. Four existing 1.8 questions cover it.
- Answers were recalculated separately; a few wording-only answers were judged by reading. Equal difficulty of the three forms is a judgement, not measured.

## Local test

On a throwaway copy of the database structure, 9 of 9 checks passed: altered text, a second load, an early undo and a late failure change nothing; the load only adds rows; all 48 match the accepted file and each exact answer grades as correct; accounts without a staff role read no drafts; undo restores every table; undo is refused once a draft is published.

## Production load

Loaded once, at about 11:36 UTC, with no active request and no lock held. The [package](evidence/algebra-7-u01-final-check-drafts/) is stored without its content.

| Check | Result |
| --- | --- |
| Private content fingerprint (SHA-256) | `b4aa449d4ecc3c52a1b9f3f9ba5ff309c2f7c78f4ae5025aa3286013557786e9` |
| Loaded text, options, answers and explanations against the accepted file | Identical |
| Drafts | 48, all `draft` and `needs_review`; 16 per form |
| Exact-number answers graded by the production function | 23 of 23 correct |
| Links to a practice set, check or form | None |
| Earlier questions, options and answers | Unchanged (same fingerprints before and after) |
| New rows | 48 families, 48 templates, 48 questions, 99 options, 48 answers |
| Sessions, attempts, question versions | Unchanged: 41, 334, 3,131 |

No migration was recorded, because no table or function changed. No Supabase logs were read.

`restore.sql` deletes the drafts completely while they are unused. It refuses to run once one is published, reviewed, linked or answered.

## Known limits

- One follow-up on staff access to unpublished questions was reported to John separately. This load does not change access rules.
- The rehearsed release step creates its own questions, so it must be adapted to these existing drafts and rehearsed again. Quality check, content approval, curriculum links and release remain phase 5 and need John's approval.

Affected production QA: none. Production QA not run (paused by owner). Owner usability acceptance: not given.
