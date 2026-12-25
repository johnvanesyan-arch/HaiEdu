# Staff changes: proposal

Date: 24 December 2026. Status: **proposal.** John later approved parts A and B, which are [live](staff-changes-phase-1-20261224.md#release). He then approved building part C, which is [built and not released](staff-changes-phase-2-20261225.md). Facts below come from the repository and read-only lookups of the live database. This proposal did not change production.

It covers items 3 and 4 of the improvement list: replacing a school admin, inviting the same address again, giving a class to another teacher, and removing a subject.

## What the live system does today

| Fact | Consequence |
|---|---|
| A school admin invitation always creates a new school | Nobody can add an admin to an existing school. Both live schools have exactly one active admin |
| The last active school admin is protected | A single admin cannot be removed until another exists |
| An invitation is registered only if the address's sign-in account is less than an hour old | An expired or cancelled invitation cannot be replaced for that address |
| A student can work only while the class's teacher, that teacher's school membership and that teacher's subject are all active | **Ending, or temporarily closing, a teacher's access stops their students' work.** The page does not say this |
| Ending a teacher's work ends their classes' teaching records and cannot be undone | The classes keep their results, but no page can give them a new teacher |
| The server can already remove a subject | This corrects the earlier statement that removal needs a new server function. The page only lacks the record's identifier |
| Removing a subject also ends every active class in it, without a warning | It must not be put on a page as it is |
| Sent tasks and writing are filtered by the teacher who sent them, as well as by class | Changing only the class's teacher would hide earlier work from the new teacher |
| `manage-admin-account` has an unused `reassign_class` action that changes only the class row | On a school class it would leave the old teacher in charge while the lists disagree. No page calls it |

Live counts: 2 schools, 2 active school admins, 3 active teachers, 5 active subject grants, 5 active class enrolments. No student is stranded now, and no class disagrees about its teacher.

## Part A. School admins and invitations

**Pages.** On a school's page the master admin gets "Invite another admin". An expired invitation gets "Invite again". A cancelled one leaves the list as now; typing the address again works.

**Server changes**
1. One migration: a school admin invitation may name an existing school. Update the check on `staff_account_provisioning` and the functions `service_authorize_staff_invite_14b`, `service_register_staff_invite_14b` and `service_accept_staff_invite_14b`. Accepting adds a school membership and does not create a school.
2. The same migration: a repeat invitation is accepted only if the address had an earlier staff invitation, none was ever accepted, and the account has no school membership or learning history. Every other old account is still refused.
3. Deploy `provision-staff-account`. Check `manage-staff-invitation`, `accept-staff-account` and `get-admin-dashboard` against the live versions, and deploy only what changes.

**Rules.** Only the master admin invites school admins, with two-step verification. Adding an admin never removes the old one: suspend the old account after the new admin accepts. Every step is recorded.

**Uncertain.** If someone opened the email link but never finished, their address is already confirmed, and the sign-in service is expected to refuse a second invitation email. The likely answer is a password-setup email instead. This has to be proved locally first.

## Part B. Removing a subject

**Page.** "Remove" appears beside a subject only when the teacher has no active class in it.

**Server changes**
1. `service_list_school_teachers_14b` returns the identifier of each subject record and class.
2. `service_revoke_teacher_subject_14b` refuses while an active class exists, instead of ending it.
3. Deploy `manage-teacher-subject` so the page can explain the refusal.

**Consequence to accept.** The teacher also stops seeing finished classes in that subject. Adding the subject again restores access.

## Part C. Giving a class to another teacher

**Page.** The school admin chooses "Hand over" beside a class, then a teacher who is active and has that subject, reads what will change, and confirms. If nobody qualifies, the page says to add the subject to a teacher first.

### Options

| | How | Advantage | Problem |
|---|---|---|---|
| **1 (recommended)** | Keep the class's teaching record, change its teacher, and log each change | Students' enrolments, open tasks, sessions and results stay connected | Eight or more live functions need a careful update |
| 2 | End the old record and create a new one | Simple teacher history | Existing sessions are locked to the old record. Students would need new enrolments and lose open work |
| 3 | Create a new class and invite the students again | Almost no server work | Every student must join again, and the results are split between two classes |

Ranked by, in order: no interruption for students, correct history, then effort.

**I recommend option 1 because** it is the only one in which students notice nothing.

**Server changes**
1. New private table for handovers: class record, old teacher, new teacher, who did it and when. It cannot be edited.
2. New function `service_hand_over_class_14b`. In one step it checks both teachers, moves the class, cancels the old teacher's unused student invitations and join codes, and records the change. The page sends the version it showed, so a changed class is refused.
3. `validate_teacher_assignment_14a`: the new teacher may have joined after the class began. Without this change such a handover is refused.
4. Tasks, writing, materials, reviews and activity: the class's current teacher can open work sent earlier. Functions: `service_teacher_task_delivery`, `service_teacher_task_review`, `service_resource_assignments`, `service_writing_assignments` and `teacher_assignment_activity`, plus any other found when building. The old teacher's unsent drafts and private notes stay private.
5. `service_offboard_school_teacher_14b` refuses while active classes remain. Temporarily closing access stays possible, but the page warns that students cannot work meanwhile.
6. Deploy `manage-school-teacher` with the handover action. Remove the unused `reassign_class` action from `manage-admin-account`.

**What people see.** The old teacher loses the class at once. Their past marks and comments keep their name. The new teacher can mark open work. Reports count the class for its current teacher.

**Not included.** Moving a class to another school or year, two teachers in one class, and moving one student.

## Risks

- **Part C is the risky part.** It changes functions that students and teachers use every day. A mistake could show work to the wrong teacher or stop a class.
- The handover briefly waits for students' saves to finish. It needs a test under simultaneous use, because earlier lock problems on this platform came from this area.
- No undo button is planned; a wrong handover is corrected by handing the class back.

## Order and checks

1. **Phase 1: parts A and B.** Small, and they remove the risk of a school with one admin.
2. **Phase 2: part C.** Separate pull request and separate production approval.

I recommend this order because A and B do not touch student work, and C should not delay them.

Each phase is built on the branch, tested with a real local database including wrong-school and wrong-teacher attempts, and shown to John. Production changes need a second approval that lists the exact migration and functions. After installing, the live definitions are read back. Affected production QA is stated in each pull request. Production QA not run (paused by owner).

Schools with real students should not end or close a teacher's access before Phase 2 unless the students can stop working.

## Separate finding

The live read rule `assignments_class_access` on the old `assignments` table compares a value with itself (`cm.class_id = cm.class_id`). Any student with an old-style class membership could read every row. **Nothing is exposed now:** the table and `class_memberships` both have 0 rows, and no code reading the table was found. The fix is one line and can join the Phase 1 migration if John approves.

Owner usability acceptance: not given.
