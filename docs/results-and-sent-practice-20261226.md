# Past results by year, and practice a teacher sends

**26 December 2026 UTC. Live.** See [Release](#release).

John approved the drawings with "Build both as drawn", including showing the right answer after a mistake in practice a teacher sends.

## Release

John approved the database install, the seven Edge Functions and the merge separately, and they were done in that order on 26 December 2026. [PR 621](https://github.com/johnvanesyan-arch/HaiEdu/pull/621) merged as `92779ebd`, with exactly the files tested as `d3166dfb`.

- **Database.** `pupil-results-1` (recorded as `20261226124248`) and `sent-practice-1` (`20261226124501`) are installed. The recorded text of each equals its file (SHA-256 `9b31f0bc…` and `76e4ef7a…`). The three existing functions they edit have the expected text. Browsers can neither read the two new tables nor call the new functions. No practice has been sent.
- **Edge Functions.** Every file read back matches the merged source, sign-in is still required, and each function refuses a request without sign-in (401).
- **Website.** Required CI passed on the merged commit. `www.haiedu.am` serves `92779ebd`, and `haiedu.am` redirects to it (read at 13:29 UTC).

| Function | Before | Now | Files read back |
| --- | --- | --- | --- |
| `get-student-history` | 1 | 2 | 4 of 4 |
| `get-student-work` | 8 | 9 | 4 of 4 |
| `manage-teacher-task-delivery` | 7 | 8 | 5 of 5 |
| `manage-teacher-task-student-work` | 7 | 8 | 6 of 6 |
| `manage-teacher-task-student-files` | 7 | 8 | 9 of 9 |
| `manage-teacher-task-review` | 7 | 8 | 10 of 10 |
| `manage-teacher-task-review-files` | 7 | 8 | 10 of 10 |

No Supabase logs were read.

### Findings from the automatic review

The review of the first commit (`037f6028`) left two comments. They were not raised with John before the merge. No one else reviewed the change. Both are now settled.

1. **An edited question could block practice that was already sent.** Fixed by [`sent-practice-2`](#fix-sent-practice-2).
2. **The accepted answer types are written in the shared service.** Accepted by John as a [recorded exception](#recorded-exception-question-types-in-sent-practice).

### Fix: `sent-practice-2`

**Live since 26 December 2026.** The first opening took the order of the options from the current question, not from the saved version. If the options of a sent multiple-choice question gained, lost or renamed a key before a pupil first opened the practice, that pupil could not open it. No practice had been sent, so nobody was affected.

`supabase/releases/sent-practice-2` changes one function, `service_sent_practice_student`. The first opening now takes the options from the question as it was sent. The order is mixed as before, and the platform setting for a fixed order still applies. No Edge Function, page or existing record changes. Its undo can run after practice was sent.

- **Test.** `tests/results-and-practice-integration.py` edits a question through the real editing service after sending. The earlier function refuses to open the practice; with the fix it opens, shows and marks the question as sent. The test also installs, undoes and reinstalls the package.
- **Install.** John approved it with "Install database package when checks pass". All checks passed on `65d661eb`, and the review of that commit had no findings. The package is recorded as `20261226143746`; the recorded text equals the file (SHA-256 `3ab1bb23…`), and the function has the expected text (`3f1b2c4b…`). Browsers cannot call it.
- **Before the install**, a read-only check found that all 2,257 published multiple-choice questions have the options and settings the fix reads in their saved version.

### Recorded exception: question types in sent practice

John accepted this on 26 December 2026.

- **The exception:** practice a teacher sends accepts only multiple-choice and plain-number questions, and that list is fixed in the shared code. This is an accepted departure from the subject-neutral rule.
- **Its limits:** it covers this one feature only. It is not a precedent for other features, and it names no subject, grade or unit.
- **When it ends:** when another question type is wanted for sent practice. The list then moves to a versioned setting as part of that work.
- **What it leaves out today:** about 240 of the 1,230 otherwise eligible practice questions, such as true/false, matching and ordering.

The [core policy](subject-neutral-core.md#exceptions) asks for further facts:

| Asked | Recorded |
|---|---|
| Subject and surface | Every subject. The sent-practice service functions, and the pupil's question screen |
| Why the extension boundary is not used | No versioned setting for answer types in sent practice exists yet; the list and its marking are written in the feature |
| Authorization, isolation and provenance | No effect. The class check, the pupil's own access and the saved question version are the same for every type |
| Owner and plan | John decides when another type is wanted; that work moves the list to a versioned setting |
| Review condition | The first request for another question type in sent practice |

To undo: return the website and the functions to their previous versions first, then run the two `restore.sql` files, `sent-practice-1` before `pupil-results-1`. Undoing `sent-practice-2` first is not needed. `sent-practice-1` refuses once any practice has been sent.

## What changes

1. **All my results** (pupil, My work). One tap instead of two. Results stand under their school year and grade, with a year filter and a subject filter. Unfinished and cancelled work stay under the same fold.
2. **Weak skills by name** (teacher, class, Skills). Each weak skill shows its name and how many pupils it concerns, instead of a code, with a "send practice" button.
3. **Send practice.** Five questions are ticked, starting with those the chosen pupils have not answered. Pupils who need support are ticked. The last day is optional.
4. **Answers.** Who finished, each score and which questions went wrong. The teacher can send new practice, or cancel for pupils who have not started.
5. **Pupil.** A card in My work, one question at a time, then the score, the pupil's wrong answers and the right ones.

Sent practice does not change a mastery check, a skill percentage or any other course result.

## Rules

- Only the class teacher can send, in an active class with an active unit.
- Offered questions are approved, published practice questions with one choice or a plain number. A question used by any starting check, mastery check or protected set is never offered.
- A pupil who has not finished the unit's starting check is listed but cannot be chosen.
- The right answer leaves the service only after the pupil has answered every question.
- An answer after the last day is accepted.
- A double tap or a lost reply does not send twice or save an answer twice.
- Erasing a pupil erases their sent-practice answers.

## Scope

| Part | Files |
|---|---|
| Database | `supabase/releases/pupil-results-1`, `supabase/releases/sent-practice-1` (each with an undo) |
| Functions | `get-student-history`, `get-student-work`, `manage-teacher-task-delivery`, `manage-teacher-task-student-work`. `manage-teacher-task-student-files`, `manage-teacher-task-review` and `manage-teacher-task-review-files` import a changed shared file and must be redeployed too |
| Pages | My work, teacher class Skills |

Shared core: school year, subject and skill come from governed records; no subject, grade or unit is named in the code. The accepted answer types are fixed in the service; see the [recorded exception](#recorded-exception-question-types-in-sent-practice).

**Release order: database, functions, pages.** The new My work page asks for sent practice. A function that has not been updated refuses that request, and the page then shows its older three lists.

## Differences from the drawings

- A filter appears only when it has more than one choice.
- Finished practice is under "Submitted", not "Teacher's feedback", because the teacher has not written any.
- The question screen was not drawn. It shows one question at a time.

## Known limits

- True/false, exact-number, matching, ordering, typed-field and quantity questions are not offered. A read-only count on production found about 989 of 1,230 otherwise eligible practice questions to be single-choice or numeric.
- The skill percentage does not move after sent practice.
- Results that never recorded a school year stand last, under "school year not recorded".
- The privacy receipt does not count sent practice separately, although the rows are erased.
- Undoing the sent-practice package is refused once any practice has been sent.

## Wording

John approved the new Armenian wording on 26 December 2026.

## Verification

- Local database stack: `tests/results-and-practice-integration.py` passes. It installs, undoes and reinstalls both packages and checks the rules above. The packages refuse to install over functions that differ from the pinned production source.
- Local signed-in journeys: the first CI run failed because their database did not have these two packages, so the new services answered "unavailable". `scripts/run-local-staging.py` now installs both. That database has older versions of the Home count and account deletion functions, so the practice package's edits to those two are left out there; the integration test above covers them. All ten journeys then pass locally.
- Unit tests: 2,358 pass. Browser tests: 1,401 pass in 95 files, with made-up data and simulated services.
- New screens were checked at 1280 and 390 pixels wide, at 100% and 200% text, for sideways scrolling, and looked at by eye.
- The teacher bundle, web assets, wording inventory and production QA trigger checks pass.

Signed-in use on production, added 27 December: three practices were sent to a test pupil and finished on 26 and 27 December 2026 (UTC). A read-only check found all 15 answers saved and marked according to the answer keys. It did not show what the teacher saw afterwards. No real class has used it.

Affected production QA: Chapter III–VI pilot reads, English 7 Units 1–3 pilot reads, mobile browser QA, resource assignments, Sprint 14 actions and teacher feedback. The request guards of these suites were updated in the same change. Production QA not run (paused by owner).

Owner usability acceptance: not given.
