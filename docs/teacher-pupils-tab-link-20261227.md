# Teacher class page: from the pupils tab to sending practice

27 December 2026. Built, not released. John saw two mock-ups and approved the wording of the first ("The wordings are fine").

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

Owner usability acceptance: not given.
