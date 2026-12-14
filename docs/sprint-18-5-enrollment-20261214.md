# Sprint 18.5 placement and subject enrollment

14 December 2026 UTC · Isolated database candidate

## Scope

[Enrollment SQL](../supabase/releases/sprint-18-5/04-enrollment.sql) follows the school-year foundation, progression and teacher-classroom candidates. This shared core uses school, year, permanent identity, placement, subject, programme and release IDs. Neither names nor an assumed curriculum determine access.

Existing institutional enrollments require an invitation. The candidate permits exactly one source of authority per enrollment, retaining the existing Sprint 14B invitation validator for invitation rows. The other source is a specific approved subject on a school-class placement. No invitation, student sign-in, password or account creation is involved in ordinary rollover.

## Who can grant delivery

- A confirmed, staged and activated plan must name the student, placement and subject. A late approval goes through `service_approve_placement_subject_185`, which checks the administrator's live session, school authority and current placement. The approval is audited. Retries return the same intent.
- Classroom creation queues the class. A late grant reopens the queue. The pending intent itself is durable even before a classroom exists. A trusted worker calls `service_reconcile_placement_subjects_185` for one school, current year, school class and subject. The worker may check 1–100 records at a time, defaulting to 50. Previously checked pending records move behind others. The call returns only counts and a pending flag. It accepts no selected student, alternate teacher, programme override or exception flag.
- Both entry points are service-only. Calling the approval function requires independently verified actor and session IDs. Neither clients nor the service role have execution rights on the private enrollment writers.
- Delivery locks the current witnesses, then verifies the grant again at commit. Checks include membership, account, school, year, classroom, assignment, subject authorization, open teaching claims and a published programme with an effective release and actively claimed published unit. An unresolved claim blocks new grants while preserving the legitimate existing roster.
- A missing classroom and unpublished programme have separate reasons. Suspended learners stay in the placement records without gaining active delivery. Pending items confer no access.
- A confirmed handover closes the previous grant at the exact replacement time and links a successor without editing earlier identities. Existing evidence keeps the old enrollment ID. An active assessment or unsupported invitation-only roster requires review and blocks the entire handover. Explicitly ended intents remain terminal. A later valid placement can carry a new decision.

## Verification

The [17 isolated PGlite tests](../tests/year-enrollment.test.mjs) passed with all four SQL candidates, including activation through delivery without a student session, a populated handover, denial with unfinished work, legacy invitation validation, release withdrawal before commit, two schools with identical class selectors, and rejection of stale or unauthorized work.

The [PostgreSQL 17.6 concurrency test](../tests/year-enrollment-concurrency.py) passed 11 overlapping cases in a disposable, network-isolated container. Two workers created one enrollment. In both orders of placement end, membership termination, subject revocation, teacher suspension and year closure, no active enrollment survived. When delivery committed first, the ended row remained as history. The fixture uses actual academic identity and enrollment migrations with synthetic users and a reduced curriculum schema.

Run locally from the repository root with the dependencies installed and the PostgreSQL image already cached.

```sh
node --test tests/year-enrollment.test.mjs
python3 tests/year-enrollment-concurrency.py
```

## Release boundaries

This is an isolated candidate outside the migration sequence. No hosted grant, rollout, user-facing page, managed Auth trigger, scheduled worker or new curriculum release was created. The SQL service must still be connected to a trusted worker and reviewed role-specific routes before enabling a school. Full-schema rehearsals must include existing enrollment readers, user erasure, invitation and transfer operations, assignment-bound work, publication transitions and legacy mappings. Provider-managed changes to Auth remain subject to the existing live access checks. The synthetic tests do not establish hosted parity or final Armenian review.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
