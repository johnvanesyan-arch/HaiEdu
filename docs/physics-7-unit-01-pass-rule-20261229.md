# Physics 7 Unit 1 final check: new pass rule — 29 December 2026

**All four steps are done on production with John's approval. The new rule has been in force since 30 December 2026, 05:08 UTC.** A check started from then on uses it.

## The rule

Owner decision I-2 of 20 November 2026, approved then for rehearsal only.

| | Earlier rule | New rule, in force |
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

The functions are `get-mastery-check-status`, `start-learning-session`, `submit-mastery-answer`, `get-student-dashboard`, `get-teacher-dashboard`, `get-teacher-student` and `get-school-performance-analytics`. Step 2 must not come before step 1: the new functions refuse to work without the record.

[deactivate.sql](../supabase/releases/physics-7-u01-pass-rule-1/deactivate.sql) returns to the earlier rule at any time. [restore.sql](../supabase/releases/physics-7-u01-pass-rule-1/restore.sql) removes everything, but only if the new rule was never in force and the functions were returned first.

## Installed on production, 29 and 30 December 2026

**Step 1.** `forward.sql` ran once, as migration `20261229212343`. The recorded text matches the tested file. Both rules are recorded and the earlier one, `phy7-u01-v1`, is in force. The course-page function has the tested checksum.

**Step 2.** Before the deployment, all seven functions matched `main`. Afterwards, every file read back from the server matched the repository. Each function answers a preflight request and refuses a request with no sign-in.

| Function | Version | Bundle SHA-256 |
| --- | --- | --- |
| `submit-mastery-answer` | 22 → 23 | `d566898e25513d2b853d086ceb28a7419198112aed65ad9ae097f6c3c5191513` |
| `get-mastery-check-status` | 27 → 28 | `1d34504426349b42b6f039d3a57e870a22ae148cab5151c56a54ac20973a84b3` |
| `start-learning-session` | 41 → 42 | `b698b5217f757f1bdc177e35c234398e8be08e94e606076c8de6f524c099c694` |
| `get-student-dashboard` | 37 → 38 | `b8104d215314dc48f95d076565349590fcad611ca4b132ca2f4f4d9cb776550c` |
| `get-teacher-dashboard` | 36 → 37 | `13d1d27804c051e664fc60042033921bc9f789a53e5c5fa00cca6c19d004317e` |
| `get-teacher-student` | 28 → 29 | `1ce9305c2ff0c31ed6a5e677f13f852bc5886f6844854f565f0a4f0df6df867d` |
| `get-school-performance-analytics` | 12 → 13 | `d196b56e64623ab8687beb2f4d06914f5e16ea398cf8546d03f9d5ac38db5a7c` |

**Step 3.** [PR 655](https://github.com/johnvanesyan-arch/HaiEdu/pull/655) was merged at 22:28 UTC as `dc96f4470d83e9736682af05510945c2268b3624`. The required CI checks passed on the merged branch and again on `main`. `haiedu.am` and `www.haiedu.am` have served that commit since 23:06 UTC, and the ten changed page files match the repository.

After all three steps there were still 41 learning sessions, the Unit 1 session records were unchanged, and no final check was open. No Supabase logs were read.

**Step 4.** John approved the switch on 30 December, after seeing that a pupil equally strong in everything is estimated to pass less often (73% before, 66% after; simplified calculation from November). `activate.sql` ran once, as migration `20261230050858`; its recorded text matches the tested file. Read back afterwards: `phy7-u01-i2-v1` is active with the tested fingerprint, the earlier rule stays in the log, and the 41 sessions and the Unit 1 session records are unchanged. No final check was open. The four pupil functions answer.

No signed-in page was opened as part of these checks, and no pupil has used the new rule yet.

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

**Production, read-only.** The course-page function matches the tested one by checksum. Step 1 refuses to run if it differs. No pupil has finished a Unit 1 final check: the only completed one is a synthetic QA record. No Supabase logs were read.

## Effects to know

- **A pupil can pass knowing nothing of S07.** That is the decision; the result still shows it.
- **Some pupils who pass now would fail.** With both S07 answers right and 14 of 18 on the rest, a pupil has 16 of 20.
- The database keeps the whole-check figure as well: 15 of 20 is saved as 75% beside the deciding 83%. Reports outside the changed pages that read only the old field would show 75%.
- The pass rule on the page is four sentences long, because it is John's approved wording.

## Not covered

- Sign-in, access checks, the choice of question set and the separate grading function were stand-ins in the rehearsal.
- Teacher and school-admin results were tested through their calculations, not by opening those pages with this data.
- On the live site, no signed-in page and no final check has been tried with the new functions.

| File | SHA-256 |
| --- | --- |
| forward.sql | `9f2ae6adb334e26738b5c92e31685be5ab087c6948920abf5a9cb525ad2e572e` |
| activate.sql | `344fb13f81ff5e5bd7ce69f971516e1f3bcc0c103600e9fc5c1308ee99beb705` |
| deactivate.sql | `01f97fc26acd3e4266040d104baa6353ffac0c8cee4aca82bd5427cea57afc41` |
| restore.sql | `a0e06dbdb7943b704e4e8ac185817418f634d1bc22b4982c0fc46a7100827f46` |

Affected production QA: the Chapter III to VI read checks (shared server code; trigger lists updated, their checks need no change). The Chapter II read check, the teacher-feedback check and suites that watch all pages are also triggered by the changed browser files. Production QA not run (paused by owner). Owner usability acceptance: not given.
