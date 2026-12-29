# Physics 7 Unit 1 together with other learning: lock fix, 29 December 2026

**Installed on production on 29 December 2026, 09:30 UTC, with John's approval.** The functions were read back and match. No pupil has used them on production yet, and simultaneous use there is untested.

## Problem

Physics 7 Unit 1 is the only published course that still uses the older session format. The [start fix](final-check-start-locks-20261229.md) left it out. Reading its functions showed that the problem is wider than starting:

- starting the starting check, practice, a final check or a review,
- opening a question, getting help, and saving an answer

all took the platform-wide exclusive lock, and each answer took it several times. The lock does not wait. While any other pupil has a request open, a Unit 1 step is refused, and while a Unit 1 step runs, everyone else's requests are refused, in every subject.

This was reproduced locally. How often it happens on production was not measured, and no production logs were read. Production has 14 Unit 1 sessions, the latest from 24 December.

## Options compared

| | Narrow the lock (chosen) | Move Unit 1 to the newer format |
| --- | --- | --- |
| Questions, scoring, pass rules | Unchanged | New release and new pass-rule records, which need John's decisions |
| Existing sessions and results | Unchanged | A mapping for 14 saved sessions and any later course work |
| Size | Six functions, three small helpers | Content release, review and acceptance |
| Leaves behind | Two session formats to maintain | One format |

Narrowing is recommended first, because it removes the refusals without touching learning criteria. Moving Unit 1 stays possible later and is not made harder by this.

## Change

[forward.sql](../supabase/releases/legacy-learning-locks-1/forward.sql) changes six functions and four recorded binding hashes, and adds three internal helpers.

| Request in a registered older course | Before | After |
| --- | --- | --- |
| Start, open, get help, answer, finish | Platform-wide, exclusive | Own programme shared, plus the pupil's own lock |
| Practice sessions and questions, and advice events, which the Edge Functions write directly | Platform-wide, exclusive | Own programme shared |

- An older session has no assessment policy. Its programme now comes from the course's registration, which can be added but not changed or removed. Course, release, unit code and programme must all agree, otherwise the exclusive lock stays.
- The rule uses that registration, not a subject, grade or course code, so it applies to any registered older course.
- The installer stops if any changed function, any of nine guard functions or the needed triggers differ from the tested versions. The six functions match the live versions read on 29 December.
- No table, content, scoring, learner data, Edge Function or page changes.

## Local evidence

[The regression](../tests/legacy-learning-locks-integration.py) uses an owned PostgreSQL 17 stack with an [invented older course](../tests/fixtures/final_check_course.py) and the released packages up to the start fix. It makes the same database calls and direct writes as the Unit 1 Edge Functions. The Edge Functions themselves were not run.

| Check | Before | After |
| --- | --- | --- |
| Nine kinds of step while someone else's page is open | All 9 refused | All 9 accepted |
| Six pupils start together | 5 refused | See next row |
| Six pupils do a whole course (failed final check, review, pass) while three work in another course | Not run | 0 refused |

It also checks:

- each of those six pupils saves exactly the same answers, scores, skill levels, advice and results as one pupil working alone before the change;
- a pupil who starts or answers four times at once gets one check, one answer and one review;
- eight kinds of write and a curriculum change of the same programme exclude each other in both orders; another programme is not held up;
- another pupil's, unknown and disagreeing requests keep the exclusive lock, and foreign requests are still denied;
- a failed install changes nothing, a second install is refused, and the undo is exact.

The start-fix regression, which shares the invented course file, still passes, and so do all 2,374 unit tests. The new regression also passed in the required CI job on commit `26b42110`.

A read-only check on production found that all 14 saved Unit 1 sessions match their registration, so they would use the narrower lock.

## Limits

- Practice starts are written directly, without the pupil's own lock. Two practice sessions could already be created by a very fast double start; this package does not change that.
- An unused older version of the review start keeps the exclusive lock.
- Reporting that advice was shown or clicked still takes the exclusive lock in the **newer** courses. Production has no such saved report so far. That is separate from Unit 1 and not part of this package.
- Only local tests support this. Simultaneous use on production has not been tested.

## Installation record

- At 09:29:54 UTC no request or advisory lock was open, no workflow was running, and the last learning session had started on 24 December.
- `forward.sql` ran once as migration `20261229093053`; the ledger moved from 238 to 239 entries.
- Readback at 09:33 UTC: the six functions and three helpers have the tested versions, all 78 recorded binding hashes match, browsers cannot call the helpers, and no advisory lock was left.
- All 14 saved Unit 1 sessions now resolve to one programme. The 41 learning sessions and 334 answers are unchanged.
- No production logs were read.

## Installing and undoing

Apply once, in a quiet window, after `final-check-start-1`; it stops by itself if anyone is using the platform at that moment. Undoing needs John's approval. [restore.sql](../supabase/releases/legacy-learning-locks-1/restore.sql) returns the previous versions exactly and must run before any undo of the start fix.

| File | SHA-256 |
| --- | --- |
| forward.sql | `e7b0894a0cb95dd941ce78d2b3f6be86e5d6c88370f4a9e7fcf3078ad1d05f95` |
| restore.sql | `08089d5860a0ffd2f3000d97eafe09b2e1f67056562a1c39236093af463ae53d` |

Affected production QA: none need a script change. The suites that use Physics 7 Unit 1 call these functions.
Production QA not run (paused by owner).
Owner usability acceptance: not given.
