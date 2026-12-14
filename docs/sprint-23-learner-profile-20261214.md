# Sprint 23 learner profile

14 December 2026 UTC · Development branch `codex/sprint23-learner-profile` · Based on `9052fb1`

The local student dashboard now connects a learner’s completed work across school years, grades, subjects, permitted transfers and curriculum versions. It keeps a failed check, the review and the next successful check as separate facts. A later class or curriculum cannot inherit an earlier pass.

Sprints 20–22 remain postponed. The example uses fictional mathematics and science records. It adds no subjects, published lessons or real prerequisite decisions. Hosted access and the earlier login incident remain outside this rehearsal.

## Try the student view

Run `node scripts/preview-learner-profile.mjs` from the repository root after installing the project dependencies. Open the loopback address it prints. The preview creates a temporary school database and opens the year list for one fictional student. Stopping the process discards the school.

1. Choose **Իմ ուսման պատմությունը** to see five completed activities from two grades. The latest comes first. Expand **Հմտություններ և տարբերակներ** to see skills backed by answers and the curriculum and assessment model versions.
2. Choose **Հմտությունների կապերը** to see two direct relationships. One connects grades and one connects subjects. A relationship describes the curriculum. It does not award mastery or recommend an intervention.
3. Return to the timeline or the year list. The year list still opens the original, single-year totals.

## Design review and scope

The existing student Home, previous years and year results were checked before editing. They supported selection of one year and showed totals for that year. The two additions above use the existing read-only results panel, live status, focus handling and responsive dashboard controls. The scope follows the owner’s standing approval for local development. No teacher, school administrator or platform administrator gains a combined student view.

The history uses Armenian labels, dates in day.month.year order in Armenia, optional details and explicit wording for the result of each individual check. A missing result has no pass or fail label. The browser retains the timeline page when returning from skill links, clears results after access denial and ignores late replies after navigation. The profile is loaded on demand. Normal startup makes no additional profile request.

Owner usability acceptance: not given.

## Server and evidence rules

The [academic year endpoint](../supabase/functions/academic-year-workspace/index.ts) requires school year mode `v1`, an active account and a verified live session. The existing actor budget applies. Only the explicit server mode `HAIEDU_LEARNER_PROFILE_MODE=rehearsal-v1` advertises the views on the student's year index. Off is the default. The browser cannot set the mode. No new public endpoint was created.

The request contains exactly `action`, `schoolId` set to null and integer `offset` between 0 and 100000. Each reply contains the student role, a read-only marker, that offset, a continuation flag and at most 20 entries. The browser moves by 20 each time. These are fresh reads. A new completion or an access change between pages can move an item. This view provides no frozen export.

| Action | Data returned | Interpretation |
| --- | --- | --- |
| `learnerProfile` | `events` with school, year, scope, grade, subject, programme, release, unit, assessment blueprint, model, mode, completion time, skills and nullable pass outcome | Results stay attached to their original assignment and curriculum. Each completed diagnostic, practice, review or mastery check is a distinct event. |
| `learnerLinks` | `links` with two release-specific skills, grade, subject, release number and decision version | Both endpoints require this learner’s own eligible evidence, across all pages. Withdrawal removes the relationship without changing any history. |

The [projection](../supabase/releases/sprint-23/00-profile.sql) requires exact academic, release and model provenance, matching enrollment, assignment, class and membership, and an eligible year at an enabled school. A former membership requires the corresponding recorded departure. The original school can withdraw access to its own records. A later assignment cannot fill in unknown historical context. Diagnostic and practice sessions do not imply mastery. A pass or failure requires the corresponding completed mastery attempt for that learner, unit, release, policy and attempt number. Skills require a matching answered item and reciprocal attempt on the original blueprint. The study unit and skill labels come from release snapshots. School, year and subject labels are directory values.

The [response validator](../supabase/functions/academic-year-workspace/profile-commands.mjs) rejects extra properties, inconsistent result types, a wrong page and unknown record shapes. Learner identities, session IDs, raw answers, scores and teacher comments are excluded. The dashboard displays versions and keeps internal UUIDs out of the student text. Failure reporting uses the fixed dashboard operation and excludes the payload. Responses use `Cache-Control: no-store`.

