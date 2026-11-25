# One teacher Home review summary — 25 November 2026

**Released and source-verified:** PR549 merged as `4f33359e`; all five reviewed-head/main checks and full three-domain static delivery pass. The specific build registration and renewal reminder are read back. [Executed release, receipts and remaining limits](teacher-home-consolidation-release-20261125.md). The implementation checkpoint below is retained as history.

Status: owner-approved implementation, locally qualified; not merged or released. Production remains on the earlier PR547/PR548 release until this change is explicitly approved and released. The owner approved consolidating the two overlapping Home summaries into one section headed «Ստուգման սպասող աշխատանքներ».

## Result

School teachers have one combined pending-work summary on Home, with the existing total, course/custom breakdown, refresh, updates and exact-submission links. It also contains permanent links to both existing review routes:

- «Դասընթացի գրավորները» → `teacher.html?view=review&queue=course`.
- «Իմ կազմած աշխատանքների ստուգում» → `teacher.html?view=review&taskKind=custom`.

The duplicated «Այսօր» card is removed from institutional Home rather than merely hidden. The class cards retain their existing reader, exact class/assignment links, refresh, loading/error status, last-check time and bounded/recent-class behavior. Their course-review shortcut explicitly says «Դասընթացի գրավորներ՝ N»; it is not a count of custom submissions. Entering Home refreshes the existing activity projection so a completed review does not leave the old pending count until the next interval.

The Review page retains its course queue, scope, pagination, first/next work controls and private-review safeguards. Legacy work/assignment bookmarks retain their existing Review behavior and authorization guards; they are tested as review contexts. Personal-account teachers retain their existing Home layout and unavailable-aggregate message under the standing personal-view decision. Student layout and behavior are unchanged; the shared card gains stable test hooks, and the padding adjustment is restricted to the teacher activity root. No new Armenian terms are introduced: headings, category names, review links and class loading/error copy reuse existing text.

This is shared, subject-neutral presentation and navigation. Existing API bodies, authentication, authorization, SQL, Edge deployments, scoring, readiness and curriculum activation are unchanged. The current deployed activity contract supplies the combined count; the legacy workspace projection continues to supply class cards and course review.

## Before and after

The reported case has one pending custom submission and zero course-writing submissions. The old Home displayed both a combined total of one and a separate course total of zero. Both values were valid, but the repeated overview obscured their different scope.

The baseline audit reproduced both visible summaries in all six 390/768/1280 px × normal/doubled-text cases, with no script errors or horizontal overflow. The consolidation regression fails on the baseline because the additional overview is present.

![Consolidated school teacher Home, fictional data](evidence/teacher-home-consolidation-1280-100.png)

![Phone at doubled text, fictional data](evidence/teacher-home-consolidation-390-200.png)

These are actual local page screenshots with synthetic data, not production screenshots. The class/workspace fixture uses actual SQL and handlers with a local Auth adapter. Activity in these particular screenshots is an explicitly recorded projection for the custom-only case; independent activity/teacher-feedback checks cover the data boundaries.

## Verification and retained failures

- The first candidate's stronger word-level check found an Armenian word breaking across lines at 390 px/200% text. Capping teacher-card padding at 20 px fixes it; all six final layout cases pass without split words, horizontal overflow or lost keyboard targets. The relevant controls are at least 44 px high.
- A separate mutation removes only Home-entry activity refresh from an isolated source copy. After an actual SQL-backed review, the expected count is one but the mutated page retains two. The test fails as expected; the final implementation passes. The owned mutation snapshot was removed after its source hashes and failure log were retained.
- Thirty affected native checks pass across Home, errors, review/feedback, account changes and directory/performance paths. A further 32 checks pass across shared activity, Home-readiness instrumentation, review, startup and shared keyboard/unload behavior. The final 11 Home/consolidation cases were rerun after the last class-label adjustment and pass, with zero failures/skips/cancellations. A final 23-case run also passes on the source with stable test hooks, covering Home, both activity roles and readiness. Overlapping reruns are not added into a unique-test total.
- The full code suite passes **1,943/1,943**, with zero failures/skips/cancellations.
- Teacher bundle parity, current/retained browser asset integrity, typecheck, syntax of all 133 browser JavaScript files, QA trigger/dependency coverage and the public-email scan pass. Dependencies and lockfiles are unchanged.

[Machine-readable qualification and source/log hashes](evidence/teacher-home-consolidation-20261125.json).

Chromium only; normal/doubled text is not browser zoom, Safari, a real-device or screen-reader acceptance claim. Owner usability acceptance: not given.

## Production QA currency

Production QA not run (paused by owner). No new production sign-in or workflow dispatch occurred; the earlier Cloudflare-blocked signed-in trial remains explicitly deferred by the owner.

Affected production QA: mobile; teacher feedback; resource assignments; Sprint 14 actions; Chapter II–VI pilot reads; English 7 Units 1–3 pilot reads (12 suites). The shared Today acceptance now checks one combined Home summary and both review links, while continuing its actual backend course/context checks. The performance acceptance waits for activity as well as classes and identifies its stricter milestone as `visible-home-activity-classes-v2`; the existing 3,000 ms budget is unchanged, and historical v1 measurements are not re-labelled as v2. This is instrumentation currency, not a new performance qualification. No workflow serialization, source/fixture guard, pause or authorization check is relaxed.

The local connected-dashboard runner follows the same new Home summary and unchanged Review selectors. Other native consumers now enter course review through the consolidated link before opening/marking work; their private-draft, receipt, publication and account-isolation assertions remain intact. The shared-activity tests retain student and teacher polling/focus coverage. Sprint 14D may trigger through broad generated/shared paths but remains a school-admin consumer of unchanged contracts.

## Release gates

Browser build: `b1d3bdff98dd9fee5be347439d9867a06c25fe7d7263bb062bbb7327558addbb` (29 pages, 139 current immutable assets). The rebuilt output and retained assets are included.

Before release, require complete exact-head CI including `Platform release checks`, explicit approval for the PR merge and this build's reporting registration, and the coordination check required by AGENTS.md. Register only this approved build for 30 days, preserve prior registrations, and reset the existing maintenance reminder to 21 days after registration. No database migration, Edge deployment or reporting-mode/hosting-setting change is needed. After release, verify exact-main CI and public delivery, then record the actual results and synchronize Notion while retaining native children.
