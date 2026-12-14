# Sprint 18.5 school-year screens

14 December 2026 UTC · Local development on `codex/sprint18-5-year-lifecycle` following the [database rehearsal](sprint-18-5-progression-20261214.md) at `2bb9f7e`.

> Later on 14 December, the [backend and recovery rehearsal](sprint-18-5-backend-20261214.md) connected the three entry points and worker. Its results supersede the local integration tasks listed below.

John approved the three proposed interface changes after the [initial page review](sprint-18-5-progression-20261214.md#design-and-remaining-release-work). The screens and their Armenian copy are ready to review locally. No school has been switched over.

Owner usability acceptance: not given.

## What changes for each role

| Role | Before | With the local school-year service |
| --- | --- | --- |
| School administrator | The existing year form opens a year directly. It cannot preview progression or adjudicate two claims for a classroom. | Prepare dates and class continuations, review student decisions and subjects, resolve unfinished work, stage batches, then activate or withdraw. A separate conflict view shows the teachers, the impact and the decision history. |
| Teacher | Institutional creation and the existing archive do not offer the new year-specific choices. | Choose an authorized subject, grade and A–E group. The school data supplies the title. Repeating a request returns the same room. A competing claim goes to the administrator. Previous classes are read-only. |
| Student | Home lists courses. A student with no accessible courses could see an invitation to join without knowing whether the school assigned a class. | See the current placement, approved subjects, delivery status and previous years. An undecided placement, a missing classroom and an unpublished programme have distinct messages. Only the school can change the placement. |

The administrator can promote, repeat, transfer within the school, record departure or graduation, or keep a case pending. The review identifies learners by placement even if names coincide. A draft leaves current access in place. Activation changes the school year in one transaction. When a student returns to an open tab, the page checks the current year and refreshes course access after a change. Historical views are summaries. They do not confer rights to edit past work.

## Try a disposable school

With repository dependencies installed, run this command from the repository root.

```sh
node scripts/preview-school-year.mjs
```

Open the loopback address printed by the script. The selector switches between a school administrator, two teachers and two students. Start with a student to compare an available subject with one waiting for a classroom. Switch to the administrator to inspect the existing dispute, review a proposed year and stage placements. Return to the student after activation to compare the current placement with the archived year.

The five simulated identities share one in-memory school. Restarting the script restores the example. No password, live session, provider key or production connection is needed. The [simulation](../scripts/preview-school-year.mjs) serves the role panels outside the normal application shell. It selects synthetic actors by route and must stay local. The [dashboard tests](../tests/browser/year-roles.browser.test.mjs) separately load the actual student, teacher and school administrator pages.

## Local service contract

The [workspace query](../supabase/releases/sprint-18-5/06-workspace.sql) follows step 5 of the database rehearsal. It is the seventh installable file. Step 0 remains a separate read-only inventory. No file was added to the production migration chain.

- The [internal adapter](../supabase/releases/sprint-18-5/year-commands.mjs) now handles 15 actions. The new request body is `{"action":"workspace","schoolId":"<uuid>"}`. The server supplies the verified actor, role and session separately. The service-only function checks school enablement, current session, membership, role and school. School administrators require AAL2.
- The response carries a school name, the current context and the years available to this person. Teachers also receive eligible programmes and groups. Only administrators receive draft years, roster details, continuation choices and confirmed or staged plan progress. Classroom review shows the relevant teacher names and identifiers to the authorized administrator.
- The simulation supplies `yearAccess` containing `actorId` and `schoolId` in dashboard or school-year list responses. The role page loads the shared module on demand and calls `academic-year-workspace`. The adapter returns `status` with `data` or a stable error code. A hint alone cannot grant access. Existing schools without the hint continue through the existing forms and make no extra year service calls.
- Authenticated HTTP handling, server-side admission limits, production dashboard responses and a scheduled enrollment worker remain to be connected. The local tests use a simulated SDK and the real command adapter with synthetic PostgreSQL data. The demo prepares its initial subject enrollments explicitly.

## Verification

The final repository run passed all 2,386 Node tests, with no skips or cancellations. The first run found one stale test that expected 17 Armenian catalogues. The test now checks all 20 catalogues. Type checking, browser syntax, mirrored core, pinned SDK, favicon, font and public email checks also passed.

All 157 cases in the selected Chromium run passed across the built web app, student Home, teacher navigation and school view, classroom history, administrator rendering and the new panels. The nine dashboard cases passed again on compiled assets. A separate [local demo test](../tests/browser/year-preview.browser.test.mjs) switched between all five accounts. It verified the receiving teacher's class, the student's continuing enrollment, activation with one student pending and another student viewing Grades 8, 7 and 6. The browser made no external requests. These runs overlap and cover selected flows.

To repeat the new browser checks, install the repository's Chromium version and run the following from the repository root.

```sh
node --test --test-concurrency=2 tests/browser/year-*.browser.test.mjs
npm run build:web
YEAR_COMPILED=1 node --test tests/browser/year-roles.browser.test.mjs
```

The [administrator tests](../tests/browser/year-admin.browser.test.mjs) exercise draft setup, handover, loss of a receipt, mixed progression, preserving unfinished work, activation, resumption and withdrawal. The role tests exercise selectors, duplicate requests, competing claims, personal history, delayed responses, a school switch and refreshing an open tab after activation. Layout assertions cover the new panels at 390 and 1280 pixels and doubled text at 320 and 1280 pixels. Screenshot inspection identified an English fallback for month names in Chromium. The claim view now follows student history with a numeric day-first date and 24-hour time.

The [workspace tests](../tests/year-workspace.test.mjs) include two schools, expired sessions and grants, restricted results and resume counts. A separate [PostgreSQL 17.6 run](../tests/year-lifecycle-postgres.mjs) compared each role's workspace to its current-year read before and after committed activation. Replaying the batch and activation retained one activation audit event. All six [classroom concurrency cases](../tests/year-classrooms-concurrency.mjs) passed, including conflicting decisions, grant revocation and closure of a year during creation. The isolated instances used a cached image with external networking disabled.

All 35 focused localization checks passed. The inventory covers 30 authored pages, 1,233 HTML references, 124 explicit HTML exceptions and 4,917 JavaScript references in 102 governed modules. Three new Armenian catalogues have no unreviewed literal exceptions. This is a technical check. Armenian language review is still required.

The teacher bundle and browser archive checks passed for build `021fce060e58c7085d521ae687c74d64c69c1089c7ab6d70b11917724b22ef28`. All 151 prior and 155 current asset hashes matched. The archive check verified 85 releases and 1,429 immutable files.

## Production QA audit and release limits

Production QA not run (paused by owner).

Affected production QA: mobile browser, teacher feedback, resource assignments, English Units 1–3, Chapters III–VI, Sprint 14 actions and Sprint 14D analytics. The browser dependency check passed. Seven workflow path lists gained the year module, copy and stylesheet dependencies. Release branches, job conditions and manual controls are unchanged. Existing fixture schools have no new capability. The current production flows retain their locators. Before enabling a school, add designated-fixture coverage for the new paths and verify the intended release.

The screens have only been exercised against synthetic records. Full-schema integration, authorized historical mapping, migration and recovery rehearsals, cross-school transfer and access checks, archived evidence and analytics, assisted account recovery, hosted acceptance and release approval remain open. The production login incident and the database rollout of #591 remain separate. No merge, hosted migration, deployment, paid-plan change, live student access or email delivery was part of this work.
