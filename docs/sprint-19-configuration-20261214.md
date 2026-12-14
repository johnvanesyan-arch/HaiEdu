# Sprint 19 school configuration review

14 December 2026 UTC · Local rehearsal with synthetic institutions

The [configuration service](../supabase/releases/sprint-19/01-configuration.sql) records a school's review of the active academic year and its subject classrooms. It reads the authenticated administrator, school, year, assignment, approved seats and publication data from existing records. It never enables a school, enrolls anyone, confirms curriculum quality or authorizes external adoption. Every response has `launchAllowed: false`.

## School checklist

1. Confirm that the school name and generated code match the institution's register. Complete the initial administrator and teacher invitation process with the intended recipients. Verify the administrator's second factor and the teacher's active subject grants. Retain school records in the institution's approved system.
2. Check the active school year, its dates and the approved class register. For an existing school, complete the [reviewed classroom and roster mapping](sprint-18-5-mapping-20261214.md) first. The year service must be enabled for the exact school. A missing, disabled, ambiguous or out-of-date year prevents configuration review. [Support](sprint-19-support-20261214.md) remains available for setup issues.
3. For each class, check the subject, programme, teacher responsibility and intended units against the approved curriculum release. Resolve disputed teaching claims through the [handover process](sprint-18-5-classrooms-20261214.md). Publishing a unit or deciding a teaching claim is a separate operation.
4. Compare the number of approved subject placements with the number of eligible enrollments. Reconcile these counts with the original register. A placement by itself confers no subject rights. A registered student with no approved subject sits outside the reviewed cohort. The service cannot discover a learner who was omitted from the school register or never approved for a subject.
5. Resolve any missing items using the corresponding school workflow, then refresh. Record the review only when the displayed information matches school records. Place the review on hold if anything is uncertain. A hold is an administrative decision and does not interrupt lessons or change accounts.
6. Repeat the check after changing the year, roster, teaching assignment, grant or curriculum. Review a changed configuration again. A held review stays held until a new eligible review is recorded. Use separate privacy, support, provider, deployment and owner acceptance checks before considering a real pilot.

## Reading the result

Each route represents one classroom, programme and release. The release identifies its active units explicitly. Multiple disjoint releases may serve one classroom. The same classroom counts then appear on more than one row. Count seats once per class. An overlap or incomplete unit binding blocks review. The service checks publication and assignment identity only. Content quality, calibration and learner outcomes have their own evidence.

| Missing item | What to check |
| --- | --- |
| `classroom` | Create the missing subject classroom, or review a discrepancy between the approved class, grade and subject and the existing classroom. |
| `teacher` | Check the teacher's active account, school membership, subject authorization and exact dated assignment. Resolve duplicate responsibility before review. |
| `claim` | Resolve the active teaching claim. |
| `release` | Check publication status, effective dates, release identity, unit records and active unit bindings. Resolve inconsistent claims or missing unit snapshots. |
| `roster` | Check for an empty subject group, missing approval, invalid placement or ineligible student. Keep suspended accounts suspended. |
| `enrollment` | Reconcile each approved subject placement to exactly one active, eligible seat and each active seat to its original authorization. Wait for delivery or resolve an unexpected enrollment before retrying. |

`reviewable` reports whether the current academic checks passed. `status` is `unreviewed`, `reviewed`, `stale` or `held`. A changed school configuration or inactive reviewer can make a recorded review stale even if classroom totals have not changed. A point-in-time review does not freeze the school. Refresh to see later changes.

## Service and data boundaries

The [command adapter](../supabase/functions/institutional-beta/commands.mjs) supplies the verified actor and session separately. Only an active school administrator with a live AAL2 session and the exact school membership can read, review, hold or replay a decision. The database checks authority before and after each operation. A platform support role cannot make a school decision.

| Action | Required fields in addition to `action` and `schoolId` |
| --- | --- |
| `configuration` | None |
| `reviewConfiguration` | The returned `revision` and a fresh `requestId` UUID |
| `holdConfiguration` | The returned `revision` and a fresh `requestId` UUID |

Writes serialize with school-year changes and compare the precise preview revision. The private digest covers the active school and year, classroom, teacher and grant evidence, curriculum release and unit identities, approved intentions, actual seats and their matches. A review with missing items is refused. A hold can be recorded for an incomplete configuration. After an uncertain response, retry the exact decision with its original request UUID. An identical retry returns the current snapshot and cannot undo a later hold. A changed payload using the same ID, an outdated revision or a conflicting decision requires a fresh review.

The private, append-only decision log retains the school, year, administrator and membership identifiers, decision number, request UUID, timestamp, decision, revision, digest, missing items, route identities and aggregate counts. It omits copied display labels, learner identifiers, teacher identifiers, answers and contact information. The administrator identifiers and school evidence require restricted retention. Row security is enabled. Direct application access is denied, including for the service role. Only the service role can execute the public procedure among API roles.

## Verification

Run from the repository root after installing dependencies. The second command requires a local Docker socket and cached `postgres:17.6` image. It starts a disposable cluster with no external network or published port.

```sh
node --test tests/beta-configuration.test.mjs
node tests/beta-configuration-concurrency.mjs
```

- All 20 [local service tests](../tests/beta-configuration.test.mjs) passed. They cover role, school and year restrictions, expired authority, replay, immutable decisions, two subjects, independent schools, ambiguous and missing release evidence, roster changes and a teacher handover that preserved counts.
- All five [PostgreSQL groups](../tests/beta-configuration-concurrency.mjs) passed. Four covered concurrent actions, including a session expiring while its request waited. The roster test began with two approved seats and added 128 synthetic learners with the same display name. Fulfillment ran in batches of 50, 50 and 28. Only the completed roster matched all 130 approvals. This check did not measure production capacity.
- The [full database exercise](../tests/beta-support-full.mjs) checked incomplete and reviewed configurations, then restored the decision and its replay behavior in another PostgreSQL cluster. No hosted school or deployment was used.

Production QA not run (paused by owner).
