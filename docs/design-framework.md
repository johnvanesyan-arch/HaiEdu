# HaiEdu design framework

**Version 1.1 · 2 January 2027 · for every page and role.** Status: **John accepted version 1 on 2 January 2027 and asked for the seven additions in 1.1; the additions wait for his look. No live page uses it yet.**

It replaces the visual rules in the [student style guide](student-style-guide.md) (October 2026), which covered pupil pages only. The green and cream direction, the font and the accessibility rules John accepted there stay.

| Part | Where |
| --- | --- |
| Rules and reasons | this page |
| Colours | [`web/forest-tokens.css`](../web/forest-tokens.css) |
| Sizes, spacing and shared parts | [`web/design-framework.css`](../web/design-framework.css) |
| How each part looks | [visual guide](design/framework/index.html); open it from a copy of the repository |
| Check against drift | `node scripts/check-design-framework.mjs`, also part of `npm test` |

## Why it is needed

Measured in `web/*.css` on 2 January 2027, leaving out the two files above: **598 colour values, 436 text sizes, 302 corner sizes and 123 screen widths** are written directly into 47 stylesheets. An older blue foundation (`tokens.css`, `components.css`) still loads under the green one. Each page looks acceptable alone; together they drift.

## Six principles

1. **One next step.** A home or detail page opens with the one thing to do now, the reason, and one filled button.
2. **People and reasons before numbers.** "9 pupils need support with unit conversion" and their names come before any chart.
3. **A mistake opens help.** In practice, a wrong answer leads to a hint, then a second hint, then a solved example.
4. **Progress is honest.** It shows real states with a count and a word. Nothing is awarded that the server did not record.
5. **The system stays quiet.** Refresh buttons, check times, codes and versions appear only when something is stale, failed or asked for.
6. **Armenian first.** Labels are designed for long Armenian words, a 320 px screen and doubled text. Labels wrap; they are never cut.

## Look

| Item | Rule |
| --- | --- |
| Colour | Green marks actions and selection. Success, attention, error and teacher colours are used only for those meanings, always with a word. **Red means a failure or removing something, never a skill state**; "needs support" is strong amber. Subjects differ by picture and name, not by colour, so a new subject needs no new palette |
| Text | 28 page · 22 section and question · 18 card · 16 body · 14 supporting. The public page has one larger title. 12 is allowed only in the phone navigation bar. Weights 400, 600, 700 |
| Space | 4, 8, 12, 16, 24, 32, 48 |
| Corners | 8 inside a control · 12 controls and messages · 16 cards and lists · 24 the climb · full for status and names |
| Depth | Cards are flat with a thin edge. Only a dialog has a shadow |
| Screen widths | 760 and 1100 px. Parts wrap by themselves between them |
| Touch | 44 px at least; 52 px for the main button and answers |
| Motion | 140 ms on buttons. Nothing loops, bounces or plays by itself. Reduced motion removes it |
| Pictures | Every picture from a book is made native: drawings are redrawn in our font and colours, photographs stay the same and are adapted. [The rule](question-illustration-policy.md) |
| Icons | Outlined, 22 px, 1.8 px line, beside a word. The same icon always means the same thing |

## Shared parts

| Part | Class | Use it for | Not for |
| --- | --- | --- | --- |
| Button | `hf-button`, `hf-second`, `hf-danger`, `hf-main` | Actions. One filled button per area | Moving between pages in running text (`hf-link`) |
| Action bar | `hf-actionbar` | Keeping the buttons of a question or long form in reach | Ordinary pages |
| Switch | `hf-switch` | Two or three views of the same data | Different subjects of a page; use rows |
| Next step | `hf-next` | The one thing to do now | A second message on the same page |
| Row | `hf-list`, `hf-row` | A class, pupil, skill, task or school: who or what, the reason, one action | A grid of cards |
| Card | `hf-card` | A group that belongs together | Wrapping a title or a single line |
| Table | `hf-table` with `hf-table-stack`, or `hf-grid` | Comparing: teachers, accounts; results by pupil and skill | A list with one fact per line; use rows |
| Filter | `hf-filter` | Search and up to three choices above a list, with the number found | Fewer than about ten items |
| Choose people | `hf-pick` | Sending to some pupils | Choosing one thing |
| Window, side panel | `hf-dialog`, `hf-side` | A decision; details beside a list | Information that fits on the page |
| Count, names | `hf-count`, `hf-names` | How many and who | Decoration |
| Status | `hf-status` | steady `✓`, developing `~`, support `!`, little data `–` | Buttons |
| Progress | `hf-meter` | Beside a written count | Replacing the count |
| Message | `hf-message` | Failed, empty, saved, needs attention, from the teacher | Permanent explanations |
| Field | `hf-field` | A label, a control and its error | |
| Saving | `hf-save` | saving, saved, unsaved, offline, sent | Results |
| Question | `hf-question`, `hf-answer` and the answer types below | Every subject's questions | |
| Question material | `hf-stimulus` | A text, picture or recording | Instructions |
| Ending | `hf-ending`, `hf-facts` | The end of a practice or check | Any other page |
| Steps | `hf-steps` | Help after a mistake | Navigation |
| Climb | `hf-climb` | A pupil's way through one unit | Teachers, schools, comparing pupils, rewards |

