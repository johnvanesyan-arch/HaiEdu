# Student course page — 24 December 2026

Status: **built and tested; not merged and not live.** John approved all six changes below after seeing a mock-up. Merge and release need his separate approval.

## Problem

Measured on the current page with synthetic data and the real English Unit 1 rules:

- On a phone the first action was 1,194–1,391 px down, below the first screen. The page was 4,803–5,663 px tall.
- A new student saw “needs strengthening” beside all 12 skills before answering anything.
- In 15 of 24 released units there is no final check. Those pages showed two empty cards, and “no data yet” beside real scores.

## What changed

| # | Before | After |
|---|---|---|
| 1 | Four equal cards | One “Next step” card with one button: diagnostic, practice, check or review. Unfinished work keeps its existing “Continue” card |
| 2 | Wrong skill labels | Untouched skills say “Not started”. A score without readiness data stands alone |
| 3 | Empty check and review cards | One line: “This unit's final check is not ready yet” |
| 4 | Large cards with open rules | A short list of the unit's other steps, with all rules in one fold |
| 5 | A card per skill on phones | One compact row per skill |
| 6 | Guides, writing and Library links near the top | Guides and writing close the page. Library stays in the main menu. Past work is folded |

The Assessments tab keeps the full cards with open rules, but also uses the single line for a missing check. Progress uses the same skill labels and keeps finished work open.

While a diagnostic or final check is open, the server withholds skill results. The page now says so instead of calling the skills “not started”.

## What did not change

Questions, scores, pass marks, server functions, the database and what unlocks when. `web/course-steps.mjs` holds the page's existing availability rules in one place for all subjects. A test compares it with the previous rules across every combination of state, readiness, baseline and prepared modes.

## Measurements

| Synthetic state, 390 px phone | Page height before | After | First action before | After |
|---|---|---|---|---|
| New student | 5,251 px | 2,574 px | 1,194 px | 580 px |
| Practising, unit with a check | 5,663 px | 3,260 px | 1,391 px | 606 px |
| Practising, unit without a check | 4,803 px | 3,051 px | — | 554 px |
| New student, 200% text | 16,706 px | 7,824 px | 3,940 px | 2,133 px |

Trade-offs: a student opens a fold to see finished work or rules on this tab, and the full baseline result is on Assessments and Progress rather than here.

## Verification

- 23 new browser regressions cover seven states on phone, computer and 200% text. All fail on the previous source.
- Full local runs: 2,307 standard tests and all 90 browser test files passed. The build, text inventory and QA trigger checks passed.
- Checked with synthetic data only, not with a signed-in student.

## Production QA audit

Affected production QA: Chapter II–VI and English Unit 1–3 pilot read acceptance, and teacher feedback acceptance. Their scripts read cards on the Assessments tab, which keeps the same cards, order and wording for units that have all four modes, so the scripts need no change. Their trigger lists now include `web/course-steps.mjs`. Three local staging scripts used link names that moved; they now use `data-testid` hooks and were not run.

Production QA not run (paused by owner). Owner usability acceptance: not given.
