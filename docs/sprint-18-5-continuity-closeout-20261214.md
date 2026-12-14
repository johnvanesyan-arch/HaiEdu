# Sprint 18.5 student continuity and school departures

14 December 2026 UTC · Local checkpoint on `codex/sprint18-5-year-lifecycle` after [backend integration](sprint-18-5-backend-20261214.md) at `f106bf7`

The four requested workstreams now run against isolated school data. The recovery worker uses a simulated identity provider. Keep hosted activation, release acceptance and external school onboarding open. [Project status](project-status.md) tracks those decisions separately.

## What a school can do

| Workflow | Before | Local result |
| --- | --- | --- |
| [Inter-school transfer](sprint-18-5-transitions-20261214.md) | The school could prepare changes within its own year. | The origin reviews a departure and sends a time-limited offer. A different administrator at the receiving school verifies the reference and selects a group. Acceptance moves the same student in one transaction. The receiving school must approve each subject. |
| [Student and teacher departures](sprint-18-5-claim-closure-20261214.md) | The earlier teacher roster had a separate offboarding action. Pending claims could outlive the eligible teacher. | The roster opens the selected membership for review in managed schools. Unfinished student sessions and active teaching duties require resolution first. A handover preserves the class and eligible roster. Ending membership preserves the account, authorship and evidence. Stale claims close with an audit record. |
| [Historical analytics](sprint-18-5-analytics-20261214.md) | A school report could fall back to a previous year and the year views lacked evidence totals. | Each role chooses a school year. The report counts sessions, completions and documented mastery passes by class, assignment, programme, release and unit. A former student can open only their own history. The existing school report requires explicit selection of a past year. |
| [School-assisted recovery](sprint-18-5-assisted-20261214.md) | Identity recovery was a fixture-only exercise. | An authorized administrator attests to an independent identity check, opens a case, follows its status or requests cancellation. Only the student can complete the private handoff. The [worker and provider contract](sprint-18-5-provider-recovery-20261214.md) handles retry, expiry, revocation and notice to the former contact. The ordinary email reset flow is unchanged. |

The seven-day transfer window and ten-minute recovery window are rehearsal defaults. The offer leaves the original access intact until acceptance. Either school may cancel before acceptance. Schools match the reference and identity outside HaiEdu. The destination sees no student identity or academic records from the source before approval. Acceptance never copies institutional history. A return transfer needs fresh independent decisions and a new membership. Standalone readmission after a final withdrawal is outside this flow.

The shared core uses the school's actual programme, grade, assignment and curriculum release. Prior work confers no new mastery or enrollment. Suspended students remain suspended. No default subject, new curriculum release or grading change was introduced.

## Design and browser evidence

The initial review used the administrator, teacher and student dashboards with synthetic accounts on desktop and phone at normal and doubled text. John approved the three local design changes covering departure and transfer review, case management, and year-specific results. The Armenian controls live in the existing [year workspace](../web/year-workspace.mjs). The [new module](../web/year-continuity.mjs) and [Armenian catalogue](../web/year-continuity-copy.hy.mjs) load when the user opens a tool.

[Chromium checks](../tests/browser/year-roles.browser.test.mjs) covered 1280 and 390 pixel widths at 16 pixel root text, plus 1280 and 320 pixels at 32 pixel text. The first inspection found a narrow-screen overflow at doubled text. Bounded fields and wrapping corrected it. The tests also wait for the roster to reload and check the successful departure message. A late case response cannot replace a different screen. Rapid clicks produce one submission. A dropped receipt can be retried with the same request ID and yields a single offer.

Owner usability acceptance: not given.

## Local contract

The [command adapter](../supabase/functions/academic-year-workspace/year-commands.mjs) now accepts 25 human actions. Identity and session come from verified authentication. Every action checks role and scope. School administrators need AAL2. The feature switch `HAIEDU_SCHOOL_YEAR_MODE=v1` and explicit school enablement remain required. Worker actions and provider receipts are server-only.

| Added actions | Scope |
| --- | --- |
| `transitionDirectory`, `previewDeparture`, `confirmDeparture` | Own school. The preview binds the membership and optional destination to a revision. Confirmation requires that revision and request UUID. |
| `previewTransfer`, `acceptTransfer`, `cancelTransfer` | Authorized school and case. Receiving decisions also require a current group. Acceptance uses the reviewed revision. Writes carry a request UUID. |
| `analytics` | Read-only. Supply school, nullable year and offset. Only a student may discover their own years with both selectors null. Pages have up to 20 items. |
| `recoveryStatus`, `openRecovery`, `cancelRecovery` | Current eligible student at that school. Opening requires explicit verification and a request UUID. Cancellation binds the case. Staff receive no credentials, recovery link or contact details. |

For managed schools, `manage-school-teacher` returns `yearAccess` for the original departure preview and rejects an old confirmation with HTTP 409. A student without current membership may receive `{actorId, historyOnly:true}` instead of a current school. The existing analytics handler rechecks access even when there is no active year.

All five local consumers of [year access](../supabase/functions/_shared/year-access.mjs) were identified across 72 Edge entry points. They are `academic-year-workspace`, `get-teacher-dashboard`, `get-student-dashboard`, `manage-school-academic-year` and `manage-school-teacher`. The separate `get-school-performance-analytics` handler also changed. Hosted comparison, approved deployment of any stale dependencies and bundle readback are release tasks.

## Database and recovery evidence

The [expanded schema rehearsal](sprint-18-5-continuation-schema-20261214.md) gives the exact file hashes, data checks and restore method. Use a fresh disposable database with steps 00–13 in filename order. Step 00 is read-only, both step 02 files are required, and steps 03 and 09 changed. The SHA-256 of all concatenated SQL files is `04e05dc5fb54fdf955f4be49b5e55de0f852336c41df4263006f21e3c0da52ab`. These candidates remain outside the production migration chain.

