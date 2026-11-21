# Teacher Review and assignment workspace — 21 November 2026

**Disposition:** implementation candidate on `codex/teacher-review-assignment-20261121`, based on released main `7fec9cb5d6b1f1beb9a153591a6b64e43fe58866`. Local verification completed as bounded below; exact-head CI and release approval remain separate. Not merged, deployed or activated. Production QA not run (paused by owner).

## Approval and scope

John approved the broader V14 layout and implementation, then instructed “do next” after the navigation/Home release. This slice implements Review, unified Assign, My tasks and Sent work using existing services. V14's design SHA-256 is `5fc061993d216f13bf39353057dc9d9e1fda77f1ae2833a2fa9c6125d007d8ab`. The released school roster, student panel and Skills remain the functional reference. No old design branch, assessment change, teacher-account work or backend migration is included.

The design governs layout; actual authorized responses govern scope, counts and available actions. Library management and remaining class controls are later slices. There is no new Home support total, current-unit concept, recipient-opened state, global task catalogue or automatic support-based recipient selection.

## Implemented behavior

- **Review:** active-class pending course writing is available across classes or an assignment's active units. Returned/reviewed work and teacher-created work require an exact class, teacher assignment, curriculum release and unit. Choosing an exact unit removes stale cross-class queue selectors. Course `changes_requested` and own-task `returned` retain their different service contracts; the route translates between them without changing either API. Existing review drafts, publication, returns, history and regrading remain available.
- **Assign:** `view=assign` offers course writing, a teacher-created task, or a published material. Each uses its existing preview, authoritative enrollment selection, saved-version/fingerprint checks, send and receipt controller. `workKind=course|custom|material` restores the chosen flow. The retained `view=assign-writing` links continue to work.
- **My tasks:** `view=tasks` lists saved drafts for the selected class/release/unit and opens the existing authoring/send flow. It does not pretend to be a global catalogue or invent ready/sent status for a mutable draft.
- **Sent work:** `view=sent` reads the three existing creator-scoped services independently. Each retains its own 50-row paging, errors and incomplete-list notice. There is no combined total or implied complete global chronology. Own-task submission counts mean distinct learners who have submitted, including returned or reviewed work. Exact receipt details reuse existing cancellation logic. Own-task data does not supply durable cancellation reasons/dates/events; none is fabricated.
- **Materials:** the assignment chooser uses published library records and existing permission-aware preview/download and delivery services. Material editing/publication remains in the library. A selected receipt is checked against the requested ID and exact context. An own-task receipt is also checked against a fresh authorized bounded delivery-list page; if it moved outside that page, the user must refresh instead of the page guessing its state.

School-only tools retain their unavailable state for personal classes. Archived contexts remain read-only according to the service response. Switching student, class, unit, work type, page or account disposes the old controller and prevents late responses from restoring it.

## Repairs found during implementation

The actual-page before audit found course catalogue and draft cards overflowing at 390 px with doubled text. The shared grid now shrinks correctly, including the retained writing route. The new longer utility-menu labels also exposed a 360 px/doubled-text layout issue; the menu now uses enough available width to keep Armenian words intact. Guide/recipient controls retain the project's minimum target sizes, with visible keyboard focus.

Independent review found that material sends/cancellations needed full-page exit guards as well as internal navigation guards. The shared material controller now guards ordinary links, sign-out and unload; accepted discard clears its draft before a parent checks it again. Unconfirmed requests retain the same request ID, revision and payload for retry. Course-feedback publication similarly blocks ordinary page navigation while its outcome is unconfirmed. Typed course-cancellation reasons also participate in the existing leave guard.

Sent's authorization-observing client adapter forwards through the shared rate-aware boundary. It does not bypass rate feedback or add an exemption to the boundary check.

The native teacher bundle keeps Assign and Sent as lazy imports. The production hashed builder already split these modules; the adjustment prevents the separate source-page bundle from loading them eagerly. The old packager configuration fails the new native-bundle assertions. Sent dates now reuse the shared teacher date formatter, preserving local time and explicit day/month/year order; the previous renderer produced US month/day/year in Chromium despite requesting Armenian locale.

## Verification boundaries

Before evidence covers 40 actual-page/component cases and 16 approved prototype references. Component cases use real handlers and migration-backed PGlite, with intercepted browser authentication/transport. Full teacher-page routing tests cover navigation, exact scope, browser Back/reload, role changes, late responses and pending publication. The separate local-provider journey uses actual Auth, Edge, PostgREST and Postgres with fictional records; its result is recorded independently.

Normal and doubled text mean 100% and 200% root font size. Browser zoom, Safari, real devices, screen readers and a fresh owner hands-on session are not inferred from Chromium fixtures. Production or hosted-account acceptance is not claimed.

