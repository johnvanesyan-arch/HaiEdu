# Teacher class data: one rule, one next step

31 December 2026. **Live since 31 December 2026.** John approved building all five items ("Build all five") from the mock-ups of the same day. See [Release](#release).

## Why

In step 2 of the [Unit 3 rehearsal](pilot-unit-3-rehearsal-20261231.md) John found the teacher's class data unclear and asked for a more intuitive page. The review found four faults: the next step could name the wrong skill, an old starting check kept a pupil flagged for good, the table hid weak results, and the panel could show the milder of two results.

## What changed

| # | Item | Before | After |
| --- | --- | --- | --- |
| 1 | One rule for every teacher view | Any weak result, however old, flagged the pupil | The newest later result with enough answers speaks; until there is one, the starting check does. Results are never averaged |
| 2 | Next step | A skill code from the server, which skips skills with several results | The lowest skill under the same rule, by name. A required review, a missing starting check or unfinished work still comes first |
| 3 | Pupils tab | Counters, a note and three columns of text | One summary sentence; then per pupil the weakest skill, the final check and one button |
| 4 | Skills tab | Five number cards, a code table and a separate list of names | Each skill by its full name, a bar with the number of pupils in each group, their names and one button. The table by pupil is folded |
| 5 | Pupil panel | Check, support list, skills and histories in one long page | Next step, skills that need support, the check. Steady skills and histories are folded |

Sending practice from a pupil's row or panel opens the form with only that pupil ticked. From the skills tab it still ticks everyone in the weakest group.

Bars and legend carry signs (`!`, `~`, `✓`, `–`) and words, so colour is never the only cue. On a phone the narrow table heading uses John's short form «Աշկրտ»; screen readers hear the full word.

## The rule, exactly

- The bands (needs support, developing, steady) and percentages are the server's. The page only chooses which result to show.
- "Later" means practice, a chapter review or the final check. John confirmed this on 31 December. A weak recent final check therefore flags a pupil even after good practice, and good practice after a weak check clears the flag.
- "Enough answers" is the server's existing limit. Nothing about it changed.
- **Trade-off John accepted:** a pupil weak in the starting check and good in practice is no longer flagged. The starting result stays visible in the panel.
- Scores, the final check, access to it and what pupils see did not change.

## Found while building

1. The list first showed 75% for a check whose panel says 83%. The first counts every question; the second only those that decide the result. Both now show the deciding score.
2. On a phone with doubled text the fixed name column covered the results in the table. It is now limited to 40% of the screen.
3. Pupils' names stayed in the hidden page after sign-out. The list, the bars and the table are now cleared.

## Limits

- No server change. The server still computes its own skill suggestion, which skips skills with several results. School teacher pages no longer show it; the older personal-account page still does. Recorded as debt.
- The personal-account page shares the skills tab and the rule, but keeps its own pupil list and panel.
- At doubled text on a phone, long names in the table can break inside a word.

## Affected consumers

Every school class, subject, grade and unit uses the same page, so the change applies to all of them. Pupil, school admin and master admin pages do not use this code. `web/role-layout.css` lost only rules for the removed cards, but pages that load it get a new file name.

**QA scripts updated:** `teacher-class-qa.mjs` (helpers for the two folds), `local-staging-class-entry.mjs`, `local-staging-class-learning.mjs`, `local-staging-class-mastery.mjs`, `teacher-library-class-journey.mjs`. They now use stable hooks. They were checked for syntax and, for the shared helpers, in the browser; the journeys themselves were not run.

Affected production QA: teacher feedback, Sprint 14 actions, teacher performance, the mobile browser suite and resource assignments, which open the teacher's class pages. The other automatic suites load only shared text or result files that changed; their steps are not affected.

## Verification

- Made-up pupils on the real page at 390 and 1280 px, at normal and doubled text: no sideways overflow and no page errors.
- New regressions: the rule in both directions, too few answers, the lowest skill with several results, course steps first, sending for one pupil from the list and from the panel, a retry that keeps the pupil, the same score in list and panel, and no names after sign-out.
- Test totals: 2,420 unit tests and 1,475 browser tests passed. After one last styling change (arrows on the folded sections) all unit tests and the 364 browser tests that cover the teacher pages passed again.

Supabase logs read: none. Production QA not run (paused by owner). Owner usability acceptance: not given.

## Release

- John approved the merge with "Merge PR 664 when green" and confirmed that no other agent was merging.
- [PR 664](https://github.com/johnvanesyan-arch/HaiEdu/pull/664) merged as `d53d352a` at 17:59 UTC on 31 December 2026. All checks had passed on `b8567975`, and nothing was running on `main`.
- CI passed on the merged commit. `haiedu.am` and `www.haiedu.am` both served it when checked at 18:39 UTC, and their teacher page files match the repository.
- The production QA workflows were skipped, as intended by the pause. The signed-in page was not opened after the release.
- No database, Edge Function or settings change.
- To undo: revert the merge. No record depends on it.
- After the release John judged rehearsal step 2 again: "Class data is clear". This covers that step only, not the phone view or the other pages.
