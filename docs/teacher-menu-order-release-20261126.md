# Teacher sidebar order — verified release, 26 November 2026

Owner-approved [PR551](https://github.com/johnvanesyan-arch/HaiEdu/pull/551) merged as `97778c79e08abe24c83080353cbbe8455dc3baee`, preserving reviewed head `f9e54237cea32b59864a44564f21f5a219fe6967` and tree `fcc3f363e5b6d70282cc5272d66701d0caeef568`. The owner approved this PR, the exact-build reporting registration and reminder reset, and confirmed no competing merger/releaser. Main was current, with no running/queued workflow before the merge. Dates and displayed times use Asia/Yerevan.

## Delivered order

The sidebar reads «Գլխավոր» → «Դասարաններ» → «Ստուգում» → «Առաջադրանքներ» → «Նյութերի գրադարան» → «Ուղեցույց» → «Իմ պրոֆիլը» → «Արխիվացված դասարաններ». Visible, DOM and natural keyboard order match. The same anchors retain their existing destinations, IDs, listeners and current-page state. Focus survives regrouping or moves to the visible More opener when necessary.

The existing compact primary bar stays Home, Assignments, Review, More. Its secondary order is Classes, Library, Guide, Profile, Archive. Personal and institutional teacher navigation and teacher guide/library surfaces use the same configuration. Other staff configurations are byte-identical. Privacy, pilot disclosure and Sign out remain footer utilities. No backend, authorization, learning-rule, destination or wording change is included. [Implementation, synthetic screenshots and regression evidence](teacher-menu-order-20261125.md).

## Verification

Both [reviewed-head CI](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45662812988) and [exact-main CI](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45694257706) pass all five required jobs, including `Platform release checks`. Decoded main logs verify **1,943 code tests and 995 native browser checks**, zero failures, skips or cancellations. PostgreSQL 17 connected local journeys and institutional concurrency also pass. No unobserved security-analysis or persistent Deployment Check configuration result is inferred from these jobs.

The initial code run's VM DOM lacked `insertBefore`; its failed result remains recorded. The first hosted browser run passed 994/995 and exposed a timing error in the added resize-focus test. A delayed native resize listener reproduces it. The corrected test waits for the actual desktop transition and retains every focus assertion. The application/build did not change in that follow-up. Neither failed run is accepted as qualification.

The first merged-source backend attempt also hit the unchanged ten-minute limit after logging teacher-logout cleanup. The log cannot distinguish whether response disposal or companion-page closure was pending; the underlying cause is unconfirmed. The exact merged source independently passes the complete local dashboard journey: 28 checks, six synthetic accounts, two schools/subjects, browser shutdown and owned-resource cleanup. Only failed CI jobs were rerun on a fresh runner; the already-passing code/browser/concurrency results were reused on the same source. The final strict gate passes without changing assertions, timeouts, source or production settings. The original failure is retained, and the intermittent test-cleanup issue remains a follow-up rather than a claimed application fix.

Fresh static verification confirms source `97778c79e08abe24c83080353cbbe8455dc3baee`, browser build `262d3357ada86ce73ee6ff441286ea4d3f0cf71811a6a99b0010559a4d106488`, and all **29 pages and 139 current assets on each of three public addresses**, with exact hashes, MIME, cache/security headers, HSTS and allowed redirects. Identity is checked before and after each complete read. Initial old-source observations are retained. The first local Node probe failed because it did not use inherited proxy settings; using the configured proxy restored access without changing network policy or trust. These are public bytes/header checks with no browser execution, cookies, authorization, Supabase requests or signed-in production QA.

## Reporting registration and reminder

The specifically approved single-build registration was executed and independently read back active at **26 November 2026, 00:21:21**, expiring **26 December, 00:21:21**. All **13 prior registrations retain their existing values**, verified by matching row digests. The existing enabled maintenance reminder is read back for **17 December, 00:21:22**, 21 days after registration rounded up to the next second. Machine-readable receipts retain subsecond precision. Private automation identifiers are omitted.

No migration, Edge deployment, reporting-mode, hosting-setting or paid-service change was needed. The only production SQL write is this exact build's approved allowlist row. Registration does not establish fresh signed-in browser-to-collector capture.

## QA and remaining work

**Production QA not run (paused by owner).** No workflow was manually dispatched and no account was signed in. The earlier [live trial 45481024796](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45481024796) remains a failed CAPTCHA preflight explicitly deferred by the owner; isolated and static checks do not turn it into a pass.

Affected production QA: mobile, teacher feedback, resource assignments, Sprint 14 actions, Sprint 14D analytics, Chapter II–VI reads and English 7 Units 1–3 reads (**13 configured suites**). Existing stable navigation IDs and More helpers remain current; native order/focus expectations were updated in PR551. No fixture/source/serialization/pause guard is weakened. Recommend targeted manual mobile/teacher-feedback checks only when requested by the owner.

Owner usability acceptance: not given. Wider pilot/usability, phone-navigation density and Sprint 16.5 remain open. Chromium synthetic normal/doubled-text evidence is not browser zoom, Safari, real-device or screen-reader acceptance.

[Machine-readable merged-source, delivery, registration and Notion receipts](evidence/teacher-menu-order-production-20261126.json). This documentation record changes no browser build; its own publication/checks/merge are tracked separately. The Notion callout is source-linked to verified product `97778c79`, preserving earlier entries and all 15 native child-page references.
