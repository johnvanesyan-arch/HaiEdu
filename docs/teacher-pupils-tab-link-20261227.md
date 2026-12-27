# Teacher class page: from the pupils tab to sending practice

27 December 2026. [Live since 27 December 2026](#release). John saw two mock-ups and approved the wording of the first ("The wordings are fine").

## Why

The class page opens on the pupils tab. After a pupil finished their work, nothing there said what to do next. Practice is sent from the skills tab, which John had to be told about.

## What changes

One line above the pupil list of a school class:

- how many skills still need attention;
- the skill with the lowest result;
- a button that opens the skills tab at its list of weak skills, where practice is sent.

| Case | What the teacher sees |
|---|---|
| No weak skill | No line |
| The lowest result is in a skill that the skills tab does not list among its three | The count and the button, no skill name |
| Archived class, or no chapter selected | No line: practice cannot be sent |

Both tabs read the same ordered list of weak skills (`weakClassSkills` in `web/teacher.js`), so they cannot disagree. No classification, threshold or order changes.

Not chosen: a send button for each pupil. It repeats in every row, and the send form already ticks everyone who is weak in the chosen skill.

Shared core: the line uses the recorded results of any subject. School classes only; the personal-account class page is unchanged. No database, Edge Function or settings change.

## Not in this change

A weak skill still shows "send practice" when it has no question that can be sent. The page does not know this in advance, so a fix probably needs a database and function change.

## Verification

- `tests/browser/sent-practice.browser.test.mjs`: the line, its button and the way on to the send form at 1280 and 390 pixels, at 100% and 200% text; the missing name; no line without weak skills or in an archived class. The two new tests fail on the released version.
- Unit tests: 2,359 pass, none fail. The teacher bundle, web assets and production QA trigger checks pass.
- The related browser files pass: class controls (26 tests), skill evidence (8) and workspace routes (9).
- Built screens looked at by eye with made-up data.
- **Affected production QA:** none. No suite matches the new line or its wording. Production QA not run (paused by owner).
- Not done: a signed-in check on production.

## Release

- John approved the merge with "Confirm and merge PR 626 when checks pass".
- [PR 626](https://github.com/johnvanesyan-arch/HaiEdu/pull/626) merged as `59476f4a` at 13:04 UTC on 27 December 2026. All checks had passed on `d3123ea3`, and the automatic review of that commit had no findings.
- CI on the merged commit failed once and passed on its single re-run at 14:46 UTC. Until then both domains kept serving the previous version. `haiedu.am` and `www.haiedu.am` both served the new one when checked at 14:47 UTC.
- No database, Edge Function or settings change. No Supabase logs were read.
- To undo: revert the merge. No record depends on it.

### The failed check

The class-entry journey on the local database stack pressed "sign in" on the way back to a class link, and the page did not move on within 30 seconds. The merged files are identical to those that had passed on the pull request.

Found while looking for the cause: if someone presses "sign in" before the page's script has loaded, the browser reloads the page, empties the form and drops the class code. This was reproduced by delaying the script. The email and password did not appear in the address. The fault is older than this release. It fits the log, but the log does not show the reload, so it is the probable cause and not a proven one. Not fixed here; [fixed the same day](sign-in-early-press-20261227.md#release).

Owner usability acceptance: not given.
