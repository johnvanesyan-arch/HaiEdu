# HaiEdu design framework

**Version 1 · 2 January 2027 · for every page and role.** Status: **built, waiting for John's acceptance. No live page uses it yet.**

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
| Colour | Green marks actions and selection. Success, attention, error and teacher colours are used only for those meanings, always with a word. Subjects differ by picture and name, not by colour, so a new subject needs no new palette |
| Text | 28 page · 22 section and question · 18 card · 16 body · 14 supporting. The public page has one larger title. 12 is allowed only in the phone navigation bar. Weights 400, 600, 700 |
| Space | 4, 8, 12, 16, 24, 32, 48 |
| Corners | 8 inside a control · 12 controls and messages · 16 cards and lists · 24 the climb · full for status and names |
| Depth | Cards are flat with a thin edge. Only a dialog has a shadow |
| Screen widths | 760 and 1100 px. Parts wrap by themselves between them |
| Touch | 44 px at least; 52 px for the main button and answers |
| Motion | 140 ms on buttons. Nothing loops, bounces or plays by itself. Reduced motion removes it |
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
| Count, names | `hf-count`, `hf-names` | How many and who | Decoration |
| Status | `hf-status` | steady `✓`, developing `~`, support `!`, little data `–` | Buttons |
| Progress | `hf-meter` | Beside a written count | Replacing the count |
| Message | `hf-message` | Failed, empty, saved, needs attention, from the teacher | Permanent explanations |
| Field | `hf-field` | A label, a control and its error | |
| Question | `hf-question`, `hf-answer` | Every subject's questions | |
| Steps | `hf-steps` | Help after a mistake | Navigation |
| Climb | `hf-climb` | A pupil's way through one unit | Teachers, schools, comparing pupils, rewards |

A real table stays a table: results by class and unit, or answers by pupil and skill. It scrolls inside its own labelled area.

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
- One thing has one name everywhere.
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

It does not read styles inside HTML or JavaScript, judge layout or wording, or prove accessibility. Those need the page's own tests and a person looking at it.

Another branch that adds literal values to an existing stylesheet will fail this check after the merge. The fix is to use the tokens.

## Changing the framework

Add a part only when two pages need it and no existing part fits. Change this page, the stylesheet, the visual guide and the tests together. A subject may supply its own question content and pictures, never its own buttons, colours or layout.

## Decisions for John

1. **Accept version 1** as the standard for all pages.
2. **«դու» or «դուք» for pupils.** The interface says «Շարունակեք»; the stored hints say «արտահայտիր». One form should be chosen with a teacher.
3. **«Հանձնարարություններ» or «Առաջադրանքներ».** Both are used for a teacher's assignments.
4. **An agent rule.** A line in `AGENTS.md` telling every agent to follow this page. That file changes only with John's approval.

The Armenian text in the visual guide is a draft, except the Unit 3 question and hint, which come from the [preparation record](chapter-iii-preparation-batch-01.md).

## Evidence

- Browser test of the visual guide: 1280, 390 and 320 px, and 390 px with doubled text. Nothing overflows or is cut, and buttons, answers, fields and navigation are at least 44 px high.
- Shared parts look identical alone and beside the old stylesheets of a pupil, teacher, school, master admin and content page.
- 23 text and background pairs reach 4.5:1, and control edges reach 3:1.
- The check was seen to fail on an added 13 px text size and a literal colour.

Not done: use on a real page, a screen reader, and use by pupils or teachers.

Affected production QA: none; no page loads the new file. Production QA not run (paused by owner). Supabase logs read: none. Owner usability acceptance: not given.
