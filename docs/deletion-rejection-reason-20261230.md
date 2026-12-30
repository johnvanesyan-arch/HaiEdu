# Deletion request: the reason for a rejection

Date: 30 December 2026. Approved by John after seeing the mock-up and the Armenian wording. Scope: the shared account page, the master admin's rejection window and `get-my-privacy`.

**Status: live since 30 December 2026, 18:25 UTC.** Merged as `3c42fe0c` ([PR 661](https://github.com/johnvanesyan-arch/HaiEdu/pull/661)); `get-my-privacy` version 18 is deployed. Production QA not run (paused by owner). Owner usability acceptance: not given.

## The problem

A master admin already had to choose a reason when rejecting an account-deletion request, and `get-my-privacy` already returned its code. The account page showed only that the last request was rejected, inside a folded section.

`get-my-privacy` also returned requests the signed-in person had made for someone else. When a master admin asked to delete an archived pupil, that request appeared on the admin's own account page.

On 30 December 2026 production held three past requests: two completed, one cancelled, none rejected. No one had met either problem.

## What changed

| # | Before | After |
|---|---|---|
| 1 | One line: the last request was rejected | A label on the folded line. Inside: the reason, what to do next with the support address, and that the account and data are unchanged |
| 2 | The rejection window explained reasons in its own words | It says the person will see the reason and quotes the exact sentence |
| 3 | Four reasons for every account | "Duplicate request" is no longer offered: the database allows one open request for an account. "Staff account" is offered only for staff |
| 4 | An admin's page could show a request made for a pupil | `get-my-privacy` returns only requests about the signed-in account |

`web/deletion-rejection.hy.mjs` holds the sentences for both pages. `manage-admin-account` is unchanged and still accepts all four codes, so older open pages keep working. An older or unknown code shows no reason, only whom to ask.

## Limits

- No email is sent. The person sees the reason when they open their account page.
- "Data must be kept" says that the law requires it. Whether any law does is not established. It should not be used until the delayed legal check confirms it.
- The service still accepts a staff reason for a pupil's account if a request is sent without the page.

## Verification

- New tests fail on the previous source: the service answer, the account page and the rejection window.
- The account page and the window were checked in Chromium with made-up accounts at phone and desktop widths and at 200% text.
- The support address on the account page is on the reviewed public-address list, and the test that keeps every contact line on one address covers the page.
- The localization check, the web build and the browser QA trigger check pass.
- Not checked: a signed-in page on the live site.

## Affected production QA

Teacher feedback acceptance and Sprint 14D analytics (new file in their dependency map), and resource assignments acceptance (it compares the served files with the source). The trigger lists and both file comparisons include the new file.

## Release evidence — 30 December 2026

John approved the function update and the merge together and confirmed that no other agent was merging or releasing.

| Step | Result |
|---|---|
| Checks on the pull request | All required checks passed on `ba1b4511`. The first commit failed the public-address check; the account page was added to the reviewed list. The automated review of the first commit had no findings |
| `get-my-privacy` | Before the update, version 17 matched the previous source. Version 18 was deployed at 17:48 UTC and read back: both files match the repository byte for byte, and sign-in is still required (a request without it returns 401) |
| Merge | `3c42fe0c`, 17:48 UTC, with no workflow running or queued on `main` |
| CI on `main` | [Run 52806160357](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/52806160357) passed at 18:25 UTC |
| Live pages | `haiedu.am` and `www.haiedu.am` serve `3c42fe0c`, build `da733bcf…`; the account page on both contains the rejection box |
| Error monitor | The new build was registered automatically ([run 52812588606](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/52812588606)) |

No database change was needed. No Supabase logs were read. Production QA not run (paused by owner).
