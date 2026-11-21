# Teacher Library and school class controls — release record, 22 November 2026

> RELEASED AND VERIFIED: TEACHER LIBRARY AND SCHOOL CLASS CONTROLS. Owner-approved [PR531](https://github.com/johnvanesyan-arch/HaiEdu/pull/531) merged at `c070bffe1b382737f5b370b4fc0a46e4353dbaa7`. All five required checks passed on reviewed head `e9db708cfe290e0eb48933b46489d6ada845087b` and merged source: 1,925 code tests and 844 browser checks. The expanded real local-provider journey passed 56 checkpoints. The exact browser build is registered for existing failure reporting. All three public addresses serve the exact source/build; every current page and asset matches. Production QA not run (paused by owner).

John approved the release and its specific browser-build registration, and confirmed no competing merger or releaser. Reviewed and merged source share tree `28cf82153e3935f1bc0a5c90a53164e24868557a`. This documentation-only record is prepared separately from the product branch.

## Released scope and preserved contracts

Library management now stays inside the teacher workspace, with the authorized assignment, curriculum release and unit preserved through navigation. Existing PDF/link draft, revision, preview, publication, withdrawal and recipient-confirmed assignment actions remain supported. A new draft can coexist with an older published version; teachers cannot edit the platform catalogue. Personal-only teachers see the actual unavailable institutional Library state, without new create/send permissions. The retained standalone pages remain supported for their existing roles.

School classes expose Students, Skills, Assignments and Invitations tabs. Support keeps the existing any-separate-red-estimate rule. Inactivity uses the selected class/unit activity timestamp and does not invent age for missing evidence. The three Sent lists load lazily with independent scope, paging and error states. Existing invitation, one-use code, rename and archive/reactivate actions retain their authorization. The personal teacher layout remains separate.

The release repairs the measured overflow, teacher date formatting, focus restoration and stale-response/operation-lifetime defects. Pending or uncertain Library operations retain departure protection; class mutations cannot repaint another account or context. School rename updates the accessible section name and Sent caption; a stale personal rename no longer leaves the next account's Save button disabled. The separate synthetic preview's double-render feedback-loss defect is also repaired. The [implementation record](teacher-library-class-workspace-20261122.md) retains the original failures, native negative controls, rendered audit and local verification limits.

No endpoint, schema, deployed Edge Function, authorization rule, reporting setting or assessment policy changed. The only production database write during this release registers the specifically approved browser build. I-2 and the separate teacher-account work remain separate and inactive. Implemented-page usability acceptance remains open; this does not close Sprint 16.5.

## CI and connected local-provider evidence

| Checkpoint | Source | Run | Result |
| --- | --- | --- | --- |
| Initial PR531 candidate | `6a7251e8cf574b7c19ffa7f1b268a9361edb615c` | [44948753458](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44948753458) | Code 1,923/1,923 and browser 844/844 passed. The provider/aggregate gate failed when the owned gateway lacked the Auth routes needed by the existing invitation service. |
| Reviewed PR531 head | `e9db708cfe290e0eb48933b46489d6ada845087b` | [44950011614](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44950011614) | All five required jobs passed; code 1,925/1,925 and browser 844/844. The resource/class journey passed 56 checkpoints in 2m20s. [Receipt](evidence/teacher-library-class-reviewed-ci-20261122.json). |
| Merged product source | `c070bffe1b382737f5b370b4fc0a46e4353dbaa7` | [44951792394](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44951792394) | All five required jobs passed; code 1,925/1,925 and browser 844/844, with zero failures, skips or cancellations in those suites. The same connected journey passed 56 checkpoints in 132.201 seconds. [Receipt](evidence/teacher-library-class-main-ci-20261122.json). |

The five required jobs are `test`, `role-layout-browser`, `phase3-postgres-17`, `institutional-concurrency` and `Platform release checks`. All three CodeQL language analyses also pass on the merged source. Database/concurrency results are separate from the code/browser totals. The 14 push-triggered production QA workflow jobs were skipped under the owner’s pause; these are not skipped code/browser test cases. The 15 affected suite definitions are listed below.

The first provider run had already completed the existing two-school PDF/delivery checks and School A's link revision, student visibility, class tabs and rename. It stopped at a local email invitation because the fixture gateway lacked `POST /auth/v1/otp` and `GET /auth/v1/admin/users/<UUID>`. The repair forwards only those routes with both private server headers to owned local Auth. Browser identities, mismatched credentials, other methods and broader account changes remain refused. Thirteen gateway/target checks and a prior-source negative control establish the bounded fixture correction. This was a test-setup defect; no production service was changed. The failed run remains part of the record.

The corrected journey uses ten fictional fixture accounts across two schools and two subjects, with actual owned local Auth, Edge, PostgREST, PostgreSQL and Storage. Its 56 checkpoints cover private PDF upload/download, selected/class assignments, native cancellation/withdrawal, link draft reload and version publication, learner visibility across replacement, class tabs and rename, one existing-account invitation and one-use code per school followed by revocation, and archive/reactivate with retained history. Foreign contexts and restricted operations are refused.

Independent database checks verify the expected version/event histories, recipient bindings, class audit rows, unchanged enrollments and revoked invitations/codes. Auth sessions and run-owned browser/container/network resources are cleaned up. The existing local mail container handles the fictional email; no external inbox or production identity is used. New-account creation and invitation acceptance are not exercised. These are connected local checks, not signed-in hosted or production acceptance. [Sanitized connected receipt](evidence/teacher-library-class-connected-20261122.json).

The connected receipt is reconstructed from the successful CI job log and the exact runner's ordered assertions; the raw per-run `result.json` was not retrieved. CI used checkout `ce45996a7084869d0d40793ec934d5f13ab5d216`; its source files match reviewed head `e9db708c`. The explicit success markers follow database, Storage and cleanup checks. The fixture-only browser build ID was not printed in that log.

The released browser build is `209b3794d63ae1d4e1c6fac7823b81a1774774703cd5d8cc2fb5d682a0aafb9b`, with **29 pages and 137 current assets**. The runner makes a separate local build with its owned Auth configuration; that fixture build is not the production build. Original local full-run failures and later exact-head CI remain separately attributable in the implementation record.

## Public static delivery

**Passed for PR531 merged source.** Independent public static verification ran on **22 November 2026, 01:41:16.959–01:41:35.888 Asia/Yerevan** (21 November, 21:41:16.959–21:41:35.888 UTC). All three addresses—`haiedu.am`, `www.haiedu.am` and `armenian-mastery-platform.vercel.app`—serve commit `c070bffe1b382737f5b370b4fc0a46e4353dbaa7` and build `209b3794d63ae1d4e1c6fac7823b81a1774774703cd5d8cc2fb5d682a0aafb9b`. The apex redirects to `www`. Identity is verified before and after each address's reads; the manifest, all 29 pages and 137 current assets per address match, including security/cache/MIME behavior.

The verifier made **507 logical GETs and 763 HTTP GETs including redirects**. The manifest SHA-256 is `a97b27155ea70c39a33ab9d2b9a50fe8ef255d84228ae35862b412fb3c5061f2`. The full private static receipt SHA-256 is `a4d11927aff2317b743c05306c3464605ea8ce6b31282f6201811a6bcb25c8dd`. [Sanitized static receipt](evidence/teacher-library-class-hosted-static-20261122.json).

Vercel deployment `dpl_6xCvYQPtK4UeBZjKNVTc8UZULgrZ` is READY and its readback includes all three public aliases. [Deployment metadata receipt](evidence/teacher-library-class-deployment-20261122.json). Independent byte/header checks establish public delivery; READY alone is not the evidence.

Static verification reads public files and headers without page execution, sign-in, Supabase requests or production QA. The release does not include manual promotion, domain assignment or settings changes. Existing Production Deployment Check configuration evidence remains the separately dated [20 October receipt](evidence/vercel-deployment-check-verification-20261020.json); this record does not infer a fresh blocking-settings attestation.

## Approved reporting registration

The exact build `209b3794d63ae1d4e1c6fac7823b81a1774774703cd5d8cc2fb5d682a0aafb9b` was registered and separately read back active. Registration is **22 November 2026, 01:30:31 Asia/Yerevan**; expiry is **22 December 2026, 01:30:31 Asia/Yerevan**. Machine-readable timestamps retain UTC and subsecond precision in the [registration receipt](evidence/teacher-library-class-reporting-registration-20261122.json); displayed registration/expiry times omit subsecond precision.

The previous build `855e3388eb48e4a7ddd943ee40b6bb82e73e52e31e69b673bdd3bb216dd58e0c` retains its unchanged **21 December 2026, 23:01:21 Asia/Yerevan** expiry. Older registrations, reporting settings, deployed functions, schema and learner data are unchanged.

The existing reminder is enabled for **13 December 2026, 01:30:32 Asia/Yerevan**, 21 days after registration rounded up to the next second. It requests a maintenance review, not automatic production renewal. Registration does not itself establish public static delivery or fresh signed-in production reporting capture.

## Production QA and remaining work

**Production QA not run (paused by owner).** The 15 affected suites are mobile QA; teacher feedback; resource assignments; Chapter II, III, IV, V and VI reads; English units 1, 2 and 3 reads; Sprint 14 actions; Sprint 14D analytics; teacher-loading rollout; and teacher performance. Drivers now use visible tabs, More actions and inline confirmation controls while preserving the existing assertions. Read-only guards admit only the exact authorized Sent-list reads. Publication, delivery, cancellation, foreign scopes and malformed requests remain outside those read-only checks.

A targeted manual run of the affected teacher flows can be considered when John resumes production QA. No paused suite is represented as passed and no production workflow was dispatched for this release.

Remaining product work: implemented-page usability acceptance and separately governed I-2 and teacher-account work. Documentation publication and source-verified Notion synchronization are recorded separately in the associated documentation PR and roadmap. A later documentation-only merge may reuse the complete static receipt only when non-documentation trees remain identical; the new source identity, manifest and representative teacher files still require verification on all three addresses.

Owner usability acceptance: not given. The approved prototype/layout is the design reference, not a fresh hands-on acceptance of the implemented pages.
