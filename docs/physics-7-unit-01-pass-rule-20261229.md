# Physics 7 Unit 1 final check: new pass rule — 29 December 2026

**Prepared and rehearsed on a throwaway database. Nothing is installed or deployed.** The live site keeps the earlier rule. Each of the four steps below needs John's approval.

## The rule

Owner decision I-2 of 20 November 2026, approved then for rehearsal only.

| | Now | After the switch |
| --- | --- | --- |
| Questions in the check | 20, two per skill | Same 20 |
| To pass | 16 of 20, and at least one right in all ten skills | 15 of 18 on S01–S06 and S08–S10, and at least one right in each of the nine |
| S07 (simple unit conversions) | Can fail a pupil | Shown separately, does not decide |
| To start the check | All ten skills ready | The same nine skills ready |
| Review after a failure | May target S07 | Never targets S07; the whole-unit review still includes it |

The threshold stays 80%; of 18 questions that is 14.4, so 15 are needed (83%). The practice suggestion for S07 stays. The separate no-hint readiness question is undecided and is not included.

## Why this needs four steps

Unit 1 uses the older format, whose rule is written into the server functions. The change moves the rule into a fixed record, and each check saves its rule when it starts and is scored by that rule. A check that is open during the switch is therefore finished under the rule it started with.

| Step | What it does | Effect for pupils |
| --- | --- | --- |
| 1. [forward.sql](../supabase/releases/physics-7-u01-pass-rule-1/forward.sql) | Records both rules; the earlier one stays in force. Updates the database function behind the course page to read them | None: same page data |
| 2. Seven server functions | Read the rule from the record | None: same rule |
| 3. Pages | Show the wording and score that belong to the rule | None: same wording |
| 4. [activate.sql](../supabase/releases/physics-7-u01-pass-rule-1/activate.sql) | Adds one line that puts the new rule in force | New checks use the new rule |

The functions are `get-mastery-check-status`, `start-learning-session`, `submit-mastery-answer`, `get-student-dashboard`, `get-teacher-dashboard`, `get-teacher-student` and `get-school-performance-analytics`. Step 2 must not come before step 1: the new functions refuse to work without the record. Before deploying, compare each deployed function with the repository.

[deactivate.sql](../supabase/releases/physics-7-u01-pass-rule-1/deactivate.sql) returns to the earlier rule at any time. [restore.sql](../supabase/releases/physics-7-u01-pass-rule-1/restore.sql) removes everything, but only if the new rule was never in force and the functions were returned first.

## Rehearsal

[The test](../tests/physics-7-u01-pass-rule-integration.py) ran the unchanged packages on a throwaway PostgreSQL 17 database, with invented questions and pupils. The four real server functions of the pupil pages started and scored the checks and reviews.

| Area | Confirmed |
| --- | --- |
| Earlier rule | S07 is needed to start. 15 of 20 with no S07 answer right fails |
| Step 1 | A failed install leaves nothing. The page and the rule stay as they were |
| Pass limit | 15 of 18 passes with no S07 answer right. 14 of 18 fails with both S07 answers right. A counted skill with none right fails |
| Starting | Opens without S07 |
| Work open during the switch, either way | Finished under the rule it started with |
| Attempts | Used attempts and owed reviews stay. Three failures still end the attempts. No question repeats |
| Result | The pupil and the result history show 15 of 18 (83%), with S07 beside it |
| Safety | A changed saved rule is refused and nothing is scored. The site's functions can read the rules but cannot switch them |
| Separation | A second school works the same. Another course is unaffected |

**Pages.** The final check, assessments, unit, progress and course pages were opened with invented data at 1280 and 375 pixels, and at 375 with 200% text: no errors and no sideways scrolling. This found three problems, now fixed: the long rule was printed twice, it was squeezed into a narrow column, and S07 was marked confirmed after a pass it did not decide.

**Production, read-only.** The course-page function matches the tested one by checksum. Step 1 refuses to run if it differs. The deployed server functions have not been compared yet. No pupil has finished a Unit 1 final check: the only completed one is a synthetic QA record. No Supabase logs were read.

## Effects to know

- **A pupil can pass knowing nothing of S07.** That is the decision; the result still shows it.
- **Some pupils who pass now would fail.** With both S07 answers right and 14 of 18 on the rest, a pupil has 16 of 20.
- The database keeps the whole-check figure as well: 15 of 20 is saved as 75% beside the deciding 83%. Reports outside the changed pages that read only the old field would show 75%.
- The pass rule on the page is four sentences long, because it is John's approved wording.

## Not covered

- Sign-in, access checks, the choice of question set and the separate grading function were stand-ins in the rehearsal.
- Teacher and school-admin results were tested through their calculations, not by opening those pages with this data.
- Nothing was run on the live site.

| File | SHA-256 |
| --- | --- |
| forward.sql | `9f2ae6adb334e26738b5c92e31685be5ab087c6948920abf5a9cb525ad2e572e` |
| activate.sql | `344fb13f81ff5e5bd7ce69f971516e1f3bcc0c103600e9fc5c1308ee99beb705` |
| deactivate.sql | `01f97fc26acd3e4266040d104baa6353ffac0c8cee4aca82bd5427cea57afc41` |
| restore.sql | `a0e06dbdb7943b704e4e8ac185817418f634d1bc22b4982c0fc46a7100827f46` |

Affected production QA: the Chapter III to VI read checks (shared server code; trigger lists updated, their checks need no change). The Chapter II read check, the teacher-feedback check and suites that watch all pages are also triggered by the changed browser files. Production QA not run (paused by owner). Owner usability acceptance: not given.
