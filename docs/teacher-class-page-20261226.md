# Teacher class page: weakest skills first, one row of filters

26 December 2026. John approved both with "Prepare both fixes". [Live since 26 December 2026](#release).

## Why

John opened a school class on the live site, had a pupil's results, and could not tell what to do next. He sent a screenshot. A read-only check of that test class showed what the skills tab lists.

## What changes

| | Before | After |
|---|---|---|
| **Weak skills** (skills tab, up to three) | When the same number of pupils needed help, the skill code decided the order. The pupil's weakest skill (about 49%) was fourth and not shown | The lowest result decides. The skill code is used only when the results are equal |
| **Pupil filters** (all, support needed, inactive) | The same three buttons twice: above the tabs and above the pupil list | Once, above the pupil list |

Still true: skills where more pupils need support come first, then skills with more weak pupils. The lowest single result only orders skills that are equal on both. Results from different kinds of work are not combined, and no classification or threshold changes.

The number of pupils who need support is no longer visible from the other tabs. It is on the pupils tab, which opens first.

Shared core: the order uses the recorded results of any subject; no subject, grade or unit is named. School classes only; the personal-account class page never had the second row.

## Found, not in this change

1. **A send button can lead to an empty list.** A weak skill shows "send practice" even when it has no question that can be sent. In the test class this is true of one of the four weak skills.
2. **Nothing on the pupils tab leads to sending practice.** Built on 27 December: [the record](teacher-pupils-tab-link-20261227.md).

## Verification

- `tests/browser/sent-practice.browser.test.mjs`: four equally common weak skills, two with separate results, show the three lowest in order. `tests/browser/teacher-class-controls.browser.test.mjs`: three filters in total, on the pupils tab only, at phone and desktop width. Both new tests fail on the released version.
- `tests/teacher-skill-evidence.test.mjs`: secure, thin and unavailable results never decide the order.
- Screens viewed with made-up data at 1280 and 390 pixels. The existing tests cover 200% text.
- **Affected production QA:** none relies on the removed row or on the order of weak skills. Production QA not run (paused by owner).
- Signed-in use on production, added 27 December: three practices were sent to a test pupil and finished on 26 and 27 December 2026 (UTC). A read-only check found all 15 answers saved and marked according to the answer keys. It did not show what the teacher saw afterwards.

## Release

- John approved the merge with "Confirm and merge PR 624 when checks pass".
- [PR 624](https://github.com/johnvanesyan-arch/HaiEdu/pull/624) merged as `127d754f` at 22:59 UTC on 26 December 2026. All checks had passed on `305d1f7e`, and the automatic review of that commit had no findings.
- CI passed on the merged commit. `haiedu.am` and `www.haiedu.am` both served it when checked at 23:26 UTC.
- No database, Edge Function or settings change. No Supabase logs were read.
- To undo: revert the merge. No record depends on it.

Owner usability acceptance: not given.
