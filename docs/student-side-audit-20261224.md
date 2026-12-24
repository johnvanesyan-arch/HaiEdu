# Student side audit — 24 December 2026

Status: **audit complete. Rounds one, two and three were approved later the same day and are live: [round one](student-round-one-20261224.md), [round two](student-round-two-20261224.md), [round three](student-round-three-20261224.md). New [writing task notes](writing-task-notes-draft-20261224.md) await John's approval as drafts. The English rule label and the old Physics pages are unchanged.**

## Method and limits

- 17 browser test files that open student screens were run on the released source (`8cf6e9cb`). Each page was photographed as its test ended, at 390 px and 1,280 px: 585 captures, some at 200% text. One typical state per screen was read closely.
- Accounts and content were made up. Live text for writing tasks and assessment rules was read from production with read-only queries.
- Not done: a signed-in check, or watching a real student. Usage is too low to show where students give up: 40 learning sessions since September, not separated from test accounts.
- Pixel positions are approximate and depend on the made-up content.

## Findings

| # | Screen | What a student meets |
|---|---|---|
| F1 | Question | On the first question, the rules box is open above it, so the question starts about 440 px down. After answering, the used “send answer” button stays as prominent as “next”. A wrong answer says only that it is wrong; any explanation is behind a separate button. |
| F2 | End of a session | “Work finished”, the score and a “refresh results” button. It does not say what to do next. |
| F3 | My work | Work is split by source: teacher tasks, writing and materials. With nothing to do, each part shows its own empty message. Writing links for every course follow, whether or not there is writing to do. Opening one task leaves the archives and course list under it. |
| F4 | Home | When there is teacher work, a news card with a refresh button and a check time comes first and pushes the main button under the phone menu. Courses can be chosen in two ways on the same page: two menus and a list of cards. |
| F5 | Phone menu | Two rows, about 107 px, 13% of an 844 px screen, on every page. Courses and Library share one icon. |
| F6 | Library | Two introductions and a stack of filters come first; the first material is about 1,300 px down. |
| F7 | Writing | A banner, a section title and a grading note come before the task. Five of six live tasks show an English help note. Four of those contain staff wording (first recorded as three, corrected in round three), such as “Record actual support” and “External assistance cannot be guaranteed absent”. |
| F8 | Assessment rules | Some live rules hold the English label “Reading and language only · listening pending”. |
| F9 | Account | About 4,070 px. A long list of stored record counts sits between the account details and the privacy choices, and the text names the sign-in supplier. |
| F10 | Older Physics pages | `progress.html` (6,580 px), `physics-7.html` (6,030 px), `diagnostic.html`, `mastery.html` and `practice.html` repeat what the course page now does. |

Joining a class and signing in are clear enough to leave alone.

## Proposed changes

**Round one: the learning loop**

1. **Question screen:** fold the rules to one line; after an answer, replace “send” with “next”; put the explanation button inside the feedback. (F1)
2. **End of a session:** the result, then one button for the next step. (F2)
3. **My work:** one list, one empty message, writing links only where there is writing, and an open task alone on the page. (F3)

**Round two: getting around**

4. **Home:** next step first, teacher news as one line, one way to choose a course. (F4)
5. **Phone menu:** one row with four different icons. (F5)
6. **Library:** materials first, filters folded. (F6)

**Round three: wording and leftovers**

7. **Writing page and staff wording:** one heading, then the task. Changing the live notes needs new content versions and fresh approval. (F7, F8)
8. **Account:** details and choices first, stored records folded. (F9)
9. **Older Physics pages:** retire last, because saved work depends on them. (F10)

Separate decision: whether practice should show the correct answer after a mistake. This needs a server change and affects question reuse, so it is not part of these rounds.

Affected production QA: none, because nothing changed. Production QA not run (paused by owner). Owner usability acceptance: not given.
