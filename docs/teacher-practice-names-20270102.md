# The teacher's work history names each practice — 2 January 2027

**Status:** live since 2 January 2027, seen at 08:48 UTC. John asked for it on 2 January 2027 ("Build practice names").

## What changes

| Before | After |
|---|---|
| Every practice in «Աշխատանքների պատմություն» said only «Վարժություն · Ավարտված» | The skill the practice was for shows under that line, by name |
| The server's sentence after a passed check was «Ստուգարքի պահանջները կատարված են։» | «Ստուգումը հանձնված է։», the wording John approved for the page |

- Starting checks, reviews and final checks cover the whole unit, so they name no skill.
- The name is the skill saved when the practice started. A practice can also include questions on other skills.
- A practice with no saved skill, or with one the unit does not list, shows no name rather than a guess.
- The same line is used in the school view and the personal-account view.

## How it is built

- Server: each entry in `sessions` from `get-teacher-student` gains `targetSkillId`, in the school and the personal answer. The field was already read from the database and not sent. Access rules are unchanged, and the teacher already sees the same skills in the same answer.
- Page: `workSkillMarkup` in `web/teacher-skill-evidence.mjs` finds the name in the rows the page already has.
- No database change. This is shared core: it uses saved skills and names no subject.

## Edge Functions

`_shared/institutional-teacher-analytics.ts` is imported by two deployed functions. On 2 January 2027 both were read back and every file matched the repository before this change.

| Function | Live version before | Sign-in setting to keep |
|---|---|---|
| `get-teacher-student` | 29 | `verify_jwt` off (it checks the sign-in itself) |
| `get-teacher-dashboard` | 37 | `verify_jwt` on |

`get-teacher-dashboard` returns the same pupil records, so it also gains the field and the sentence. The order is safe either way: an old page ignores the field, and a new page without the field shows no name.

## Affected production QA

None needs a change. Only `scripts/teacher-class-qa.mjs` opens this history for production suites, by a stable hook that is unchanged. No production suite reads the line or the old sentence.

## Verification

- New server test and new page checks (phone, tablet and desktop at doubled text) fail on the previous source and pass now.
- Teacher, analytics and staging-script unit tests: 321 pass. Teacher browser tests: 107 pass.
- The signed-in class-learning journey passes locally with the real database and functions. It now checks that the page shows exactly the skill the server saved.
- Rendered pages looked at: 1280px, 390px, and 390px with doubled text; no sideways scrolling.
- Full suites on this source: 2,433 of 2,433 unit tests and 1,508 of 1,508 browser tests pass.
- The signed-in class-mastery journey also passes locally.

## Release evidence, 2 January 2027

- John approved the merge ("Merge PR 671 when green, no other agent active") and the deploys ("Update both functions").
- PR 671 merged at 07:47 UTC as `5ecae5d3`, with every required check green on its head `05146c0c`. It went in after PR 670, which was live by then.
- `get-teacher-student`: version 29 to 30, `verify_jwt` off. All 9 files were read back. The code matches the merged source; the only difference is one missing blank line at the end of `index.ts`.
- `get-teacher-dashboard`: version 37 to 38, `verify_jwt` on. All 12 files were read back and match exactly.
- Both functions answer 401 to a request without a sign-in and to one with an invalid sign-in.
- Main CI run 53268208105 passed, including `Platform release checks` (08:47 UTC). The database job took about 59 minutes instead of the usual 40 to 42; it passed without a re-run.
- `haiedu.am` and `www.haiedu.am` both served `5ecae5d3` at 08:48 UTC.
- Not exercised: a signed-in live check as the teacher. John has been asked to look.
- Supabase log reads: none.

Production QA not run (paused by owner). Affected suites: none.

Owner usability acceptance: not given.
