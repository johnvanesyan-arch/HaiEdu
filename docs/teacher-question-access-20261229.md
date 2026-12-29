# Direct access to questions and answers: administrators only

**29 December 2026 UTC · Prepared at John's request; not installed.** Teacher accounts lose direct database access to the question bank. Everything teachers see on their pages stays the same.

## Before and after

| Direct read of | Before | After |
| --- | --- | --- |
| Questions, answers, and which questions form each check | Teacher, administrator, content administrator | Administrator, content administrator |
| Answer options, saved versions, reviews, question sets | Administrator, content administrator | Unchanged |
| Pupils, school administrators, visitors | Nothing | Unchanged |

The rule applies to every subject, grade, release and draft. It contains no subject-specific condition.

## Who uses the old rule

- **Pages:** none. Pages read only accounts and schools with the signed-in person's own access; a new test keeps it that way.
- **Server functions:** none. They use the server's own access, which the rule does not limit, and check the person's role themselves. The question editing functions already require an administrator or content administrator.
- **Production QA scripts:** the Chapter III to VI read checks expected teachers to have access. They now expect a refusal for teachers on all three question tables. These four scripts would fail until the change is installed.

No Edge Function or web page changes.

## Not changed

- On their pages, teachers still see the wording of questions their own pupils answered, and the questions and answers of practice they send. Sent practice cannot contain questions from checks.
- Pupils' results remain readable by their own teachers.

## Package

[`supabase/releases/teacher-question-access-1`](../supabase/releases/teacher-question-access-1/) changes four read rules in one step. It stops if any of the four differs from the version reviewed on production, or if a table is busy for more than one second. `restore.sql` returns the earlier rules.

## Verification

- New test: reproduces teacher access under the earlier rules, then checks seven kinds of visitor and account plus the server on all four tables, a second install, an unexpected rule and the restore.
- All 2,377 repository tests pass.
- Full local database (throwaway copy of the production structure, invented data): a teacher read 172 questions and 93 answers before and none after; the pupil, administrator and school administrator accounts read the same as before; no row changed; a late failure changed nothing; restore worked. There was no content administrator account in that data; the new test covers it.

Affected production QA: Chapter III, IV, V and VI read checks (scripts updated). Production QA not run (paused by owner). Owner usability acceptance: not given.
