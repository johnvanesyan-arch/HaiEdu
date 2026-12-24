# Student round three: writing page and Account — 24 December 2026

Status: **released on 24 December 2026.** John approved the two layouts after seeing mock-ups. They come from the [student side audit](student-side-audit-20261224.md) (F7 and F9) and follow [round two](student-round-two-20261224.md).

## What changed

| Screen | Before | After |
|---|---|---|
| Open writing task | Tabs, banner, section title and grading note before the task | The task title is the only heading, then the task, the writing box and the buttons |
| Returned work | The comment came after the task and a guide box | The teacher's comment comes first |
| Finishing | Save first; the word range and counting rule in separate paragraphs | Submit is the main button. One line shows the word count and suggested range, with the save status beside it |
| Earlier versions | Two folded sections repeating the last version | One folded section |
| Account | Role table, 13 stored-record counts, then sign-in and choices | Name, sign-in details, privacy choices, then stored records and deletion, both folded |

## Decisions made while building

- **Way back:** an open task has one way out, “← Իմ աշխատանքները”. It saves the draft first. If the outcome of a submission is unknown, the page stays put.
- **List and errors:** the list of writing tasks keeps the tabs and banner. If a task cannot open, they return with the message.
- **After submitting:** the page moves to the confirmation, which used to stay out of view above.
- **Account is shared by every role:** all roles get the new order. Each account reads only the deletion rule that applies to it. A deletion request in progress is never folded away.
- **Consent text:** the full explanation of the privacy choices stays. The mock-up had shortened it.
- **Supplier name:** the Account page says the e-mail is kept in the sign-in system, without naming the supplier.
- **Teacher marking page:** unchanged.

## Trade-offs

- While a task is open, Guides and Progress are reached through Courses or My work, not directly.
- The four shortcut links at the top of Account are gone, because the page is now short.

## Not done: stored task wording

These are stored content and need new versions with John's approval. New notes for four tasks were approved and installed as drafts later the same day; see [writing task notes](writing-task-notes-draft-20261224.md).

- Four of the six live writing tasks show wording meant for staff. The audit counted three; the fourth is “An imagined visit to the past”, whose note says the platform “has no separate personal help-declaration field”.
- One shared rule would be wrong: Units 4 and 5 allow a dictionary, and Units 1 to 3 forbid translation.
- The English label in some assessment rules (F8).

The old Physics pages (F10) stay as they are, because saved student work depends on them.

## What did not change

Questions, scoring, unlocking, access rules, server functions and the database.

## New Armenian wording

«առաջարկվում է 80–100», «Սևագիրը տեսնում եք միայն դուք։ Այս գնահատականը չի ազդում ավտոմատ ստուգարքի արդյունքի վրա։», «Ուսուցչի մեկնաբանությունը», «Նախորդ տարբերակները», «Հաշվի էլ. հասցեն պահվում է մուտքի համակարգում։»

John was given this list and answered “Merge and release” to the question that included whether the wording was fine.

## Release

John approved the merge. [PR 599](https://github.com/johnvanesyan-arch/HaiEdu/pull/599) was merged at 13:00 UTC as `7b6b6c47`. CI passed on that commit at 13:21 UTC, and Vercel then assigned `haiedu.am` and `www.haiedu.am` to the deployment built from it. No signed-in check was made on the live site. Production QA not run (paused by owner).

## Verification

All with made-up accounts, never on production:

- 90 native browser test files pass. One older check expected the banner above an open task; it was updated to the approved layout and passed on a second run.
- 322 standard test files pass (2,307 tests). One pinned count of wording references was updated from 1,226 to 1,212, because the old Account labels are gone, and passed again.
- Nine full local journeys with a real local database pass.
- Teacher bundle, web assets, wording inventory, favicon, font and production QA trigger checks pass.
- New tests cover the single heading, the order of the page and leaving with a saved draft at 390 and 1,280 px and at 100% and 200% text; a task that cannot open; and the Account order, folds and deletion rule for a student, a teacher and an admin.
- The task (new, returned, sent and marked), the list and Account were looked at on a 390 px phone.

Testing found one defect, corrected before this record: at 200% text on a 320 px phone, long words on Account ran past the card. The smallest phones now show the sections without card edges, as before.

Not checked: a signed-in session on the live site, and use by a real student.

Affected production QA:

- `resource-assignments-acceptance`: its writing delivery check waited for the task title inside the writing card. The title is now the page heading, so the script was updated. A browser test uses the same locator. An automated review of the pull request found this after the first version of this record said no script needed a change.
- `b123-usability-reads` opens Account and returned work, and the unit read suites open the list of writing tasks. The parts they check did not change.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
