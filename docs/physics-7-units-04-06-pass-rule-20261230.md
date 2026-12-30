# Physics 7 Units 4, 5 and 6 final checks: new pass rule — 30 December 2026

**Installed on production on 30 December 2026, 21:52 UTC, with John's approval.** John chose the rule the same day ("option A"). No pupil has used the new rule yet, and the pages were not opened on the live site after the install.

## The rule

| | Before | Now |
| --- | --- | --- |
| Questions and sets | 15, 12 and 17 questions; three sets each | Same |
| Right answers needed (80%) | 12, 10 and 14 | Same |
| Skill with two questions | At least one right | Same |
| Skill with one question | Must be right, or the whole check fails | Counts only in the total |
| To start the check | Every tested skill ready | Same |

Skills with one question: Unit 4 S01, S02, S04, S06, S07; Unit 5 S01, S02, S04, S07; Unit 6 S01, S02, S03, S04, S08, S09, S12.

**Why.** One slip on a one-question skill failed a pupil even with 14 of 15, and one answer is too little evidence that a skill is missing. English 7 Unit 3 already treats its one-question skill this way.

**Expected effect.** Calculated, not measured: it assumes equally hard, independent questions. Chance to pass at the first try:

| Pupil answers right | Unit 4 before → now | Unit 5 before → now | Unit 6 before → now |
| --- | --- | --- | --- |
| 60% | 2% → 8% | 4% → 8% | 1% → 4% |
| 85% | 39% → 78% | 45% → 72% | 28% → 72% |
| 95% | 76% → 98% | 80% → 97% | 69% → 98% |

**Not chosen:** two questions for every skill. It measures better but needs about 48 new questions, each compared with the whole bank and accepted by John. It can follow after the pilot.

## How it is installed

[forward.sql](../supabase/releases/physics-7-u04-u06-pass-rule-1/forward.sql) is one transaction: the three units change together or not at all. Rules in use cannot be edited, so all four parts of each unit (starting check, practice, final check, review) move to version 2. Only the final check's minimums differ. Questions, answers, attempt limits and learning settings stay the same. No page or Edge Function changes.

It changes 15 existing records: twelve version 1 records are retired and three pointers move. It also raises 141 internal lock counters (132 questions and nine sets), which hold no learner data. It refuses to run if a live unit differs from the tested one. [restore.sql](../supabase/releases/physics-7-u04-u06-pass-rule-1/restore.sql) undoes all three units, and works until a pupil starts new work in any of them. After that, a correction needs a new version.

## Rehearsal

[The test](../tests/physics-7-u04-u06-pass-rule-integration.py) ran the unchanged package on a throwaway PostgreSQL 17 database with the live identities, rules, set sizes and question counts, invented questions and invented pupils.

| Area | Confirmed |
| --- | --- |
| Problem reproduced | Before: 14 of 15, 11 of 12 and 16 of 17 fail when the wrong answer is on a one-question skill |
| Pass limit | Exactly 12, 10 and 14 pass with only one-question skills wrong. One right answer fewer fails |
| Two-question skills | Both answers wrong still fails, even above the total |
| Starting | A one-question skill that is not ready still keeps the check closed |
| Work open during the install | Starting check and practice resume. A final check already open is marked by the old rule |
| Attempts | Used attempts, owed reviews and earlier passes stay. Three failures still end the attempts. No question repeats |
| Record | The skills missed by a pupil who passes are saved with the result |
| Page left open | Gets a refusal, not wrong content. Works after reloading |
| Busy refusals | None after the install |
| Separation | The second school's pupil is not in the first teacher's data. Another course is unaffected |
| Safety | A failure at the last moment changes nothing. If one unit differs, none changes. A second install is refused. Undo is refused after first use |

Passed, unready, two-wrong, open-practice and three-failure pupils ran in Unit 4 only; scoring and the other open-work cases ran in all three units. An earlier full run covered all of them in all three units.

**Pages.** The pupil course page was opened with the rehearsal's data (Unit 4 at 1280 and 375 pixels, Unit 5 at 375, Unit 6 at 1280): no errors and no sideways scrolling. It states 12 of 15 and 14 of 17, and lists a minimum only for the two-question skills.

**Compared with production before the install, read-only.** The rules then in force matched the test exactly by checksum. All 524 database functions in the test are identical. All 976 question places are current. One pupil has a starting check open in Unit 4; nothing else has been started in these units, so no result is affected. No Supabase logs were read.

## Installation record

- `forward.sql` ran once as migration `20261230215224`, after all required checks passed on commit `e17c953d`; the ledger moved from 245 to 246 entries. The recorded package body matches the tested file.
- Readback: the twelve version 2 records are in use with the same number of questions as before, and the twelve version 1 records are retired. Each version 2 record has its saved check. The three pointers name the new settings.
- The live rules keep 80% of 15, 12 and 17 questions, and require one or more right only in the two-question skills. All 10, 8 and 12 tested skills are still needed to start.
- The one starting check open in Unit 4 is still open under its own version. No advisory lock was left. No Supabase logs were read.
- Undoing needs John's approval and works only until a pupil starts new work in any of the three units.

| File | SHA-256 |
| --- | --- |
| forward.sql | `8c31fea4a83af80390af6c5ab909b8417c15bbf1d8cb376e1be9465b4d8d560b` |
| restore.sql | `b64d37fcc5779e94bc9e2957195d32a819b13d8a57d616f5ff09afd4875969a2` |

## Effects to know

- **A pupil can pass without knowing a one-question skill, or up to three of them (two in Unit 5) if everything else is right.** Practice readiness on every tested skill is still required first.
- The course page shows a passed check's total, not which skill was missed.
- Teachers see practice from before and after the change as separate estimates. On production nobody has finished any work in these units.

## Not covered

- The teacher page itself was not opened with this data; only its data function ran.
- Edge Functions were not run; the pupils called the database functions directly.
- The questions have had no independent specialist review.

Affected production QA: the Chapter IV, V and VI read checks. They now accept exactly the old rules or exactly the new ones, so they work before and after an install. Production QA not run (paused by owner). Owner usability acceptance: not given.
