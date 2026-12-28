# Public privacy page, contact line and empty-class reminder

Date: 28 December 2026. Status: **built, not released.** John approved the three [mock-ups](stage-4-school-onboarding-review-20261228.md) on 28 December. No database or Edge Function change.

## What changed

| Page | Before | After |
|---|---|---|
| `data-notice.html` (new) | No privacy notice could be read without signing in | A plain page for students and parents, with no scripts and no sign-in |
| Invitation | “I have read the privacy information” opened the account settings page | It opens the notice |
| Sign-up | No privacy link | A link to the notice before “Create account” |
| Sign-in | No way to get help | Ask your teacher or school first, then write to the contact address; link to the notice |
| Public page | Copyright line only | Also the notice and the contact address |
| School admin Home | Nothing about classes without students | Names the open classes of the current year without students and links to the teacher |

## Blanks that stop the release

Text in `[[…]]` waits for John: the contact address, how long data is kept, and the companies that hold it. `tests/public-notice.test.mjs` fails until all are filled, so the required CI cannot pass. This is deliberate and must not be skipped.

From the site's own configuration the companies include Supabase (database, sign-in and files), Vercel (website) and Cloudflare (security check at sign-in). The company that sends email was not established. John confirms the list.

## How the statements were checked

Access was read from the code, not tested with real accounts. Compared with the mock-up, the page now also says that uploaded files are stored, that a school admin sees students' names and email addresses, and that the platform admin sees school totals. The wording has not had a legal review.

## Trade-off

Home now makes one more request, to the existing `get-school-admin-overview`, once per visit. That reply is larger than the others because it lists the school's students. If it fails, Home says nothing about empty classes. A count-only reply would need a server change.

## Verification

- Unit tests: 2,361 in three parts. Three failed at first (two page counts and one wording rule), were corrected and pass on rerun. One still fails on purpose: the blanks check above.
- Browser tests: all 928 tests in the 38 files that use the changed pages. Two sign-up tests used a locator that expected one link in the sign-in card; it now names the link, and the file passes (64 of 64).
- New tests: the notice at 390 and 1280 pixels and at 320 pixels with 200% text, every link to it, and the reminder with none, one and several empty classes, an archived year and a failed read.
- Web asset, teacher bundle, wording, font, favicon and QA trigger checks pass. The finished pages were looked at at 390 and 1280 pixels.
- Not checked signed in on production.

Affected production QA: every suite whose triggers include the shared files below; no script needed a change.

- `web/school-admin.js`: Sprint 14D analytics.
- `web/account-access.html`, `web/index.html` and shared wording: the learner, mobile and Sprint 14 suites that sign in or open the public page.

Production QA not run (paused by owner). Owner usability acceptance: not given.
