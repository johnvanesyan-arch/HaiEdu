# Student round one: question, end of a session, My work — 24 December 2026

Status: **released on 24 December 2026.** John approved the three changes after seeing mock-ups, with the mastery check keeping its rules open. They come from the [student side audit](student-side-audit-20261224.md), findings F1–F3.

## What changed

| Screen | Before | After |
|---|---|---|
| Question | Rules box open above question one. After an answer, “send” stayed as prominent as “next”. The explanation button sat apart | The question comes first and one line states the rules under it. “Send” leaves after an answer. The explanation button is inside the feedback |
| First question of a mastery check | Rules open above it | The same: rules open above it |
| End of a session | Score and “refresh results” | Score, one next step with its own button, and a way back to the course page |
| My work | Older work, cancelled work and a writing card per course always on the page | One list. Older and cancelled work, and writing by course, are folded under it |
| My work, nothing to do | A line of text above the archives and writing cards | One message and one button to continue learning |
| An open teacher task | Older work and writing cards around it | The task alone |

## Decisions made while building

- **Next step:** it uses the same rules as the Course tab, from one fresh `get-student-dashboard` read when a session ends. If that read fails, the score and the way back still show.
- **Filter name:** the mock-up shortened «Ուսուցչի արձագանքը» to «Արձագանք». The full name stays, on two lines, because messages to teachers and students send them to that name.
- **School and year:** cards show them only when the list covers more than one.
- **“Nothing to do”:** it appears only when every source has answered in full. A failed source shows its name and its own retry button.
- **Score line:** it says “Result: 75%”, because questions can earn part marks.

## What did not change

Questions, scoring, pass marks, unlocking, server functions and the database. If the combined list cannot be read, My work still falls back to its three separate sections, and there an open task is not shown alone.

## New Armenian wording

«Կանոններ · 8 հարց · …», «Արդյունքը՝ 75%», «Հաջորդ քայլը», «Վերադառնալ դասընթացի էջ», «Կատարելու աշխատանք չկա», «Երբ ուսուցիչն աշխատանք ուղարկի, այն կհայտնվի այստեղ։», «Շարունակել ուսումը», «Իմ նախորդ աշխատանքները», «Նյութը բացելը կամ ներբեռնելը չի համարվում կատարված աշխատանք։»

John has not checked this wording yet.

## Verification

All with made-up accounts, never on production:

- 90 native browser test files pass. New tests cover the rules order, one main button after an answer, the next step after practice and before a check, the fallback when progress cannot be read, the “nothing to do” message, a failed source, the filters on one row, and a task shown alone.
- 322 standard test files pass (2,307 tests).
- Nine full local journeys with a real local database pass: dashboards, assessment files, mastery, pilot activities, resources, teacher workspaces, class entry, class learning and class mastery.
- Teacher bundle, web assets, wording inventory, favicon, font and production QA trigger checks pass.
- Screens were looked at on a 390 px phone and at 1,280 px, and the question and My work also at 200% text. No screen scrolls sideways.

Older tests that expected the previous layout were corrected, along with one fixed count of wording entries (164 to 165). Five local journey scripts use the new stable hooks.

Not checked: a signed-in session on the live site, and use by a real student.

## Production QA audit

Affected production QA: `resource-assignments-acceptance`.

- Its `scripts/b123-usability-reads.mjs` step waited for the writing cards, which are now folded. It now opens the fold first. The changed step has not run against production.
- Its custom task and writing delivery steps read My work through hooks that did not change.
- The chapter, English unit and mobile suites start from Home and the Course tab, which did not change.

Production QA not run (paused by owner).

Owner usability acceptance: not given.

## Release

[PR 597](https://github.com/johnvanesyan-arch/HaiEdu/pull/597) was merged at 10:36 UTC as `e2c7d59d`. CI passed on that commit. Vercel then assigned `haiedu.am` and `www.haiedu.am` to the deployment built from it, at about 11:00 UTC. No signed-in check was made on the live site. Production QA not run (paused by owner).
