# Teacher Review, Assign, My tasks and Sent — release record, 21 November 2026

> RELEASED AND VERIFIED: REVIEW, ASSIGN, MY TASKS AND SENT ONLY. Owner-approved [PR528](https://github.com/johnvanesyan-arch/HaiEdu/pull/528) merged at `2412b0e312333b1653f2291e31a854184fafd009`. All five required checks passed on the exact reviewed head and merged source: 1,915 code tests and 792 browser checks. All three public addresses serve the intended source/build; every current page and asset matches. The exact browser build is registered for existing failure reporting, with its maintenance reminder read back. Production QA not run (paused by owner).

John approved PR528, the specific 30-day registration of its browser build and release coordination. The reviewed head is `e14fbebbf68655fab1fa7da632312125dc8300a5`. Reviewed and merged source share tree `055eb85f2461ed9d4fbb6f09edb5fab665064a79`. The documentation-only record is prepared separately from the product branch.

## Merged scope

The approved V14 slice adds scoped Review, unified Assign, My tasks and Sent work. It reuses the existing dashboard, course-writing, teacher-created task and resource services. Separate work types, permissions, immutable delivery versions, cancellation, private review drafts, publication and return-for-revision behavior remain authoritative.

Review's cross-class queue covers pending course writing only. Returned/reviewed course work and teacher-created work require the exact class, assignment, curriculum release and unit. Assign offers the three supported work types; My tasks contains the selected context's saved drafts. Sent reads the three creator-scoped lists independently, retaining separate paging, error and incomplete-list states. Counts and recipient activity are not invented. Personal and archived contexts retain existing capability limits; legacy writing links remain supported.

The change repairs the measured enlarged-text catalogue/menu defects and preserves unsaved/uncertain-operation exit guards, exact-context receipts and stale-response fences. The [implementation record](teacher-review-assignment-workspace-20261121.md) documents these repairs, original failures, layout checks and the source-bundle/date follow-ups.

No endpoint, schema, backend runtime, authorization rule or assessment policy is changed by this release. The only production database write in this release process is the separately approved exact-build reporting registration described below. The earlier school roster, student panel and Skills implementation remains the functional reference. Library management, remaining class controls and implemented-page usability remain open. I-2 and the separate teacher-account work are not activated; Sprint 16.5 is not closed.

## CI and local backend evidence

| Checkpoint | Source | Run | Result |
| --- | --- | --- | --- |
| Reviewed PR528 head | `e14fbebbf68655fab1fa7da632312125dc8300a5` | [44934217180](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44934217180) | All five required jobs passed. Code: 1,915/1,915; browser: 792/792; zero failures, skips or cancellations in those suites. |
| Merged PR528 source | `2412b0e312333b1653f2291e31a854184fafd009` | [44938705812](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44938705812) | All five required jobs passed. Code: 1,915/1,915; browser: 792/792; zero failures, skips or cancellations in those suites. [Receipt](evidence/teacher-review-assignment-main-ci-20261121.json). |

The five required jobs are `test`, `role-layout-browser`, `phase3-postgres-17`, `institutional-concurrency` and `Platform release checks`. The database/concurrency job results are separate from the reported code/browser totals; no additional numerical total is inferred from job success.

Three CodeQL language analyses also passed on the merged source. Fourteen production QA workflows skipped under the owner’s pause; those workflow skips are separate from the zero skipped code/browser tests.

The separate real local-provider journey passed **15/15 checks**, using four fictional signed-in accounts in two schools and two subjects. Both teachers saved/reloaded and sent their own task, assigned course writing, viewed the independent Sent groups and reviewed submissions. Learners submitted both work types and received published feedback or the return-for-revision state. Foreign-school context and task requests were refused. Logout left zero Auth sessions; the journey created no learning attempts or rate buckets.

That journey used actual local Auth, Edge, PostgREST and PostgreSQL. The bounded capacity profile initialized authentic Storage, then removed only the run's unused Storage/mail providers before the text journey; the gateway observed zero Storage requests. Owned browser/container cleanup was verified. It does not establish materials/file delivery, school-admin behavior, hosted-account acceptance or production QA. The sanitized [local receipt](teacher-review-assignment-evidence-20261121.json) and implementation record preserve these boundaries.

The backend run froze build `410f891306671d2981abcf005f40f862a11c7e23a7f9f2be7b3362cb892d2250`, with a distinct fixture-only browser build for local Auth configuration. The released candidate build is `855e3388eb48e4a7ddd943ee40b6bb82e73e52e31e69b673bdd3bb216dd58e0c`. The only subsequent application change is Sent's shared date formatter; all 18 Sent browser cases and the prior-source negative control checked that presentation change separately. It is not silently attributed to the earlier connected run.

## Public static delivery

**Passed for PR528 merged source.** Independent public static verification ran on 21 November from **23:14:02.416 to 23:14:21.301 Asia/Yerevan**. All three addresses—`haiedu.am`, `www.haiedu.am` and `armenian-mastery-platform.vercel.app`—serve commit `2412b0e312333b1653f2291e31a854184fafd009` and build `855e3388eb48e4a7ddd943ee40b6bb82e73e52e31e69b673bdd3bb216dd58e0c`. The apex redirects to `www`. Identity is checked before and after each domain’s reads; the manifest, all 29 HTML pages and 133 current assets per address match, including security/cache/MIME behavior, HSTS and an enforcing CSP without a report-only header.

The verifier made 495 logical GETs and 747 HTTP GETs including redirects. HTML and JavaScript were read as bytes, without page execution, cookies, authorization, sign-in, Supabase requests, production QA, settings changes or promotion. [Sanitized static receipt](evidence/teacher-review-assignment-hosted-static-20261121.json), including the full private receipt’s SHA-256.

Early identity reads returned previous source `7fec9cb5d6b1f1beb9a153591a6b64e43fe58866` while merged-source CI was running; they remain historical. The first local verifier invocation also failed to connect until it used the environment’s already-configured proxy. That local transport failure is not a production outage or a passed check. The complete verified run above followed exact-source convergence.

Vercel production deployment `dpl_BF3eJkUGhAAPFSJnbyERufXHbfU4` is READY and its readback includes all three public aliases. Public delivery is established by the independent byte/header checks, not READY alone. No promotion or domain assignment was performed. Existing Production Deployment Check configuration evidence is reused from the [20 October receipt](evidence/vercel-deployment-check-verification-20261020.json); this release does not claim a fresh blocking-settings attestation.

## Approved reporting registration

The exact build `855e3388eb48e4a7ddd943ee40b6bb82e73e52e31e69b673bdd3bb216dd58e0c` is registered and separately read back active. The registration time derived by the receipt is **21 November 2026, 23:01:21.812948 Asia/Yerevan**; expiry is **21 December 2026, 23:01:21.812948 Asia/Yerevan**. Readback completed at 23:01:34.987312 Asia/Yerevan. Machine-readable timestamps in the receipt retain UTC.

The previous navigation/Home build remains active with its unchanged expiry. No collection setting, schema, learner data or Edge Function was changed. The existing reminder is enabled for **12 December 2026, 23:01:22 Asia/Yerevan**, 21 days after registration rounded up to the next second. It requests a maintenance review; it does not automatically renew production registration. [Sanitized registration and reminder receipt](evidence/teacher-review-assignment-reporting-registration-20261121.json).

## Production QA and remaining work

**Production QA not run (paused by owner).** The release audit identifies 15 affected suites: mobile QA; teacher feedback; resource assignments; Chapter II, III, IV, V and VI reads; English units 1, 2 and 3 reads; Sprint 14 actions; Sprint 14D analytics; teacher-loading rollout; and teacher performance. The last two consume the modified navigation helper and were omitted from the candidate PR description's list; this record explicitly amends that consumer audit. Teacher performance's push paths include that helper; teacher-loading rollout remains an affected manual scope without the same automatic path match. No workflow trigger or pause/dispatch setting is changed by this documentation correction.

The existing direct-writing and stable work/review hooks remain supported. A targeted manual run of affected teacher flows can be considered when John resumes production QA; no paused suite is represented as passed. The release process does not authorize running production QA.

Still open: library and remaining class-control slices, implemented-page usability acceptance, and the separately governed assessment/account work. This record verifies product source `2412b0e3`; documentation publication and source-verified Notion synchronization are recorded separately in the associated PR and roadmap. A later documentation-only merge may reuse the full static receipt only if all non-documentation trees remain identical; the new source identity, manifest and representative teacher HTML/JavaScript must still be verified on all three addresses.

Owner usability acceptance: not given. Prototype approval remains the design reference; it is not a fresh hands-on acceptance of these implemented pages.