### Answer types

| Type in the code | Part | Rule |
| --- | --- | --- |
| `single_choice` | `hf-answer` | One under the other |
| `true_false` | `hf-pair` | Side by side; one under the other when the text needs it |
| `exact_number` | `hf-number` | The unit is written in the label, so nobody guesses whether to type it |
| `typed_fields` | `hf-field` for each blank | The sentence is the label |
| `matching` | `hf-match` | A list to choose from beside each item |
| `ordering` | `hf-order` | A list and up and down buttons for each place. It starts empty, so the first order shown is never taken for an answer |

Dragging is never the only way. A new answer type needs a part here before it is used.

### Saving and connection

- "Saved" and "sent" appear only after the server confirms.
- "Offline" says where the text is. «Տեքստը մնում է այս էջում» may be used only where the page really keeps it.
- The line is announced to screen readers and never takes the focus.

### Windows

- They replace the browser's own pop-ups, which appear in about 40 places in the code.
- The title asks the question, the text says what will be lost or kept, and the buttons name the action. The safe choice comes first and has the focus.
- Escape means "change nothing". The focus returns to the button that opened the window.
- Use the browser's `<dialog>` with `showModal()`. The browser pop-up stops the code until it is answered and a window does not, so each place must be changed and tested with its page.

### Tables

- On a phone a plain table becomes one block per row. Each cell needs `data-label`, and the table keeps its `role` attributes because some browsers otherwise stop announcing it as a table.
- A results grid keeps its columns and scrolls inside a labelled area that the keyboard can reach. The names stay in view. Each cell has the sign, the server's percentage and the state in words for screen readers.
- Dates are written `24.12.2026`, with `numericDate` from `web/local-dates.mjs`.

### The end of a practice or check

What you did, what changed, then one button for what is next. "Not ready yet" is said plainly with what is still needed. The climb appears only when the pupil's place on it changed or a check ended. There are no points, stars or confetti.

### The climb

John likes the idea (2 January 2027). The stops are the unit's required skills, the first stop is the diagnostic and the summit is the final check.

- It draws only what the server reports. Finished stops fill from the bottom because skills can be completed in any order.
- A skill that is no longer ready loses its tick, and the text names it.
- After a failed check the pupil camps near the top and does the review. They never fall down.
- The flag appears only after a passed check.
- All words are outside the picture, and the picture is hidden from screen readers. The text says the same thing.
- It must work for any number of skills. It was drawn for 4 and 12.

## Six page layouts

| Layout | Order on the page | Pages |
| --- | --- | --- |
| **Home** | title · next step · rows | `index` (pupil), `teacher` (home), `school-admin` (home), `admin` (home), `content` |
| **Detail** | back · title · next step · switch · rows · other tools as rows | `course`, `teacher` (class), `school-teacher`, `admin` (school), `content-item` |
| **List** | title and main action · filters on one line · rows or a table | `materials`, `resource-library`, `teacher` (checking, assignments), `school-admin` (teachers, pupils, results), `content-bank`, `content-review`, `content-curriculum`, `content-evidence`, `content-guides`, `content-materials`, `content-misconceptions` |
| **Focus** | progress · one question or task · action bar; no other navigation | the question player in `course`, `assessment`; writing tasks; `teacher` (marking one piece of work) |
| **Form** | title · fields in one column · one button | `account-access`, `join`, `privacy`, `admin-security`, `curriculum-transition` |
| **Public** | title, short text and sign-in · the workspace box · how it works | `index` (signed out), `data-notice`, `teacher-workflows` |

The landing page box stays as it is, by John's decision; it may only be refined. `practice`, `diagnostic`, `mastery`, `progress` and `physics-7` are the old Physics pages: they are retired when saved work allows, not redesigned. `teacher-workspace-preview` is a preview and is not moved.

