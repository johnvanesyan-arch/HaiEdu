# Sprint 24.5 · Teacher assessments and follow-up

14 December 2026 UTC · Local development on `codex/sprint24-5-teacher-interventions` · Based on [Sprint 24](sprint-24-analytics-20261214.md) at `4fac001`

A teacher can start an assessment from a current classroom or review a suggestion in the class report. The teacher chooses the work and recipients, approves a saved preview, then assigns it. The student submits one set of answers. The result joins the existing practice history and can prompt a follow-up.

This is an isolated implementation with fictional classes and simulated sign-in. Hosted sign-in, provider capacity, educational validity, staff usability and pilot authorization remain open. Content expansion in Sprints 20–22 remains postponed. Sprint 25 covers controlled AI.

## Try it locally

With dependencies installed, run `node scripts/preview-teacher-interventions.mjs`. Use the printed loopback URL. The preview opens a synthetic teacher's class and offers a student switch. Closing the server discards the demo state.

1. In the teacher view, choose **Դիտել առաջարկը** for a group of five students. The group struggled with addition and its reviewed prerequisite, fractions. Inspect the selected questions and students. Leave the first student selected to use the student preview.
2. Change the selection and record why. Save, inspect the blueprint, approve, then assign. The first two steps leave the student inbox empty. Try rejecting a separate draft with a reason.
3. Switch to the student view. Open the assignment, answer all questions and submit. The student receives a count of correct responses. The student cannot see the group, the teacher's reason, answer keys or a class comparison.
4. Return to the teacher view. Open the submitted work and choose **Կազմել կրկնակի ստուգում**. Select fresh practice items, approve and assign. The new work keeps its own result and shows the previous result for reference. Different question sets need not have equal difficulty.

In the actual dashboards, the teacher can also begin from **Առաջադրանքներ և աջակցություն** beside a current class, including a class without prior sessions. Students reach the inbox from Home or My work. The preview's role switch is absent from those dashboards.

## Decisions and limits

| Decision | Local behavior |
| --- | --- |
| Bank | Self-contained, approved, published, version-matched numeric and single-choice items on one eligible practice blueprint. The numeric adapter supports dimensionless answers and the item's tolerance. Protected membership, a retired version, ambiguous references, external stimuli and unsupported formats exclude a question. Ordinary unprotected chapter review may share the practice pool. |
| Blueprint | A teacher selects an ordered set of 1–20 items from one release and blueprint, 1–100 current recipients, purpose, title, deadline and optional review date. The saved preview shows the unit, skills, question distribution, exact prompts and versions. Enrollment and version pins are verified again at approval, assignment and submission. |
| Intervention | Drafts can be revised or rejected. Approval and assignment are separate actions. A reason is mandatory for changing a suggestion's kind, questions or recipients, revising a suggestion-backed draft, rejecting it or cancelling approved or assigned work. The original recommendation, revisions and decisions are retained separately from raw results. Teachers cannot overwrite scores. |
| Delivery | Only assigned work reaches the named enrollment. The unit diagnostic remains a prerequisite. Due dates flag late work and permit late submissions while access remains valid. Reassignment, handover, transfer, cancellation or loss of eligibility can end access. Completed evidence is retained. |
| Follow-up | New work defaults to a seven-day deadline and a fourteen-day review date, capped at year end in UTC. Teachers can change or clear the reminder. A linked reassessment starts without another reminder. Only students with submissions can receive linked work. The queue excludes recipients already covered by a live follow-up and reopens them after cancellation or rejection. |
| Reporting | Each completed assessment, homework, remediation or reassessment is recorded as formative practice. Original and new results stay separate. No diagnostic baseline, mastery decision, eligibility rule, grade or chapter progression is altered. No content is generated, approved or published here. |

**How warnings work.** The [server](../supabase/functions/academic-year-workspace/interventions.mjs) uses the [same evidence rule](../supabase/functions/academic-year-workspace/coverage24.mjs) as Sprint 24. Each learner needs two comparable recent sessions for the same skill, assignment and model, a majority of wrong unaided responses in each, and at least two distinct missed items. A group needs two current learners. Names are labels only. Only the first 20 recurring groups from the existing bounded report are considered. A direct reviewed prerequisite needs its own signal with at least two overlapping learners in matching contexts. The proposal starts with that overlap and the prerequisite. Otherwise it suggests targeted homework on the original skill. Without eligible questions, the system makes no proposal.

An initial selection uses up to three eligible questions from one blueprint. A stronger signal here means at least five eligible learners and two available questions. Other supported groups carry a limited-evidence label. This is a provisional rule for review, with no calibrated probability or causal claim. A teacher can begin manually without a group signal.

The in-class queue puts missed deadlines and due follow-ups ahead of suggestions. Stronger signals precede weaker ones, followed by prerequisite relevance and group size. Future reviews appear in date order. Warnings update on opening or refreshing the class. No emails, automated assignments or background notifications are sent. The server recomputes a suggestion before saving and compares a digest of the evidence pair, release, selection and current group. A new failure can reopen a previously dismissed warning. A stale proposal requires another review.

## Request contract