The first full code run had 1,912 passes and two failures: a direct SDK forwarding call in the new Sent adapter, and stale generated assets while the implementation was still changing. Both were repaired without weakening the assertions. Earlier layout, missing-runtime and negative-control runs remain in the private evidence record rather than being erased.

### Final local evidence

- **Code:** full `npm test` passed 1,915/1,915. The final date-only follow-up was checked through all 18 Sent browser cases and its prior-source negative control; all 14 build/owned-staging-target cases also pass after the final rebuild.
- **Browser:** the full native run completed 791 cases: 789 passed and two tests still referenced replaced controls. The breadcrumb expected the old menu label, and the Today journey clicked its now-hidden all-classes button. Their replacements are the new Assign label and Review's visible class picker. Existing direct-work, reload, review, next-unit and isolation assertions are preserved; the complete affected Today and Forest staff suites passed 29/29. These are QA scripts out of date, not two waived product failures. The final Sent suite adds one case beyond that full-run inventory. Exact-head CI will provide the complete final count.
- **Rendered layout:** 40 before cases and 16 V14 references; 56 after screen/width/text combinations, explicitly distinguishing actual teacher documents from component harnesses. Twenty actual-page captures were refreshed after the lazy source-bundle adjustment. Sent overview captures precede its date-only formatting repair. Earlier captures with changed source hashes remain recorded rather than being described as one uninterrupted frozen run.
- **Connected backend:** 15/15 real local-provider checks, four signed-in fictional accounts in two schools and two subjects. Both teachers create/save/reload and send their own task, assign course writing, see separate Sent groups, and review submissions. Both learners submit each work type and receive published feedback or the return-for-revision state. The global Review queue contains pending course writing only. Foreign-school context and task requests are refused. Database counts confirm two custom drafts/deliveries/submissions/reviews and two course assignments/submissions/reviews; logout leaves zero Auth sessions and creates no learning attempts or rate buckets.
- **Build and static guards:** teacher bundle, browser SDK, final 29-page/133-asset archive, core parity, favicon, Forest font, syntax, public-email scan and production-QA dependency coverage pass. Retained published assets are unchanged; unpublished intermediate build files were moved to private evidence before publication.
- **Independent source review:** no remaining blocker found; exact-context checks, authorization refusal, stale-response fences, shared consumer guards, retained QA routes and local target restrictions were reviewed.

The connected run froze candidate build `410f891306671d2981abcf005f40f862a11c7e23a7f9f2be7b3362cb892d2250`. Local Auth configuration produces a separate fixture-only browser build (`5871bfa53800a03113910984b5094b3d08793c6ab11adb8457423f0c28d4c1a3`). The final candidate is `855e3388eb48e4a7ddd943ee40b6bb82e73e52e31e69b673bdd3bb216dd58e0c`; the only application change after the connected freeze is Sent's shared date formatter. That presentation change was independently checked, not falsely included in the earlier backend run.

The connected run used actual local Auth, Edge, PostgREST and PostgreSQL. Its capacity profile initialized and verified authentic Storage, then removed only that run's unused Storage/mail providers before the text journey; the gateway recorded zero Storage requests. Browser and owned-container shutdown were verified. Materials/files, school-admin pages and hosted accounts were not exercised by that journey. Earlier input-drift refusals remain in the private receipt. A sanitized [evidence receipt](teacher-review-assignment-evidence-20261121.json) records hashes and boundaries without credentials or learner data. Reproduce the standard full-provider journey with `python scripts/run-local-staging.py --journey teacher-workspaces --evidence-dir <private-output>`; the opt-in journey does not change CI's existing default jobs.

## Production QA audit and release gates

Affected paused suites include mobile QA; teacher feedback; resource assignments; Chapter II–VI and English 1–3 read acceptance; Sprint 14 actions and 14D analytics. Course-writing delivery, custom-task delivery/review and teacher Today are affected flows within the relevant checks. Existing direct writing links and `data-wa`, `data-tr`, `data-review` and class-entry hooks remain supported. The shared navigation helper recognizes the new Tasks and Sent destinations. Dependency triggers include the new workspace and resource styles/modules; the pause switch and dispatch policy are unchanged.

Before release: review the concrete candidate, obtain the required merge/coordination approval, run all required exact-head CI checks, and approve registration of the exact new browser build for existing failure reporting. No production registration or configuration write occurred during implementation. After an approved merge, verify merged-source CI and static deployment identity/assets; do not run production QA unless John asks.

Owner usability acceptance: not given. The previously accepted prototype is a design reference; implemented-page acceptance and the remaining teacher screens are separate.
