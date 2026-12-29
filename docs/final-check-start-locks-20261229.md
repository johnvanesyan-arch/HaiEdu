# Starting final checks together: lock fix, 29 December 2026

**Installed on production on 29 December 2026, 07:01 UTC, with John's approval.** The functions were read back and match. No pupil has used them on production yet, and simultaneous use there is untested.

## Problem

The [Algebra 7 rehearsal](algebra-7-chapter-01-rehearsal-20261228.md) found that when six pupils start a final check together, five are refused. The cause is in the shared database functions, not in the Algebra content.

1. **Final checks.** Every start took the platform-wide exclusive lock, because it updated counters shared by all pupils. The lock does not wait: any other open request refuses the start, and a running start refuses other requests.
2. **Recordings and shared texts.** The same lock was taken to start any learning that has them, to open a question or ask for help in it, and at every step of playing a recording. On production this covers English 7 Units 1 to 6 in all modes, so it is wider than final checks.
3. **A queue behind it.** Checking a course locked its question set for update, so pupils opening the same course waited for one another. The regression for the first two points exposed this.

These refusals were reproduced locally. How often they happen on production was not measured, and no production logs were read.

## Change

[forward.sql](../supabase/releases/final-check-start-1/forward.sql) changes six function bodies and two recorded binding hashes.

| Request | Before | After |
| --- | --- | --- |
| Start a final check whose forms are already registered | Platform-wide, exclusive | Own programme shared, plus the pupil's own lock |
| Start, open or get help in learning with recordings or shared texts | Platform-wide, exclusive | Same as above |
| Play a recording | Platform-wide, exclusive | Same as above |
| Check a course's question set and forms | Update lock, one at a time | Share lock, together |

- Forms are registered once and that record cannot change. Later starts now skip the shared counters, because nothing is left to protect.
- Every edit of a question set or form still needs the exclusive lock, so it cannot overlap a start.
- The installer refuses to run if any changed function, any of eight guard functions or the needed triggers differ from the tested versions.
- No table, grant, content, learner data, Edge Function or page changes. The behaviour is the same for every subject and grade.

**Why not wait or retry instead.** Waiting while already holding the shared lock can deadlock. Retrying in the Edge Functions was measured in the rehearsal for staff requests: two or three of six pupils were still refused.

## Local evidence

[The regression](../tests/final-check-start-integration.py) uses an owned PostgreSQL 17 stack, two [invented courses](../tests/fixtures/final_check_course.py) (one with recordings and a shared text) and the released database packages up to regions. It passed twice in its final form.

| Check | Before | After |
| --- | --- | --- |
| Six pupils start together, plain course | 5 refused | 0 refused |
| Six pupils start together, course with recordings | 5 refused | 0 refused |
| Start, open a recording question or play it while someone else's page is open | Refused | Accepted |
| Twelve pupils in both courses work at once from starting check to a pass | Not run | 0 refused, correct form each time |

The [Algebra rehearsal](evidence/algebra-7-u01-rehearsal/run.py) was also repeated with this package added: 39 of 39 checks passed, all six pupils started within a second, and refused requests that had to be repeated fell from 748 to 0.

The regression also checks:

- a pupil who starts four times at once gets one final check with one set of questions;
- a curriculum change of the same programme and a start, an opened question or a playback exclude each other in both orders; another programme is not held up;
- another pupil's session, an unknown session and a staff preview keep the exclusive lock, and foreign or unknown requests are still denied;
- registered forms still cannot be edited, and an edit cannot happen during a start;
- a failed install changes nothing, a second install is refused, and the undo is exact.

All 2,374 unit tests passed. Calls were started together deliberately, so these are not expected production rates.

## Limits

- **Physics 7 Unit 1** uses the older session format, which still takes the exclusive lock. Its pupils can still be refused, and can refuse others. A [separate fix](legacy-learning-locks-20261229.md) was installed later the same day.
- The first start of a newly published form set still takes the exclusive lock. On 29 December no published form set on production was waiting for its first start.
- Starts from a recommendation on the older practice page, staff previews of recordings, and class, account and content administration also keep it, so a short clash with these remains possible.
- Only local tests support this. Simultaneous use on production has not been tested.

## Installation record

- At 07:00:35 UTC no request or advisory lock was open, no workflow was running, and the last learning session had started on 24 December.
- `forward.sql` ran once as migration `20261229070132`; the ledger moved from 237 to 238 entries.
- Readback at 07:02:17 UTC: all six functions have the tested versions, all 78 recorded binding hashes match their functions, browsers have no direct access to the six functions, and no advisory lock was left.
- The 41 learning sessions, the 8 registered form sets and the shared counters are unchanged.
- No production logs were read.

## Installing and undoing

The package is applied once, in a quiet window; it stops by itself if anyone is using the platform at that moment. Undoing it needs John's approval. [restore.sql](../supabase/releases/final-check-start-1/restore.sql) returns the previous versions exactly.

| File | SHA-256 |
| --- | --- |
| forward.sql | `1cdd59cc02a7d42c56f21e803e5b8d7480eaea5adb8d1beb3aa05cb05977aa13` |
| restore.sql | `f9388d28d4f6e35f74a06c59932ad8d0f4c4b901f55edecc12daa187006c73e5` |

Affected production QA: none need a script change. The suites that start or play learning use these functions.
Production QA not run (paused by owner).
Owner usability acceptance: not given.