Pupil and staff pages use the same parts. Pupil pages show one task at a time; staff pages may put rows and a table side by side from 1100 px.

## Words on the page

- A button says what happens: «Ուղարկել», «Բացել օրինակը». Not «Այո» or «Շարունակել» alone when the target is unclear.
- Pupils are addressed as **«դու»**, teachers, admins and the shared sign-in and public pages as **«դուք»**. Buttons use the infinitive, «Շարունակել», which suits both. (Pupils: John, 2 January 2027. Adults and shared pages: proposed.)
- One thing has one name everywhere. A teacher's assignments are **«Առաջադրանքներ»** (John, 2 January 2027).
- An error says what failed and what to do, and keeps what was typed. "Nothing here", "could not load" and "no access" are three different messages.
- Codes such as `S04` never stand in for a skill's name.

## Moving pages over

A page moves as a whole, never one button at a time. Add `data-hf` to `<html>`, load `design-framework.css` last, use the parts, then remove the old stylesheets the page no longer needs. Each step is a separate proposal to John with before and after pictures.

| Step | Pages | Why here |
| --- | --- | --- |
| 1 | Pupil home with the climb | The first use; John has chosen the direction |
| 2 | Question and help after a mistake | Where pupils spend their time |
| 3 | Teacher's class page, then teacher home | The teacher's daily work in the pilot |
| 4 | Course, My work, materials | Completes the pupil side |
| 5 | Sign-in, join, account, public page | First contact |
| 6 | School admin, master admin, content tools | Recently redesigned or used by few people |
| 7 | Remove `tokens.css` and `components.css` | Only when no page loads them |

## What the check does

- It counts literal colours, text sizes, corners and screen widths in every `web/*.css` file and compares them with [the recorded limits](design/framework/baseline.json).
- A file may not go above its limit. **A new stylesheet starts at zero.**
- After a clean-up, `node scripts/check-design-framework.mjs --update` records the lower numbers. It refuses higher ones.
- `--list web/<file>` shows what is off the framework in one file.

It also refuses new scans and unlisted photographs under `web/assets`; the 46 files from before the rule are [listed by name](design/framework/pictures-before-rule.json).

It does not read styles inside HTML or JavaScript, judge layout or wording, or prove accessibility. Those need the page's own tests and a person looking at it.

Another branch that adds literal values to an existing stylesheet will fail this check after the merge. The fix is to use the tokens.

## Changing the framework

Add a part only when two pages need it and no existing part fits. Change this page, the stylesheet, the visual guide and the tests together. A subject may supply its own question content and pictures, never its own buttons, colours or layout.

## Decisions

| Decision | State |
| --- | --- |
| Version 1 as the standard for all pages | Accepted by John, 2 January 2027 |
| «դու» for pupils | Decided. Not done: about 240 lines of pupil text use the formal form (rough count). They change together, after a teacher has checked them |
| «Առաջադրանքներ» everywhere | Decided; the class page tab is changed on this branch |
| The seven additions in 1.1 | Requested by John; waiting for his look at the pictures |
| Pictures from books are made native | John's rule, 2 January 2027. John corrected the definition the same day: exact redraws and the book's own photographs are allowed. See the [picture policy](question-illustration-policy.md). The 46 existing files are not replaced yet |
| A rule in `AGENTS.md` | Approved by John; added on this branch |

Left out on purpose: dark mode, points and badges, and print layouts. There is no evidence that they are needed now.

The Armenian text in the visual guide is a draft, except the Unit 3 question and hint, which come from the [preparation record](chapter-iii-preparation-batch-01.md).

## Evidence

- Windows open, stay on the screen, close with Escape and give the focus back at 1280 and 320 px, and at 390 px with doubled text.
- On a phone a plain table shows its labels and the results grid keeps the names in view.
- Browser test of the visual guide: 1280, 390 and 320 px, and 390 px with doubled text. Nothing overflows or is cut, and buttons, answers, fields and navigation are at least 44 px high.
- Shared parts look identical alone and beside the old stylesheets of a pupil, teacher, school, master admin and content page.
- 29 text and background pairs reach 4.5:1, and control edges reach 3:1.
- The check was seen to fail on an added 13 px text size and a literal colour.

Not done: use on a real page, a screen reader, and use by pupils or teachers.

Affected production QA: no page loads the new file. The renamed tab affects the suites that open the class page's assignments tab; the shared script `scripts/teacher-class-qa.mjs` and its test are updated. Production QA not run (paused by owner). Supabase logs read: none. Owner usability acceptance: not given.
