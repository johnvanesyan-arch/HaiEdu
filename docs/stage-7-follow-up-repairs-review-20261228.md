# Stage 7 review: Codex follow-up work after Sprint 26 (Phases 1 to 5)

Date: 28 December 2026. Status: **reviewed.** The review itself changed nothing on production. John then chose option 1; the six fixes were [released the same day](large-text-and-recipients-20261228.md).

Reviewed: `codex/phase1-platform-audit` to `codex/phase5-release-preparation` (`e9c6409c`), against `main` at `fb49c8ba`. Pages were rendered from current source with made-up data. Production was only read, as mode counts for each subject and audit events for the region check below. No Supabase logs were read.

All numbered Codex sprints with unreleased code have now been reviewed. This is the last part of that work.

## What the five phases contain

| Phase | Content | Use for the live platform |
| --- | --- | --- |
| 1 | Audit with 17 findings | Used in [stage 1](stage-1-messages-repairs-20261225.md) |
| 2 | Repairs for the 17 findings | Eight concerned live pages and were handled in stage 1. Nine repair school-year, assignment, regional and support screens that were never released in that form. |
| 3 | Large-text, focus and unsent-answer fixes | Some apply to live pages: see below. The rest is for unreleased screens. |
| 4 | Grade 7 pilot check, two course page fixes | One layout fix applies. The other is already covered by the course page redesign. |
| 4.5 | Local demonstration of Review and Mastery for one Algebra and one Armenian unit | Not releasable: 154 rehearsal questions with public answer keys. |
| 5 | Presentation, type annotations for two teacher functions | No visible effect. |

The Sprint 20 branch holds only a map of the Physics 8 to 12 programme and an estimate of 40 to 80 working days. Sprints 21 and 22 were deferred by Codex and contain no product code.

## Problems confirmed on the current pages

| # | Problem | When it happens | Codex repair |
| --- | --- | --- | --- |
| 1 | The student side menu hides links. The staff menu scrolls as a whole; the student menu scrolls only a small inner part. | At 1366 × 680 with 125% text, 174 of 263 px are visible: "My work" is cut and "Library" is hidden. With normal text it starts between 600 and 650 px of window height. At 1440 × 900 with 200% text, one link of four is visible. | Phase 3 |
| 2 | On the Progress tab on phones, the result next to a long status breaks inside words, down to one letter per line. | 390 px: starts by 130% text, one letter per line at 150%. Clean at 100%. | Phase 4 |
| 3 | When sending a task to selected pupils, the teacher sees only the number chosen. After a search, chosen pupils are out of sight. | Always | Phase 2 |
| 4 | "Open work" buttons in the review list all have the same name for screen readers. | Always | Phase 2 |
| 5 | Course cards on phones squeeze the text beside the picture; page titles break inside words. | 200% text; clean at 150% | Phases 2 and 3 |
| 6 | The listening progress bar and the "My work" title make the page wider than the screen. | 200% text at 320 px (76 and 43 px). The bar also exceeds 390 px by 6 px. | Phase 3 for the bar; the title is a new finding |

Pictures: [Progress at 150% and 130%](evidence/stage-7/progress-phone-150-130.png), [side menu at 125%](evidence/stage-7/menu-1366x680-125.png).

Problems 1, 2, 5 and 6 were measured in Chromium by enlarging the root text size. Item 6's bar was measured in a reduced page with the real style sheets, not inside a listening task. Items 3 and 4 were read in the source. No real phone was used.

## Final checks by subject

Read from production on 28 December. Every listed unit has a diagnostic and practice.

| Subject | Units with a final check and review |
| --- | --- |
| Physics 7 | 5 of 5 in this policy table; Chapter I uses the older registered path and is not counted here |
| English 7 | 3 of 6 (Units 1 to 3) |
| Algebra 7 | 0 of 6 |
| Armenian Language 7 | 0 of 6 |

The course page already tells pupils that the final check is not ready. Filling the gap is question writing with textbook, Armenian and whole-bank review. No code can supply it, and the rehearsal questions cannot be used because their answers are public.

## Options

1. **Recommended: fix problems 1 to 6 on the current pages.** Styles and two small teacher changes, with a regression test for each. No database or Edge Function change expected.
2. Fix only 1 to 4. Smaller, but leaves the 200% text faults.
3. Release nothing.

Do not merge the phase branches. They start from the unreleased sprints and would bring back screens John chose not to release.

## Region check after Sprint 26

John used the region screens signed in on production on 28 December and reported that they worked. The audit record shows four successful master admin actions between 19:49 and 19:50 UTC: a region created, a school added, the school removed, the region deleted. No region or link remains. A rename has its own event and none is recorded, so renaming is not confirmed on production. Publishing the yearly report was not tried, as advised.

Affected production QA: none for this review. Production QA not run (paused by owner). Owner usability acceptance: not given.
