# Stage 2 review: Sprint 18.5 school years

Date: 25 December 2026. Status: **reviewed, not released.** Nothing changed on production. John decided the same day: see [School years](school-years-20261225.md), released later that day.

Reviewed: `codex/sprint18-5-year-lifecycle` at `0fe3f0ca`, against `main` at `309bdbbd`. All tests used made-up schools on a disposable local database. Production was only read, as counts.

## What it is

About 4,090 lines of database code, 1,930 lines of page code and 280 lines of server code. It covers seven jobs: preparing and activating a year, moving pupils up, generated class names with a dispute page, automatic subject enrolment, transfers and departures, results by year, and school-assisted account recovery.

## What works

- It installs on today's database, including every package released up to 25 December. While it is off, the released handover still works.
- Its two full-schema rehearsals pass on both the December and today's database. Its 159 focused tests pass on its own branch.
- Its three main screens do not scroll sideways at 1280 or 390 pixels, or at 320 pixels with 200% text.

## Findings

| # | Finding | How it was checked |
|---|---|---|
| 1 | In a school switched to 18.5, the released class handover opens its preview and then refuses the change (`assignment_identity_changed`) | Run locally |
| 2 | 18.5 has its own handover. It starts only from another teacher's competing claim, creates a new teaching record and new enrolments, and refuses while a pupil has unfinished work. The released one keeps the record and allows unfinished work | Run locally; code |
| 3 | After a released handover, a school cannot be switched on with the class's true creator. It is accepted only if the new teacher is recorded as the creator | Run locally |
| 4 | None of the 6 open classes on production can be switched on: their teaching records have no end date, which the check requires | Production counts; code |
| 5 | A new pupil who joins by invitation gets the class but no place in the school year. The next-year review leaves them out without a warning | Run locally |
| 6 | 18.5 alone has no screen or service for giving a new pupil a place. That arrives in Sprint 19 | Code |
| 7 | Automatic enrolment needs a scheduled job, and account recovery needs a real provider connection. Neither exists on production | Sprint documents |
| 8 | Merging the branch conflicts in 49 files, including the redesigned school admin page, the teacher page and student Home | Trial merge, not kept |

## What schools need now

- Production has 2 schools, 3 active pupils and 3 active teachers. Published programmes exist for grade 7 only, so nobody can be moved up to grade 8 yet.
- Both school years end around 1 June 2027.
- The released pages can start a new year without 18.5. In the local test the admin opened the year, a teacher opened a class, and an existing pupil accepted an invitation with the same account and membership.
- Two limits of the released way: a year cannot be prepared before its first day, and every pupil needs a new invitation for every class.

## Dependencies

Sprints 23, 24 and 24.5 read tables and checks that 18.5 creates. They cannot be released as they stand without part of it. They use little of it: the school's year switch, the class list and one check of the signed-in person. In the code these look replaceable with today's tables; that was not tried.

## Not checked

- Merged pages, because the branch was not merged
- Armenian wording
- Speed with real numbers of pupils
- A signed-in check on production

Production QA not run (paused by owner). Affected production QA: none; this is a document.

Owner usability acceptance: not given.
