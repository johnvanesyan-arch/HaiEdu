# Student guide and writing spacing — 28 November 2026

**Note added 25 December 2026.** This phone spacing change was never released. Later student page updates already give at least 262 px of reading width at 390 px and 198 px at 320 px, both at 200% text, so it is not needed. The Unit 6 content itself has been live since 28 November. See the [review of older pull requests](older-pull-requests-review-20261225.md).

Owner-authorized implementation following the rendered phone/desktop and 200% text audit. This is a shared, subject-neutral student presentation change. It reduces horizontal gutters in the course guide/writing panel and nested guide/rubric, and uses a smaller text-relative list indent below 761px. Text size, supplied content, vertical spacing and controls are retained.

Owner usability acceptance: not given

| Isolated Chromium case | Guide reading width | Rubric reading width |
| --- | ---: | ---: |
| 390px / 200%, before | 126.81px | 133.20px |
| 390px / 200%, after | 274px | 274px |
| 320px / 200%, after | 204px | 204px |
| 390px / 100%, after | 294px | 294px |
| 1280px / 100%, before and after | 850.41px | 836px |

The regression uses the real course HTML, shell, renderers, local font and CSS with synthetic read responses in English, Physics and Mathematics course contexts. It failed on the original source at both enlarged-text phone widths, then passed all four cases after the fix. It checks available text width, unchanged font size and exact supplied text, horizontal overflow/clipping, keyboard disclosure, and visible, unobstructed keyboard focus on the rubric and writing controls. CI already includes this file through `tests/browser/*.test.mjs`.

A separate bounded rendering check used the current private Unit 6 packet at 390px / 200%: all ten expanded guides and all sixteen writing descriptors retained exact content, with no horizontal overflow, text clipping or intersecting text lines. Six focused controls passed settled viewport/center-hit checks. The private phone screenshot was visually inspected. These are local mocked-backend checks; they do not establish signed-in backend behavior, browser zoom, Safari/Firefox or human usability acceptance.

Consumer audit: `student-surfaces.css` is imported by `student-forest.css`, linked by `account-access`, `assessment`, `course`, `diagnostic`, `index`, `join`, `mastery`, `materials`, `physics-7`, `practice`, `privacy`, `progress`, `resource-library` and `teacher-workflows` HTML. `student-shell.js` also ensures that stylesheet on its student entry pages. The guide renderer is mounted only by `course-page.js`. The writing renderer also feeds `teacher.js`, `teacher-review.mjs` and `teacher-today.mjs` through the teacher dependency bundle. The changed padding requires the student role attribute and `#courseContent`; list spacing also requires the student role. Teacher pages, teacher workflows, and content-reviewer pages do not match. `course-workspace.css` and `written-work.css` remain unchanged; no teacher/reviewer exception is introduced.

Verification: `WRITING_QA_CHROMIUM=/usr/bin/chromium node --test tests/browser/student-content-spacing.browser.test.mjs` (4/4); private `spacing-check.mjs` (2/2 packet surfaces); `node scripts/check-browser-qa-triggers.mjs` (pass). No content, model, schema or backend change; existing backend/content/W01 evidence is reused. The enclosing preparation rebuilt browser assets as `3df0daca7052320836da995a2cd203de8580ec7249b8075520b178e7c8ea089f`; `check:web-assets` and `check:teacher-bundle` pass. Full `npm test`, CI and production verification remain gates for a future authorized browser-code PR/release; they were not repeated for this local preparation.

Affected production QA: mobile-browser-qa, teacher-feedback-acceptance, resource-assignments-acceptance, english-unit1/2/3-pilot-read-acceptance, chapter-iii/iv/v/vi-pilot-read-acceptance, sprint-14-actions-qa and sprint-14d-analytics-qa (the complete static dependency map). Existing selectors, wording, state and workflow entrypoints remain valid. Recommend a targeted manual guide/writing read after an authorized release. Production QA not run (paused by owner). No release, push, PR or merge performed in this slice.

Private evidence is under `/workspace/english-7-unit-06-private-20261128/`: `spacing-before-test.log`, `spacing-after-test.log`, `spacing-summary.json`, `spacing-after-results.json`, `spacing-check.mjs`, and `screenshots/spacing-after-guides-390-200.png`. No private packet or screenshot is committed.
