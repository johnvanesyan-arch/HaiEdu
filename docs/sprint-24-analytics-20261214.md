# Sprint 24 advanced analytics

14 December 2026 UTC · Development branch `codex/sprint24-advanced-analytics` · Based on the [Sprint 23 learner profile](sprint-23-learner-profile-20261214.md) at `90d2832`

**Local development only.** A teacher can inspect progress for an assigned class, see which skills may need support and review the questions behind the result. A school administrator can inspect participation and curriculum coverage for a programme release within one school and academic year. A student can download their own eligible learning history. Every report is read-only.

The rehearsal uses fictional records. The definitions and thresholds below are provisional choices for development. Real educational validity, student access in production, provider capacity and pilot approval remain open. Sprints 20–22 remain postponed.

## Walkthrough

Run `node scripts/preview-advanced-analytics.mjs` in the repository root with project dependencies installed. Open the printed loopback address and choose the current year. The isolated preview links two fictional staff accounts. The role picker is confined to the preview.

1. In **Դասարանի վերլուծություն**, inspect mathematics class 7B. Ten students completed 40 sessions and supplied 320 answers. Their matched first and later rates are 12.5% and 50%. The 37.5 percentage point change describes those observations. Different questions can differ in difficulty, so this example cannot establish an instructional effect.
2. Expand the weekly, support and curriculum sections. Five students show two recurring difficulties, with one reviewed prerequisite connecting them. A teacher can inspect the current group and consider a review. Each check remains in its original release. The example contains three official outcomes, two with mapped questions and one without. The assessment summary counts all 25 question entries across four purposes, including those with insufficient observations.
3. Choose the school view and open **Դպրոցի վերլուծություն**. There are 11 active learners across two assignments. The school cannot see names. For several measures only ten learners are represented. A one-person remainder triggers suppression. The report explains missing values and keeps them distinct from zero.
4. Download the aggregate JSON and inspect it outside the application. The server runs a fresh access check and applies the school privacy rules even for teachers. Class membership lists and internal identifiers stay out of the file.

Before changing the interface, the existing teacher, school administrator and student year views were checked at 390 and 1280 pixels with normal text and 320 and 1280 pixels with doubled text. The new buttons sit beside the original year results and inside the student's timeline. The dashboard keeps the existing single-year totals and requests additional evidence only when a report is opened. The Armenian report uses keyboard-accessible disclosures, labelled meters and text values. Returning to the results restores focus to the launching control.

Owner usability acceptance: not given.

## Measures and decisions

| Area | What the reader can inspect |
| --- | --- |
| Progress | [Definitions, denominators and tests](sprint-24-progress-20261214.md) cover active learners, completions, weekly participation, 7–28 day return, matched diagnostic change and verified mastery with a 95% Wilson interval. A return to work describes engagement. It does not establish how much learning was retained. |
| Time and integrity | Active time is a bounded estimate from eligible response intervals. It excludes long idle intervals, missing or inconsistent timing and duplicate time. No tab-open duration counts as measured learning. Repeated rapid responses prompt a human check of conditions. No misconduct decision or grade adjustment occurs. |
| Teaching and curriculum | [Coverage and review rules](sprint-24-coverage-20261214.md) cover recurring mistakes, overlapping skill groups, reviewed prerequisite hypotheses, mapped misconceptions and question-level uncertainty. Missing official outcome mappings and mapped outcomes without observed answers have separate meanings. The scope is the release inventory, without a claim of school-wide standards compliance. |
| School comparisons | [Eligibility and rounding](../supabase/functions/academic-year-workspace/benchmark24.mjs) restrict comparisons to the current school, year and release. The report shows only an anonymous range of observed first check pass rates. It never ranks classes, compares schools or names teachers. |

The comparison requires at least three disjoint assignments, full participation, the same unit, model and assessment blueprint, and first eligible checks within 28 days of one another. Each assignment needs at least 30 learners, at least five passing and five failing and a 95% Wilson interval no wider than 30 percentage points. Tied first checks, overlapping rosters or missing outcomes withhold the comparison. The outer bounds round outwards to tens of percentage points. Meeting these mechanical criteria does not validate an instrument. Before live use, review representativeness, comparability and disclosure risks across releases and repeated reads.

The teacher receives possible actions for review only. No report changes a grade, marks a student as having mastered a skill, publishes an outcome, assigns homework or notifies a family. Teacher-controlled interventions and subsequent reassessment belong to Sprint 24.5.

## Access and files

The [academic-year handler](../supabase/functions/academic-year-workspace/index.ts) requires `HAIEDU_SCHOOL_YEAR_MODE=v1`, authenticated identity, a live session, the actual active profile and the existing actor budget. School administrators require the existing stronger authentication. Leave `HAIEDU_ADVANCED_ANALYTICS_MODE` unset outside this rehearsal. Only `rehearsal-v1` advertises the new actions. The personal download also requires `HAIEDU_LEARNER_PROFILE_MODE=rehearsal-v1`. The client cannot select its actor, role, threshold or time window.

