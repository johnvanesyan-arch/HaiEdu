# Sprint 16.4 — source ledger and isolated four-subject integration

6 December 2026, Asia/Yerevan. **The source/evidence ledger and fresh isolated contract journey are complete. Sprint 16.4 remains open.** Production QA not run (paused by owner). Affected production QA: none.

The owner authorized the source/evidence ledger followed by uncovered isolated four-subject/two-school checks. The application source tested is main `66f236f220be681ede49c43f15b9a6ce325423f0`, with the exact new test-harness hashes recorded separately. No application code, backend/schema source, real curriculum content, scoring rule, production setting, workflow pause guard or hosted record was changed. The disposable local database was intentionally rebuilt and populated. This record does not authorize release, merge, deployment or production QA.

## Source/evidence reuse ledger

[Machine ledger](evidence/sprint-16-4-source-ledger-20261206.json). Repository-relative source equality and historical evidence scope are distinguished from executable/SDK parity.

| Selected unit | Concrete comparison | Reuse decision |
| --- | --- | --- |
| Physics 7 Chapter I | All 12 saved historical deployed hashes match the corresponding historical repository source. Eight of those files remain identical; answer submission, governed routing, assessment policy and grading changed. Across 34 sampled files, 15 match and 19 changed; all 12 sampled October browser consumers changed. | Retain historical lifecycle, provenance and bounded isolation results; do not promote the old complete journey to a current-source pass. Exercise current shared integration contracts. |
| English 7 Unit 1 | 195 static paths: 35 unchanged, 72 changed and 88 absent at the historical revision. Exact release configuration, decision, materials and activation blobs are unchanged; APIs, runtime, browser shell and runners differ. | Retain original content/configuration and successful C26 evidence within its recorded scope. Current synthetic integration does not replay exact 28/8/28/12 forms, twelve skills, four groups, assessed listening or W01. |
| Algebra 7 Chapter 1 | 36/37 backend dependency files match. Only `start-learning-session/index.ts` changed; eight browser code files changed. Recorded exact-number SQL, evaluator and core-grader hashes match current bytes. | Reuse unchanged grading/content evidence. Target current start, navigation, player and context/state contracts. |
| Armenian Language 7 Unit 1 | All 17 recorded hash anchors match; the 43-file literal backend import closure and all 213 tracked browser code files match its December 3 source. | Reuse recorded local unit evidence within its original boundary. Add the previously uncovered shared four-subject/two-school contracts. |

External SDK range imports do not prove historical compiled-bundle identity. The fresh run records all 38 offline function bundles and input hashes, resolved Supabase SDK versions 2.118.0/2.57.4, and pinned component images. Real accepted-bank private packets were absent; their saved manifests are not replayable content.

## Fresh isolated execution

[Successful sanitized receipt](evidence/sprint-16-4-isolated-20261206.json). **39 check groups pass**, followed by independent SQL verification and owned cleanup. The successful interval is 11:52:04–11:54:08 Asia/Yerevan (07:52:04–07:54:08 UTC).

The existing owned PostgreSQL 17.6/GoTrue/PostgREST/Storage/Edge stack was rebuilt with its baseline and forward updates. Four shared fictional Grade 7 programmes/releases were used by both schools, with eight distinct class/assignment/enrollment contexts and twelve fictional accounts. Each school's one learner accesses all four programmes. Teachers have subject-specific assignments, allowing same-school unassigned-teacher controls as well as reciprocal foreign-school denials. Original control curricula and partially answered sessions remain separate.

The profiles are intentionally simplified two-question selected-response contracts: Physics/English expose four modes; Algebra/Armenian expose Diagnostic/Practice only, with an empty structural Mastery blueprint and no playable Mastery/Review binding. These profiles preserve capability differences without importing real bank content or changing real educational policy.

Verified through actual local services and current browser documents:

