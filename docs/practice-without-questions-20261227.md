# Teacher class page: no "send practice" where there is nothing to send

Prepared 27 December 2026, live since 28 December 2026. John asked for it with "Prepare practice fix", and for the English 7 part with "Add English fix first".

## Why

On the skills tab, every weak skill offered "send practice". For some skills the form then opened only to say that no question can be sent. The page could not know this in advance.

Read-only count on production, 27 December 2026: 59 of the 215 skills with course practice have no question to send. This includes every skill in English 7 Units 1, 2 and 3 and Armenian 7 Units 5 and 6.

## What changes

- **Page:** such a skill shows «Ուղարկելու հարց դեռ չկա» in place of the button. Other skills keep the button.
- **Database:** package `supabase/releases/sent-practice-3`. The list of sent practice, which the page already reads when the skills tab opens, also names the skills that have a question (`skillIds`). No records change. It uses the same rule as the send form, so the two cannot disagree.
- **Questions with small-letter options** (same package): the rule accepted only options labelled A, B, C. English 7 Units 1 to 3 use a, b, c, so 54 approved practice questions in 17 skills were left out. They can now be sent. Skills without a question fall from 59 to 42.
- **Edge Functions:** no change. `manage-teacher-task-delivery` passes the database's answer on as it is.

Until the list has arrived, or if it fails, or if the package is not installed, the button stays and the form explains, as today. So the package and the page can go live in either order. Apart from the 54 questions above, which questions may be sent does not change.

Shared core: nothing in it depends on a subject or grade. School classes only; an archived class still shows no button and no note.

## Known limit

Removed on 28 December 2026 by [the pupils tab change](pupils-tab-button-20261228.md#release). As released here:

The button on the pupils tab still says "view and send practice", also when none of the listed skills can be sent. The list is read only on the skills tab.

## Found, not in this change

Why the other 42 skills have nothing to send:

- The question has a text, picture or shared task with it, or is a type that sending does not support (typed answers, matching, ordering, true/false, exact number). These limits were chosen when sending was built.
- Some questions are also used in a check, and are kept out on purpose.

## Verification

- `tests/results-and-practice-integration.py` on a local database: the list names exactly the skills with a question, drops a skill when its questions are withdrawn, and is otherwise unchanged. A question with options a, b, c is offered, opened, chosen by place and marked right and wrong correctly, also after the package was undone. Install, failed install, undo and reinstall are exact. All its earlier checks pass with the package installed.
- The package expects the exact text of both functions that is on production now (compared read-only).
- The 54 questions were read on production (for some, only the first 170 characters of the question): each makes sense without other material, and none is used in a check. Their content and approvals do not change.
- `tests/browser/sent-practice.browser.test.mjs`: the note at 1280 and 390 pixels, at 100% and 200% text, after filtering, with no sendable skill and in an archived class. It fails on the released page.
- All 2,359 unit tests and the 1,036 tests of every browser file that involves teachers pass. (Corrected on 28 December 2026: this said 1,321, but the saved logs show 771 and 256, plus 9 in the sent practice file.) The remaining browser tests were not run locally; CI ran them all and passed.
- Reading the skills took about 84 ms on production for Physics 7 Unit 1, measured once.
- Built screens looked at by eye with made-up data.
- **Affected production QA:** none. No suite matches the send button, the weak-skill list or its wording. Production QA not run (paused by owner).
- Not done: a signed-in check on production.

## Release

- John approved both steps with "Install and merge".
- **Database:** installed on 28 December 2026 after all checks had passed on `07db495a`; the automatic review had no findings. Recorded as `20261228055724`; the recorded text equals the file (SHA-256 `10a79414…`), and both functions have the expected text (`4cb1f99b…`, `b2f826a8…`). Who may call them did not change.
- **Read back on production:** 42 of 215 skills have no question. English 7 Units 1 to 3 offer 54 questions in 17 skills. The 3 practices already sent are still there.
- **Page:** [PR 636](https://github.com/johnvanesyan-arch/HaiEdu/pull/636) merged as `ce111c2a` at 05:57 UTC. CI on the merged commit passed the first time. `haiedu.am` and `www.haiedu.am` both served it at 06:20 UTC, and the teacher page's live script contains the new note.
- No Edge Function or settings change. No Supabase logs were read.
- To undo: revert the merge, then run `restore.sql`. The order does not matter, and practice already sent still opens.

Owner usability acceptance: not given.
