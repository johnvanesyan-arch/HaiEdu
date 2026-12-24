# Master admin pages: one job per page — 24 December 2026

Status: **[live](#release).** John approved items 1–7 of the [master admin audit](master-admin-audit-20261224.md) after seeing mock-ups. Items 8–10 (a second admin for a school, inviting content staff or a second master admin, school events in the history) need a server change and are not built.

## What changed

| Page | Before | After |
|---|---|---|
| Menu | Nine entries, about two and a half visible on a phone | Home, Schools, Accounts, History, all on screen. Account stays at the top; login protection and curriculum changes open from Home |
| Home | 3,322 px on a phone; shortcuts repeating the menu; archived accounts listed as a problem | Only what needs a decision, each with a link to the place where it is made, then four numbers that open their pages |
| Schools | List here, invitations on the school admin's page | The list, “Invite a school” and all waiting invitations in one place |
| One school | Opened below the whole list, no address, closed by a reload | Its own page and address, with a way back: admins, teachers with their classes, results |
| Results of a school | Five filters before the numbers | Totals, then one row per class; filters and the full record folded. Uses the same table as the school admin's Results page |
| Accounts | Three menu entries; buttons off screen on a phone | Current, Archive and Deletion requests as three parts of one page, one block per person with its buttons visible |
| History | Codes such as `admin.account_suspended`, 383 px wider than the screen with large text | Sentences grouped by day; codes only under technical details. States that it shows the last 100 account, role and privacy actions, and not invitations, school years or classes |
| Login protection | “AAL2”, “authenticator”, “MFA” | Plain Armenian. Asks for a second device while only one is registered |

## Defects fixed

| Audit | Defect | Now |
|---|---|---|
| F1 | Cancelling a rejection still rejected the deletion request | Closing the window does nothing. The reason is chosen from a list, and the window names the account |
| F2 | A slow reply could replace a newer list | Older replies are ignored |
| F3 | “Loading…” stayed after the list had loaded | It ends with the load |
| F4 | A failed Home or History stayed blank | The page says so in its place and offers “Try again” |
| F8 | Student numbers disappeared from the school cards on a phone | Always shown |
| F9 | Home was wider than the screen with large text | Fits at 320, 390 and 1280 px, and at 390 px with 200% text |
| F10 | An opened school had no address, close or back | It has all three |

Also found while building: the skip link on the school admin and master admin pages changed the address and sent the reader back to Home. It now moves the focus and keeps the section open.

The full test run found two more:

- On the school admin page, already released, a link straight to the invitation form did not put the cursor in the email field when part of the page loaded late. The form worked, but the reader had to tap the field.
- Before sign-in, the new master admin and login protection pages had no side margins on a phone, and with 200% text their headings broke inside a word.

Found in review of PR 603: the account link on a school's page searched for the whole email address, but the service replaces `_`, `%`, `,` and brackets with spaces first, so an address with one of these opened an empty list. The search box has always had this limit. The page now searches for the part after the last such character, which can also bring up similar addresses.

## Behaviour to know about

- Erasing a student's data now requires typing the student's own email address, or their name if there is none. This is slower on purpose, because it cannot be undone.
- Search runs by itself after a short pause.
- Suspend, activate, archive and role changes still use the browser's own question window, as on other pages.
- `school-admin.html` no longer serves the master admin. Its old links open Schools or its invitations. Old links such as `admin.html#archiveSection` still work.
- From the curriculum changes page the master admin's menu has only content links, as before. There is no direct way back to Home from there.

## Scope

Subject-neutral: subjects, classes and chapters come from server data. No server function, database, access rule, scoring or curriculum change. The shared menu changed only for the master admin; the snapshot test confirms that every other role's menu is identical. The skip link fix applies to the school admin and master admin pages.

The frozen copy of `school-analytics-view.mjs` in `tests/fixtures/admin-shared-copy-baseline.json` was renewed, because that view was redesigned on purpose. The master admin page is its only user.

## Production QA audit

Affected production QA:

- `sprint-14d-analytics-qa` lists the changed pages as entry points. Its script only uses the school admin pages.
- `sprint-14-actions-qa` opens the school admin pages, whose script and shared menu file changed. It uses none of the removed parts.
- `resource-assignments-acceptance` compares the published copies of the changed files.

`b123-usability-reads` only checks that a master admin lands on `/admin.html`, which is unchanged. No script needs a change. Production QA not run (paused by owner).

## Release

With John's approval, [PR 603](https://github.com/johnvanesyan-arch/HaiEdu/pull/603) was merged on 24 December 2026 at 19:44 UTC as `b4c7f63a`. [CI](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/51655222097) passed on that commit at 20:06 UTC, and `haiedu.am` and `www.haiedu.am` then moved to the deployment built from it. No signed-in check was made on the live site. Production QA not run (paused by owner); a targeted manual run of `sprint-14d-analytics-qa`, `sprint-14-actions-qa` and `resource-assignments-acceptance` is recommended.

## Verification

All with made-up accounts, never on production:

- 93 native browser test files pass. The full run found three failing files. One led to the invitation link fix above. The other two still expected the old page or lacked a step in their setup; correcting one of them exposed the broken heading. After the fixes, the 16 files that open the changed pages were run again and pass.
- 324 standard test files pass (2,314 tests). The related ones were run again after the fixes.
- Nine full journeys against a local database pass, after the fixes.
- New tests: `tests/browser/master-admin-pages.browser.test.mjs`, and three on the school admin pages (skip link, and the invitation link with a late script or style). The two invitation link tests fail on the previous source. The first 21 master admin tests also fail there, but many because they look for parts that did not exist, so that alone does not prove each defect; the audit reproduced the defects directly.
- No sideways scrolling at 320, 390 and 1280 px, or at 390 px with 200% text.
- Static checks and the browser QA trigger check pass.

Not checked with a signed-in master admin on production, and no real email or deletion was sent. Owner usability acceptance: not given.
