# Phase 3 · School and platform administration

14 December 2026 · [Connected browser test](../tests/browser/phase3-administration.browser.test.mjs) · [Phase 2 baseline](phase-2-platform-repairs-20261214.md)

## Shared case and incident history

Three fictional administrators used four independent Chromium pages against one disposable PGlite database. The school and platform views called the local `institutional-beta` handler with the existing support and national SQL. Identity, invitation discovery and unrelated dashboard reads used fixtures. The browser rejected all nonlocal requests.

1. The first school opened an account access case, claimed it locally and explicitly escalated it. The platform queue stayed empty before escalation. The second school saw no ticket.
2. The platform took the case and sent guidance. The browser lost the successful receipt, retried the same request and received confirmation. The database retained one decision.
3. The school reopened the case. The platform recorded the corrected solution. A school page still displaying the earlier answer could not close the newer decision. It received a 409, refreshed and closed the corrected version. The queue emptied. The original case had nine decisions in the expected order.
4. The school raised a separate urgent outage. A regional administrator acknowledged and escalated the aggregate incident. The delegated national administrator saw the escalation without an individual case ID or access to the school's support queue. The outage remained open for platform support. Incident tracking did not close the school case.

## Usability findings and repairs

On baseline build `1facd18a`, the case journey completed but a selected solution was visibly cut off. At 320 px with doubled text, «Տրվել են ցուցումներ» measured about 327 px in 147 px of available space. The service outage category and country selector also clipped. The page itself showed no horizontal overflow. A separate keyboard check located the focused heading 4,517 px above an 850 px viewport after escalation. Closing either panel removed the focused button.

The [support controls](../web/institutional-beta.mjs) and [oversight controls](../web/national.mjs) now use the same [wrapping treatment](../web/school-admin.css) in narrow panels. The native selector keeps its keyboard behavior, menu, arrow and accessible name. The visible wrapping text ignores pointer input and is hidden from assistive technology to avoid double announcements. A support update scrolls its focused heading into view. Closing returns focus to the original launcher.

The new regression failed on the compiled baseline. The repaired source and the [final compiled build](phase-3-integration-usability-20261214.md) passed. The same keyboard check placed the heading 541 px from the top of the viewport. All 28 related checks passed across the new journey, beta onboarding, local previews and national Edge tests. Six states covered school triage, platform resolution, school confirmation, choosing an outage, regional monitoring and national monitoring. Each state ran at 1280 px with 16 and 32 px text, 390 px with 16 px text and 320 px with 32 px text. All 24 layout checks passed. Screenshot review confirmed the full solution was readable with the native focus ring. Long words and case numbers still wrap over several lines at the narrowest setting.

## Reproduction and limits

After building the local candidate and installing the project's Chromium version, run the following from the project root.

```sh
YEAR_COMPILED=1 node --test tests/browser/phase3-administration.browser.test.mjs
```

The test checks the page build marker against the current manifest. Set `PHASE3_ADMIN_SCREENSHOTS` to an owned path for the layout captures. This exercise used local synthetic records and simulated provider responses. It did not exercise a real school, a live identity provider or a screen reader.

Affected production QA: Sprint 14 actions and Sprint 14D analytics.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