- All 12 local database groups passed. They cover enrollment, classroom creation, progression, mapping, delivery, lifecycle, interrupted recovery, schema installation, transitions, assisted recovery, full continuity restore and PostgREST.
- PostgreSQL 17.6 passed seven competing transfer and departure cases and six assisted recovery races. The combined exercise exposed an early claim closure during teacher handover. Deferring the assignment check lets the original human decision commit before the automatic review.
- All 21 private year tables and 32 service procedures passed the access checks. The [PostgREST test](../tests/year-postgrest.mjs) exercised all 25 human actions over 254 HTTP requests on v14.1. The Edge handler ran locally with simulated identity.
- A second PostgreSQL cluster matched the row counts and ordered digests of all 193 tables. Permissions, history, case status and replay matched. A previously expired synthetic session remained invalid. Hosted availability and recovery time remain unmeasured.
- Ten [provider tests](../tests/year-provider-recovery.test.mjs) exercised synthetic handoff, single use, expiration, cancellation, partial failures and delivery status. The fixture represents password and contact changes with counters. No real credential, address, notification or identity service was used.

## Try the local demonstration

Run `node scripts/preview-school-year.mjs` from the project root after installing dependencies. The loopback-only [simulation](../scripts/preview-school-year.mjs) prints a local URL. Its six role choices share one disposable database. Restart to reset the scenario.

1. For a transfer, use the first administrator, select a student and preview a transfer to `TWO`. Confirm, then switch to the second administrator. Match the reference and review the receiving group. Confirm and approve a subject separately.
2. For a staff departure, resolve the existing teaching claim by handover before reviewing the previous teacher. Students with unfinished current work must resolve it first.
3. For recovery, open a case for the fictional student in the first school with the administrator. Only the local terminal prints the simulated inbox instruction. Enter the indicated synthetic confirmation there once. Refresh the case after the next worker check. A repeated confirmation is refused. Never supply a real password, email or recovery code.
4. Select a role and open results for a particular year. The first student has one completed diagnostic in Grade 7. The browser tests check these counts and verify that selecting a different year clears them.

## Verification and remaining gates

The first project run overlapped the browser rebuild and detected the stale archive. After rebuilding, all 2,481 project tests passed with no skips. The wider run passed all 155 isolated Chromium tests. The final school-year run passed 21 tests, including the extra lost-receipt case. After adding the example diagnostic to the demo, the two affected browser tests and 23 related service tests passed again. The preview uses the source modules and a disposable local server. The dashboard tests use the compiled site with synthetic sessions. The [school demo regression](../tests/browser/year-preview.browser.test.mjs) also exercises a simulated student confirmation, refuses reuse and checks the same Grade 8 placement after a new simulated sign-in. The teacher roster redirect has separate [VM tests](../tests/sprint-14b-offboarding-api.test.mjs) for preselection, a changed school and invalid access.

The local build, core type check, parity, browser SDK, syntax, public contact scan, fonts, favicon, teacher bundles and QA dependency checks passed. All 36 focused localization checks passed. The declared inventory covers 30 authored pages and 103 governed modules. Build `23455f511f72a1f32b3a6b63a4dea1dbecca1706bdd9319fee143b6880e69686` contains 156 immutable assets. The archive check covered 87 retained releases and 1,503 files. Both the previous and the new build's assets were checked by hash.

The workspace endpoint passed strict Deno checking and the native SDK loopback test with simulated responses. Strict checking across the six handlers and their dependencies returned 140 diagnostics on both the previous checkpoint and this one. The codes, messages and affected files matched. Resolve this existing type debt before release.

Production QA not run (paused by owner).

Affected production QA: mobile browser, teacher feedback, resource assignments, English Units 1–3, Chapters III–VI, Sprint 14 actions and Sprint 14D analytics.

Seven workflows gained paths for the two new modules. Existing activation conditions, designated fixture protections and serialization remain unchanged. No live QA selector changed. A designated two-school fixture and signed-in role checks remain necessary for a release.

### Reproduce

Use the project dependencies, Chromium and local Docker with the cached `postgres:17.6` and `postgrest/postgrest:v14.1` images. These commands run on disposable data. The [previous rehearsal](sprint-18-5-backend-20261214.md#reproduce-locally) includes the native Deno commands and the wider browser list.

```sh
npm test
npm run build:web
YEAR_COMPILED=1 node --test --test-concurrency=2 tests/browser/{year-admin,year-roles,year-preview}.browser.test.mjs
node scripts/check-browser-qa-triggers.mjs
node scripts/check-interface-localization.mjs
for job in year-transitions-concurrency year-assisted-concurrency year-classrooms-concurrency year-progression-concurrency year-mapping-concurrency year-worker-postgres year-lifecycle-postgres year-recovery-postgres year-full-schema year-transition-full year-postgrest
do
  node "tests/$job.mjs" || exit 1
done
python3 tests/year-enrollment-concurrency.py
```

### Before live use

- Review the Armenian wording, role workflows, handoff procedure and rehearsal time limits with the owner.
- Connect and test a real provider bridge, private student delivery, old-session and unused-grant revocation, previous-contact notification and a recurring worker. Verify that expiry and school departure also stop delivery during an outage.
- Review each school's roster and assignment mappings. Verify remaining hosted writers, backups, restore, volume and scheduler capacity before enabling a school.
- Resolve the separate sign-in incident and verify the hosted status of #591. Require the release decision, CI, deployment checks and live acceptance for the intended commit. No production changes, school operations, billing changes or email delivery were made during this checkpoint.
