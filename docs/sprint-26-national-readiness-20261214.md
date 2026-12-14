# Sprint 26 · National-scale readiness

14 December 2026 UTC · Local development branch `codex/sprint26-national-readiness` · Based on [Sprint 25](sprint-25-controlled-ai-20261214.md) at `ac17d92`

**Phases 26.1–26.6 are implemented for local rehearsal. Phase 26.7 remains deferred.** The rehearsal shows how institutions could share a governance structure while keeping each school's teaching and learner data separate. No hosted deployment, national launch, real school enrollment, real identity provider test or infrastructure upgrade took place.

## Try the three roles

With dependencies installed, run `node scripts/preview-institutional-beta.mjs --national` from the repository root. Open the printed loopback address. The disposable preview has two regions, eight fictional schools and three administrator views. Only the local server has an account picker. Stopping it discards the demonstration.

1. Start as **Հարթակի ադմինիստրատոր**. In **Մարզեր և դպրոցներ**, choose **Բացել բաժինը**. The national view lists both regions and the number of schools awaiting placement. Open **Լիազորություններ** to inspect active grants. A school administrator can hold one grant at a time. Keep both for the rest of the walkthrough.
2. Open **Մասնակցության հաշվետվություն**. Select the year in which the demonstration school year started, the calendar year of the date 100 days ago. Confirm the one-time publication. The national result is eight schools, about 75 students and about 55% participation. Switch to **Մարզային կառավարիչ · Հյուսիս** and open the same report. This delegate sees only the northern region, with about 60% participation. The national delegate can view both regions but cannot publish or delegate.
3. Return to the platform administrator. Choose **Դպրոցներ**, then **Ուսումնական ծրագրեր** for the first school and open a release. Review its registered sources, inspect affected schools and classes, and try a pilot, pause, resume, nationwide adoption and rollback. The policy shown here cannot open content for a learner.
4. As the regional administrator, open **Աջակցություն և վերականգնում**. A fictional outage requires attention. Acknowledge it and escalate it. In the national view, verify the forwarded incident. The underlying support ticket stays in the existing school and platform queues. The master can record a completed recovery exercise. That form never runs a backup or restore.

The dashboard uses the same Armenian module and server handlers as the local school administration page. School, role and support records in the demonstration are fictional. Browser sign-in and Supabase Auth are simulated. The PostgreSQL and HTTP exercises use different local fixtures to test database behavior independently.

## Delivery and limits

| Phase | Implemented locally | Important limit |
| --- | --- | --- |
| 26.1 | [Regions and school directory](../supabase/releases/sprint-26/00-hierarchy.sql), paged school lists and a [reviewable import](sprint-26-import-20261214.md) | Up to 100 regions. A school can be linked once. Changing a boundary needs a separate history-preserving process. No external directory was connected. |
| 26.2 | Regional and national delegation, membership expiry, revocation, receipts and audit records | Only the existing master role grants authority. A grant gives no additional per-school, teacher, student or classroom access. |
| 26.3 | [Frozen annual participation reports](../supabase/releases/sprint-26/01-analytics.sql) with rounding and small-group suppression | No student drill-down, ranking, arbitrary subgroup filters, causal interpretation or proficiency estimates. |
| 26.4 | [Versioned programme policy](../supabase/releases/sprint-26/02-curriculum.sql), source checks, impact counts, school pilot, pause, promotion, rollback and supplemental units | Decisions apply to the rehearsal policy. Publication gates, programme access and learner evidence remain independent. No official website was polled. |
| 26.5 | [Local scale exercise](sprint-26-scale-20261214.md) with 25,000 learners, 1,000 teachers, 250 schools and ten regions | Synthetic sequential SQL timings on one computer. No hosted capacity estimate. |
| 26.6 | [Operational monitor and support escalation](sprint-26-operations-20261214.md), [backup, restore and concurrency rehearsal](sprint-26-recovery-20261214.md) | On-demand checks and operator attestations. Continuous independent monitoring and hosted failover remain outstanding. |

### Delegation and privacy

