# Large text, menu and recipient names — 28 December 2026

**Status:** released on 28 December 2026 through [PR 649](https://github.com/johnvanesyan-arch/HaiEdu/pull/649), merge commit `7e705471`. John approved building all six fixes from the [Stage 7 review](stage-7-follow-up-repairs-review-20261228.md). No database, Edge Function or permission change.

## What changed

| # | Problem | Change |
|---|---|---|
| 1 | The student side menu hid page links in short windows or with enlarged text | The whole menu scrolls, as the staff menu already does; the links keep their full height |
| 2 | Progress results broke into single letters on phones with enlarged text | The result moves below its status when it no longer fits beside it |
| 3 | Teachers saw only a count of chosen recipients | The chosen names appear near the send button, also while a search hides them. Applies to own tasks, course writing and materials |
| 4 | Screen readers announced identical buttons in lists | Each button also says the task or draft title, and the pupil where there is one. Applies to the review lists, Today, sent work, drafts and class lists |
| 5 | Course cards and page titles broke inside words with 200% text on phones | The picture and the account button move to their own row when space runs out |
| 6 | My Work and the listening bar were wider than the phone screen with 200% text | Both stay inside the screen |

Normal text size keeps its layout, except that at 320 px the Progress row side margin is about 1 px smaller.

## Scope notes

- The visible button texts are unchanged. The only new visible words are «Ընտրվածներ՝» followed by names.
- The names are display only. The ids sent to the server are unchanged.
- Sent practice needs no names line: its form always lists every pupil with their tick.
- On a 320 px phone with 200% text, a word wider than its whole line still breaks.
- Not fixed: on a desktop with 200% text, the status column of the skills table is still narrow and wraps between words. The approved fix covered phones.
- The student side menu now scrolls the sign-out control below the fold in short windows, where before it cut off page links.
- The interface copy inventory was re-pinned for three teacher modules. Their reviewed Armenian texts are unchanged; one teacher label, «Բացել», was added.

## Evidence

- [Phone, before and after](evidence/large-text/phone-before-after.png)
- [Side menu, before and after](evidence/large-text/menu-before-after.png)
- [Chosen recipient named while a search hides them](evidence/large-text/recipients-after.png)

Pictures and layout checks use synthetic data in isolated Chromium, not signed-in production pages. The new regressions were also run against the previous source. Every fix has at least one regression that fails there. The Progress cases at 320 px with 200% text and at normal text pass on both versions.

## Production QA

Six workflow path lists now include `web/recipient-names.mjs`. The QA scripts find these controls by data attributes, which did not change, so no script needed an update.

Affected production QA: `chapter-ii-pilot-read-acceptance`, `chapter-iii-pilot-read-acceptance`, `chapter-iv-pilot-read-acceptance`, `chapter-v-pilot-read-acceptance`, `chapter-vi-pilot-read-acceptance`, `english-unit1-pilot-read-acceptance`, `english-unit2-pilot-read-acceptance`, `english-unit3-pilot-read-acceptance`, `mobile-browser-qa`, `resource-assignments-acceptance`, `sprint-14-actions-qa`, `sprint-14d-analytics-qa`, `sprint-15a3-authenticated-qa`, `teacher-feedback-acceptance`, `teacher-loading-rollout-acceptance`, `teacher-performance`.

Production QA not run (paused by owner). Owner usability acceptance: not given.

## Release

| Step | Result |
|---|---|
| Checks on the pull request, commit `e797f5d5` | All passed, including `Platform release checks` |
| Merge, approved by John | 28 December 2026, about 21:13 UTC, `7e7054713075722a9a3a0bed0c0346d06148525a` |
| [CI on the merged commit](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/52386707695) | All five jobs passed, finished 21:43 UTC |
| Live site | `haiedu.am` and `www.haiedu.am` report the merge commit at 21:43 UTC. The 30 style, script and font files behind the course and teacher pages match the merged build on both domains. |
| Database, Edge Functions, settings | Not changed |
| Supabase logs | Not read |

The live check compared public files. No one signed in for it, so the signed-in pages were not looked at on production.
