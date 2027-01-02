# Content reviewer: the question page reads first, then decides

2 January 2027 UTC · Phase 1 of the reviewer page review · **Built, not released.** Page change only: no database, Edge Function, permission, QA or approval-rule change.

## Why

John asked for a review of the content reviewer pages. Home, Review queue, Question page and Question bank were rendered with synthetic questions at 1365 px, 390 px and 390 px with 200% text. Materials, Help guides, Misconceptions, Curriculum and Evidence were not audited. John approved items 1 to 4.

| | Before | After |
|---|---|---|
| Question starts at, 1365 px | 1,032 px | 345 px |
| Question starts at, 390 px | 2,239 px | 451 px |
| Question starts at, 390 px with 200% text | 5,939 px | 1,167 px |
| Correct answer | On the Content tab only | Marked beside the question |
| Stored explanation and hint | Not shown to the reviewer (739 and 691 active questions have one) | Shown beside the question |

The counts are from a read-only production query on 2 January 2027. English Unit 4 drafts keep their explanations in the separate authoring section, which was already shown.

## What changed

1. **Question first.** A short header, then the learner's view with the correct option marked, and a reviewer panel with the answer, explanation, hint and source. An answer that is missing or cannot be read is reported, never guessed. All question formats are covered.
2. **One next step.** The three action boxes are now one bar at the bottom edge with only the action that can be taken. The state of each step and its reason are under «Քայլերի վիճակը». Repeating a passed QA is on the «QA և ստուգում» tab. With large text or zoom the bar takes its normal place after the content.
3. **Keep moving.** After approval the bar offers the next waiting question and skips decided ones. Opening a question from Home keeps the waiting list, so Previous and Next work. The menu and breadcrumb show the list the question was opened from.
4. **Readable source.** Structured source records show book, chapter, section, pages, place and programme. The full record is under the metadata tab's advanced section and is saved unchanged.

On phones the five tabs are one row that scrolls sideways, and the breadcrumb and second list link are hidden on this page.

## Consumers checked

`content.js` serves the question page and the bank; only the question page renders the editor. `role-layout.js` serves all staff pages; the new branch applies to the question page only. New styles are limited to the question page and its own classes. `question-review-brief.mjs` has no subject, grade or course assumptions.

## Verification

- Native Chromium: five new cases in `tests/browser/content-list-navigation.browser.test.mjs`. Four fail on the previous source; the fifth guards the new bar at 200% text. One existing case now uses the moved repeat-QA button.
- Unit: `tests/question-review-brief.test.mjs`.
- Fixtures are synthetic. No signed-in production check was made.

Affected production QA: none by behaviour. No production QA script opens the reviewer pages in a browser; shared files still match workflow path triggers. Production QA not run (paused by owner).

Owner usability acceptance: not given.

## Not in this change

Phase 2 (queue filters and counts, Home by unit) and Phase 3 (side-menu spacing, archive form, QA for a list) wait for John. So does the choice to let a reviewer send a question back with a note.
