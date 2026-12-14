# Sprint 18.5 school and year analytics

14 December 2026 UTC · Local candidate · Synthetic evidence only

The [history service](../supabase/releases/sprint-18-5/11-history.sql) follows steps 07 and 10 of the year package. It implements [policy sections 10 and 11](academic-year-rollover-localization-policy.md#10-role-specific-interface-policy). It neither backfills evidence nor grants classroom access. Installing it leaves school enablement unchanged.

## Selecting a report

The authenticated [command adapter](../supabase/functions/academic-year-workspace/year-commands.mjs) supplies the verified actor and session. The `analytics` action takes `schoolId`, `yearId` and a zero-based `offset`. Only the server role can execute the database service. Each request validates the account and live session, including the school administrator's second factor, then checks the requested scope.

- With a null year the result contains `years` visible to that actor. Staff must select a school through the adapter. A student may set both selectors to null to discover their own records across schools.
- With a school and year the result contains `rows` for that pair only. A year is marked `current` only for an active membership and the school's active year. Every report is read-only. A year without qualifying evidence returns an empty list.
- Both lists have pages of 20 with `hasMore` and a validated offset from 0 through 100000. The next page uses the prior offset plus 20. Ordering uses stable identifiers to break ties. These are live reads. Refresh from the first page if new sessions arrive while paging.

## Access and meaning

| Role | Permitted evidence |
| --- | --- |
| Student | The verified actor's own sessions tied to their original student membership. A published placement can also expose the year's label when there are no sessions. |
| Teacher | A currently authorized subject and the teacher's own assignment. A handover removes the old teacher's current view. After year closure each eligible teacher sees their own assignment's segment. |
| School administrator | Summary counts by exact classroom and assignment inside the selected school and year. |

A confirmed withdrawal or transfer must end the membership and leave a matching immutable departure record with the same effective time. A former student can then select their personal evidence under `history` even while the former school year is still active. A new school sees none of that other school's records. Without an active school, the existing access hint can return only the actor ID and `historyOnly: true`. The hint cannot select an institutional workspace. Disabled schools, draft years and ended memberships lacking the official departure record confer no access through this service.

Each row resolves the original enrollment, student, school, year, class, teacher assignment, grade, subject programme, curriculum release, assessment blueprint and unit. The release's unit snapshot supplies the title. A recorded governed unit must match the blueprint. Sessions must start inside the year, enrollment, assignment and student membership windows. Unbound or contradictory evidence stays out of the report. The query never infers a missing association from today's roster or an identically named classroom.

- `sessions` counts all qualifying sessions, including unfinished and abandoned work.
- `completed` counts qualifying completed sessions with a completion timestamp.
- `mastered` counts completed, passed mastery checks supported by an exact completed passing attempt for that session. A learner can have multiple passes. This count does not establish new-year mastery or the number of distinct learners.

Reports contain no student names, participant IDs, individual scores, answers, learning-session IDs or attempt details. Small classes can produce counts of one. These summaries are restricted to the authorized audience. The service does not offer a cross-year comparison.

## Rehearsal

Run from the repository root with the local dependencies available.

```sh
node --test tests/year-analytics.test.mjs
```

All 12 [integration tests](../tests/year-analytics.test.mjs) passed. They use the real service functions with PGlite and [reduced evidence columns](../tests/fixtures/year-analytics-columns.sql). The cases include two schools, exact and contradictory bindings, multiple releases of a unit, bounded paging, a teacher handover, year closure, withdrawal, a two-administrator transfer, an empty placement history, mismatched identities, insufficient administrator assurance and denial of browser-role calls. The learner's past pass count remained visible after closure while the new year's results stayed empty.

The separate [full application-schema rehearsal](../tests/year-transition-full.mjs) exercises the same services against the application tables and synthetic provider identities. It covers existing diagnostic records, assignment changes, personal history after transfer and exclusion of unrelated learner activity. The small fixture supplies the completed and passed mastery examples. No real accounts or provider login flow were used. Production QA remains paused by the owner.
