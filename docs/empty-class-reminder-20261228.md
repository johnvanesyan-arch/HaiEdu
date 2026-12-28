# Empty-class reminder on the school admin's Home

Date: 28 December 2026. Status: **live** ([release](#release)). John approved the mock-up on 28 December and asked for this part to be released first. It comes from the [review of Sprint 19](stage-4-school-onboarding-review-20261228.md). No database or Edge Function change.

## What changed

Home already listed what needs attention, but not a class without students. It now says «1 դասարան դեռ աշակերտ չունի», names the class and teacher, and links to the teacher's page. With several teachers it links to the list of teachers.

Only open classes of the current school year, taught by a teacher with an active account, are counted.

## Trade-off

Home now makes one more request, to the existing `get-school-admin-overview`, once per visit. That reply is larger than the others because it lists the school's students. The Results page reuses it. If it fails, Home says nothing about empty classes. A count-only reply would need a server change.

## Held back

The public privacy page and contact line were built in the same round (commit `569163a2`) and taken out again in the next commit, so that this part does not wait for them.

## Verification

- Unit tests: 2,360 pass.
- Browser tests: 257 tests in the 10 files that use the school admin pages pass. The two new tests fail on the released `school-admin.js`.
- The review of the pull request found that the first version hid the other reminders in a school with no active year or no classes. Fixed; a third new test fails on that version.
- Covered: one and several empty classes, none, a class of an earlier year, a failed read, a 390-pixel screen.
- Web asset, teacher bundle, wording and QA trigger checks pass. The finished page was looked at at 390 and 1280 pixels.
- Not checked signed in on production.

Affected production QA: Sprint 14D analytics (triggered by `web/school-admin.js`). Its script needs no change: it reads the Results request and does not count requests on Home.

Production QA not run (paused by owner). Owner usability acceptance: not given.

## Release

- John approved the merge with "Yes, merge 640".
- [PR 640](https://github.com/johnvanesyan-arch/HaiEdu/pull/640) merged as `1bb4e93a` at 11:43 UTC on 28 December 2026. All checks had passed on `3d9fa11e`. The automatic review of the first version found the hidden reminders described above; they were fixed before the merge.
- CI on the merged commit passed the first time. By 12:11 UTC `haiedu.am`, which forwards to `www.haiedu.am`, served it, and the page's live script was the same file as the merged one.
- No database, Edge Function or settings change. No Supabase logs were read.
- To undo: revert the merge. No record depends on it.
