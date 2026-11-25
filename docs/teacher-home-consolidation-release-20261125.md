# Teacher Home consolidation — verified release, 25 November 2026

Owner-approved [PR549](https://github.com/johnvanesyan-arch/HaiEdu/pull/549) merged as `4f33359e6f367142cd308c640f9721a66f29bb74`, preserving reviewed tree `3be0b29be91ce399416d6c1670e36ef8337161a4`. The owner approved this PR, its exact-build failure-reporting registration and reminder reset, and confirmed no competing merger/releaser. All five required checks passed on the reviewed head before merging; main was current and had no queued/running workflow. The earlier CAPTCHA-blocked live trial remains explicitly owner-deferred.

## Delivered behavior

School teacher Home has one «Ստուգման սպասող աշխատանքներ» summary: total pending work, course/custom breakdown, exact-work links and permanent links to both review queues. The duplicated «Այսօր» overview is removed. Class cards retain their reader, refresh/loading/error status and explicitly labelled course-review shortcuts. Returning Home refreshes the activity count after a review.

Review pagination, private feedback/receipt/draft safeguards and legacy work bookmarks remain supported. The personal-account Home follows the standing separate-layout decision. Student-visible presentation is unchanged. [Implementation, synthetic screenshots, regression controls and source/log hashes](teacher-home-consolidation-20261125.md).

## Verification

Both [reviewed-head CI](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45620340153) and [exact-main CI](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45627817344) pass all five required jobs, including `Platform release checks`. Decoded main logs verify **1,943 code tests and 995 native browser checks**, zero failures, skips or cancellations. PostgreSQL 17 connected journeys and institutional concurrency also pass. No unobserved security-analysis result is inferred from these jobs.

Fresh static verification confirms source `4f33359e6f367142cd308c640f9721a66f29bb74`, exact browser build `b1d3bdff98dd9fee5be347439d9867a06c25fe7d7263bb062bbb7327558addbb`, every one of **29 pages and 139 current assets on each of three public addresses**, byte hashes, MIME, cache policies, CSP/security headers, HSTS and allowed redirects. Source identity is checked before and after each full read. Production deployment `dpl_GFZFwn1reYsBeq1gF3fuqHdbnYMD` is READY for this source. The initial old-source probes remain in the receipt; the addresses switched automatically, without manual promotion or settings changes.

These are public bytes/header checks, with no browser execution, cookies, authorization, Supabase request or signed-in acceptance. Chromium synthetic layout checks at 390/768/1280 px and normal/doubled text are preserved in the implementation evidence; doubled text does not establish browser zoom, Safari, real-device or screen-reader acceptance.

## Reporting registration

The specifically approved single-build registration was executed and independently read back active at **25 November 2026, 17:49:36 Asia/Yerevan**, expiring **25 December, 17:49:36**. All **12 prior registrations retain their existing values**, verified by matching row digests. The existing enabled maintenance reminder is read back for **16 December, 17:49:37**, 21 days after registration rounded up to the next second. Public records omit the private automation identifier. Machine-readable timestamps retain subsecond precision. Registration is separate from fresh signed-in browser-to-collector capture.

No database migration, Edge deployment, reporting-mode change, paid service or hosting-setting change was needed. The existing deployed activity contract from PR547 is unchanged; the only production SQL write for PR549 is the approved exact-build allowlist row.

## QA and remaining work

**Production QA not run (paused by owner).** No new workflow dispatch or manual account sign-in occurred. The earlier [live trial 45481024796](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45481024796) remains a failed CAPTCHA preflight, explicitly owner-deferred; static/isolated checks do not turn it into a pass.

Affected production QA: mobile; teacher feedback; resource assignments; Sprint 14 actions; Chapter II–VI reads; English 7 Units 1–3 reads (12 suites). Related scripts and stable hooks were updated in PR549. Home readiness now identifies the stricter activity-plus-classes milestone as `visible-home-activity-classes-v2`; the 3,000 ms budget is unchanged and historical v1 measurements are not relabelled. No production performance qualification is claimed. Recommend a targeted manual teacher-feedback/mobile run when the owner elects to resume it; do not dispatch automatically.

This closes the duplicated school-Home summary defect. Wider pilot/usability, phone-navigation density, email/push and fresh signed-in production capture remain separate. Owner usability acceptance: not given. Sprint 16.5 is not closed.

[Machine-readable merged-source, static-delivery and registration receipts](evidence/teacher-home-consolidation-production-20261125.json). This documentation record changes no application build; its own publication/checks/merge are tracked separately. The Notion callout is synchronized to verified product source `4f33359e6f367142cd308c640f9721a66f29bb74` while preserving earlier entries and native children.
