# Student loading investigation, 13 December 2026

**Released on 13 December 2026 UTC.** Both [haiedu.am](https://haiedu.am) and [www.haiedu.am](https://www.haiedu.am) served the student loading changes from [PR #587](https://github.com/johnvanesyan-arch/HaiEdu/pull/587) at [`f5aa1d2f`](https://github.com/johnvanesyan-arch/HaiEdu/commit/f5aa1d2ff797330b90184edbdf090438f8d7d742). The [deployment receipt](evidence/student-loading-20261213.json) records the function versions, artifact digests, checks and public responses. The release did not change the database schema, settings, plan or curriculum gates. Live student latency remains to be measured.

## Where the time went

On 13 December between 06:22 and 06:24 UTC, Supabase recorded one successful lesson start taking 12.292 seconds. During the same session-start window, nine simultaneous reads took 5.062–7.010 seconds each. They started in the same second and their durations overlap. The longest read accounts for about seven seconds of wall time. Subsequent resume and launch calls took 1.069 and 1.335 seconds. The four dashboard requests ranged from 1.104 to 4.031 seconds, and three class requests ranged from 0.572 to 4.894 seconds.

The nine endpoints match the student context resolver's profile, membership, assignment, class, year, programme, release, unit and release-unit reads. Supabase's recorded upstream times were within 100 ms of the origin times on all nine. A browser download delay alone cannot explain that wait. Monitoring queries also took 13–14 seconds around the same time. These observations locate the delay in the backend but do not isolate CPU, connection scheduling or query planning as its cause.

The task inbox database call (`service_teacher_task_student_work`) returned HTTP 500 at 06:22:51 UTC. The two outer `get-student-work` requests both returned HTTP 200. The [handler](../supabase/functions/_shared/student-work-handler.mjs) can return a partial result with a source marked unavailable. PostgreSQL reported `55P03` / `curriculum_transition_busy`. The deployed [transition gate](../supabase/releases/sprint-18-managed-auth/forward.sql) requires an exclusive global gate for both inbox and activity. The previous browser launched both concurrently. The exact competing transaction was not identified.

### Database checks

- The project was healthy on the existing Free plan. From the release check at 22:49 UTC through the first log snapshot the next morning, no 402 or 429 appeared in 134 gateway and 24 function log entries. Logs overlap between services. The historical egress warning alone cannot establish current billing restrictions. Current organization usage, CPU credits and disk throughput were unavailable.
- At 06:56 UTC PostgreSQL reported 118 MB, five client connections out of 60, zero lock waiters and zero other active clients. This later snapshot cannot exclude earlier contention.
- A read-only `pg_stat_statements` sample grouped top-level statements by service name and API table patterns. The context-related group averaged 0.27 ms of SQL execution across 876,659 calls. Dashboard calls averaged 306 ms across 14,704 calls, navigation 95 ms across 22,564 calls and launch 845 ms across 34 calls. These are approximate historical groups with varying start dates. They exclude HTTP waits and do not establish per-request query times for this incident. No single missing index was demonstrated.

## Changes and measurements

| Scoped operation | Requests before → after | Peak simultaneous reads | Local median before → after |
| --- | --- | --- | --- |
| Verify one enrollment, release and unit | 15 → 3 | 9 → 2 | 208 → 150 ms |
| Resolve class labels from both membership models | 5 → 2 | 2 → 2 | 134 → 41 ms |

The comparison alternated the deployed and proposed helpers for 15 paired runs per operation on the same synthetic rows, with a 25 ms delay per HTTP request. It checked identical results using local PostgreSQL 17.6 and PostgREST 14.1. With no added delay the respective medians were 48 → 44 ms and 37 → 17 ms. The test machine was also running other checks. These timings describe the two helpers only. These trials did not measure end-to-end production latency.

- [Student context](../supabase/functions/_shared/student-learning-context.mjs) reads one student-owned enrollment and its to-one relationships, then one exact release-unit snapshot and one active teacher grant. Tenant, class, role, active dates, subject, grade, teacher access, release eligibility and frozen unit labels stay checked on each request. No completed access decision is cached.
- [Class labels](../supabase/functions/_shared/course-access.ts) load the class, subject and grade with each membership. Active institutional enrollment still takes precedence over duplicate legacy membership. Archived classes remain excluded.
- [Student work reads](../web/student-work-reads.mjs) sequence inbox and activity requests for one client. They keep only a completion signal, skip stale views and release the next read on failure. The course dashboard remains independent. Activity may appear later when the inbox is slow. Other tabs and other users can still contend for the database gate.
- Run `node tests/student-loading-postgrest.mjs` with Docker to check request counts, actual relationship names, access denial, revocation and archived classes against a disposable database. The fixture uses the repository's foreign key declarations with a minimal synthetic schema. The [Home browser regressions](../tests/browser/student-home.browser.test.mjs) hold the inbox open and check that activity waits. Both failed on the earlier browser and passed on the candidate.

## Rollout and verification

The production inventory matched the earlier readback of all 71 active bundles by version, artifact digest and gateway flag. The two changed helpers are included in 12 bundles. The nine common consumers are `get-chapter-mastery-lifecycle`, `get-mastery-check-status`, `get-remediation-help`, `get-session-item`, `get-student-classes`, `get-student-dashboard`, `start-learning-session`, `submit-answer` and `submit-mastery-answer`. The context helper also reaches `get-learning-context` and `record-recommendation-event`. The class helper also reaches `join-class`.

After approval, we compared the 12 live bundles with the previous production source, deployed all 12 and compared the 114 emitted files across those bundles byte for byte with the tested commit. Supabase omitted the same type-only import from `submit-answer` as before. All 71 functions were active, the other 59 versions and artifact digests were unchanged, and every gateway verification setting was preserved. No rate mode changed.

All five jobs passed on the [tested branch](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/49081381425) and [merged commit](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/49086825830), including isolated Chromium and Platform release checks. The merged tree matched the tested tree. Vercel moved both aliases automatically. The release marker, full asset manifest, Home and course HTML, all five changed JavaScript assets (including the queue module) and the course script matched build `271a1a6764b9433bcd998ab608443ce20dc8688976243249b1b462efc8b12bbf` on both public hosts, following the apex redirect. These public reads did not exercise a signed-in learner.

## Follow-up

Compare equivalent course, dashboard, class and inbox requests over a representative interval, including error counts, lock conflicts and median and tail latency. Revisit dashboard or launch SQL plans if the residual timings remain high. An idle interval cannot establish a speedup. The browser serializes reads within one client. Separate clients can still compete for the transition lock.

All 16 affected suites skipped on the main push. They cover Chapters II–VI, English units 1–3, mobile, resource assignments, Sprint 14 actions, Sprint 14D analytics, Sprint 15A.3 authenticated flows, teacher feedback, teacher loading and teacher performance. Six workflow dependency lists now include the shared read module. The automatic QA pause remains in place. Start with mobile and a chapter read using designated fixtures if the owner requests targeted acceptance.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
