# Sign-in page: pressing too early no longer loses the class code

27 December 2026. John approved preparing the fix. [Live since 27 December 2026](#release).

## Why

The sign-in form is visible before the page's script has loaded. If someone pressed "sign in" in that time, for example on a slow connection, the browser itself submitted the form: the page reloaded, the fields were emptied and the class being joined was dropped from the address. The email and password did not appear in the address.

Found while tracing a failed CI step on `main` after PR 626 ([record](teacher-pupils-tab-link-20261227.md#release)). It is the probable cause of that failure, not a proven one: the log does not show the reload.

## What changes

| On `account-access`, until the script is ready | Before | After |
|---|---|---|
| "Sign in" button, and Enter in a field | Reloads the page and loses the details and the class code | Does nothing; the typed details stay. The button is grey |
| "Create account" link | Opens registration without the class code | Not a link yet |

When the script is ready, both work as before. Nothing else about signing in changes, and no wording changes. The page's main buttons are now also grey while a request is being sent.

Limit: if the script never loads, the button stays grey without an explanation. Signing in was not possible in that case before either.

All 30 pages were loaded with their scripts blocked. The sign-in form is the only form a person could submit too early.

Shared core: every role and subject signs in here. No database, Edge Function or settings change.

## Found, not in this change

The shared pupil theme means to grey out buttons that cannot be pressed (`web/student-surfaces.css`), but a later rule in `web/student-forest.css` paints main buttons green again. This change corrects it on the sign-in page only. On the other pupil pages an unavailable main button can still look active; that needs its own look at every affected screen. Corrected the same day: [pupil pages](pupil-inactive-buttons-20261227.md#release).

## Verification

- `tests/browser/auth-onboarding.browser.test.mjs`: with the script held back, pressing the button, Enter and the link changes nothing; after it loads, sign-in returns to the class link with its code. A second test checks every page for a form that can be submitted before its script. Both fail on the released version. All 64 tests in the file pass.
- Related browser files pass: security (56 tests), student utilities (28), sign-out (37) and student home (67).
- Unit tests: 2,359 passed before the last step, the grey button style. After it, the 63 unit tests that read this page and both sign-in browser files passed again.
- The waiting state was looked at by eye at 390 pixels.
- **Affected production QA:** `sprint-14d-analytics-qa` signs in through this page. No script change: it finds the same button, and the browser tool waits until a button is enabled. Production QA not run (paused by owner).
- On production, after the release and without signing in: the button becomes active on both domains, and the "create account" link carries the class code.
- Not done: a check on a real slow connection, or a real sign-in on production.

## Release

- John approved the merge with "Confirm and merge PR 629 when checks pass".
- [PR 629](https://github.com/johnvanesyan-arch/HaiEdu/pull/629) merged as `41a85a7f` at 16:46 UTC on 27 December 2026. All checks had passed on `6257ee11`, and the automatic review of that commit had no findings.
- CI on the merged commit failed once and passed on its single re-run at 17:35 UTC. Until then both domains kept serving the previous version. `haiedu.am` and `www.haiedu.am` both served the new one when checked at 17:36 UTC.
- No database, Edge Function or settings change. No Supabase logs were read.
- To undo: revert the merge. No record depends on it.

### The failed check

The local dashboard journey signs a teacher out while a second tab is open. All its sign-out checks passed. Its clean-up then waited 15 seconds for the browser to close the second tab and gave up (`logout_companion_close_timeout`). The merged files are identical to those that had passed on the pull request.

Signing out opens the page changed here, so the two were compared: closing a tab in that situation about 220 times each on the previous and the new page took at most 20 milliseconds on both. This used a small local copy, not the full test setup. The cause is not known. The same clean-up stage hung once on 29 November 2026 ([evidence](evidence/algebra-7-chapter-01-ci-cleanup-20261129.json)); the time limit was added then so that it would fail with a name.

Owner usability acceptance: not given.
