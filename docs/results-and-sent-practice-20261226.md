# Past results by year, and practice a teacher sends

**26 December 2026 UTC. Built and tested on a branch. Not released:** no pull request, database install or function deployment has been approved.

John approved the drawings with "Build both as drawn", including showing the right answer after a mistake in practice a teacher sends.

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

Shared core: school year, subject and skill come from governed records; no subject, grade or unit is named in the code. The accepted answer types are the scoring rules the platform already has.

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

Not done: no signed-in check on production, and no real pupil or teacher has used this.

Affected production QA: Chapter III–VI pilot reads, English 7 Units 1–3 pilot reads, mobile browser QA, resource assignments, Sprint 14 actions and teacher feedback. The request guards of these suites were updated in the same change. Production QA not run (paused by owner).

Owner usability acceptance: not given.
