# Public privacy page and contact line

Date: 28 December 2026. Status: **live** ([release](#release)). John approved the [mock-ups](stage-4-school-onboarding-review-20261228.md) on 28 December. No database or Edge Function change.

## What changed

| Page | Before | After |
|---|---|---|
| `data-notice.html` (new) | No privacy notice could be read without signing in | A plain page for students and parents, with no scripts and no sign-in |
| Invitation | “I have read the privacy information” opened the account settings page | It opens the notice |
| Sign-up | No privacy link | A link to the notice before “Create account” |
| Sign-in | No way to get help | Ask your teacher or school first, then write to the contact address; link to the notice |
| Public page | Copyright line only | Also the notice and the contact address |

## John's decisions, 28 December

- Contact: one shared support address, shown on the sign-in, public and notice pages.
- Retention: data is kept until the account is deleted. Production's two scheduled jobs clear only technical request counters and browser error reports, so no scheduled job deletes student data earlier. When a deletion is completed, the student's work and files are erased and a record without personal details remains (`docs/teacher-task-privacy-retention.md`).
- Services: Supabase, Vercel and Cloudflare, read from the site's configuration, and Gmail for email, stated by John.

The heading now asks which companies' services the site uses, not which companies hold the data, because Cloudflare and Gmail do more than store. `tests/public-notice.test.mjs` fails if any text is left in `[[…]]` or the addresses differ.

## How the statements were checked

Access was read from the code, not tested with real accounts. Compared with the mock-up, the page now also says that uploaded files are stored, that a school admin sees students' names and email addresses, and that the platform admin sees school totals. The wording has not had a legal review.

## Verification

- Unit and browser tests cover the notice at 390 and 1280 pixels and at 320 pixels with 200% text, every link to it and the contact address.
- The public email check in the required CI stopped the first version. The address is now listed in `docs/qa/public-email-exceptions.json` for the four files that contain it; the check still refuses every other address and file.
- Not checked signed in on production.
- John confirmed on 28 December that the Gmail account works. John answers its messages for now. It is temporary; when it is replaced, change the address in `web/index.html`, `web/account-access.html` and `web/data-notice.html` and the list of allowed addresses (tests fail if they differ), and the Gmail entry in the list of services if email is sent another way.

Affected production QA: the suites that open the public, sign-in or account pages (teacher feedback, Chapters III–VI and the others that sign in). No script needs a change.

Production QA not run (paused by owner). Owner usability acceptance: not given.

## Release

- John approved the merge with "Watch and merge 641".
- [PR 641](https://github.com/johnvanesyan-arch/HaiEdu/pull/641) merged as `781d5c57` at 12:14 UTC on 28 December 2026. All checks had passed on `e3f7716e`. The automatic review of the first version had no findings; it did not cover the later commit that lists the address.
- CI on the merged commit failed at first, so the site stayed on the previous version. One of 1,423 browser tests measured the width of the school admin's Home while that page was still loading its styles. Nothing is drawn at that moment. Delaying the styles gave the same error; the corrected test passes with the same delay. The failed job was run again once and passed.
- `haiedu.am` and `www.haiedu.am` both served the release at 13:08 UTC. Checked there without signing in, at 390 pixels: the notice opens from the public page, the help line shows on sign-in, the link shows on sign-up, the address is on all three pages, no text is left blank and no script error appeared. The link in an email invitation was not opened on production.
- No database, Edge Function or settings change. No Supabase logs were read.
- Open: the wording has no recorded legal review; the mailbox is temporary.
- To undo: revert the merge. No record depends on it.
