# Pilot unit and rehearsal plan: Physics 7 Unit 3

31 December 2026 UTC. **John chose Physics 7 Unit 3 («Մեխանիկական շարժում») for the first class pilot** ("Use Unit 3"). Reserve: Unit 2. Steps 1 to 3 were handed to John on 31 December, with the existing pupil in Test Physics 7A ("Start with 7A pupil"). See the [results](#results).

If the class is already past Unit 3 in its textbook when the pilot starts, the choice needs another look.

## What the pilot is, and is not

One Grade 7 class uses one unit for a few weeks. This is smaller than Sprint 17 in the roadmap, which asks for four subjects, several classes and several teachers. This pilot alone does not close Sprint 17.

## Unit 3 as it is live

Read from production on 30 December 2026.

| Part | Rule |
| --- | --- |
| Starting check | 16 questions, once, no help |
| Practice | 8 questions a session, help allowed |
| Final check | 16 questions, no help. 10 of them, on four skills, decide the result: at least 8 right, and one or more in each of the four skills |
| Before the final check | The same four skills must be ready |
| After a failed attempt | A review of 12 questions; three attempts in all |

The unit has 168 questions. The owner accepted them; no independent physics teacher has reviewed them.

## Already covered by the required checks

These run with invented content and accounts on every merge: creating a class, joining by code, practice that is interrupted and resumed, the final check with a review and retries, the teacher's view, and separation of two schools. They do not use the real Unit 3 questions, the live site or a person's judgement. The rehearsal covers those.

## Rehearsal, on the live site

John does each step in a browser where the test account is already signed in. The agent prepares each step, and checks the saved records afterwards with read-only queries. The agent does not sign in.

| # | Who | Step | Good result |
| --- | --- | --- | --- |
| 1 | School admin | Open Home | The class, teacher and pupil counts are right; nothing asks for an action that makes no sense |
| 2 | Teacher | Open the class, choose Unit 3 | It is clear who needs help and with which skill |
| 3 | Teacher | Send a practice for a weak skill | The button leads to questions that can be sent |
| 4 | Pupil | Finish the sent practice, with one deliberate mistake | The mistake shows the right answer, a hint and an example |
| 5 | Pupil | Practise until the final check opens | The page always says what is still missing |
| 6 | Pupil | Take the final check | The result and the next step are clear |
| 7 | Pupil | If not passed: do the review and try again | The review is found without help |
| 8 | Teacher | Look at the pupil's new results | They match what the pupil saw |
| 9 | School admin | Open Results for Unit 3 | The numbers include the new work |
| 10 | Pupil, on a phone | Repeat steps 4 and 5 for a few questions | Nothing is cut off or hard to tap |

**Step 5, 31 December 2026.** John considered letting the agent do this step in a browser on his computer, then decided to do it himself ("never mind I'll do it myself"). No exception is in force: the agent does not use the test pupil's account.

For every step John notes: clear, unclear or broken. Unclear and broken steps are fixed one at a time, each with his approval, before the pilot.

## Starting point

Read on 31 December 2026, before step 1.

- **School.** 4 open classes with teachers; two have no pupils (Test Physics 7B and the English demonstration class). No open or expired invitations.
- **Pupil in Unit 3.** Starting check 3 of 16 right; one practice 1 of 8 right, both on 9 November. Three skills need support, S04 lowest at 26%. The other five have too little evidence. The final check has not been attempted.
- **Open elsewhere.** A Unit 1 practice (2 of 8 answered), a Unit 4 starting check and an English starting check. The rehearsal also shows whether these get in the way.
- The four skills that decide the final check are S01, S03, S04 and S06.

## Results

| Step | John's answer, 31 December | Checked in the records |
| --- | --- | --- |
| 1. School admin Home | Clear ("yes") | The school admin account signed in at 16:04 UTC |
| 2. Teacher finds who needs help | First **unclear**: the data should be more intuitive. After the release of the new pages: **clear** ("Class data is clear") | See the findings below |
| 3. Send a practice | Sent | Five Unit 3 questions on S04, saved at 16:19 UTC, due 3 January |
| 4. Pupil finishes the sent practice | "For now it looks good" | Started 19:08, finished 19:21 UTC; 3 of 5 right. Both wrong answers were marked correctly |
| 5. Pupil sees what is still missing | First **unclear**. After the release of the unit numbers and the clearer skill list: **clear** ("Yes, it is clear") | John's answer and a screenshot of the unit list on the live site, 1 January 2027 |

**Findings from step 2.** Traced in the code and repeated with made-up pupils. All four are fixed in [Teacher class data](teacher-class-data-20261231.md), live since 31 December 2026.

1. **The next step can name the wrong skill.** It skips every skill that has results from more than one kind of work. For the test pupil it recommends S07 (29%) although S04 is lowest (25% in practice).
2. **An old starting check keeps a pupil flagged.** The check is taken once and never changes. A made-up pupil with 88% in practice on every skill still counts as needing support.
3. **The skills table hides weak skills.** A cell with two kinds of results says only "separate results", in a green tint, even when one is weak. Columns show codes, not names.
4. **The pupil's skill list can show the milder result.** S04 shows 43% from the starting check, not 25% from practice.

John approved the mock-ups of the pupils tab, the skills tab and the pupil's panel. After the release he judged step 2 again: clear.

**Finding from step 4. [The fix](sent-practice-beside-pupil-20261231.md#release) is live, and John finds it clear ("Yes, it is clear").** A finished sent practice does not change the pupil's skill result. This is the [documented design](results-and-sent-practice-20261226.md), but on the new teacher pages it leaves a loop: S04 still shows 25% and the page still suggests sending practice, without saying that one was just finished. Its results are only under the skills tab, in the list of sent practice.

## Which test pupil

| Option | For | Against |
| --- | --- | --- |
| **A. The pupil in Test Physics 7A** | Ready now; no new account. Has the Unit 3 starting check and one practice finished | The starting check cannot be repeated, so that step and joining are not rehearsed by a person. The same account is also in an English QA class, so its Unit 3 progress will change for later QA runs |
| B. A new pupil joining the empty Test Physics 7B | Rehearses joining and the starting check too | Someone must create an account and its password. John does not type passwords, so this needs his own decision |

Recommendation: A first, because it reaches the final check soonest and needs no new account. Then B, if John finds a way to create the account, before real pupils join. Joining is the first thing they will do.

## Conditions before real pupils

Delayed by John on 30 December and still required: backups with a tested restore, a permanent email address, and a legal check of the privacy wording. Also needed: a school, a teacher, a person who answers questions, and a physics teacher who reads the Unit 3 questions, starting with the 48 in the final check.

Affected production QA: none; this is a document. Production QA not run (paused by owner). Owner usability acceptance: not given.

**Finding while starting step 5 (31 December 2026, not decided).** The pupil's unit list shows names without numbers. Asked to open "Unit 3", John opened Unit 2 first and had to ask which name is Unit 3. A teacher who says "open Unit 3" would cause the same question. Possible fix: show the unit's number before its name. Nothing is changed.

**Step 5, 1 January 2027: unclear.** John practised with many mistakes, as agreed, and expected the final check to open ("I did all the chapters in the unit but Յուրացման ստուգում is still blocked"). Read-only check:

- The lock is correct. None of the four required skills is ready. A skill becomes ready when four of its latest five answers are right without help, or when its score is high enough.
- Four of John's six practice sessions were on skills the final check does not wait for (S02 twice, S05, S08). Two were on required skills (S01, S06). S03 and S04 had no new course practice.
- Cause on the page: required and optional skills stand in one list with the same label, and no text says how many right answers are still needed.
- Proposed, not built: required skills first, with the number of right answers still needed; the next step names the nearest skill; optional skills folded.

**Unit numbers, 1 January 2027.** John approved showing them "the same way it is in the book". The Algebra book prints «Գլուխ 1» (checked in the book) and its titles already include it. The Physics 7 book (2023), which John then supplied, prints «ԳԼՈՒԽ I» to «ԳԼՈՒԽ VI», and its six chapter titles match the six units in HaiEdu. The stored titles are part of published releases and must not be edited, so the pages add the number from one shared setting for each course. Built with the clearer skill list: [record](unit-numbers-and-needed-skills-20270101.md). English and Armenian still need a check.

**Step 5 follow-up, 1 January 2027.** The book numbers and the clearer list of missing skills are live ([record](unit-numbers-and-needed-skills-20270101.md)). John looked again as the test pupil and answered "Yes, it is clear".

**Practising toward step 6, 1 January 2027.** John finished one practice on S06 (4 of 5 right, no help). The live data and his screenshots agree: S06 is ready, 1 of 4 required skills, and S01, S03 and S04 still need 3, 4 and 4 right answers.

- **Finding, not built:** the ready skill S06 shows 47% while S02, not ready, shows 49%. Both labels follow the rules: the percentage is an overall score, and recent answers can make a skill ready. Side by side they look contradictory. Proposed: change what the page shows for a skill that is ready through recent answers, not the rule. To be drawn after steps 6 to 10.

**Step 6, 1 January 2027: taken, John's judgement not given yet.** All four required skills became ready and the check opened (13:56 UTC). It ended at 14:02 UTC as not passed: 5 of 10 counted answers, 50%, attempt 1 of 3, deliberately. The page and the live data agree. Findings by the agent, not built:

1. The result page names no weak skill. The required skills with mistakes were S06 (0 of 2), S03 (1 of 3) and S01 (1 of 2).
2. It does not say that 80% is needed.
3. «Ստուգարքը չի անցել» says that the check, not the pupil, did not pass. The page also mixes «ստուգարք» and «ստուգում».
4. After the check the skills list no longer puts required skills first: optional S02 and S05 are at the top and required S06 is folded.
5. «Չի սահմանափակում ստուգարքի հասանելիությունը» is heavy for Grade 7. Possible wording: «Ստուգման համար պարտադիր չէ».
6. «Գլխի կրկնություն» shows an active button before the first check and again after the review, while by the server's rules a review can start only after a check that was not passed, or after the final outcome. Found by reading the code; not tried on the site.

**Step 7, first half, 1 January 2027.** John finished the review and the second attempt opened. Further finding, not built:

7. The page shows 3 of 4 required skills ready while the check is open. This is correct, because after a review the second attempt does not need all skills ready, but the page does not say so. It also does not name the required skill that is still weak (S03).

**Step 7, second half, 1 January 2027.** Second attempt finished at 15:14 UTC and passed: 8 of 10 counted answers, 80%, with at least one right answer in each required skill. The unit's state is "passed", 2 of 3 attempts used. The page and the live data agree. This is the first Physics final check passed on the live site. Further findings, not built:

8. After passing, the page still says 3 of 4 required skills are ready for the check, which reads as if something were missing. The count should go, and the list should be offered as optional practice.
9. Nothing tells the pupil to go on to the next unit.

**After the release of PR 668, 1 January 2027.** Asked to check the course, «Գնահատումներ» and past-work pages live as the test pupil, John answered "New pages are clear". Findings 1 and 9 are built. Finding 8 stays as it is by John's decision. John did not say whether a phone was used, so the phone check in step 10 stays open.

**Step 8, 1 January 2027.** John sent screenshots of the pupil's page as the test teacher. The final check (8 of 10, passed) and the required review (12 questions) match the saved records, and so do the four skills marked with a mistake in the latest check. The first attempt was outside the screenshots. John asked what «Շեմերը դեռ սահմանված չեն» means: it was a placeholder with no rule behind it. Three fixes approved and built: [the teacher's pupil page](teacher-pupil-page-20270101.md).

**Step 9, 2 January 2027.** John sent screenshots of Results, the class page and Home as the test school admin. Every figure he showed matches the saved records: 1 / 1 for the diagnostic, the practice and the final check of Գլուխ III, 0 / 1 for Գլուխ IV (a starting check begun on 12 November and not finished), and one active pupil in the last 7 days. The two attempts at the check count as one pupil. Three display problems were found and [fixed in the source](school-admin-display-fixes-20270102.md). John has not yet said whether the pages are clear. Step 10, the pupil pages on a phone, is the last one.