## Rehearsal and recovery

Use the existing [year lifecycle](sprint-18-5-continuity-closeout-20261214.md) and [beta](sprint-19-institutional-beta-20261214.md) setup. In the disposable database, apply [00-profile](../supabase/releases/sprint-23/00-profile.sql) then [01-links](../supabase/releases/sprint-23/01-links.sql). The first step adds functions. The second adds a private, initially empty decision history with restricted imports. Both expose read functions to the service role only. No application role writes prerequisite decisions. See the [review and withdrawal guide](sprint-23-prerequisites-20261214.md).

The [PostgreSQL rehearsal](sprint-23-database-20261214.md) checks installation over existing data and restores a full dump into a distinct disposable cluster. To stop the feature, unset the profile switch, verify both reads are unavailable and verify ordinary year results still work. The switch leaves data and imported decisions in place. Restore the isolated pre-change copy for a destructive rehearsal rollback. Preserve any later decisions separately before restoring older data. No production rollback or migration is authorized here.

## Verification

In a temporary database, the reduced fixture briefly disables the two school-year write triggers to seed the historical example. It restores them before loading current work. The independent full-schema test keeps real application triggers enabled. Authentication is simulated. No test used real students.

- `PROFILE_LINKS_POSTGRES=1 node --test --test-concurrency=1 tests/profile-{events,links,edge}.test.mjs` exercises evidence, rollover, staff handover, denial, transfer, history-only access, version changes, ties across pages, decision withdrawal and concurrent graph imports.
- `node tests/profile-full.mjs` exercises the full PostgreSQL baseline, synthetic release and session records, transfer, upgrade and recovery. `node tests/profile-postgrest.mjs` uses PostgreSQL 17.6 and PostgREST 14.1 with a reduced school fixture and fixed test roles.
- `deno check --no-config --node-modules-dir=manual --no-lock supabase/functions/academic-year-workspace/index.ts` checks the endpoint. The [native Deno test](../tests/year-edge-deno.mjs) uses the installed SDK against loopback Auth and REST doubles. Its [run command](sprint-18-5-backend-20261214.md) restricts network and environment access.
- `YEAR_COMPILED=1 node --test tests/browser/{year-roles,profile-preview,client-failure-reporting}.browser.test.mjs` checks the compiled dashboard, separate source preview and failure reporting. Layouts include 390 and 1280 pixels at normal text and 320 and 1280 at doubled text. Checks include keyboard use, empty records, a delayed response, a retry, access denial and a former student with 22 records.
- `npm test`, teacher and web builds, archive integrity, Armenian copy checks, TypeScript checks and the browser QA trigger audit cover shared dependencies.

During development the full Node run passed 2,533 tests and the broader Chromium run passed 165 tests. The final focused browser run passed all six cases, including two new failure-reporting checks. These runs overlap.

The final database candidate passed 22 focused checks including concurrent imports, 83 HTTP requests and the separate full upgrade and restore rehearsal. After restore all 198 table counts and row digests matched. The [timing notes](sprint-23-database-20261214.md#local-query-timings) explain why only this query limits join reordering, and why local timings cannot predict hosted performance.

The verified browser build is `15e81b0526a0bbf9c1935533c607203237f2773cb359ab9114fb06cb85efb620` with 30 pages and 158 assets. All 89 retained releases passed the archive check. The Armenian copy audit covered 105 governed modules with no new exceptions.

## Release boundary

The shared client reporting catalogue and dashboard dependencies affect the production QA paths below. Seven workflow path filters now include both profile modules. Existing production QA does not open the gated views or depend on their controls. No production locator or expected result changes with the switch off.

Affected production QA: mobile browser, teacher feedback, resource assignments, English Units 1–3, Chapters III–VI, Sprint 14 actions and Sprint 14D analytics.

Production QA not run (paused by owner).

This development checkpoint leaves main and hosted systems unchanged. Before any live pilot, verify provider recovery and sign-in, school eligibility and access withdrawal, curriculum review, privacy and data retention, representative load, backup recovery and usability with intended users. Sprint 24 can use fictional histories to develop analytics. The sample does not establish growth, retention, confidence or intervention effectiveness for a real student.
