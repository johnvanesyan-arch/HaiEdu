# Sent practice: a hint and an example beside each mistake

Prepared 28 December 2026, not released. John approved the mock-up with "Build visible hint": the hint is always visible, the example opens on request. It is option 1 of the [Sprint 25 review](stage-5-ai-assistance-review-20261228.md).

## Why

After practice a teacher sent, a pupil saw each mistake and the right answer, but nothing about how to reach it. The question bank already holds published help for most of these questions; pupils could open it only in course practice.

## What changes

- **Page:** under each mistake, «Հուշում» with one short text, and «Նման օրինակ», folded. A hint over 200 characters is folded too; this was added after the mock-up, because 112 of the 945 hints are that long. The pupil's answer and the right answer are now on separate lines.
- **Shared texts:** when every mistake has the same example or the same hint, it is shown once, after the list. A sent practice covers one skill, and in Algebra, Armenian and most of English one example serves the whole skill.
- **Database:** package `supabase/releases/sent-practice-4`. A finished practice also returns `hint` and `example` with each mistake. One new private function, one changed. No records change.
- **Edge Functions:** no change. `manage-teacher-task-student-work` passes the database's answer on as it is.

Rules:

- Help comes only after the last question is answered, as the right answers do.
- The question's own published help is used; if it has none, its skill's. Drafts, and help written for one specific error, are not used.
- A question edited since it was sent gets no help, because the help may describe the new version.
- The longer second hint is left out. It can run to about 1,700 characters.
- Nothing is recorded, and no result or mastery changes.

Until the package is installed the page shows mistakes without help. The released page ignores the added texts. So the package and the page can go live in either order.

Shared core: nothing in it depends on a subject or grade.

## What pupils will find today

Read-only count on production, 28 December 2026, with the package's own rule:

| Subject | Questions a teacher can send | With hint and example |
|---|---|---|
| Physics | 571 | 571 |
| English | 186 | 142 |
| Algebra | 116 | 116 |
| Armenian | 116 | 116 |

## Known limits

- The help teaches the method. It does not say why the pupil's own answer was wrong.
- 132 of the 142 English hints are in English only.
- A shared example can fit the skill better than the exact question.
- The longest hints, up to 854 characters, are in Physics.
- Four Physics hints (`PHY7-U02-S08-I01` to `I04`) contain stray `**` marks, which pupils see. The same text is used in course practice. A content correction needs its own approval, so nothing was changed.
- The teacher's page of answers does not show the help.

## Verification

- `tests/results-and-practice-integration.py` on a local database: own help before the skill's, the skill's when there is none, nothing from drafts or error-specific help, no unfilled placeholders, nothing before the end, nothing for an edited question, and the rest of the reply unchanged. Install, failed install, undo and reinstall are exact. All its earlier checks pass.
- The package expects the exact text of the function that is on production now (compared read-only).
- `tests/browser/sent-practice.browser.test.mjs`: visible hint, folded example opened by keyboard, a long hint folded, no help, one shared example, one shared hint and example, a single mistake and a partly shared text; 1280 and 390 pixels at 100% and 200% text.
- All 2,362 unit tests and the 1,282 tests of the 78 browser files that involve pupils or teachers pass locally.
- The built page was looked at by eye with real help texts from Physics, Algebra and English.
- **Affected production QA:** none. No suite opens sent practice or matches its wording. Production QA not run (paused by owner).
- Not done: a signed-in check on production.

Owner usability acceptance: not given.
