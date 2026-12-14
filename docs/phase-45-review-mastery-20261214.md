# Phase 4.5 · Grade 7 Review and Mastery

14 December 2026 UTC · [Sprint map](sprint-roadmap.md#what-remains) · [Source 283bc1c9](https://github.com/johnvanesyan-arch/HaiEdu/commit/283bc1c91a905fd8a261706f2e40ad7484eabf25) · [Check results](evidence/phase-45/checks.json)

**Ready for a local demonstration. The formal school pilot remains on hold.** A student can start either subject from a blank record, complete Diagnostic and Practice, attempt Mastery, receive help in Review and retry on a different form. The local teacher and school reports distinguish an unsuccessful attempt from a later pass. The [twelve published courses](phase-4-inventory-20261214.md) still offer Diagnostic and Practice only.

## Try the courses

Use Node 24 from the repository root. Install the locked dependencies with `npm ci` on a fresh machine. After installation the demonstration runs locally.

```sh
npm run build:web
node scripts/preview-grade7-mastery.mjs
```

Open the printed address on the same computer. Choose **Հանրահաշիվ** or **Հայոց լեզու**. Finish the starting assessment even if some answers are wrong. Complete Practice for each required skill. Open the scoring rules before starting Mastery. To demonstrate recovery, miss both questions for the same skill, refresh the results, finish the required Review and try the next form.

The [launcher](../scripts/preview-grade7-mastery.mjs) binds to loopback, offers two courses and uses a single fictional student across tabs. Reloading preserves work while the process runs. Ctrl+C discards it. Use one learner at a time. It needs no real credentials. There is no connection to hosted Supabase, no production migration and no change to the hosted sign-in incident. Teacher and school reports were tested through their actual analytics readers in code. The launcher shows the student experience only.

## What each course measures

| Local course | Required skills | Diagnostic | Practice bank | Review | Mastery per attempt | Lowest passing total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Algebra, Chapter 1](phase-45-algebra-20261214.md) | 7 of 8 | 14 | 32 | 14 | 14 | 11/14 |
| [Armenian Language, Unit 1](phase-45-armenian-20261214.md) | 6 of 6 | 6 | 24 | 12 | 12 | 9/12 |

**Provisional rule.** Each answer is worth one point. At least 75% overall and one correct answer in every required pair are necessary. Algebra pairs a numerical response with a choice for each core lesson. Lesson 1.6 remains available for additional Practice. Armenian uses ten choices and two short written responses on each form. Its six components include three supporting skills. Their inclusion in the pass decision needs subject review. Neither course awards a school grade or certifies the entire subject.

