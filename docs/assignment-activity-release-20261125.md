# Assignment activity — verified release, 25 November 2026

Teacher and student workspaces now surface assignment activity and refresh visible summaries automatically. Teacher pending counts include course writing and teacher-created tasks across authorized active contexts. Student Home, Courses and My work surface assigned work and published feedback/correction requests. Exact-work links select the right source, class, assignment and unit, addressing the scope mismatch behind the owner's report.

Owner-approved [PR547](https://github.com/johnvanesyan-arch/HaiEdu/pull/547) merged as `9ce0bb52325e5c627179cc39f77c266a2b315616`. Its tree exactly matches reviewed head `618d84995d0ba670b7eae334426b065a47c923c1`. The owner specifically approved the reviewed SQL, two server deployments, exact-build reporting registration and frontend release. The owner also explicitly accepted deferring the Cloudflare-blocked signed-in live trial; this is not a successful production journey check.

## What changed

- New or changed activity produces an in-app notice and a link to the exact work. Counts describe current actionable states, not unread messages. Published feedback can remain visible after it has been read. Email and push notifications are outside this release.
- A visible workspace checks every 30 seconds and on return/focus. Hidden views suspend polling; reads do not overlap. Failures retain a labelled prior snapshot, back off, and never fabricate zero work. Idle lists update after a changed summary. Drafts, open editors, in-flight actions and focused controls remain protected.
- All teacher views share the new institutional activity summary. The existing course-only Today/review pane retains its explicit scope. Personal-account teachers retain their existing layout and an explicitly unsupported institutional aggregate. Other staff roles gain no learner access.
- The response contains metadata only. Source-specific submission, grading, publication and file authorization remain unchanged. Opening reference material still does not mean completing it. Scoring, readiness, content and curriculum activation are unchanged.

After release, users should save any unfinished drafts and reload both workspaces once to load the new browser code. Subsequent visible-summary refreshes are automatic. This is polling, not an instantaneous delivery guarantee; provider failures can delay refresh.

## Production changes and readback

Production project: `xzyjvwiiibuarpotppid`.

1. Applied reviewed SQL `20261124212613_assignment_activity_summary.sql` as hosted migration `20261125042609` (`assignment_activity_summary`). All four installed function bodies match the reviewed text; execution is service-role only. This adds functions, not tables or stored notification/read receipts. The fresh-baseline update list remains a local qualification bridge, not a production deployer.
2. Deployed `get-teacher-workspace` v11 and `get-student-work` v7, both active with JWT verification enabled. All nine returned files match the reviewed source hashes. Only these two handlers changed; the nested dashboard validator is unchanged. Missing/malformed identity controls return 401 for each route. These four unsigned checks do not establish valid signed-in production behavior.
3. Security advisor comparison found no new issues. The existing informational policy finding and owner-declined paid stolen-password warning remain unchanged.
4. Registered browser build `3593c285b027a15bbafe0e1eb9c8fe1b43310f048837d47ebe7fed7b9345e2fd` at `2026-11-25T04:30:16.465696Z`, read back active through `2026-12-25T04:30:16.465696Z` (**25 December, 08:30:16 Asia/Yerevan**, subsecond precision retained in the receipt). All eleven older registrations retain their previous values. The existing enabled maintenance reminder was updated and read back for **16 December, 08:30:17 Asia/Yerevan**, 21 days after registration rounded up to the next second. Registration is not proof of fresh signed-in reporting delivery.

[Sanitized production receipt](evidence/assignment-activity-production-20261125.json).

## Verification

The [implementation record](assignment-activity-implementation-20261125.md) preserves earlier failed/cancelled CI and local runs, the diagnosed gateway response-cancellation defect, the corrected response controls and connected two-school journeys. The final focus correction also has fresh native-browser and real local-provider evidence. These are isolated synthetic checks, not production sign-ins.

All five required jobs pass on reviewed head `618d8499` in [run 45533120151](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45533120151) and on exact merged source `9ce0bb52` in [run 45547556681](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45547556681). The decoded merged-source job logs confirm **1,943/1,943 code tests** and **992/992 native-browser checks**, with zero failures, skips or cancellations. The database/provider job, concurrency job and aggregate `Platform release checks` all pass. [Main CI receipt](evidence/assignment-activity-main-ci-20261125.json).

Fresh public reads at **04:57:47–04:57:55 UTC** verify source before/after, identical manifest, all **29 pages and 139 current assets on each of three public addresses**, hashes and security/cache/MIME/HSTS headers. The scan made 513 logical reads and 771 HTTP requests including canonical redirects; destinations were restricted to the three known public origins. No cookies, authorization, browser scripts or Supabase calls were used. [Hosted receipt](evidence/assignment-activity-hosted-20261125.json).

Vercel deployment `dpl_G59UmTm8AeSDMHN44uY9VjD1QG52` is READY for exact source `9ce0bb52`. Public delivery is established by the byte checks, not READY alone. The separately dated [20 October Deployment Check evidence](evidence/vercel-deployment-check-verification-20261020.json) remains historical; this release does not claim a fresh settings attestation or new CodeQL result.

## Production QA and remaining scope

**Production QA not run (paused by owner).** No new dispatch or manual account sign-in occurred. The earlier live [run 45481024796](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45481024796) remains a CAPTCHA-preflight failure, not a passed trial. Fresh signed-in production teacher/student acceptance is explicitly deferred by the owner.

Affected production QA: mobile; teacher feedback; resource assignments; Sprint 14 actions; Chapter II, III, IV, V and VI pilot reads; English 7 Units 1, 2 and 3 pilot reads (**12 suites**). Existing source/dependency guards are current. Sprint 14D analytics also triggers on broad shared/build paths but its school-admin-only read does not consume the changed activity contracts or UI; it is unaffected. All thirteen triggered workflows skipped under the existing pause. A targeted, explicitly requested manual check of the teacher/student assignment journey is the next live acceptance step; it has not been dispatched.

This release does not close the whole teacher–student journey, wider pilot, phone-navigation density, Sprint 16.5 usability review or BF-22's broader capture scope.

Owner usability acceptance: not given.

The existing Notion Sprint Roadmap is synchronized to product source `9ce0bb52` with a prepended dated callout; existing content and native child references are preserved. Publication/checks/merge of this separate documentation record are tracked by its own pull request and do not alter the approved application build.
