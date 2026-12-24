# Student course page — 24 December 2026

Status: **live since 24 December 2026** ([release evidence](#release)). John approved the six changes below, then a second round of four, after seeing mock-ups, and then the merge and release.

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

## Second round: from Home to practice

John approved four more changes on 24 December after a second mock-up.

| # | Before | After |
|---|---|---|
| 1 | Home's next step opened Assessments, with the practice button 1,489 px down on a phone | It opens the course page, whose first card is the same step, 539 px down. Two buttons that said “Go to assessments” now say “Go to review” or “Open the course” |
| 2 | A row of unit buttons repeated the page title | One “Change unit” link under the title opens the full list. A course with one unit shows none |
| 3 | All skills in one list | Skills to practise come first, those needing strengthening on top. “Ready” and “Not started” fold. Progress keeps the full list in unit order |
| 4 | Three past-work folds | One “My past work” section with three filters: Finished, Unfinished, All programme versions |

Difference from the mock-up: its third filter said “From other versions”. The server returns all finished work and submitted writing from every version, so the filter says that.

Limits and trade-offs:

- Changing unit takes two taps instead of one.
- In units without a final check the server gives no readiness, so no skill is called ready, whatever its score.
- At 200% text the first action is still about 2,000 px down. The menu and long unit titles take most of that space.
- The two archives still read their records only when chosen, through the same functions as before.

| Synthetic state, 390 px phone | First round | Second round | First action |
|---|---|---|---|
| New student | 2,574 px | 1,551 px | 513 px |
| Practising, unit with a check | 3,260 px | 2,651 px | 539 px |
| Practising, unit without a check | 3,051 px | 2,856 px | 488 px |
| New student, 200% text | 7,824 px | 4,796 px | 2,002 px |

Verification: new browser regressions cover the unit picker, skill groups, past work and the path from Home; they fail on the first-round source. Full local runs passed: 2,307 standard tests and all 90 browser test files, plus the build, text inventory, QA trigger, icon and font checks. One browser file first failed because its test read text from the closed unit picker; the test was corrected and that file rerun. Synthetic data only, not a signed-in student.

Affected production QA: Chapter II–VI pilot read acceptance. Their scripts choose units through the old button row, so they now open the unit picker first; the changed scripts were syntax-checked, not run. Other suites reach these pages, but use nothing that moved.

Production QA not run (paused by owner). Owner usability acceptance: not given.

## Marking test corrected

The last CI run on `main` (`ce9727bb`, documents only) failed one marking-page test. Cause: the test looked for score fields before the form had loaded, then sent without scores, and the page correctly refused. The test now waits for the form. It passed 16 of 16 runs under load; an unfixed copy failed 4 of 6. The marking page did not change.

## Local journeys corrected

GitHub then failed the "local assessment completion and private file journeys" step on this branch, because of this change: `scripts/local-staging-assessment-files.mjs` waited for a card on the Course tab, which now shows a list. `scripts/local-staging-mastery.mjs` had the same wait. Both now wait for the `unit-steps` test id, which, like the old cards, is absent while a session is active. All nine local staging journeys in CI passed afterwards against a real local database and services (277 checks, synthetic accounts); these journeys had not been run before the pull request was opened.

## Release

- [PR 596](https://github.com/johnvanesyan-arch/HaiEdu/pull/596) merged to `main` as `8cf6e9cb` at 08:41 UTC on 24 December 2026, after every CI check passed on `f90a3b17`.
- [CI on the merged commit](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/51547771064) passed, including `Platform release checks`.
- `haiedu.am` and `www.haiedu.am` both point to the deployment built from `8cf6e9cb`. All 1,479 files in `web-build/assets` were read back from the live site and match the merged source.
- The home page and the signed-out course page load in a browser without errors or failed requests.
- No signed-in live check was made. The new page has not been used with a real account.

Production QA not run (paused by owner). Owner usability acceptance: not given.
