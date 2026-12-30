# Skill readiness: one recent right answer without help — 30 December 2026

**Live since 30 December 2026.** [PR 659](https://github.com/johnvanesyan-arch/HaiEdu/pull/659) merged as `0e15424c`; John approved each release step. John chose this rule on 30 December 2026 after seeing its measured effect. It is stricter than option B, which he had chosen on 20 November for rehearsal only.

## The rule

A skill counts as ready for the final check when either of these is true:

| Route | Condition | Change |
| --- | --- | --- |
| Score | High enough score and enough answers, **and at least one of the latest answers is right without help** | The part in bold is new |
| Recovery | Most of the latest answers right without help | None |

"Latest" is each course's own existing window: the last five answers, or three in some courses. The score formula and thresholds are unchanged.

**Why not option B.** B accepts one right answer without help from any time. The diagnostic has no help, so one lucky answer there would meet it for good.

## Effect measured before building

- **Live records:** 3 pupils hold 24 skills at the ready score. None loses it. Help was opened on 10 of 334 answers.
- **Simulation** (the real formula, invented pupil behaviour): pupils who use help on some questions become ready as fast as before. Of pupils who always use help after the diagnostic, 11% become ready, instead of all of them today and 58% under option B. Use the direction, not the exact numbers.
- **Downside:** a ready skill can go back to "not ready" after several answers with help. The page then says what is missing.

## What changes

| Part | Change |
| --- | --- |
| [Database package](../supabase/releases/skill-readiness-unaided-1/forward.sql) | One new helper decides the score route. Readiness, the early end of practice and the course page use it. [restore.sql](../supabase/releases/skill-readiness-unaided-1/restore.sql) undoes it exactly at any time. |
| `get-mastery-check-status`, `start-learning-session`, `get-student-dashboard`, `get-session-item` | Physics 7 Unit 1 has its own copies of the rule. They now share one file, `_shared/skill-readiness.mjs`. |
| Course, Physics 7 Unit 1, progress and final check pages | A skill that lacks only this answer shows «Ճիշտ պատասխանեք գոնե մեկ հարցի առանց օգնության։». The course page badge reads «Գրեթե պատրաստ է» instead of «Ամրապնդում է պետք». |

Practice no longer stops on the score alone. It goes on until the rule is met or the session's questions run out.

For a pupil with a very long history, the Unit 1 functions now read the latest answers of each skill separately, so practice in other skills cannot hide the needed answer. If the answers cannot be read, the function returns an error instead of "not ready".

**Not affected:** final checks already open, second and third attempts, saved answers, scores and results.

**Known limit:** teacher pages still show the score band only. A skill can look strong to the teacher while the pupil needs one more answer without help. This is not changed here.

## Release

| Step | Evidence, 30 December 2026 |
| --- | --- |
| Database package | Migration `20261230130521 skill_readiness_unaided_1`. The three changed functions match the tested versions. Ready skills were the same before and after for all 25 model configurations, and no skill lacked only the new answer. |
| Four functions | `get-mastery-check-status` 29, `get-session-item` 32, `get-student-dashboard` 39, `start-learning-session` 43. Every file read back equals the source at `0455f386`. All four refuse a request without sign-in. |
| Importing functions | Only these four import `_shared/skill-readiness.mjs`. No other shared function file changed. |
| Pages | Merged at `0e15424c`. [CI on the merged commit](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/52762472080) passed at 14:31 UTC, including `Platform release checks`. Both site addresses served build `7a243086…` from the same minute. The rule was live on the server before the pages explained it, from the function deployments shortly after 13:05 until 14:31. |

## Verification

- [The database test](../tests/skill-readiness-integration.py) ran the unchanged package on a throwaway PostgreSQL 17 database, with invented questions and pupils. It reproduced the problem first. It covers the refusal and its reason, the one missing answer, the five-answer window, practice, open checks, a second attempt, Physics 7 Unit 1 through its real handlers, a failed install and the exact undo.
- The [unit tests](../tests/skill-readiness.test.mjs) cover the shared rule. The [page tests](../tests/browser/unit-1-pass-rule.browser.test.mjs) cover the four pages on a phone, on a computer and with 200% text.
- Not checked: the live site with a signed-in pupil.

No Supabase logs were read. Production QA not run (paused by owner). Its scripts match no changed wording or element, and no fixture account loses a ready skill. Owner usability acceptance: not given.
