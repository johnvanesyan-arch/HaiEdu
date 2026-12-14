# Sprint 25 · Controlled AI assistance

14 December 2026 UTC · Local branch `codex/sprint25-controlled-ai` · Based on [Sprint 24.5](sprint-24-5-teacher-interventions-20261214.md) at `b755cca`

**Phases 25.1 through 25.6 use a local simulator. Phase 25.7 is deferred.** The simulator selects a teaching approach using a few categorical signals. HaiEdu renders Armenian text from reviewed sources, counts and fixed templates. No model account, credentials, paid calls or hosted database are needed. This checks the workflow and its controls. It cannot measure a live model's accuracy or the educational value of its responses.

## Walkthrough

With the project dependencies installed, run `node scripts/preview-controlled-ai.mjs` from the repository root and open the printed loopback address. Two fictional accounts share one disposable classroom. Stopping the server discards the demonstration. In the real dashboard controllers, teachers enter through the current class and students use My work or Home. The role switch exists only in the preview.

1. As the teacher, choose **Ամփոփել դասարանի արդյունքները**. Inspect participation and the most frequent recurring difficulty. Select **Ինչպե՞ս աջակցել խմբին** beside a suggested group to see the evidence and a practical way to check the possible misconception.
2. Choose a skill, then **Կազմել վարժության սևագիր**. Read the eight-minute classroom activity. Edit its text, record the reason and save. Review the revision, then keep the idea privately or reject it. Reopen **Իմ սևագրերը** to inspect the outcome. The activity does not enter the question bank or a student's assignment list.
3. Open the submitted exercise from the teacher's work list. **Կազմել հետադարձ կապի սևագիր** proposes feedback based on submitted work. The teacher decides how to use it. No message is sent.
4. Switch to the student. One exercise has a result of 1 out of 2. Request an explanation and a hint for future practice. Open the outstanding exercise. Help stays unavailable on its question sheet. Submit to see the original score and unlock optional guidance.

## Delivery by phase

| Phase | Implemented locally | Boundary |
| --- | --- | --- |
| 25.1 | The [gateway](../supabase/functions/academic-year-workspace/ai-gateway.mjs) validates one of six task contracts, invokes a replaceable adapter and validates its selected strategy. | Only the in-process simulator is installed. An adapter cannot choose a task, run an action or return arbitrary text. |
| 25.2 | A learner can request an explanation or a study hint on their own completed assigned practice. The response uses the score, the first missed skill and its miss count, or a successful skill when all answers are correct. | A first hint requires one matching, currently published human-reviewed guide version. Without that cue the learner gets a study strategy. Active questions, answers and protected assessments stay outside assistance. |
| 25.3 | A current teacher can request remediation for a Sprint 24.5 group. A direct approved prerequisite, group confidence and a possible reviewed error pattern inform the next step. | The existing evidence rules decide who qualifies. A possible misconception is a hypothesis for teacher review. The simulator cannot create a diagnosis, edit a group or assign work. |
| 25.4 | A teacher can summarize class participation, completed sessions and recurring gaps, or draft group feedback for an assigned plan with a submission. | Summaries describe the selected evidence snapshot. Individual names, grades, raw work and private reasons are excluded. The feedback stays in the teacher view. |
| 25.5 | Teachers can request a skill-specific activity, save changes with a reason, keep a private idea or reject it. Revision history retains the original. | Kept ideas are still outside the official authoring workflow. A bank item would need separate textbook, diversity, subject, language and publication reviews. No generated assessment content or mapping was approved. |
| 25.6 | Verified access, usage limits, simulated spending caps, private receipts, revision checks, an aggregate usage view, timeouts and failure handling. | Existing rules remain authoritative for access, grading, mastery, eligibility, item exposure, standards and progress. A failed helper leaves ordinary work usable. |

The gateway is shared across subjects. Its input comes from the selected classroom, release and enrollment. The [Armenian renderer](../supabase/functions/academic-year-workspace/ai-simulation-copy.hy.mjs) has no subject-specific grade or scoring rules. Language and science examples exercise the same gateway. The integrated school fixtures are synthetic.

## Where the evidence comes from

Teacher summaries use the validated Sprint 24 class report. Active learners are distinct participants with observed work. Gap counts use its bounded list of up to 20 recurring groups. An empty class with no report can still use the existing manual teacher tools. A remediation request recomputes the eligible Sprint 24.5 proposal. The proposal's current members, reviewed prerequisite and two comparable recent sessions per learner bound the check. Only unhinted wrong responses with reviewed labels on the selected skill count. The label needs two distinct learners and two distinct missed items. Missing or ambiguous evidence cannot create an official conclusion. The original report and intervention remain independent of assistance.

A class summary or group response describes the records read for that request. A fresh request recomputes the snapshot. A retry checks the original evidence digest even if the visible counts are identical. Plan feedback and learner guidance additionally require reciprocal completed session, item, attempt, assignment, release and enrollment records. Eligibility and authorization are checked again when recording or replaying a result. An archived guide, transfer or cancellation can prevent a stale response from being returned.

## Request contract

The existing [academic-year handler](../supabase/functions/academic-year-workspace/index.ts) admits authenticated callers under its normal live session, active account and rate checks. Local setup uses `HAIEDU_SCHOOL_YEAR_MODE=v1`, `HAIEDU_INTERVENTION_MODE=rehearsal-v1` and `HAIEDU_AI_MODE=simulation-v1`. Teachers also require `HAIEDU_ADVANCED_ANALYTICS_MODE=rehearsal-v1`. No other AI setting enables the route. A successful intervention board or inbox then advertises `aiAvailable`. Loading it does not generate advice or spend a reservation.

