# Teacher sidebar order — 25 November 2026

**Released and source-verified, 26 November 2026:** PR551 merged as `97778c79`; reviewed/main CI, full three-address static delivery, exact-build registration and reminder readback pass. [Executed release, receipts and remaining limits](teacher-menu-order-release-20261126.md). The implementation checkpoint below is retained as history.

Status: owner-requested change implemented and locally qualified; not released. Production remains at PR549/PR550 until this browser build and its PR are specifically approved and released.

## Approved order

1. «Գլխավոր» — `teacher.html?view=home`.
2. «Դասարաններ» — `teacher.html?view=classes`.
3. «Ստուգում» — `teacher.html?view=review&queue=course`.
4. «Առաջադրանքներ» — `teacher.html?view=assignments&tab=drafts`.
5. «Նյութերի գրադարան» — `teacher.html?view=library`.
6. «Ուղեցույց» — `teacher-workflows.html`.
7. «Իմ պրոֆիլը» — `teacher.html?view=profile`.
8. «Արխիվացված դասարաններ» — `teacher.html?view=archive`.

All eight links already existed. Assignments retains Drafts, Sent and Assign; Review retains the existing course/custom work queues. Privacy, the pilot disclosure and Sign out remain separate footer utilities. No destination, label, controller, authorization, API, backend or learning-rule change is included.

## Rendering and keyboard order

The old configuration and the rendered menu differed because the three compact primary destinations were always grouped before the secondary links, including on desktop. The reproduced desktop order was Home, Assignments, Review, Profile, Classes, Archive, Library, Guide. Merely sorting the configuration could not put Classes second in reading and Tab order.

Desktop now uses the approved eight-link sequence in both visual and DOM/Tab order. The same anchor elements move only when the compact-layout threshold changes, retaining listeners, destination IDs and current-page markers. Navigation focus is restored after a move; a focused link that becomes hidden in compact More returns focus to the visible More opener.

The existing compact primary group stays Home, Assignments, Review, More, including its existing enlarged-text fallback. More follows the relative order from the requested list: Classes, Library, Guide, Profile, Archive. This retains the standing phone design rather than adding eight bottom-bar buttons. The menu applies to both institutional and personal teachers and shared teacher guide/library surfaces. Other staff configurations are byte-identical; their role-gate/observer regressions pass.

![Teacher sidebar in the requested order, synthetic authorization](evidence/teacher-menu-order-1280-100.png)

![Existing compact layout at doubled text, synthetic authorization](evidence/teacher-menu-order-390-200.png)

## Qualification

- Native before/after audits render the actual teacher HTML/CSS/navigation at 390, 768 and 1280 px with normal and doubled text: six cases each, no keyboard/readability/overflow/script errors or remote requests. Authorization outcomes are simulated. The audit concerns the navigation, not the static placeholder Home content.
- The strengthened desktop Tab-order assertion fails on the old source because Classes is not second. The candidate passes the exact destination/order checks and the existing More, Escape, route, teardown, observer-settling, contrast and resize tests.
- The first hosted CI run at `29523b7` passes 994/995 browser checks and fails the newly added resize-focus sequence. Its focus assertion could pass while the previous compact layout was still open, allowing the next font-size change before desktop reflow. A controlled 250 ms resize-listener delay reproduces the same failure. The test now waits for More to become hidden at both desktop transitions and retains every focus assertion; the delayed case and all **16** navigation/shared-role checks pass. This is test synchronization repair; application source and browser build are unchanged. The initial hosted failure remains recorded below and in the machine evidence. Fresh exact-head CI is still required.
- **16** teacher/shared-role navigation checks pass. A separate **47** shared-consumer checks pass across the navigation QA helper, startup, staff theme and Home. These are distinct local files; they are not added to the full hosted browser-suite total.
- The initial full run passes 1,942/1,943 and finds one VM-fixture failure: its simplified DOM lacks the standard `insertBefore` method. The fixture now models that method, including moving an existing child before a reference; existing assertions are retained. All 32 observer/role-fixture cases then pass. Native browser checks had already passed against the actual DOM. The initial failure log is retained.
- The full code suite passes **1,943/1,943**, with zero failures/skips/cancellations. Twelve focused code checks also pass and overlap that full suite.
- Teacher bundle parity, all current/retained browser assets, typecheck, syntax of all 133 browser JavaScript files and browser-QA dependency/serialization checks pass. The teacher bundles do not change; the rebuilt shared role-layout asset and manifest are included.

Chromium only. Doubled text does not establish browser zoom, Safari, a real-device or screen-reader acceptance. [Machine-readable audit, source and log hashes](evidence/teacher-menu-order-20261125.json).

## QA and release gates

**Production QA not run (paused by owner).** No production sign-in or workflow dispatch occurred. The earlier Cloudflare-blocked live trial remains owner-deferred.

Direct shared-navigation dependencies include mobile, teacher feedback, resource assignments, Chapter VI read, Sprint 14 actions and Sprint 14D analytics. Generated browser-build paths also trigger the other Chapter II–V/English Units 1–3 pilot reads (13 configured suites in total); the school-admin analytics presentation is unchanged. The loading/performance and staff-role scripts also retain their current stable destination hooks. Source/fixture/serialization/pause guards are unchanged.

Existing production navigation helpers select stable destination IDs and discover compact More without positional assumptions. Their contracts remain valid. The native menu checks in this PR now verify the requested order, the new first More link and focus preservation across layout changes. No stale positional production locator was found. Recommend a targeted manual mobile/teacher-feedback run only when requested by the owner.

Browser build: `262d3357ada86ce73ee6ff441286ea4d3f0cf71811a6a99b0010559a4d106488` (29 pages, 139 current assets). Exact-head CI including Platform release checks, explicit approval for this PR/build registration and fresh per-merge coordination remain release gates. Register only this specifically approved build for 30 days while retaining older rows; reset the existing maintenance reminder to 21 days after that registration. No migration, Edge deployment or reporting-mode/hosting-setting change is needed. Later release verification and source-linked Notion synchronization must use the actual merged source.

Owner usability acceptance: not given. Wider pilot/usability and Sprint 16.5 are not closed by this menu change.
