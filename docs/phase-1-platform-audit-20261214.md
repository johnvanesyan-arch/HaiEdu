# HaiEdu platform audit

14 December 2026 · Phase 1 · Local development through Sprint 26.6

[Repair register](phase-2-repair-register-20261214.md) · [Sprint roadmap](sprint-roadmap.md#what-remains) · [Status register](project-status.md)

**Recommendation. Start Phase 2 with assignments.** The local audit reproduced **17 workflow issues**. Four deserve attention first. The system can make an entire work list unavailable, leave a teacher unable to verify a recipient or give a learner no clear way to complete a prerequisite. The [repair register](phase-2-repair-register-20261214.md) gives each issue a reproduction, source reference and acceptance check. It also tracks four separate release requirements.

| First repairs | What happened in a fictional school | What should remain possible |
| --- | --- | --- |
| W1 · Teacher board | At 10,000 completed sessions the class board worked. At 10,001 the optional report blocked the whole board. The same failure occurred above 50,000 answers. | Manage assignments and results even when recommendations are unavailable. |
| W2 · Student inbox | At 500 assignments the list worked. The 501st hid the entire list. The newest assignment still opened directly. | Page through all eligible work without removing the server's request limit. |
| W3 · Recipient identity | Two pupils with identical names were indistinguishable in selection and approval. The chosen ID was saved correctly. | Verify the intended pupil before sending work and when viewing a result. |
| W4 · Required diagnostic | A generic assignment said to complete “this unit's” diagnostic. It gave no subject, unit or route to the check. | Identify and reach the exact prerequisite, then return to the same work. |

**Presentation and release decision.** Continue local development. Formal school piloting and live readiness remain open. No one should infer recovery from a healthy service indicator, an available login form or a passing simulated role redirect. No plan change, hosting change, remote database operation or deployment was part of this audit.

## Scope and evidence

The audited application is [a96fa02](https://github.com/johnvanesyan-arch/HaiEdu/commit/a96fa0208e10483a01c265ebb7d50e222d22beb4), 15 commits beyond the stored main baseline `da63918`. The built browser manifest is `7997647df104abfecf6c7b9bf0afca6f4324683f4bf4236d2649a31650396b25`. Phase 1 changes audit tools, a local browser test, a shared test fixture and documentation. Application code, grading policy, curricula, SQL and hosted settings are unchanged.

Fresh checks used Node 24, local Chromium, in-memory PostgreSQL fixtures, PostgreSQL 17.6, PostgREST 14.1 and Deno 2.5.6. Browser sessions and provider responses were synthetic. The small database fixtures use reduced schemas. The separate restore rehearsal used the combined schema. Historical records explain pilot and release boundaries. They are identified separately below.

### What each role can do and where it breaks down

| Role or area | Evidence exercised locally | Remaining work |
| --- | --- | --- |
| Student | Home, course selection, diagnostic, practice, typed responses, feedback, retry, assignment inbox, progress, year changes and history. A 503-learner rollover test resumed after a lost receipt. | W2, W4–W6 and N1–N3. Recheck the real subject bundle, accessibility and recovery with the delivery provider. |
| Teacher | Create and hand over classes, prepare and assign work, score submissions, review follow-ups, inspect growth and request simulated assistance. | W1, W3, W7 and W8. Validate instructional recommendations with representative observations. |
| School administrator | Readiness, enrollment, year progression, transfers, staff departures, historical reports, support and school-assisted recovery. | A1, A2, A5 and N4. Fresh onboarding still needs operator review of dates and mappings. Test delivery and operations separately. |
| Content administrator | Role landing, content navigation, presentation of errors, review controls, curriculum changes, keyboard interaction and text enlargement. | Real content qualification, current four-subject journeys and specialist review. Local browser checks cannot grant content approval. |
| Platform administrator | School support, escalation, school linking, grant changes, report publication and curriculum rollout. | A3, A4 and N4. Review the qualifying population before any one-time publication. |
| Delegated regional and national administration | Existing school administrator accounts received bounded oversight in fictional organizations. The local trials exercised scope changes, aggregation, withdrawal and incident handling. | Hosted capacity, operations and recovery remain deferred under 26.7. These scopes do not add base roles. |

The four additional [release requirements](phase-2-repair-register-20261214.md#5-qualify-a-reproducible-release) cover the upgrade path in automation, SDK resolution, coordinated switch changes and worker scheduling. The source review traced [73 Edge functions](evidence/phase-1-edge-consumers-20261214.csv). Standard staging includes 46 and omits both new services. Manual local rehearsals below covered the omitted service contracts. A future release needs automated coverage and separate runtime verification.

## Grade 7 evidence

The dated records document **23 provisional units or chapters**. Fourteen cover learning activities only. The minimum school pilot requires [one qualified vertical slice in each of four subjects](sprint-roadmap.md#grade-7-four-subject-mvp-gate), with reviewed content, the complete assessment cycle, teacher and school workflows, technical checks and explicit usability acceptance.

| Subject | Historical evidence | Qualification still needed |
| --- | --- | --- |
| Physics | [Chapters I–VI](chapter-vi-pilot-release.md) have provisional knowledge pilots. The earlier six-chapter record reports 231 checks passed. | Verify the current course-level journey and separate practical outcomes. External Physics review remains open. |
| English | [Unit 1](english-7-unit-01-learner-acceptance.md) and [Unit 2](english-7-unit-02-learner-acceptance.md) have bounded learner evidence. [Unit 3](english-7-unit-03-pilot-activation.md) has activation and read evidence. [Units 4–5](english-7-units-04-05-nonaudio-publication-20261127.md) have limited learning pilots. | Exercise listening recovery, writing and feedback in the integrated build. Finish the Unit 3 journey. Units 4–5 lack full Review and Mastery. Unit 6 is planned and is outside the four-unit minimum. |
| Mathematics | [Algebra chapters 1–6](algebra-7-chapter-06-publication-20261203.md) cover initial checks and practice, including exact numbers. | Qualify Review and Mastery for the selected unit. Keep Geometry and broader Mathematics coverage separate. |
| Armenian Language | [Units 1–6](armenian-7-unit-06-publication-20261205.md) cover initial checks and practice with bounded typed answers. | Qualify Review and Mastery for the selected unit and exercise the real typed responses. |

**Provenance check.** The English 4–5 file hash and all 12 Algebra and Armenian release digest references agreed with the recorded evidence. Ten complete public manifests also reproduced their hashes. Algebra 2 and Armenian 6 allowed reference comparisons only. No private content packet was reconstructed or republished.

**Earlier integration evidence.** The [6 December rehearsal](sprint-16-4-isolated-integration-20261206.md) ran 39 groups using small two-item fixtures across two schools. A fresh comparison against its [source ledger](evidence/sprint-16-4-source-ledger-20261206.json) found 153 changed, 148 unchanged and zero missing files across 301 distinct paths. The 738 references include repeated paths and three Algebra hash anchors. Content hashes were compared with SHA-256 and English records with Git blob IDs. A changed file means the previous result needs review. The old rehearsal and the present fixtures cannot certify the entire approved curriculum.

## Sprint coverage and decisions

| Sprints | What the audit establishes | Remaining decision or check |
| --- | --- | --- |
| 0–8 | The foundation, early learning loop, teacher dashboard and content lifecycle remain represented in the project and regression suite. | Retest the integrated loop on the chosen Grade 7 units. |
| 9, 10, 10.5 | Account, privacy, navigation, Armenian, responsive layout and keyboard checks run locally. See [student coverage](student-dashboard-function-coverage.md). | Clear the navigation issues. Review wording and visual usability with people using the product. |
| 11, 11.5, 12, 12.5, 13 | Technical handoff, the historical [one-adult pilot](sprint-11-5-pilot-closure-report.md), unchanged calibration parameters and [Review and retry](sprint-12-5-closure-report.md) are documented. | Eight eligible sessions do not establish general learning effectiveness. Specialist decisions remain separate. |
| 14–16.5 | The school architecture, pilot chapters, multi-subject and dashboard work have technical evidence. | Complete 16.4 and 16.5C with the actual four subjects and desktop and mobile acceptance. |
| 17 | The formal school pilot still depends on the four-subject gate and usability review. | Keep school recruitment closed pending qualification. |
| 18 | The [Armenian interface](sprint-18-localization-20261214.md) and student loading have local checks. [PR 591](https://github.com/johnvanesyan-arch/HaiEdu/pull/591) is part of the main source history. | Verify the [separate database rollout](sprint-18-auth-locks-20261213.md) and [hosted sign-in incident](auth-timeouts-20261213.md) later. A source merge alone does not apply the SQL. This audit establishes no new cause for that incident. |
| 18.5 and 19 | [Continuity](sprint-18-5-continuity-closeout-20261214.md) and [school onboarding](sprint-19-institutional-beta-20261214.md) are locally implemented. | Verify scheduling, provider delivery, operator handoff, privacy, support ownership and real adoption before rollout. |
| 20–22 | [Content expansion](sprint-20-physics-scope-20261214.md) stays postponed. | Preserve the Grade 8 kinematics starting point. Existing Grade 7 qualification remains in scope. |
| 23, 24 and 24.5 | The [learner profile](sprint-23-learner-profile-20261214.md), [reports](sprint-24-analytics-20261214.md) and [assessment workflows](sprint-24-5-teacher-interventions-20261214.md) operate locally. | Prioritize W1–W8 and later verify real curriculum mappings and representative cohorts. |
| 25.1–25.6 | [Controlled assistance](sprint-25-controlled-ai-20261214.md) was tested with simulated responses, budgets and teacher review. | Leave 25.7 deferred. No real model quality or cost claim. |
| 26.1–26.6 | [National operations](sprint-26-national-readiness-20261214.md) and database recovery ran locally. The earlier [scale exercise](sprint-26-scale-20261214.md) used 25,000 synthetic learners across 250 schools. | Leave 26.7 deferred. Sequential SQL timings from the earlier exercise cannot predict hosted concurrent performance. |

## Verification record

These checks overlap. The totals measure different kinds of evidence and should not be added together.

| Check | Observed result |
| --- | --- |
| Main suite | 2,695 passed, zero skipped across the 367 matching files. After sharing the synthetic answer fixture with the new diagnostic, all nine analytics scope tests passed with the optional large cases enabled. |
| Browser sweep | 1,296 of 1,297 passed across 99 files in the initial run, with zero skipped. The sole failure was a timing race in the local test. All nine tests in the affected file passed after correction. The full browser suite was not repeated. |
| Compiled workflows | 34 passed, zero skipped with the archived build on the onboarding and year-role suites. Covers school setup, national operations, transitions, student history, teacher assignments, review and simulated assistance. |
| [Built pages](evidence/phase-1-routes-20261214.json) | Verified 30 HTML hashes and opened all 30 clean routes locally at 390 px with signed-out fixtures. No uncaught page errors, missing local resources, duplicate static IDs, orphaned explicit labels or missing page destinations among 136 internal anchors. Synthetic active profiles reached the expected first destination for five roles. |
| [Classroom limits](evidence/phase-1-assignment-volume-20261214.json) | The diagnostic shows 200 followed by 413 at each of the three limits. The exercise uses generated history and real fixture actions. It measures functional availability, without estimating school demand. |
| SQL installation and recovery | The [combined rehearsal](../tests/national-full.mjs) preserved the previous 208 tables when Sprint 26 added ten. Repeat installation and [restore](sprint-26-recovery-20261214.md) preserved all 218 table counts and digests. The runner checked service queries, grants, decisions, transfers, publications, escalation and concurrent operations. |
| Service integration | Eight standalone local runners passed. Student loading took three context requests and two class-label requests. Seven further tests made 1,040 loopback HTTP calls with simulated Auth, detailed below. Both native Deno service checks passed with the installed SDK. |
| Build and static checks | TypeScript and 192 browser files passed. Core parity, SDK, teacher bundles, favicon, Armenian font, browser QA triggers and archived assets passed. Verified 163 current assets and 1,850 immutable files across 93 releases. |
| Language and layout | The bounded check covered 1,233 references across 30 pages and 5,427 JavaScript references in 109 governed modules, with 124 declared HTML exceptions. Local checks included enlarged text, keyboard flows and narrow layouts. Visual samples included the account notice, typed assessment result and assignment activity at phone width. |

**Browser timing.** The original assignment-activity test expected a sixth request and saw five in the parallel sweep. It passed three focused retries. The test advanced virtual time as soon as the request began, but the refresh timer starts after the response is processed. Adding 240 ms of delay to the second or fifth response reproduced the missed refresh. The [local test](../tests/browser/assignment-activity.browser.test.mjs#L63) now waits for the completed update and still asserts the exact number of requests. The corrected test passed with independent delays on responses two through five. All nine tests in that file passed together. No polling interval or application behavior changed.

**Static candidates reviewed.** Six anchor occurrences lacked a literal target in the initial HTML. The course uses [the dynamically rendered subjects section](../web/multi-subject-home.js#L59). The other five references use [preview hash routing](../web/teacher-workspace-preview.mjs#L85). Static absence alone is insufficient to count a broken link. Automatic scrolling to the late-rendered section remains a usability check. The account-route probe stops at the first destination. It does not exercise password entry, identity verification or a hosted session.

**Layout interpretation.** At 390 px and doubled text the isolated assignment activity heading split across several lines. Check readability in the full dashboard during usability testing. The English reporting-group labels and editor label visible in two test images came from the [assessment fixture](../tests/fixtures/assessment-v2-db.mjs#L21) and [test harness](../tests/browser/assignment-activity.browser.test.mjs#L36). These were excluded from the translation findings.

### Local service checks

| Isolated runner | HTTP requests | Coverage |
| --- | ---: | --- |
| [Year](../tests/year-postgrest.mjs) | 254 | Discovery, mapping, activation, recovery, continuity and handover |
| [Beta](../tests/beta-postgrest.mjs) | 81 | Setup, hold, enrollment and school support |
| [Profile](../tests/profile-postgrest.mjs) | 83 | Learner history, evidence and permitted links |
| [Analytics](../tests/analytics24-postgrest.mjs) | 105 | Teacher and school reporting |
| [Intervention](../tests/intervention-postgrest.mjs) | 148 | Recommendation, approval, assignment, submission and grades |
| [AI simulator](../tests/ai-postgrest.mjs) | 142 | Reviewed guidance, teacher drafts and usage limits |
| [National](../tests/national-postgrest.mjs) | 227 | All 15 commands, delegated scope, frozen reports, staged changes and recovery |

### Reproduce locally

Use the repository's locked dependencies, Chromium and cached local PostgreSQL 17.6 and PostgREST 14.1 images. The two diagnostics print observations for comparison before and after a repair. Both diagnostics reproduced the saved JSON byte for byte on their second run. Compare the observed values when assessing a fix.

```sh
npm run build:core
node --test --test-concurrency=2 tests/*.test.mjs
npm run build:web
node --test --test-concurrency=2 tests/browser/*.test.mjs
YEAR_COMPILED=1 node --test --test-concurrency=1 tests/browser/beta-onboarding.browser.test.mjs tests/browser/year-roles.browser.test.mjs
node tests/platform-routes.mjs
node tests/platform-assignment-volume.mjs
ANALYTICS24_VOLUME=1 node --test tests/analytics24-scope.test.mjs
node tests/national-full.mjs
for feature in student-loading year beta profile analytics24 intervention ai national
do
  node "tests/$feature-postgrest.mjs" || exit 1
done
```

The [year](sprint-18-5-backend-20261214.md) and [beta](sprint-19-institutional-beta-20261214.md) reports include native Deno commands for their loopback fixtures. For the dependency inventory, intersect each function's recursive `collectDependencies` result from the [trigger checker](../scripts/check-browser-qa-triggers.mjs) with changed function paths between `da63918` and `a96fa02`. Compare each direct SDK import and the staging list separately.

### Limits and next step

No hosted sign-in, managed provider delivery, actual school trial, real AI assessment, live deployment check, full curriculum replay or national load test ran in this phase. The earlier four-subject rehearsal and scale test are historical. The 45-item [student coverage map](student-dashboard-function-coverage.md) and [acceptance trace](student-dashboard-acceptance.md) now distinguish local year, assignment and support work from previous live evidence.

Start with W1–W4. Retest the complete build after repairs, then finish cross-role integration, usability, Armenian wording and presentation preparation. Defer hosted capacity and sign-in restoration to the agreed later phase. A paid plan by itself cannot establish that the sign-in issue is resolved.

Affected production QA: none. The change is confined to local diagnostics, test fixtures and documentation.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
