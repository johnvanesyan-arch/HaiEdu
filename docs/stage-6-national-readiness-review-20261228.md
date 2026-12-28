# Stage 6 review: Sprint 26, national-scale readiness

Date: 28 December 2026. Status: **reviewed.** John then decided to release a corrected version: see [Decisions](#decisions). Nothing changed on production.

Reviewed: Sprint 26 as built at `f834127e`, plus the later repairs on `codex/phase5-release-preparation` (`e9c6409c`), against `main` at `fd592124`. Tests and screens used made-up schools. Production was only read, as counts and object names. No Supabase logs were read. This was the last Codex sprint without a full review.

## What the sprint contains

| Part | What it does |
|---|---|
| Regions and schools | The platform admin creates regions and links each school to one |
| Delegation | A school admin can be made a regional or national viewer for 1 to 365 days |
| Participation report | One frozen report per year: how many pupils finished at least one activity |
| Curriculum policy | Mark a release as piloted, paused, adopted nationwide or rolled back |
| Support and recovery | Counts of open support cases, forwarding them upward, and a form for recording a recovery exercise |

Its own documents call all of this a local rehearsal and tell us to leave it switched off on the live site.

## What works

- 48 focused tests pass on the sprint's own later branch.
- The administrator screens open and fit at 1280 and 390 pixels.
- Its documents report that the yearly report took under half a second for 25,000 made-up pupils in 250 schools. That run was not repeated for this review.

## Findings

| # | Finding | How it was checked |
|---|---|---|
| 1 | It has no users today. Production has 2 schools, 2 school admins and 3 active pupils. There are no regions and nobody to delegate to | Production counts |
| 2 | The report would be blank. It hides any figure below 3 schools and 20 pupils | Sprint documents; production counts |
| 3 | The curriculum policy controls nothing. "Adopt nationwide" writes a decision, but no other part of the platform reads it, so no pupil's course changes | Code |
| 4 | The recovery form does not make or check a backup. A person types in that an exercise passed, how long it took and how many tables it covered | Code; screen |
| 5 | It cannot be installed alone. It reads four things from Sprints 18.5 and 19 that production does not have, among them the support case list. School years were later built differently | Code; production object names |
| 6 | Merging the branch conflicts in 64 files | Trial merge |

## The gap it points to: backups

- Supabase's documentation says daily backups are automatic only on paid plans, and advises free projects to export their data regularly and keep a copy elsewhere. HaiEdu is on the Free plan.
- Uploaded files are never part of a database backup.
- The repository has recovery rehearsals with made-up data. It has no script or schedule that copies the live data, and no record of such a copy.
- Not known: whether John keeps a copy somewhere else.

What a loss would cost: the live database is 120 MB and holds the approved question banks, their approvals and history, all accounts and all pupil work. There are also 205 uploaded files, 37 MB.

## Recommendation

**Do not release Sprint 26.** It serves an organisation the platform does not have yet, and two of its five parts look like controls without being any.

Do this instead, in this order:

1. **Now: a real backup of the live site, and one test restore.** It protects what exists today and does not depend on growth.
2. **At about 10 schools:** reconsider regions and delegation, rebuilt on the school years that are live.
3. **At 3 or more schools with 20 or more active pupils in all:** reconsider the participation report.
4. **Leave out** the curriculum policy, unless it is connected to what pupils actually see, and the recovery form.

The figure of 10 schools is a judgement, not a measurement.

### Backup options

| | Option | For | Against |
|---|---|---|---|
| A | Paid Supabase plan | Daily copies kept 7 days, no work for John; also raises the usage limits the project has already passed | Monthly cost; files not included; the copies stay with the same company |
| B | A weekly encrypted copy made by our own script | No plan change; a copy outside Supabase; can include files | Needs database access stored as a secret and a safe private place for pupils' data; each copy uses some of the monthly transfer allowance |
| C | A copy made by hand | Nothing to build | Easily forgotten; needs a password typed in |

**I recommend A before the first real class starts, because it is the only option that does not depend on someone remembering or on a script that can fail unnoticed.** B is worth adding later for the files. Until then the risk stays open.

## Decisions

- **Backups:** on 28 December 2026 John postponed them until he takes the paid Supabase plan (option A). No date is set. Until then the live site has no known backup. When the plan is active: check that daily copies appear, make one test restore into a separate project, then decide about the uploaded files.
- **Sprint 26:** John did not accept the recommendation. On 28 December 2026 he decided to release it with the necessary corrections. The corrected version is described in [Regions and the yearly report](regions-yearly-report-20261228.md).
