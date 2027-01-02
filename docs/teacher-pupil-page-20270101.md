# The teacher's pupil page after a final check — 1 January 2027

**Status:** live since 2 January 2027 (seen at 00:27 UTC). From [rehearsal step 8](pilot-unit-3-rehearsal-20261231.md). John approved the drawing and asked for all three fixes on 1 January 2027.

## What changes

| Before | After |
|---|---|
| The review table's «Վիճակ» column said «Շեմերը դեռ սահմանված չեն» in every row, and a note above repeated it | The column shows the skill's existing status, for example «Աջակցություն է պետք · 26%», read from the same rows as the skill cards. The note is gone |
| Skill codes, six columns and sideways scrolling | Skill names and four columns that fit. In a narrow panel or with large text each skill is its own block |
| «Դիտարկումներ» and «Օգնություն օգտագործած» columns | The total is in «1 / 1»; answers with help show under it, only when there are any |
| «Հաջորդ քայլը»: «Ստուգարքի պահանջները կատարված են։» beside an unexplained button | «Ստուգումը հանձնված է։ Ցանկության դեպքում ուղարկեք վարժանք՝ «…»։», with the weakest skill. The second sentence shows only when the button does |

One line under the table says what the status is based on: the latest work with enough answers. That is practice, a review or a final check; the starting check counts only when nothing later has enough answers.

No new threshold was set. Results, bands, percentages, access and questions do not change. There is no database change and no Edge Function deploy.

## Scope

Shared core; no subject, grade or unit is assumed. The personal teacher account's page had the same table and uses the same new one.

## Known limits

- On the personal account's page the server marks a mistake in the latest check only when that check was not passed, so «Ոչ» there can mean "passed". This was so before. On the school page it means no mistake in the latest check.
- «Աշխատանքների պատմություն» does not name the skill each practice was for. Not part of this change; whether it needs a server update is not checked yet.

## Release evidence, 2 January 2027

- PR 669: all required checks passed on `28441e13`. John approved the merge and confirmed that no other agent was active.
- Merged as `7e4655ca` on 1 January 2027 at 23:24 UTC. All required checks passed on that commit at 00:04 UTC, and `haiedu.am` and `www.haiedu.am` were both serving it at 00:27 UTC.
- No database change and no Edge Function deploy. No Supabase logs were read.

## Affected production QA

None needs a change: no production QA script reads the changed table, note or wording. Suites that open teacher pages: Chapter III–VI pilots, English Units 1–3 pilots, mobile browser QA, resource assignments, Sprint 14 actions, Sprint 14D analytics and teacher feedback. Production QA not run (paused by owner).

## Verification

- New browser regression at 390, 768 and 1280 px with normal and double text: step wording, skill names, status, help, no sideways scrolling, no cut-off cell, no broken word. All six cases fail on the previous source and pass now.
- Review finding on PR 669, fixed: in the stacked layout a screen reader got the values without their labels. The labels are now read there; the browser regression checks both layouts.
- CI finding on PR 669, fixed: the signed-in Mastery journey compared the page with the server's old next-step sentence. It now expects the approved wording and also checks the skill-name table; it passes locally with the real database functions.
- New unit test for the table, including skills without a result, missing skills and unsafe text.
- All 2,433 unit tests and 1,508 browser tests pass locally, and so do the browser-QA trigger, syntax and generated-file checks.
- The agent did not check the live site signed in; John did (see the end of this record).

Owner usability acceptance: given for «Հաջորդ քայլը». John sent a screenshot of the live page as the test teacher on 2 January 2027: "seems like works as planned". Not given for the review table, which the screenshot does not show.
