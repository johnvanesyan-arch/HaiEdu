# Teacher class page: no "send practice" where there is nothing to send

27 December 2026. Prepared, not installed or released. John asked for it with "Prepare practice fix".

## Why

On the skills tab, every weak skill offered "send practice". For some skills the form then opened only to say that no question can be sent. The page could not know this in advance.

Read-only count on production, 27 December 2026: 59 of the 215 skills with course practice have no question to send. This includes every skill in English 7 Units 1, 2 and 3 and Armenian 7 Units 5 and 6.

## What changes

- **Page:** such a skill shows «Ուղարկելու հարց դեռ չկա» in place of the button. Other skills keep the button.
- **Database:** package `supabase/releases/sent-practice-3`. The list of sent practice, which the page already reads when the skills tab opens, also names the skills that have a question (`skillIds`). One function changes, no records. It uses the same rule as the send form, so the two cannot disagree.
- **Edge Functions:** no change. `manage-teacher-task-delivery` passes the database's answer on as it is.

Until the list has arrived, or if it fails, or if the package is not installed, the button stays and the form explains, as today. So the package and the page can go live in either order. Which questions may be sent does not change.

Shared core: nothing in it depends on a subject or grade. School classes only; an archived class still shows no button and no note.

## Known limit

The button on the pupils tab still says "view and send practice", also when none of the listed skills can be sent. The list is read only on the skills tab.

## Found, not in this change

Why those 59 skills have nothing to send:

- The question has a text, picture or shared task with it, or is a type that sending does not support (typed answers, matching, ordering, true/false, exact number). These limits were chosen when sending was built.
- Some questions are also used in a check, and are kept out on purpose.
- **A fault:** the rule accepts only options labelled with capital letters. English 7 Units 1 to 3 use small letters, so 54 otherwise suitable questions in 17 skills are left out.

## Verification

- `tests/results-and-practice-integration.py` on a local database: the list names exactly the skills with a question, drops a skill when its questions are withdrawn, and is otherwise unchanged. Install, failed install, undo and reinstall are exact. All its earlier checks pass with the package installed.
- The package expects the exact function text that is on production now (compared read-only).
- `tests/browser/sent-practice.browser.test.mjs`: the note at 1280 and 390 pixels, at 100% and 200% text, after filtering, with no sendable skill and in an archived class. It fails on the released page.
- All 2,359 unit tests and the 1,321 tests of every browser file that involves teachers pass. The remaining browser tests were not run locally; CI runs them all.
- Reading the skills took about 84 ms on production for Physics 7 Unit 1, measured once.
- Built screens looked at by eye with made-up data.
- **Affected production QA:** none. No suite matches the send button, the weak-skill list or its wording. Production QA not run (paused by owner).
- Not done: a signed-in check on production.

## To go live

1. Install the database package (needs John's approval).
2. Merge the page change (needs John's approval).

To undo: revert the merge, then run `restore.sql`. No record depends on either.

Owner usability acceptance: not given.
