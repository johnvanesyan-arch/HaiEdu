# Master admin audit — 24 December 2026

John asked for an audit of the master admin pages. This is a read-only audit. After seeing mock-ups, John approved items 1–7; they are described in [master admin pages](master-admin-pages-20261224.md). Items 8–10 are not approved.

## What was checked

- `admin.html` (Home, Schools, an opened school, Accounts, Archive, Deletion requests, Audit), `admin-security.html`, and the school invitation on `school-admin.html`.
- Real page code from the PR 602 branch (commit `ea47fd3a`) with made-up data: 390 px and 1280 px wide, 200% text at 390 px, full lists, empty Home and Schools, failed loads and late replies.
- Server functions were read in the repository; the two staff invitation functions were also read in the live database. Production was read for counts only, without personal data.

Production counts on 24 December: 2 schools, 1 master admin, 1 content team account, 2 school admins, 3 active teachers, 3 active and 2 archived students, no open invitation, no open deletion request.

Not checked: a signed-in master admin, real emails, a real deletion, text contrast, and the inner workings of `curriculum-transition.html`.

## Facts

### Wrong or missing

| # | Finding | Evidence |
|---|---|---|
| F1 | Pressing **Cancel** when rejecting a deletion request still rejects it, with the reason “not verified”. The admin otherwise has to type an English code. | Reproduced: the page sent `reject_deletion` after Cancel. `rejectDeletion` in `web/admin.js`. No deletion request is open now |
| F2 | A slow reply can replace a newer one. After “next page” then a search, the list went back to page 2 of the old list. A late Audit error also appeared on the Accounts page. | Reproduced with delayed replies |
| F3 | After changing page or searching, “loading…” stays on screen although the list has loaded. | Reproduced on Schools; Accounts and Archive share the pattern in code |
| F4 | When Home or Audit fails to load, the page stays blank with a general message at the bottom that asks the admin to “check the data”. | Reproduced |
| F5 | A school cannot get a second or replacement admin. The only school admin invitation always creates a new school. Home warns about schools without an admin, and suspending the last admin says “first appoint another”, but no page or function can do it. | `provision-staff-account`; live `service_authorize_staff_invite_14b` |
| F6 | No page creates a content team or second master admin account. Home always warns that a second master admin is missing and links to Accounts, where the only option is to promote an existing content team account. | `manage-admin-account`, `provision-staff-account` |
| F7 | The audit list is incomplete. It covers account, role and privacy actions only. Invitations, school years and class changes are recorded in another table that no page shows. The list also stops at 100 entries without saying so. | Code; production has 34 entries, none in the last 30 days |
| F8 | On a phone and narrow window the number of students disappears from each school card. | `web/admin.css`; rendered |
| F9 | At 200% text on a phone, Home is 383 px wider than the screen because of long action codes. | Measured with real codes |
| F10 | An opened school has no address of its own. Reloading closes it, and there is no close or back button. | Reproduced |

### Clutter

| # | Finding | Evidence |
|---|---|---|
| C1 | The menu has 9 entries. On a phone about two and a half are visible; the rest need sideways scrolling. | Rendered |
| C2 | All six sections repeat the same title card and a notice about deletion. On a phone the section's own title starts at 677 px of an 844 px screen. The browser tab title never changes. | Measured |
| C3 | An opened school appears below the whole list: with 20 schools, more than 6,600 px down on a phone. | Measured |
| C4 | Home is 3,322 px tall on a phone. Its four shortcuts repeat the menu. Archived accounts count as “needs attention”, although nothing has to be done. | Measured; server code |
| C5 | Actions appear as codes such as `admin.account_suspended`, with raw identifiers and the word “success”. | Rendered |
| C6 | Tables on a phone hide more than half their width. In Accounts and Deletion requests the action buttons are off screen. | Measured: 516 px hidden |
| C7 | English is mixed into Armenian: “Master admin”, “authenticator”, “AAL2”, “MFA”, “Supabase Auth”, “owner”, and the role filter. | Rendered |
| C8 | Inviting a school is on the school admin's page, under the title “School accounts”. The result is not next to the school list. | Rendered |
| C9 | School results inside an opened school have no inner space and show five filters before the numbers. | Rendered |
| C10 | “Refresh” breaks mid-word on Schools and Audit at 1280 px. | Rendered |

## Proposed changes

Ranked by possible harm, then whether the admin is blocked or misled, then how often it is met, then effort.

### Pages only, no server change

1. **Safe deletion requests** (F1). Cancel does nothing. The reason is chosen from an Armenian list. The final step names the account.
2. **Correct loading and errors** (F2–F4). Old replies are ignored; a failed load says so in its place, with “try again”.
3. **Short menu and clear titles** (C1, C2, C10). Four entries: Home, Schools, Accounts, Activity log. Archive and deletion requests move inside Accounts; school invitation inside Schools; Security next to Account. Curriculum changes stays reachable from Home. The deletion notice appears only at deletion requests.
4. **Schools and one page per school** (F8, F10, C3, C8, C9). The list with an “Invite school” button and waiting invitations; each school opens by itself with its own address and a back link, showing admins, teachers and classes, and results.
5. **Short Home** (C4). Only what needs action, then numbers that link to their pages.
6. **Readable activity log** (F9, C5, and the honest part of F7). Plain Armenian sentences, technical details folded, and a line saying what the list does not include.
7. **Phone rows and plain Armenian** (C6, C7). One block per account with its buttons visible; one Armenian name for each role and security step.

### Need a server change and separate approval

8. **Add another admin to an existing school** (F5).
9. **Invite a content team member or second master admin** (F6). A master admin has full access, so this needs careful limits.
10. **Show school events in the activity log** (F7).

Browser and service failures (earlier finding A8) are already collected by the scheduled failure observer workflow. No page is proposed for them.

Old links such as `admin.html#archiveSection` and `school-admin.html#pendingPanel` must keep working.

## Affected production QA

None now; no page changed. If built: `sprint-14d-analytics-qa` depends on `admin-security.js` and `school-admin.js`, `sprint-14-actions-qa` on the shared school results view, and several suites on the shared menu. The full list must be made with `scripts/check-browser-qa-triggers.mjs` in that change.

Production QA not run (paused by owner). Owner usability acceptance: not given.