- Exact own-enrollment navigation; reciprocal same-programme foreign-school denials and mixed-unit/context denials.
- Native Practice at phone/desktop widths; save one answer, switch through other subjects, return to the same session/item/options, reload and complete. Other subject skills/history/active-session state remains unchanged.
- After-answer recommendations match the originating enrollment/release/unit/skill. The receipt records 24 recommendation identity checks; independent SQL also verifies recommendation/session provenance across all eight target contexts.
- Both full-mode synthetic profiles pass Mastery and optional Review without revoking the pass or altering other subjects. Two-mode profiles remain unavailable when idle; an unsupported-mode request during Practice resumes that same Practice, not a new assessment.
- Logout/relogin preserves all subject histories. Two older control sessions retain their one saved answer and original next item/options.
- Every assigned teacher sees exactly the expected subject sessions; same-school unassigned and foreign-school teachers are denied.
- Eight actual custom tasks are explicitly delivered, saved/submitted by intended learners, saved/reviewed by assigned teachers and read back with subject-specific feedback. Wrong-subject and foreign-school task/submission requests are denied.
- Populated per-subject school analytics match session totals and contract/context identities, contain no learner IDs and deny foreign-school access.

Independent database verification confirms **26 learning sessions** (24 completed target sessions plus two preserved active controls), **50 unique answers**, exact item versions and school/year/class/assignment/enrollment/release/blueprint/model/runtime/Auth bindings, eight task submissions and eight published reviews. All Auth sessions are closed; zero rate-budget counters were created. Owned containers, network, browser and temporary credentials were removed. Screenshots/private startup diagnostics remain local and are not included in the public evidence.

## Original failure and harness corrections

[Initial failed fixture receipt](evidence/sprint-16-4-fixture-preflight-failed-20261206.json) remains failed. The release activation guard refused the first learning-only synthetic profile because its required structural Mastery blueprint was missing. It stopped before the browser/learner journey. The fixture now includes an empty unconfigured placeholder, matching the actual published learning-only structure; guards and triggers were preserved.

Static review also aligned the new driver with existing API contracts before acceptance: save before task submission/publication; current revision fields; actual analytics identities; nonvacuous recommendation checks; and exact allowed-enrollment navigation. These are test-driver corrections, not product fixes. The final receipt records the executed harness hashes and verifies they remained unchanged during browser execution.

## Sprint 16.4 disposition

| Acceptance area | Disposition after this delivery |
| --- | --- |
| Entitlements/navigation; interactive state/session/recommendation separation | Fresh isolated common-contract evidence now exists for four shared programmes in two schools. |
| Teacher/subject/class visibility; assignment/submission/feedback; populated school aggregates | Fresh isolated scoped evidence now exists. |
| Release/blueprint/runtime/model and immutable answer provenance | Existing unit evidence retained; fresh synthetic identities independently checked against the current source. |
| Review/Mastery coexistence | Synthetic profile separation passes. Actual Algebra Chapter 1 and Armenian Unit 1 remain learning-only; formal four-mode qualification/gate disposition is unresolved. |
| Two-school isolation | Fresh reciprocal same-curriculum controls pass within this fixture's listed learner, teacher, task and aggregate scope. No universal authorization or performance claim. |
| Desktop/mobile | Current synthetic learner journeys pass at 390/1280px; doubled text is recorded separately from real browser zoom. Full accessibility/device and 16.5C owner usability acceptance remain open. |
| Production deployment/rollback and formal school-pilot readiness | No new production verification performed. Existing historical activation/restoration evidence retained; final integrated release readiness, specialist dispositions and formal acceptance remain open. |

No new software defect was established. Real-unit private content replay, exact English audio/writing and Algebra/Armenian typed-policy qualification are not fresh claims from this synthetic run. Physics external SME, other retained specialist/exposure dispositions, production browser acceptance and final 16.5C usability acceptance remain separate gates. No human review or owner usability acceptance is inferred.

## Reproduce in an owned local environment

Install the committed Node dependencies, `tests/requirements-fresh-baseline.txt`, local Docker and Chromium. The runner accepts no target URL, project reference, existing-container selector or credentials.

```sh
node --test tests/staging-target.test.mjs
WRITING_QA_CHROMIUM=/usr/bin/chromium python scripts/run-four-subject-staging.py --evidence-dir /tmp/haiedu-four-subject-evidence
```

Five target/ownership/redirect/egress controls, syntax checks, `git diff --check` and `node scripts/check-browser-qa-triggers.mjs` pass. No production QA workflow was dispatched. The application directories and lockfile remain byte-identical to the tested baseline. Required repository CI and any future merge/release evidence are separate from this local receipt; no main/PR CI pass is preclaimed.

Owner usability acceptance: not given.
