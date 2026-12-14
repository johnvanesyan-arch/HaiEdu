# Phase 5 · Final release and presentation preparation

14 December 2026 UTC · [Sprint map](sprint-roadmap.md#what-remains) · [Checks and hashes](evidence/phase-5/checks.json) · [Six-minute presenter guide](phase-5-presenter-20261214.md)

**Ready for a local demonstration.** Use the [editable PowerPoint with Armenian notes](evidence/phase-5/HaiEdu-Grade-7.hy.pptx) or the [standalone browser slides](evidence/phase-5/HaiEdu-Grade-7.hy.html). The school pilot remains on hold. Hosted sign-in has no fresh verification. Phase 6 requires a separate activation decision.

## What to show

Previously the [two local lessons](phase-45-review-mastery-20261214.md) opened with a blank record. A presenter had to work through both courses to reach Review and a retry. The [launcher](../scripts/preview-grade7-mastery.mjs) still works that way by default. With `--present` it prepares one fictional learner and three Armenian views. The teacher and school summaries use existing analytics readers. They illustrate the same records without granting staff access or showing signed-in dashboards.

| Stage | Learner | Teacher | School |
| --- | --- | --- | --- |
| First completed attempts | Both totals exceed the provisional 75% threshold. Both miss every question for one required skill. | Algebra 12/14, Armenian 10/12. Each has one gap at 0/2. | Zero subjects passed out of two attempted. |
| Prepared starting point | Algebra Review is complete. The retry has 13 answers saved. Armenian Review is open with help available. | The in-progress retry has no published score. | One completed Review. The two original outcomes still count. |
| After answering the final Algebra question correctly | The learner finishes an independent retry with 14/14. | Two Algebra attempts, with all seven required skills covered on the latest one. Armenian stays at 10/12. | One subject passed out of two for **one learner**. Repeating Algebra adds no second enrollment. |

The [scenario](../local/grade7/story.mjs) records 105 distinct answers through the application handlers. The local example lives outside the public build. Its fixed lesson choices, answer guidance and provisional thresholds stay in the Grade 7 rehearsal. No new learner criteria, content approvals or production features were introduced.

The [browser test](../tests/browser/phase5-presentation.browser.test.mjs) exercised keyboard navigation, opening a hint, an unaided answer, reloading and matching both reports. It observed no external requests or page errors. Seven states fit at 1,280 pixels with 100% and 200% text, 390 with 100% and 320 with 200%. The [scenario tests](../tests/phase5-story.test.mjs) also cover independent subject results, restarting, confirmation of both enrollment contexts and the label for voluntary Practice after passing.

Both deck formats contain seven slides. The editable file includes notes and embedded screenshots. It passed package, reimport and rendered slide checks. Native PowerPoint was unavailable. The standalone version passed offline Chromium checks at 1320×750, 390×844 and 844×390, including keyboard and touch controls. Desktop checks included fullscreen and print visibility. From an independently extracted clean source tree, an offline dependency install and web build were sufficient to start the scenario twice and a blank classroom once. Each process stopped cleanly. An earlier smoke check started while its working tree was still being created. It passed after setup completed.

## Teacher service correction

[Phase 2](phase-2-platform-repairs-20261214.md) recorded 135 native Deno diagnostics for the teacher dashboard. Reproducing the baseline also gave 36 for the individual learner view. They shared 27 diagnostics. Across the two entrypoints, 144 distinct code and source locations were corrected. [The change](https://github.com/johnvanesyan-arch/HaiEdu/commit/8add814596786c6ca62646c3dc883edee732e83d) types the analytics data, roster lookups and dashboard results.

| Changed shared source | Importing Edge Functions |
| --- | --- |
| [Teacher analytics](../supabase/functions/_shared/institutional-teacher-analytics.ts) | `get-teacher-dashboard` including its batch reader, and `get-teacher-student` |
| [Teacher dashboard](../supabase/functions/_shared/institutional-teacher-dashboard.ts) | `get-teacher-dashboard` including the batch path |

Native Deno 2.5.6 checks passed for these two endpoints, `academic-year-workspace` and `institutional-beta`. TypeScript ESNext emission with comments removed matched the [Phase 4.5 checkpoint](https://github.com/johnvanesyan-arch/HaiEdu/commit/230f6269d3f331038fa12a2b4b0803a392dc69a7) byte for byte for all four changed files. All 73 local bundle hashes match the [earlier package list](evidence/phase-2-offline-functions-20261214.csv). The repair changes no public JavaScript, SQL, endpoint response or authorization behavior. No deployed function was inspected or changed during this local work.

## Verification

The [release rehearsal](phase-2-local-release-20261214.md) and two-school run used clean checkouts at `8add8145`. The [final presentation source](https://github.com/johnvanesyan-arch/HaiEdu/commit/92345fd776282bae6f981aacb9b3a1348bccb2fc) adds local examples, launch and test code only. The production build inputs, release runner, backend, dependencies and SQL are identical. Counts below overlap.

| Fresh check | Result |
| --- | --- |
| Main Node suite | 2,756 passed, none skipped. The extra Practice label check was added after the run started and passed in the final focused suite. |
| [Grade 7 checks](../scripts/check-grade7-pilot.mjs) | Four subjects passed 26 Node and 37 browser tests. Mastery and the presentation passed 20 Node and 3 browser tests on the final source. |
| [Release rehearsal](../scripts/check-local-release.mjs) | All 13 stages passed together, including 52 initial checks, two builds of every function, the six database API suites and 92 compiled browser journeys covering the five account roles. |
| [Ordered database candidate](../scripts/local-release-candidate.json) | 36 forward files and one read-only inventory. Recovery matched 218 table counts and digests, 213 application layouts and 625 routine definitions. The populated upgrade also checked grants and service queries after restore. |
| PostgreSQL 17.6 and PostgREST 14.1 | 957 requests across school year (254), beta (81), analytics (105), interventions (148), simulated AI (142) and national workflows (227). All used disposable local databases. |
| Browser build `c66bc5baaa54` | 30 pages, 165 immutable assets. Archive verification covered 1,902 files from 97 retained releases. TypeScript, shared core parity, teacher bundles, browser SDK and web asset comparisons passed. |

**Separate two-school exercise.** The [four-subject runner](../scripts/run-four-subject-staging.py) creates its own database and loopback browser build, here `a41fcce8b37d`, with local Auth, PostgreSQL, PostgREST, file storage, mail capture and 46 local Edge bundles. It uses fictional identities and synthetic curriculum. The local sign-in flow omits the hosted security challenge.

All 39 groups passed with 12 accounts across two schools. English, Physics, Algebra and Armenian produced 24 completed learning sessions, two preserved control sessions, 50 distinct answers, eight submissions and eight published reviews. Independent SQL checks matched the activity and recommendation records. The runner confirmed all Auth sessions closed and removed the test environment.

### Reproduce locally

Use separate clean checkouts for the release runner and the two-school runner. Both need local infrastructure. See the [release prerequisites](phase-2-local-release-20261214.md#reproduce-locally) and [local integration setup](phase-3-integration-usability-20261214.md#verification). For the demonstration alone follow the [short setup](phase-5-presenter-20261214.md#before-sharing-your-screen).

```sh
npm ci
npm test
npm run typecheck
npm run check:core-parity
npm run check:teacher-bundle
npm run check:browser-sdk
npm run check:web-assets
node scripts/check-browser-qa-triggers.mjs
node scripts/check-grade7-pilot.mjs
node scripts/check-grade7-pilot.mjs --present
node scripts/check-local-release.mjs --plan
node scripts/check-local-release.mjs --run
```

With Deno 2.5.6 and the dependencies cached, check the four entrypoints. For the optional local services test use a clean, private evidence directory outside the repository. Keep raw diagnostics private.

```sh
deno check --no-remote --no-lock supabase/functions/get-teacher-dashboard/index.ts supabase/functions/get-teacher-student/index.ts supabase/functions/academic-year-workspace/index.ts supabase/functions/institutional-beta/index.ts
npm run build:web
python3 scripts/run-four-subject-staging.py --evidence-dir "$(mktemp -d)"
```

## Phase 6 handoff

1. **Start with service recovery when scheduled.** Check the live project plan, resource limits, database latency, provider support status and [sign-in incident](auth-timeouts-20261213.md). Verify the installed [Sprint 18 lock revision](sprint-18-auth-locks-20261213.md#release-and-recovery) from the database. A source merge does not establish that the SQL was run. Confirm a real authorized sign-in, role selection and learner load. A green status panel or plan upgrade alone cannot establish recovery.
2. **Reconcile the candidate with production.** Review main and any intervening work. Verify the target SDKs for 39 major-only imports. Compare all affected deployed function bundles with the chosen source, including both teacher consumers. Verify real pending admissions, scheduled workers, provider delivery, monitoring and responsible operators. Record and test a restorable backup. Stop for drift, conflicting writes, unresolved access, unexpected data or an unverified restore.
3. **Release only under separate authority.** Confirm a clear release window and required CI including Platform release checks. Verify the deployment check independently. Reconcile applied SQL with the reviewed plan before any change. Obtain approval for each production operation. Verify installed database and service versions before enabling discovery, read back every changed dependency, verify both domain aliases and check the selected workflows. If verification fails, stop activation and follow the approved recovery plan. Hiding a feature does not undo installed triggers or existing writes.
4. **Keep classroom approval independent.** Complete [Algebra and Armenian content review](phase-45-review-mastery-20261214.md#before-a-school-pilot) and [English and Physics qualification](phase-4-grade-7-20261214.md#what-would-change-the-decision). Resolve the 18 excluded Physics guide versions. Observe students and staff using the verified courses and record accessibility and usability decisions separately. Sprints 20–22, live AI 25.7 and production capacity work 26.7 stay postponed.

**QA review.** The trigger checker passed for 12 tracked browser workflows and the shared queue for 20 designated workflows. Eleven tracked workflows reference changed teacher dependencies. Sprint 14D also matches the shared directory. Teacher performance and teacher loading rollout exercise the dashboard separately. No production selector, navigation or fixture expectation changed. Recompute coverage against the complete release diff when the target revision is chosen.

Affected production QA: mobile browser, teacher feedback, resource assignments, English Units 1–3, Physics Chapters III–VI, Sprint 14 actions, Sprint 14D analytics and the separate teacher performance and loading checks.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
