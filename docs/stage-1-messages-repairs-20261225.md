# Stage 1: Armenian wording and page repairs

25 December 2026 UTC. First of four stages bringing the unreleased December work to production. Status: live since 25 December 2026; see [Release](#release).

## How the December work was used

The Sprint 18 branch changes 156 source and test files. Most of that moves existing text into new catalogue files, which conflicts with the student, school admin and master admin pages released since. This stage takes the changes people can see and leaves the text where it is. The catalogue move can be done later without changing what users read.

The later repair register lists 17 workflow findings. Nine belong to features that are not in production (school years, planned assignments, national administration). The other eight were checked against current source:

| Finding | Result |
| --- | --- |
| N1 Old "access" warning stays on student Home after the page recovers | Repaired |
| N2 Class code lost after Forgot password or Create account | Repaired |
| N3 Keyboard focus lost when returning to sign-in | Repaired |
| A1 School overview says ready when a list failed or is empty | Already covered by the school admin redesign |
| A2 Year message shown under the wrong school | Already prevented: the school selector is locked while an action runs |
| A5 Overlapping school year shows a generic error | Already covered by the redesign |
| N4 Dates shown in English format without Armenian browser data | The reported support page is not in production |
| W3 Two pupils with the same name look identical to the teacher | Built as John decided: a short code only when names match |

## Pupils with the same name

The December repair added a long code to every pupil's name. John decided on 25 December to show a short code only when names match.

- When two pupils of one class have the same name, a teacher sees `Անի Պետրոսյան · № 7F3A` and `Անի Պետրոսյան · № C81D`. All other names stay as they are.
- Letter case and extra spaces are ignored. Pupils without a name count as sharing one.
- The code is the same in every place a teacher reads the name: class list, pupil panel, sending, review, writing, materials, Today and activity.
- A pupil who left the class still counts, because their work stays there.
- Codes apply inside one class. Pupils and school admins do not see them. The code is not the account id and is never used to find or authorize anyone.

Limit: the code separates two entries but does not say which child is which. The teacher learns that from the work, or the pupils can add a fuller name.

The change is one database package, `supabase/releases/matching-pupil-names/forward.sql`: one new private function, and only the projected name changes in nine existing functions. `restore.sql` returns the previous functions. The teacher page now takes the panel title from the class list. On 25 December no production class had matching names, so nothing visible changes at first.

## Wording

| Where | Before | Now |
| --- | --- | --- |
| Physics 7 mastery messages (six) | mastery check | յուրացման ստուգում |
| Diagnostic rule | worked example-ներ | լուծված օրինակներ |
| Question editor and its service message | Content Reviewer | բովանդակության ստուգող |
| Account page, master admin | Master admin | Հարթակի ադմին |
| Remove pupil confirmation; pupil without a name | Ուսանող (university student) | Աշակերտ |
| Teacher and account page titles | Armenian Mastery Platform | HaiEdu |

"Spam" is kept in the invitation help because many mail apps use that label. Four old modules that no page loads still contain English terms; a test fails if a page starts loading them.

## Account emails

Sprint 18 also drafted nine Armenian account emails. They are not included. They are configured in the Supabase dashboard, the current templates have not been read, and the wording needs John's review.

## Release

[PR 612](https://github.com/johnvanesyan-arch/HaiEdu/pull/612) was merged from John's account as `ad823508` on 25 December 2026, with exactly the files tested as `42dce6b8`. John approved the database package and the five Edge Functions separately.

- **Website.** Required CI passed on the merged commit. `www.haiedu.am` serves `ad823508`, and `haiedu.am` redirects to it (read at 13:38 UTC).
- **Matching names.** `matching-pupil-names/forward.sql` is installed (recorded as `20261225131709`). Before: all nine functions matched the versions the package expects. Read back: all nine match the intended versions with owner and rights unchanged, and only the server role can call the new function. No user data was changed. No current pupil names match, so no code is shown.
- **Edge Functions.** Each was compared with source before the deploy, then deployed one at a time and read back. Every file matches the merged repository, and the sign-in setting is unchanged. Each function starts and refuses a request without sign-in.

| Function | Before | Now | Files read back |
| --- | --- | --- | --- |
| `get-mastery-check-status` | 25 | 26 | 9 of 9 |
| `start-learning-session` | 39 | 40 | 13 of 13 |
| `manage-content-quality` | 22 | 23 | 6 of 6 |
| `get-teacher-student` | 26 | 27 | 9 of 9 |
| `get-teacher-dashboard` | 34 | 35 | 12 of 12 |

`get-teacher-student` checks sign-in in its own code, so the platform check stays off as before. The last two are the only functions that carry the shared `institutional-teacher-analytics.ts` text.

One CI job on the final version failed first because the runner could not download the storage image. It passed when run once more; no code changed.

Not checked: any page with a signed-in student or teacher, and a name code on the live site. No independent review took place: the automatic one had reached its usage limit.

To undo: `restore.sql` returns the previous nine database functions. The pages work with either version of the Edge Functions.

## Verification

- The eight new account and Home tests fail on the previous source and pass now. The 57 existing account tests pass on both.
- CI on the first version of PR 612 found a defect in the warning repair: when sign-in was reported while student Home was still starting, Home stayed closed. The isolated browser tests had not simulated that. It is fixed before release, with a new test that fails on the first version. All ten full local journeys (real sign-in, database and services) then passed locally.
- A new wording test covers every reachable page and service.
- `tests/matching-pupil-names-integration.py`, on a disposable local copy with real Postgres and now in CI: names are unchanged without a match, both codes agree in twelve places, codes survive a pupil leaving, other classes are unaffected, browsers cannot call the function, a failed install changes nothing, and undo restores the exact previous functions. The previous function bodies in that copy match those read from production.
- The matching-names page test covers 320px and 1280px at 200% text and fails on the previous page.
- Standard tests: 2,342 of 2,342. Affected native browser suites: 946 of 946 in 49 files; after the last teacher page edit, the 37 files that load it passed again (553 of 553).
- Seen but not changed: at 320px with 200% text, the pupil panel already scrolls 22px sideways because of long words below the name.
- Teacher bundle, browser assets, interface inventory, icon, font, type and QA trigger checks pass.

Affected production QA: `sprint-14-actions-qa` (teacher page and class names) and `sprint-14d-analytics-qa` (account page). No script change is needed: no suite matches the changed wording, and the ids and controls they use are unchanged. Other suites load shared files changed here but do not exercise the changed behaviour.

Production QA not run (paused by owner). Owner usability acceptance: not given.