The existing [school-year endpoint](../supabase/functions/academic-year-workspace/index.ts) accepts `{action:"intervention",schoolId,command}` under `HAIEDU_SCHOOL_YEAR_MODE=v1` and `HAIEDU_INTERVENTION_MODE=rehearsal-v1`. Teachers additionally need `HAIEDU_ADVANCED_ANALYTICS_MODE=rehearsal-v1`. [Student dashboard discovery](../supabase/functions/get-student-dashboard/index.ts) advertises the optional current-school shortcut under the same school-year and intervention gates. All settings are server-side. The ordinary dashboard stays available with the new setting absent. Neither the school administrator nor the platform administrator can perform teacher or learner actions.

| Command | Fields and effect |
| --- | --- |
| Teacher `directory` | `yearId`, `classId`. Lists eligible assignment and release choices for that teacher. |
| Teacher `board` | `yearId`, `assignmentId`, `releaseId`. Returns the current roster, question previews, saved plans, decision history, results, server dates and reviewed suggestions. If no report is visible, the server rechecks independent current teaching permission before offering manual work without evidence. |
| Teacher `save` | Board selectors plus `requestId`, `planId`, `revision`, `kind`, `title`, `items`, `learners`, `dueOn`, `reviewOn`, `parentId`, `reason`, `suggestionId`, `suggestionRevision`. Supply null and zero for a new plan ID and revision. Optional dates, links and proposal selectors are explicitly nullable. Only the server supplies the evidence snapshot. |
| Teacher `approve`, `reject`, `assign`, `cancel` | Board selectors plus `planId`, `revision`, `requestId`, `reason`. Teacher writes return the plan ID, revision and status. |
| Student `inbox`, `open` | No learner selector. The inbox returns personal summaries only, with an explicit limit error above 500 assigned candidates. Opening by `planId` records the first presentation and pins the student's option order. |
| Student `submit` | `planId`, `requestId`, `answers` with exactly one `{itemId,value}` per question. The database grades the whole set transactionally. The response contains the plan ID, correct count, total and submission time. Incomplete browser inputs are unsaved. |

The server uses the verified live identity, session and actor rate budget. The service-only RPC is `service_intervention_245`. A stale revision or conflicting replay returns HTTP 409. Explicit PostgreSQL `PT409` avoids a retry loop observed with a serialization error in the local gateway. A lost submit acknowledgement can be retried with the original request ID. The learner's first presentation is private. Standard item exposure and attempt records are committed together at submission. The platform's option generator and the recorded response use the same presentation. No per-answer duration is inferred.

## Verification and recovery

See [installation, PostgreSQL 17.6 concurrency tests and recovery](sprint-24-5-database-20261214.md). The final isolated PostgREST 14.1 test exercised 148 HTTP requests with simulated identity. It verified that the teacher report gained one completion and two answers, the student gained one practice event and the mastery attempt count was unchanged. The original suggestion stayed intact after a student's new result changed the current recommendation.

Before adding controls, the class report and student dashboard were checked in Chromium. The new board, builder, student worksheet and teacher review were inspected at 390 and 1280 pixels with normal text and 320 and 1280 pixels with doubled text. Compiled dashboard checks covered a new class, diagnostic gating, approval, answer delivery, a linked reassessment, rejection and cancellation. The independent preview covered a lost acknowledgement followed by a safe retry.

The project run passed 2,606 tests. A separate run after the classroom entry and warning update passed 52 focused workflow and analytics checks. The browser run passed 342 Chromium checks, including the two classroom paths. The preview also passed separately. These runs overlap. The final Deno checks covered both Edge entry points and the loopback school-year listener. TypeScript, core parity, browser SDK, teacher bundle, syntax, font, favicon, archive, public email, localization and production QA dependency checks passed locally.

Browser build `92446e8fa94f7501345a0b469d18f3f8f5609b4d5fbbde26a67165ab35bd24ac` covers 30 pages and 161 immutable assets. Archive verification checked 91 retained releases. Localization checks cover 107 governed modules with the existing 124 exceptions. The new interface copy uses the Armenian catalogue. The production QA dependency audit added both modules to seven existing path filters. The switch is off by default, the existing dashboard actions and hooks remain available, and production QA dispatch rules are unchanged. No hosted CI result is claimed.

- Run `npm test` for the project suite and `node --test tests/intervention-*.test.mjs` for the targeted rules.
- Run `node tests/intervention-postgrest.mjs` and `node tests/intervention-full.mjs` with cached local database images. The former uses the isolated gateway and the latter checks the full schema, lock waits and fresh-cluster restore.
- Run `npm run build:web` and `YEAR_COMPILED=1 node --test tests/browser/{intervention-preview,year-roles}.browser.test.mjs` with local Chromium. The [native Deno check](sprint-18-5-backend-20261214.md) uses loopback fixtures only.

Before any hosted rollout, review the scoring subset and thresholds with teachers, evaluate classroom and bank sizes, test real account continuity and rehearse capacity, backup and release checks in the intended environment. Leave the new switches off. For a rehearsal rollback, disable the intervention switch, retain the private evidence and verify that existing class reports and student history remain available. Current review and learning evidence should survive a feature shutdown.

Owner usability acceptance: not given.

Affected production QA: mobile browser, teacher feedback, resource assignments, English Units 1–3, Chapters III–VI, Sprint 14 actions and Sprint 14D analytics.

Production QA not run (paused by owner).
