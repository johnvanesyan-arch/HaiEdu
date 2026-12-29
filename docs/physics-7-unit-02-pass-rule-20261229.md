# Physics 7 Unit 2 final check: new pass rule — 29 December 2026

**Installed on production on 29 December 2026, 18:48 UTC, with John's approval.** No pupil has used the new rule yet, and the pages were not opened on the live site after the install.

## The rule

Owner decision II-2 of 20 November 2026, approved then for rehearsal only; John approved the install on 29 December.

| | Before | Now |
| --- | --- | --- |
| Questions in the check | 16, two per lesson | Same 16, same three sets |
| To pass | 13 of 16, and at least one right in all eight lessons | 10 of 12 on S02, S03, S04, S05, S06 and S08, and at least one right in each |
| S07 and S09 | Can fail a pupil | Shown separately, do not decide |
| To start the check | All eight lessons ready | The same six lessons ready |

S03 is a supporting skill and still counts. The threshold stays 80%; of 12 questions that is 9.6, so 10 are needed (83%).

## How it is installed

[forward.sql](../supabase/releases/physics-7-u02-pass-rule-1/forward.sql) is one transaction. Rules in use cannot be edited, so all four parts of the unit (starting check, practice, final check, review) move to version 2 together. Only the final-check rule differs. Questions, answers, attempt limits and learning settings stay the same. No page or Edge Function changes.

It changes five existing records: four version 1 records are retired and one pointer moves. It also raises 51 internal lock counters (48 questions and three sets), which hold no learner data. It refuses to run if the live unit differs from the tested one. [restore.sql](../supabase/releases/physics-7-u02-pass-rule-1/restore.sql) works until a pupil starts any Unit 2 work under the new version. After that, a correction needs a new version.

## Rehearsal

[The test](../tests/physics-7-u02-pass-rule-integration.py) ran the unchanged package on a throwaway PostgreSQL 17 database with the live identities and rules, invented questions and invented pupils.

| Area | Confirmed |
| --- | --- |
| Problem reproduced | Before: 12 of 16 with only S07 and S09 wrong fails, and the check stays closed until both are ready |
| Pass limit | 10 of 12 passes with S07 and S09 all wrong. 9 of 12 fails, even with 13 of 16 overall. Both S03 answers wrong fails |
| Starting | Opens without S07 and S09. Still closed without S03 |
| Work open during the install | Starting check, practice and review resume. A final check already open is marked by the old rule |
| Attempts | Used attempts, owed reviews and earlier passes stay. Three failures still end the attempts. No question repeats |
| Page left open | Gets a refusal, not wrong content. Works after reloading |
| Busy refusals | None after the install |
| Separation | The second school's pupil is not in the first teacher's data. Another course is unaffected |
| Safety | A failure at the last moment changes nothing. A second install is refused. Undo is refused after first use |

**Pages.** The pupil course page was opened with the rehearsal's data at 1280 and 375 pixels: no errors and no sideways scrolling. It explains the 10 of 12 rule, marks S07 and S09 as not limiting access, and shows old and new results together. The teacher calculation was run on the class data and returned results under both rules.

**Compared with production, read-only.** The current rules match the test exactly by checksum. All 119 learning functions compared are identical. All 288 question places are current. No pupil has Unit 2 work open. No Supabase logs were read.

## Installation record

- `forward.sql` ran once as migration `20261229184842`; the ledger moved from 240 to 241 entries. The recorded package body matches the tested file.
- Readback: the four version 2 records are in use with the same number of questions as before (32, 96, 64 and 96), and the four version 1 records are retired. Each version 2 record has its saved check.
- The live rule scores S02, S03, S04, S05, S06 and S08 at 80%, with one or more right in each. The same six open the check. S07 and S09 are delivered and reported separately.
- The two earlier pupil sessions are still there, none was open and no advisory lock was left. No Supabase logs were read.
- Undoing needs John's approval and works only until a pupil starts Unit 2 work.

| File | SHA-256 |
| --- | --- |
| forward.sql | `a42205165bee1783b1dce8079de82fbdd7427d4179cc5586c9ee1144d530fd0a` |
| restore.sql | `26bd9ce36f8869e5b18425121da85db70272d75c79e91ea2fa06f659ddb3d900` |

## Effects to know

- **A pupil can pass knowing nothing of S07 and S09.** That is the decision; the result still shows them.
- **Some pupils who pass now would fail.** With all four S07 and S09 answers right and 9 of 12 on the rest, a pupil has 13 of 16.
- Teachers see practice from before and after the change as separate estimates. On production this concerns one pupil's single practice.
- One completed starting check and one completed practice exist on production. Both keep counting. There is no final check yet, so nobody's result is affected.

## Not covered

- The teacher page itself was not opened with this data; only its calculation ran.
- Edge Functions were not run; the pupils called the database functions directly.
- No Unit 2 work was started on production under the new rule.
- Unit 1 and the no-hint readiness question are separate decisions and are not included.

Affected production QA: the Chapter II to VI read checks share one Unit 2 rule check. It now accepts exactly the old rule or exactly the new one, so it works before and after an install. Production QA not run (paused by owner). Owner usability acceptance: not given.