The [Algebra](../local/grade7/algebra.mjs) and [Armenian](../local/grade7/armenian.mjs) modules contain **154 original rehearsal questions**. Of those, 20 are initial questions, 56 are for Practice and 78 belong to six fixed Mastery forms. Review uses two Practice examples per required skill. Each example has an explicit [evidence purpose](assessment-evidence-blueprint-policy.md#shared-evidence-purposes). The compiler checks the local version, keys, form counts, required skills, guides and repeated prompts. Examples and keys are readable in the repository and cannot serve as protected questions. Distinct prompts or identifiers do not establish equivalent difficulty or independent reasoning.

## How the student progresses

1. A completed baseline unlocks Practice even at zero. A perfect baseline alone does not unlock Mastery. The learner can choose a specific skill and stop early when ready.
2. The existing readiness model requires either at least three evidence records and a mastery score of 0.72 or higher, or four distinct items and four correct unaided responses in the most recent five. Four Practice items per skill make the recovery route possible. A session can revisit an item once the pool is exhausted. The eight-question cap does not mean eight distinct questions.
3. Practice and Review offer a question hint, a strategy and a worked example with different material. Diagnostic and Mastery defer scoring feedback. The per-question solutions stay in the offline authoring examples.
4. A failed first or second attempt requires a complete Review. The existing lifecycle counts completion even with all answers incorrect. Review alone cannot award a pass. An unfinished Review resumes before another attempt can start.
5. Each retry uses the next unseen whole form. After a pass or a third failure, Review is voluntary. It never unlocks another attempt. With all forms exhausted a direct start request returns the existing generic unavailable response. The learner cannot start a fourth form.

## What was verified

The [classroom](../local/grade7/classroom.mjs) uses a disposable PGlite database and the project’s existing learning handlers, SQL functions, model, v5 policies and whole-form selection. Identity and the hosted service transport are simulated. The [local configuration](../local/grade7/compile.mjs) uses synthetic school, enrollment, release, skill, policy, form and item identities. No preloaded scores, attempts or readiness flags are needed.

| Test | Algebra | Armenian Language |
| --- | --- | --- |
| [Chromium submissions](../tests/browser/phase45-mastery.browser.test.mjs) | 14 Diagnostic + 14 Practice + 14 Mastery + 14 Review + 14 retry = **70** | 6 Diagnostic + 18 Practice + 12 Mastery + 12 Review + 12 retry = **60** |
| High score with a missing skill | 12/14 failed | 10/12 failed |
| All skills covered, total below minimum | 10/14 failed | 8/12 failed |
| All skills covered at the passing boundary | 11/14 passed | 9/12 passed |
| Browser retry on a different form | 14/14 passed | 12/12 passed |

The [service tests](../tests/phase45-mastery.test.mjs) also exercised three failures, denied retries, all 168 help steps across 56 questions, recovery after errors and isolation when switching between the two subjects. Teacher reports retained the right subject and latest result. School totals counted one final outcome per course despite repeated attempts. Records with a mismatched academic year, teacher assignment or school did not contribute to the totals.

Chromium restored an interrupted number draft and an Armenian text draft. The two journeys covered keyboard entry, result history and a return to the picker. At 320 pixels with doubled text, expanding the original rules caused horizontal overflow of 136 pixels in Algebra and 68 in Armenian. The [course stylesheet](../web/course-workspace.css) lets long labels wrap. All 52 layout checks passed across desktop at normal and doubled text, a 390-pixel phone and a 320-pixel phone at doubled text. The narrowest layout still has mid-word breaks and requires substantial vertical scrolling. Observe that task with real learners.

## Reproduce the checks

With Playwright Chromium installed, use the first command for Phase 4.5 and the second for the existing four-subject regression checks. The runner compiles TypeScript and the current web assets. The third command runs all Node tests.

```sh
node scripts/check-grade7-pilot.mjs --mastery
node scripts/check-grade7-pilot.mjs
npm test
```

| Local check | Passed |
| --- | ---: |
| Phase 4.5 from a clean source archive | 17/17 Node tests and 2/2 Chromium journeys |
| Existing Grade 7 checks | 26/26 Node tests and 37/37 Chromium journeys |
| Student course, workspace, guides, Practice and course selection browser tests | 170/170 |
| Full project Node suite | 2,754/2,754 |

The counts overlap. All runs finished without skips or cancellations. TypeScript, browser SDK, teacher bundles and core parity checks passed. To repeat the related source checks in Bash, run

```sh
node --test --test-concurrency=1 tests/browser/{student-course-page,student-workspace,practice-selection-race,unit-guides,home-practice-intent,legacy-practice-selection}.browser.test.mjs
```

Browser build `c66bc5baaa5486c1ec47a57c30a7a345de277949b1aa0b326ff67d5125d709c0` contains 30 pages and 165 immutable assets. The archive check verified 1,902 files across 97 releases. The only public source change is line wrapping on the course page. The local launcher, questions and keys stay outside the web build.

## Before a school pilot

- Reconcile the private packets with the published lessons and current textbook and programme records. Review each outcome, including the Algebra 1.6 exclusion and the Armenian prerequisite decision.
- Create separate, protected assessment material. Compare the full skill banks, related skills, old versions and exposure history. Obtain language, subject and policy review, check comparable difficulty and calibrate scoring and retry criteria. No blanket approval applies.
- Complete the remaining [English and Physics evidence](phase-4-grade-7-20261214.md#what-would-change-the-decision) and observe students and staff working with each verified release. Keep teacher-assessed performance separate from automatic results.
- Use Phase 5 for local demonstration and release preparation. Hosted activation and access recovery remain deferred to Phase 6. Sprints 20–22 and phases 25.7 and 26.7 remain postponed.

The dependency check passed for 12 tracked browser workflows and the shared queue for 20 designated workflows. The archived asset change also matches the separate Physics Chapter II workflow. No production suite was dispatched.

Affected production QA: mobile browser, teacher feedback, resource assignments, English Units 1–3, Physics Chapters II–VI, Sprint 14 actions and Sprint 14D analytics.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
