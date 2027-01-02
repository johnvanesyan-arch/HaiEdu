# The teacher's extra pupil details are shorter and say where a status comes from — 2 January 2027

**Status:** live since 2 January 2027, seen at 12:55 UTC. John saw the mockup on 2 January 2027 and asked for it ("Build all four as drawn").

Scope: «Լրացուցիչ մանրամասներ» on the school teacher's pupil page.

## What changes

| Before | After |
|---|---|
| A status such as «Զարգացող · 50%» did not say which work it came from | The kind of work, the number of times and the number of answers show under it: «Յուրացման ստուգում · 2 անգամ · 4 պատասխան» |
| Nine number boxes about reviews | One line: «Պարտադիր կրկնություն՝ 1 · ինքնուրույն ճիշտ՝ 11 / 12». Optional reviews and answers with help are added only when there are any |
| A second «Կրկնությունների պատմություն» table | Removed. The review history stays in its own section of the page |
| The last 20 answers as a list of question codes, with the date cut off | Grouped by work, with the date, the skill names and «2 / 3 ճիշտ» for each skill |

The note under the review table now says that the status counts every answer of the named work, earlier attempts included.

How a percentage is calculated does not change. No learning rule changes.

## What teachers no longer see here

- Which single question was wrong. The codes did not show the question either.
- Question coverage («12 / 80») and the number of repeated questions.
- The cycle number, question count and time of day of each review. The history section shows its type and date.

## How it is built

- Page only: `reviewSkillsMarkup` (with `source`), `reviewSummaryMarkup` and `recentAnswersMarkup` in `web/teacher-skill-evidence.mjs`, used by `web/teacher.js`. No function or database change.
- A saved answer carries its kind of work but not the work itself. The page places it in the newest work of that kind that was open at the time, and groups by kind when there is none. Two works of the same kind open at the same moment could therefore be mixed up.
- Only the latest 20 answers are sent, so the oldest work in the list can be partial. It then says «վերջին 4 պատասխանը 12-ից».
- Shared core: saved names and results only, no subject is named.

## Exception

The older personal-account pupil page keeps its boxes and tables. John was told this with the mockup and approved the build: the pilot class belongs to a school. It is recorded for after the pilot.

## Affected production QA

None. No production suite reads these details; `scripts/teacher-class-qa.mjs` opens the work history, which is unchanged.

## Verification

- New unit and browser checks cover the sources, the summary line and the grouped answers at 390, 768 and 1280px, each at normal and doubled text. They pass.
- Rendered pages looked at: 1280px, 390px, and 390px with doubled text; nothing is cut off.
- Full suites on this source: 2,441 of 2,441 unit tests and 1,521 of 1,521 browser tests pass.
- The signed-in class-mastery journey passes locally with the real database and functions. It now checks that the latest answers show the skill name and no question code.
- Not exercised: a signed-in live check.

## Release evidence, 2 January 2027

- John held PR 674 until PR 672 was live, then approved the merge ("Merge PR 674 when green, no other agent active").
- PR 672 was merged into the branch first; the record files and the generated browser files were the only overlaps. On that source all 2,452 unit tests and the teacher and master admin browser tests pass.
- PR 674 merged at 12:01 UTC as `4ea4e0fb`, with every required check green on its head `9fbf8532` and nothing running on `main`.
- Main CI run 53294420570 passed, including `Platform release checks` (12:54 UTC).
- `haiedu.am` and `www.haiedu.am` both served `4ea4e0fb` at 12:55 UTC, and the page code with the grouped answers is served on both.
- No function or database change. Supabase log reads: none.
- Not exercised: a signed-in live check as the teacher. John has been asked to look.

Production QA not run (paused by owner). Affected suites: none.

Owner usability acceptance: given for the extra details on the live page, 2 January 2027 ("Yes, it is clear"). He was not asked about other parts of the page.