The server verifies the current session and administrator role for every command. Both roles require a second authentication factor. A regional grant requires an active school administrator membership in the same region. A national delegate also needs a mapped home school. The master picks a duration of 1–365 days. The membership end date can shorten it. Losing the membership, leaving the role, being suspended or being revoked removes the authority. A new membership or grant cannot replay the old grant's write. Existing school and classroom permissions are unchanged.

The directory counts all linked schools. The annual report includes only those with qualifying placements when the master takes the snapshot. The service selects enabled current academic years with the requested start year. It counts primary placements with active memberships, including enrolled students whose accounts are suspended. A conflicting simultaneous placement excludes the student from the count. A student participates once if at least one exact, governed completion matches the enrollment, school, classroom, year, programme, release and blueprint. A started session does not qualify. This measure says nothing about scores.

Publication fixes one snapshot across all regions for that year. A visible group needs at least three represented schools and 20 learners. Both participants and nonparticipants must retain at least five people after subtracting the largest school contribution to that count. If subtracting the visible regions would expose an unsafe remainder, the national total is hidden too. Suppressed responses have null metrics. Visible student totals and percentages are rounded to the nearest five. Only the aggregate values and snapshot references are retained in the two report tables. These are local policy choices subject to privacy review before real use.

### Programme policy

A master selects a school and an existing release. The impact view compares the registered framework, subject standard and grade programme with the linked reconciliation, release units and publication gates. A digest changes when relevant local records change. An observed version can be staged for one school, paused, resumed, promoted as a common default or rolled back. New schools inherit the approved baseline without copying decisions into each school. Changed or unavailable source evidence excludes the affected release from the effective policy. Historical decisions remain auditable.

A supplement must have reviewed sources, an existing baseline and disjoint units. Only the master can allow or remove it. A replacement that overlaps a required unit needs an explicit rollout decision. No learner entitlement, assessment, curriculum publication, standards mapping or grade is written by this module. The shared code uses governed subjects, grades, programmes and release IDs. The scale fixture exercises two programmes and three releases.

## Request contract

Both `HAIEDU_INSTITUTIONAL_BETA_MODE=rehearsal-v1` and `HAIEDU_NATIONAL_MODE=rehearsal-v1` must be set in the isolated runtime. Leave both off for hosted use. The existing staff invitation list can return `betaTools: {actorId, national: true}` to a verified administrator. This hint allows the dashboard to mount a panel. All reads wait until the user opens it.

Send `{action:"national",command:{op,...}}` to [institutional-beta](../supabase/functions/institutional-beta/index.ts). The [contract](../supabase/functions/institutional-beta/national-contract.mjs) lists every field. Successful calls return `{status:200,data}`. The server supplies the actor and session to [service_national_26](../supabase/releases/sprint-26/05-api.sql). Only the service role can execute this entry point. RLS is enabled on all ten private tables. The browser receives no administrative database credentials.

| Operation | Additional fields | Authorization |
| --- | --- | --- |
| `directory` | None | Administrators. An unassigned user sees no regions. |
| `schools` | `regionId, offset` | Current scope. 25 rows per page. Only the master sees unlinked schools. |
| `delegates` | `offset` | Master. 25 membership references per page. |
| `createRegion`, `linkSchool` | `name` or `schoolId, regionId` | Master write |
| `delegate`, `revoke` | `membershipId, regionId, days` or `delegationId` | Master write |
| `analytics`, `publishSnapshot` | `year, regionId` for the read, `year` for publication | Scoped read, master write |
| `releases` | `offset` | Master. 20 releases per page. |
| `curriculum`, `control` | `releaseId, schoolId` plus `revision, decision` on write | Master. Decisions are observe, stage, pause, resume, promote, rollback, allow or remove. |
| `operations` | `regionId` | Current scope |
| `incident` | `regionId, kind, revision, decision` | Scoped write. Only the master can close an escalated incident, after its signal clears. |
| `recordDrill` | `regionId: null, passed, seconds, tables` | Master write |

Use an explicit null region for national scope. Every write also requires a UUID `requestId`. On an interrupted response, retry the identical command with the same ID. The service rechecks authority and returns the original receipt. Changed input or stale decisions return 409. Invalid fields return 400, absent permission returns 403, and the shared administrator request budget can return 429. The viewer discards outstanding replies after account, scope or page changes. The [directory adapter](../scripts/national-directory-import.mjs) sends only reviewed links in bounded batches.

