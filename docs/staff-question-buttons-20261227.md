# Staff question page: switched-off steps now look switched off

27 December 2026. Live. John asked for it with "Fix the staff question page buttons too".

## Why

The question page shows three steps: save, run QA, approve. A step that is not available is switched off, with its reason written above the button. The buttons still looked active. The page has a grey style for this, but the shared staff button colours outranked it. Found while fixing the [pupil pages](pupil-inactive-buttons-20261227.md).

## What changes

The panel's own grey style (`web/content-workspace.css`) now outranks the shared colours. It applies to the buttons in this panel only.

No wording, behaviour, permission, database, Edge Function or settings change. Nothing in it depends on a subject or grade.

Other staff buttons seen in the browser tests already fade when off, so they are left as they are.

## Verification

- New test in `tests/browser/content-list-navigation.browser.test.mjs`: with nothing to save, only "save" is grey; after an edit, "save" is active and the other two are grey. It fails on the previous source.
- All 2,359 unit tests pass.
- The 47 browser tests of the content pages pass. The other browser tests were not run again locally; CI ran them all and passed.
- The panel was looked at by eye before and after, with sample questions.
- **Affected production QA:** none. No suite opens the question page. Five suites (`english-unit1`, `english-unit2` and `english-unit3-pilot-read-acceptance`, `mobile-browser-qa`, `resource-assignments-acceptance`) start on any change under `web/`, but do not use this page. Production QA not run (paused by owner).
- Not done: a check while signed in on production.

## Release

- John approved the merge with "Watch and merge it".
- [PR 634](https://github.com/johnvanesyan-arch/HaiEdu/pull/634) merged as `cd5ea3c1` at 21:10 UTC on 27 December 2026. All checks had passed on `e927c6eb`; the automatic review had no findings.
- CI on the merged commit passed the first time. `haiedu.am` and `www.haiedu.am` both served it at 21:36 UTC.
- Checked on production without signing in: the page's live styles, applied to test buttons added in our own browser, show both button kinds active when on and grey when off. The real panel, signed in, was not checked.
- No database, Edge Function or settings change. No Supabase logs were read.
- To undo: revert the merge. No record depends on it.

Owner usability acceptance: not given.