Send `{action:"assistant",schoolId,command}`. The [command adapter](../supabase/functions/academic-year-workspace/ai-commands.mjs) checks exact fields and roles. A teacher command always includes `yearId`, `assignmentId` and `releaseId`. A generation uses `op:"generate"`, a fresh UUID `requestId` and the selected `task`.

| Task or operation | Additional selectors | Response |
| --- | --- | --- |
| Student `explanation`, `hint` | `planId` | Task, simulation label, Armenian text and remaining allowance at reservation time |
| Teacher `summary` | None | Same response shape |
| Teacher `remediation`, `author` | `skillId` | Same shape, plus a pending private draft for authoring |
| Teacher `feedback` | `planId` | Same response shape |
| Teacher `op:"drafts"` | Optional `offset`, starting at 0 | Up to 20 candidate drafts per page and `hasMore`. Withdrawn sources are filtered out. |
| Teacher `op:"review"` | `requestId`, `draftId`, current `revision`, `decision`, `text`, `reason` | One updated draft. An edit requires changed text, up to 1,400 characters. Keep and reject require empty text. Every decision requires a reason, up to 300 characters. |

The adapter accepts no prompt, user identity override, model configuration, score, answer, usage amount or supplied evidence. Browser diagnostics classify the operation without reading draft text. The provider sees task and strategy choices and categorical indicators such as a partial result, group confidence or the availability of a reviewed guide. Labels, counts, identifiers, question content, raw responses, teacher notes and system credentials stay outside the adapter. The 1.2-second deadline and exact strategy allowlist also apply to replacement adapters in local tests.

## Usage and recovery

The [database report](sprint-25-database-20261214.md) covers installation order, private records, transaction tests and recovery. Only a verified service can call `service_ai_context_25` and `service_ai_ledger_25`. A generation reserves capacity before the simulator runs. No transaction waits on the provider. Default limits reset by UTC day.

| Control | Local setting |
| --- | --- |
| Individual limit across classes and schools | 24 calls |
| School request limit | 200 calls |
| School cost limit | 300 fictional units |
| Price of one simulation | 2 fictional units |
| Effective school limit at this price | 150 calls |

A lost reply can be retried with its original request ID and matching evidence. A completed replay returns the saved result and original remaining allowance. A changed request or stale review returns 409. Exhaustion returns 429. Provider failures count toward the budget. The completion window is 120 seconds. An expired reservation cannot be completed. The aggregate usage view omits identifiers and text. Private receipts retain validated responses for replay and private decisions retain teacher-entered text. A real retention and deletion policy is still required.

## Checks and release status

Before adding controls, the existing teacher board, builder, review and student worksheet were inspected on desktop and phone. The optional controls now appear on the board, teacher review and completed work. No helper appears in an active question sheet. Chromium checks used 1280 and 390 pixels at normal text size and 1280 and 320 pixels with doubled text. The narrow layout reduces nested padding. A delayed response after navigation is discarded. Ordinary work and recorded results remained usable when a simulated budget was exhausted.

Run `npm test` for the project suite. The focused tests use `node --test tests/ai-*.test.mjs`. Run `node tests/ai-full.mjs` and `node tests/ai-postgrest.mjs` with the cached local images. The [Deno loopback check](sprint-18-5-backend-20261214.md) exercises the native listener with simulated authentication and RPC responses. For compiled dashboard checks, run `npm run build:web` then `YEAR_COMPILED=1 node --test tests/browser/{year-roles,ai-preview}.browser.test.mjs`.

| Local check | Result on 14 December |
| --- | --- |
| Project regression run | 2,638 passed, zero failed or skipped. This run started before the final focused cases were added. |
| Focused assistance, localization and intervention rerun | 46 passed, zero failed or skipped. This overlaps the project suite. |
| Compiled Chromium checks across 18 suites | 239 passed, zero failed or skipped. The two-role preview covered all six tasks and a lost response followed by a retry. |
| Deno and local service | Type check and SDK loopback passed. 142 requests passed through the local HTTP rehearsal with simulated authentication and real PostgreSQL 17.6 and PostgREST 14.1. |
| Installation and recovery | All 204 earlier tables were preserved. The restore matched row counts and digests across 208 tables. Seven additional concurrency checks passed. |
| Build and localization | 30 pages, 162 current assets, 1,840 verified files across 92 archived releases. 108 governed modules with 124 existing exceptions. |

The browser build ID is `2abf9a6838bfc5ccbf30e195b9432160266a033c7caa7fd0f15e7abc8ff9bfbc`.

The existing QA dependency filters include both new browser modules. Seven workflow path lists changed. Production triggers, dispatch settings and fixture rules are unchanged. No hosted CI run or deployment is claimed.

Owner usability acceptance: not given.

Affected production QA: mobile browser, teacher feedback, resource assignments, English Units 1–3, Chapters III–VI, Sprint 14 actions and Sprint 14D analytics.

Production QA not run (paused by owner).

## Deferred phase 25.7

Keep the AI setting unset on hosted systems. Before connecting a real provider, review terms for school data and minors, approve retention and deletion rules, set real spending limits, evaluate Armenian outputs with educators, measure quality against the simulator and an unaided baseline, and verify latency, outage handling and operational controls. No model or paid plan has been selected. Local Sprint 26 work can proceed independently.