## Evidence and release status


Before this change, the school and platform administrator views offered school setup, review and support. Both were checked in Chromium before adding the on-demand panel. The new Armenian panel appears beside the existing tools only when enabled. Date and time use the browser's local timezone and fixed day-first formatting. Layout checks cover 1280 and 390 pixels at normal text size and 1280 and 320 pixels at doubled text. An account change retires the controls. Tests simulate a lost publication response and confirm the same request ID is reused.

| Local verification | Result |
| --- | --- |
| Project suite, `npm test` | 2,689 passed, zero skipped. This run began before the final import and response validation tests were added. |
| `node --test tests/national-*.test.mjs tests/beta-edge.test.mjs` | 48 passed. Includes the import, restricted response fields, disabled switches, active sessions, grant withdrawal, timing and suppression checks. |
| Administrator, account, history, analytics, support and year browser regression run | 115 passed across 12 suites before the final date and spacing refinements. |
| Final browser run | 99 passed across six overlapping browser suites after rebuilding. These cover the three roles, the disposable preview, assignment cancellation on scope change, school history, year setup, student Home and teacher startup. |
| TypeScript, Deno and the Supabase SDK | Both changed Edge entry points type-checked. Native Deno used loopback Auth and RPC fixtures. |
| `node tests/national-postgrest.mjs` | 227 isolated HTTP requests passed through the service with PostgreSQL 17.6, PostgREST 14.1 and simulated Auth. All 15 commands and eight curriculum decisions were exercised. |
| `node tests/national-full.mjs` | The restore matched 218 tables. The 208 original tables retained their contents through installation and normal decisions. Seven additional concurrency checks passed. |
| `node tests/national-scale.mjs` | All 11 aggregate results matched. In the final fixture the median aggregation took 410 ms with the scoped planner change and 1,538 ms with default planning. |
| Browser archive and copy | Build `7997647df104abfecf6c7b9bf0afca6f4324683f4bf4236d2649a31650396b25` contains 30 pages and 163 current assets. All 1,850 immutable files across 93 retained releases were verified. Localization covers 109 governed modules with the existing 124 exceptions. |

The test groups overlap. The local SDK check uses the command documented for [Sprint 19](sprint-19-institutional-beta-20261214.md) with `HAIEDU_NATIONAL_MODE` included in the allowed environment variable names. The compiled administrator tests use `npm run build:web` followed by `YEAR_COMPILED=1 node --test tests/browser/{beta-onboarding,beta-preview}.browser.test.mjs`.

The shared Auth helper's RPC type now accepts the SDK's promise-like result. A recursive dependency check identified 67 importing function entry points. Transpiling the helper from the Sprint 25 commit and this candidate with the repository TypeScript compiler emitted identical JavaScript (SHA-256 `a268d39cc6a74be8c7d59cd6b83323383767be9e74220dd087fe7637c77b9808`). The two changed runtime entry points are `institutional-beta` and `manage-staff-invitation`. No hosted bundles were inspected, compared or deployed. Recheck deployed sources and exact release dependencies at any future release.

Affected production QA: Sprint 14 actions and Sprint 14D analytics cover the changed administrator interface. The dependency map also includes mobile browser, teacher feedback, resource assignments, English Units 1–3 and Chapters III–VI through the shared Auth type change. Two workflow path filters were updated. The production gates and dispatch rules did not change.

Owner usability acceptance: not given.

Production QA not run (paused by owner).

## What remains separate

- Keep real AI evaluation in 25.7, content expansion in Sprints 20–22 and hosted infrastructure and load testing in 26.7 deferred.
- Before real use, agree on regional authority verification, reassignment procedures, information retention, access reviews and incident ownership. Review small-group thresholds and overlapping institutional roles with the responsible privacy authority. The tests do not establish legal compliance.
- For a future hosted rehearsal, define recovery time and acceptable data loss, independent health and latency monitoring, failover conditions and access to protected backups. Rehearse multi-host failure, real identity and storage recovery and return to the primary environment. The local restore covers the SQL database on a single computer.
- A full cross-role platform audit and presentation rehearsal are recommended next. No release or additional sprint is initiated by this record.