| Action | Authorized selector and result |
| --- | --- |
| `advancedAnalytics` | Exactly `action`, `schoolId`, `yearId`, `assignmentId` and `releaseId`. The teacher must supply their own assignment. School administrators must supply a null assignment. The response includes the checked scope, `analytics-24-v1` measures, comparison if available and download eligibility. |
| `exportAnalytics` | Same selector and fresh authorization. Requires at least five active learners and no inactive remainder of one to four. Returns a summary with the year label, grade, subject and curriculum version. Small cells and complements remain protected. The file omits group rosters, school and assignment IDs, raw sessions, answers, individual scores and the benchmark. |
| `exportHistory` | Only `action` and a null `schoolId`. A student receives a `history-24-v1` file with all currently authorized Sprint 23 events across eligible schools in one snapshot. This file covers completed learning history. It excludes raw answers and other account data. |

The [service projection](../supabase/releases/sprint-24/00-evidence.sql) verifies the school, year, assigned class or school role, enrollment, original curriculum and evidence. The server validates every record before deriving metrics. Missing or inconsistent facts cannot be silently assigned to another roster. School users and staff exports never receive learner names. A teacher can see names only in their current authorized groups. Even a former student's [personal export](../supabase/releases/sprint-24/01-portability.sql) remains subject to the original school's continuing permission. Aggregate previews cap displayed lists at 20 with a visible notice. Staff reads beyond 10,000 sessions or 50,000 answers and personal downloads beyond 1,000 events or 3,000,000 bytes fail as a whole. The application does not log report data in its failure catalogue. Files are local JSON downloads, and the browser revokes temporary object URLs.

## Verification and recovery

The full Node run passed 2,580 tests. The final focused analytics run passed 38 checks, including both volume limits. The Chromium run passed 135 tests. These runs overlap. The compiled teacher, school and student controllers handled a mismatched class, a temporary outage, revocation during download and an account switch with a pending file. Staff layouts were checked with sections both collapsed and expanded.

Browser build `50a6d721876e47550cd290f8638f1aa5b815bc8af7f195375a88b1b9069c0e3d` contains 30 pages and 160 immutable assets. The archive check verified 90 releases. TypeScript, teacher bundles, the browser SDK, QA triggers and the Armenian copy inventory passed, including 106 governed modules with no new literal exceptions.

The [PostgreSQL 17.6 rehearsal](sprint-24-database-20261214.md) installed both SQL steps over the populated prior baseline. A separate restored cluster matched all 198 table counts and row digests. In a local 1,000-session comparison, grouping answers once reduced database execution from 1,904 ms to approximately 40 ms. That sample has two learners. It cannot forecast capacity for concurrent schools.

- `ANALYTICS24_VOLUME=1 node --test --test-concurrency=1 tests/analytics24-*.test.mjs` exercises the definitions, comparison rules, confidentiality, selectors, handovers, overflow limits and synthetic fixtures. The volume cases reject 10,001 sessions and 50,001 answers. A separate artificial, unindexed, single-session fixture with 50,000 unique questions was stopped after more than 100 seconds. The final limit test uses eight questions per session and the relevant baseline indexes.
- `node tests/analytics24-postgrest.mjs` covers 105 requests against isolated PostgreSQL and PostgREST 14.1, including the shared rate budget, export refusal and a 43-record file matching three authorized pages. It uses synthetic authentication. `node tests/analytics24-full.mjs` verifies upgrade, access and recovery on the full application schema.
- The [Deno and SDK loopback test](../tests/year-edge-deno.mjs) covers the switch, authentication, RPC selection, student history, teacher report and admission delay. The [run command](sprint-18-5-backend-20261214.md) restricts network and environment access.
- `YEAR_COMPILED=1 node --test tests/browser/{year-roles,analytics24-preview,client-failure-reporting}.browser.test.mjs` covers the compiled dashboard, separate preview, keyboard access, responsive layouts, redaction, scope changes, handling of late replies and download authorization.

The two scripts add read functions only. Keep hosted switches off. For a rehearsal rollback, unset the analytics switch and verify that ordinary results and the original timeline remain available and the additional actions are unavailable. Restore the isolated pre-change copy to undo the SQL installation. A future release requires representative volume and concurrency measurements, independent privacy and educational validation, hosted access recovery, usability acceptance and the normal release checks.

The shared client failure catalogue and browser dependency graph affect the suites below. Seven workflow path lists now include the analytics modules and download helper. The existing production scripts do not depend on the gated controls. No production locator changed.

Affected production QA: mobile browser, teacher feedback, resource assignments, English Units 1–3, Chapters III–VI, Sprint 14 actions and Sprint 14D analytics.

Production QA not run (paused by owner).
