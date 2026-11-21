# Teacher Library and class controls — 22 November 2026

**Current disposition — 22 November 2026:** owner-approved [PR531](https://github.com/johnvanesyan-arch/HaiEdu/pull/531) is released and verified at `c070bffe1b382737f5b370b4fc0a46e4353dbaa7`, preserving the reviewed tree. All five reviewed-head and merged-source CI jobs pass (1,925 code tests, 844 browser checks), and the corrected real local-provider journey passed 56 checkpoints. All three public addresses serve the intended source/build; all 29 pages and 137 current assets per address are verified. Exact-build reporting registration and the maintenance reminder are verified. The [release record](teacher-library-class-release-20261122.md) records the evidence and remaining implemented-page usability/I-2/account work. Production QA not run (paused by owner). The candidate checkpoints below remain historical evidence.

**Historical candidate disposition:** implementation candidate based on released main `6fb3c4e8508ca5e4537c7cc526757d3330f9e43a`. Local verification is complete within the limits below; exact-head CI and connected verification are release gates. Not merged, released or activated. Production QA not run (paused by owner).

## Approved scope and existing contracts

John approved the broader V14 layout and implementation, then instructed “proceed with the next part” after the Review/Assign/My tasks/Sent release. This slice brings Library management into the teacher workspace and finishes the school class tabs, filters and existing management actions. The approved prototype SHA-256 is `5fc061993d216f13bf39353057dc9d9e1fda77f1ae2833a2fa9c6125d007d8ab`.

The released roster, student panel and Skills renderers remain the functional reference. Existing services determine permissions, available contexts and data; the design does not create new capabilities. There are no backend, schema, scoring, I-2 or teacher-account changes. Three existing functions are added only to the isolated staging registry so its tests can exercise existing class/invitation actions.

## Behavior

- **Embedded Library:** `teacher.html?view=library` retains the shared teacher navigation, exact assignment/release/unit selection and reload/back navigation. Other staff and learner standalone Library pages remain supported. Personal-only teachers have no authorized institutional Library context, so the page shows the real unavailable state and no create/send controls.
- **Library management:** list, search, status and language filters, PDF/link drafts, revisions, preview, publication and withdrawal reuse the existing controllers. Counts describe the loaded selected context and its latest versions. A new draft can coexist with an earlier student-visible publication. Publication makes optional material available; sending a task remains a separate recipient-confirmed operation. Platform-owned material remains read-only for teachers.
- **School class:** Students, Skills, Assignments and Invitations are separate keyboard-operable tabs. A populated class opens Students; an empty class opens Invitations. The unit selection remains shared. All/support/inactive filters use the selected class/release/unit read. Support keeps the existing any-separate-red-estimate rule. “Inactive 7+ days” uses the supplied activity date, never sign-in history; missing or invalid dates do not become seven-day-old activity.
- **Assignments tab:** the three existing Sent lists load only when opened. Each retains its own paging and service errors. The preserved direct writing/resource workflow entries are inside Additional details. No global or fabricated combined count is added.
- **Class management:** More exposes existing invitations, rename and archive/reactivate actions; school confirmation is inline. Invitation history and one-use codes retain their lazy reads. Pending mutations block duplicate actions and departure. Forced account changes invalidate captured operations so delayed responses cannot repaint a different class/account.
- **Personal teacher:** existing class layout and capabilities remain. Shared operation lifetime protection also covers personal class rename. No institutional tools are granted to a personal account.

## Repairs and shared-consumer audit

Library initialization and nested assignment controllers now observe the host lifetime and actor. A disposed initialization response cannot overwrite a replacement view. Browser Back must run the unsaved-work guard while the old view is still mounted, although the URL has already changed; the mounted-view predicate preserves that guard. Saving/uploading and uncertain outcomes keep the existing departure protection. Same-account token refresh does not discard a valid pending operation.

The before audit reproduced the shared no-context Library overflow at 390 px with doubled text. The shared minimum-width repair covers teacher, learner and content-admin empty states. Teacher Library guide links in both the embedded and retained standalone page, and Skills controls, meet the 44 px target used by this design. Teacher-only material receipt/history dates reuse the explicit day/month/year formatter; learner projections are unchanged.

Independent review also reproduced a disabled personal rename button after a forced account switch and stale school class-name metadata after a successful rename. Selection now restores the personal Save control; successful school rename updates the section label and existing Sent caption without resetting lists or issuing another read. Cancelling material withdrawal returns keyboard focus to the triggering button.

The retained teacher preview had a separate pre-existing race: class selection rendered once immediately and once on the queued hash change, erasing feedback typed between those events. The same native reproduction failed on the unchanged base. The preview now renders once per transition; its existing interaction/reset, width/text/state and new input-preservation checks pass. This is a bounded repair to the synthetic preview, not a new backend or teacher capability.

## Verification and limits

The before audit contains 30 actual-document cases and 12 V14 references. Class API reads are synthetic; Library component cases use real handlers and migration-backed PGlite behind intercepted browser transport. These are not real Auth/provider or production tests. Native regression tests exercise dirty and pending navigation, browser Back/reload, token refresh, late responses, account/class/unit switching, exact scopes, read-only material permissions and personal unavailable states.

### Candidate evidence

- Full `npm test`: **1,923/1,923 pass**, no failures, skips or cancellations. The earlier full run had six failures: four VM fixtures lacked the new optional class controller, one navigation inventory omitted Library, and generated assets were temporarily stale during implementation. The fixtures and inventory were updated without changing their assertions; the final full run follows the rebuild.
- Rendered audit: **66 final captures**, zero page errors and document overflow, plus twelve keyboard groups at 390/768/1280 px and normal/doubled root text. An additional shared-guide check confirms both retained standalone guide links meet 44 px and the embedded sizes are unchanged. Later focus/rename-only corrections are covered by native regressions, not retroactively attributed to earlier screenshots.
- Independent source review: Library and class reviews reproduced the rename and withdrawal-focus defects described above; their original reproductions now pass. The prepared connected journey received a separate backend-contract/cleanup review. No remaining known blocker in those reviews; source review does not establish connected execution.
- Browser packaging: build `209b3794d63ae1d4e1c6fac7823b81a1774774703cd5d8cc2fb5d682a0aafb9b`, **29 pages/137 current assets**. Bundle/SDK parity, typecheck, core parity, syntax, font/favicon, public-email scan and production-QA dependency coverage pass. All published immutable assets are preserved; unpublished intermediate builds are retained only in private evidence.

- Complete native browser run: **840/844 passed**. Four test-driver failures were corrected: two compiled tests still addressed hidden Skills/old empty-class controls, one tab-color assertion sampled a 140 ms transition before it settled, and one feedback-exit test expected the former standalone Library URL. The two compiled cases pass; the settled-color case passes and still fails under restored uniform colors; all nine Review cases pass, including both embedded Library and ordinary external navigation during a held real SQL publication. Existing security, empty-class, selected-state and saved-feedback assertions remain. These are retained full-run results plus final targeted checks, not a new clean full browser run.
- Exact-head CI must provide the aggregate native result and actual pinned-provider result before release. The candidate does not infer a clean full-suite or real-provider pass from targeted checks. Earlier failures and their repairs remain in the private evidence rather than being erased.

The connected backend journey runs in the existing isolated CI resource-assignment step. It preserves the pinned PostgreSQL/Auth/Edge/PostgREST/Storage services, original PDF upload/download and delivery/isolation checks, and adds native Library revision/publication plus class/invitation/code/archive flows. Independent database checks verify durable records and run-owned cleanup. **Connected acceptance is supplied by the associated pull request’s exact-head required CI; it was not run in this local workspace.** This workspace lacks the spare disk needed for the full pinned providers; no substitute service or production credentials are used to bypass that constraint.

Normal and doubled text mean 100% and 200% root font size in Chromium. Browser zoom, Safari, physical devices, screen readers and a fresh owner hands-on session are not inferred from those fixtures.

A [sanitized local receipt](teacher-library-class-evidence-20261122.json) records counts, source hashes and boundaries. Exact-head CI results remain separately attributable.

### First connected CI run and fixture correction

PR531 head `6a7251e8cf574b7c19ffa7f1b268a9361edb615c`, [CI run 44948753458](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44948753458), passed all **1,923 code tests and 844 browser checks**, with zero failures, skips or cancellations in those suites. CodeQL and institutional concurrency also passed. This is the first clean full browser result; the local full-run history above is retained.

The real-provider resource journey stopped at the first local email invitation. Both schools' existing PDF/delivery checks and School A's link revision, student visibility, class tabs and rename had passed. The unchanged invitation service needed two Auth routes missing from the owned staging gateway: sending an existing student's sign-in link and looking up that exact Auth user. The fixture now forwards only `POST /auth/v1/otp` and `GET /auth/v1/admin/users/<UUID>` with both private server headers to local Auth. Browser identities, mismatched credentials, other methods and broader account changes remain refused. Thirteen gateway/target checks pass; the new positive case fails against the prior gateway as expected.

This corrects the isolated test setup, not the application or production service. The invitation case uses an existing fictional account; new-account creation and accepting an invitation are not exercised. The initial backend and aggregate failure remain recorded; the corrected commit must pass the full connected journey and all required CI gates before release.

## Historical candidate QA currency and release gates

Affected production QA: mobile; teacher feedback; resource assignments; Chapter II–VI; English Units 1–3; Sprint 14 actions; Sprint 14D analytics; teacher performance; teacher-loading rollout (15 suites). Updated drivers use visible tabs/More/confirmations and preserve the existing assertions. Read-only guards permit only the three Sent-list requests within an already inspected exact context; publication, delivery, cancellation, foreign scopes and malformed requests remain refused. Dependency paths and shared fixture locks are retained. Production QA not run (paused by owner).

After technical review and all five exact-head CI gates, this candidate still needs specific merge/release approval and coordination. Exact browser-build reporting registration and subsequent public static verification are separate release steps. No production settings, account sign-ins, deployment or reporting registration were changed by this implementation. Sprint 16.5 usability, I-2 and separate teacher-account work remain open.

Owner usability acceptance: not given.

## Reviewed-head qualification after the fixture repair

[CI run 44950011614](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/44950011614) on `e9db708cfe290e0eb48933b46489d6ada845087b` passes all five required jobs, with **1,925 code tests and 844 native browser checks**. The resource/class journey passes **56 checkpoints in 2m20s** through actual owned local Auth, Edge, PostgreSQL, PostgREST and Storage, followed by independent durable-record and cleanup verification. The prior failed run remains recorded above. This later result supersedes the candidate gates without relabelling the original local runs. See the [connected receipt](evidence/teacher-library-class-connected-20261122.json) and [release record](teacher-library-class-release-20261122.md). No signed-in production acceptance is claimed.
