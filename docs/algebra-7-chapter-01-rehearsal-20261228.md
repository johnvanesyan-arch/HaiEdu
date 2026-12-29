# Algebra 7 Chapter 1 final check: rehearsal of the release step — 28 December 2026

**Result: the release step works. A separate problem in starting final checks must be fixed before a class uses one.**

John approved this rehearsal: 16 questions per form, three forms, 80% to pass. It ran on a throwaway database on the build machine, with the same Postgres version as production, real local sign-in and the released database packages. All 80 course questions and 48 final-check questions were invented. Production was only read. No Supabase logs were read.

## What was rehearsed

One transaction adds version 2 of the course parts inside the current pilot release:

- 48 new questions in three protected forms, using the question families already in the release;
- a new rule set and version 2 of the starting check and practice, with the same questions;
- the final check, and a 12-question review drawn from practice;
- retirement of the three version 1 records.

It took about one second. It changes four existing records: the three version 1 records and the pointer to the active rules. Everything else is added.

## Results: 39 of 39 checks passed in the final run

| Area | Confirmed |
|---|---|
| Safety | A failure at the last moment leaves every row unchanged. A second run is refused. Undo works until a pupil uses the new version, then refuses. A corrected package installs after an undo. |
| Pupils already in the course | Their starting check and practice still count. Work left open before the update can be finished. A page opened earlier gets a refusal, not wrong content. |
| Starting the final check | Refused without the starting check and before the required skills are ready. Lesson 1.6 is not required. |
| Scoring | 13 of 16 passes. 12 of 16 fails. 14 of 16 fails when both answers for lesson 1.1 are wrong. |
| After a fail | A 12-question review is required, then an unused form. Three attempts at most. |
| Separation | The two test schools' class lists and final-check records stay separate. |
| Later full release | Accepted with version 1 retired, refused if a version 1 part is left active. For this check one status guard was switched off inside a cancelled transaction. |

## Problem found: pupils who start together are refused

A final check with protected forms can start only when no other protected learning action is running on the whole platform. Otherwise the database refuses at once.

| Test | Result |
|---|---|
| Six pupils start the final check at the same moment | One starts, five are refused |
| The same, with the retry already used for staff actions | Two runs: three of six and two of six are still refused |
| Another pupil opens questions while one pupil starts | Two runs: 9 of 10 and 9 of 11 requests refused |

- **Already on production.** The lock function there is identical, and eight final checks use protected forms: Physics 7 Units 2 to 6 and English 7 Units 1 to 3.
- **What the pupil sees:** a general "not available now, try again" message with no retry button. The learning functions do not retry by themselves.
- **Not measured on production.** These are deliberate collisions on a fast local machine. How often it happens in a real class is unknown. A class told to start together is the worst case.

**Update, 29 December 2026:** a [fix is installed on production](final-check-start-locks-20261229.md); use by several pupils at once is tested only locally. It narrows the lock instead of waiting.

**Recommendation:** fix this before Algebra or any class uses final checks. The start should wait briefly for its turn instead of refusing. The lock should also cover less than the whole platform if that proves safe. This needs its own database package and John's approval.

Scripts and output of the final run: [rehearsal files](evidence/algebra-7-u01-rehearsal/).

## Not covered

- The web pages and Edge Functions were not run; the pupils called the released database functions directly.
- Teacher and school result pages were not opened with the new final check.
- The content approval service was not part of the rehearsal.
- The real package needs its own checks against the live course.

Affected production QA: none. Production QA not run (paused by owner). Owner usability acceptance: not given.
