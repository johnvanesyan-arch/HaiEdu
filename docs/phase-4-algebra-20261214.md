# Phase 4 · Algebra 7, Chapter 1

14 December 2026 · [Four-subject requirements](sprint-roadmap.md#grade-7-four-subject-mvp-gate) · [All six chapters](phase-4-inventory-20261214.md)

**The learning pilot supports Diagnostic and Practice. Chapter Review and Mastery Check remain unqualified.** The [approved manifest](content/algebra-7-chapter-01-launch-manifest-20261129.json) has no Review or Mastery questions. The Mastery catalogue entry has no assessment policy, form, item or binding. The [release receipt](evidence/algebra-7-chapter-01-final-release-20261130.json) confirms only the two learning policies. Neither completion of Practice nor a perfect starting score awards chapter mastery.

## Evidence from this run

The [six local checks](../tests/phase4-algebra.test.mjs) passed. The [fixture](../tests/fixtures/phase4-algebra.mjs) loads the published programme, curriculum release, unit and skill identifiers and both version 5 policies without editing them. It creates a disposable class with fictional item IDs, prompts, answer keys, model parameters and accounts. Application handlers, SQL scoring, the student dashboard and the teacher and school reporting functions run locally. Identity responses use the existing test double.

| Check | Observed result |
| --- | --- |
| Source and release | The [source map](content/algebra-7-chapter-01-source-map-20261128.json) matches the recorded digest. Its programme appendix fingerprint matches the [reference check](evidence/algebra-7-standards-reference-recheck-20261129.json). Registration, configuration, [acceptance](evidence/algebra-7-chapter-01-owner-acceptance-20261129.json), publication QA and readback records agree. No fresh legal-source retrieval was performed. |
| Lesson coverage | Eight lessons on printed pages 10–37 link to six of eight listed programme outcomes across parts of Themes 1 and 3. Full monomial arithmetic and finance remain outside this chapter's evidence. Lesson 1.6 covers additional transformations. The [recorded discrepancy in framework references](algebra-7-standards-reference-recheck-20261129.md) still warrants specialist attention. |
| Bank metadata | All 80 item and version IDs were distinct. The 52 Practice entries include 34 exact numbers. The two starting forms have 14 questions each, two per core lesson and none from 1.6. There are 48 exact-number entries across both modes. Each of the eight guides has a distinct definition digest. |
| Completion rules | Each starting form ran in a separate database with only that form enabled. All 14 incorrect on one and all 14 correct on the other both unlocked Practice. The dashboard preserved the original scores and a second baseline was unavailable. A different course stayed locked. |
| Practice and reporting | In each database, one targeted Practice session for each of the eight lessons completed. Exact fractions with equivalent signs counted correctly. Teacher records preserved the release, unit and separate 1.6 evidence. School totals matched submitted answers, with zero mastery attempts and no pass rate. The other school returned no evidence for this class. |
| Unavailable assessments | A Mastery request returned 409 with an unconfigured policy. A chapter Review request returned 403 because there is no such context. Neither created an attempt or review session. |

## Learner interface

The [Chromium test](../tests/browser/phase4-algebra.browser.test.mjs) keeps both starting forms available, completes a 14-question baseline across a reload at question eight and opens lesson 1.6 with the keyboard. It verifies that no links launch the two unavailable assessments. We inspected the starting question, course and additional lesson result at 1280 px with normal and doubled text, 390 px at normal text and 320 px with doubled text.

The original course page passed a page-width check even when a readiness label wrapped across 17 lines. At 320 px with doubled text the badge overlapped the Practice link. At 1280 px with doubled text the cell overflowed. The shared stylesheet now arranges the cells according to the available reading width. All eight rows passed the source-page checks for internal overflow, excessive wrapping and overlap. The inspected status label fit three lines on the narrow screen and one on the desktop. At 320 px and 200% text the course page still requires considerable scrolling and long Armenian words wrap. Check the workload of finding the desired practice link during hands-on testing.

The unconfigured cards also displayed instructions to complete the diagnostic. Even after a completed baseline the Mastery card told learners to practice more or finish a mandatory review. Neither action could enable this assessment. The course now shows only the unavailable status on those cards. The source and compiled browser tests passed before and after baseline completion and verified that the actual diagnostic prerequisite remains on Practice. No content or policy was activated.

## What remains for qualification

- Check the original protected questions, guides and worked tasks against the current runtime. The [historical QA receipt](evidence/algebra-7-chapter-01-publication-qa-20261129.json) records the earlier version checks. Original restricted files are absent from this workspace. The eight optional teacher-task definitions do not establish actual assignments.
- Define the assessed scope, readiness conditions, scoring, retry and remediation rules. Review lesson 1.6 separately. Establish sufficient independent question coverage for the chosen rules through source and whole-bank comparisons, specialist and exposure review, and a new bounded acceptance. The current learning-only approval supplies no passing mark or approved attempt budget.
- Exercise the resulting Review and Mastery flows with the original material, including remediation after a failed attempt, repeat attempts, teacher assignments, school reporting and observed usability. Algebra here covers only part of Mathematics.

## Local reproduction

```sh
node --test tests/phase4-algebra.test.mjs
node --test tests/browser/phase4-algebra.browser.test.mjs
YEAR_COMPILED=1 node --test tests/browser/phase4-algebra.browser.test.mjs
```

Run `npm run build:web` before checking compiled pages. For [optional private validation](../tests/fixtures/phase4-algebra-private.mjs), set `HAIEDU_ALGEBRA7_PACKET_DIR` to a restricted directory outside the repository containing `chapter1-practice.json`, `guides-and-worked-tasks.json` and `assessment/0700/starting-check-author-packet.json`. Rerun the first command. The extra test checks all three original file digests before parsing, then validates the item mapping, exact keys with JavaScript and SQL, choices, guide metadata and optional task contracts. This private test was **not run**. The standard suite verified rejection of mismatched and repository-local inputs.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
