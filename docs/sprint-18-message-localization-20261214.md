# Sprint 18 account mail, notifications and Edge messages

14 December 2026 UTC · Local source and isolated tests

## What changed

The [working Armenian terms](../web/terminology.hy.mjs) contain the ten labels from [the rollover policy](academic-year-rollover-localization-policy.md#143-canonical-working-labels), six roles and account actions. Browser labels and mail actions refer to these terms. The Edge packages carry their own text modules so they can deploy independently of the website. Tests compare corresponding teacher and student labels to the working terms.

The Auth SDK calls in the repository delegate mail delivery to Supabase. There were no tracked provider templates to compare against. The [Armenian review packet](../supabase/proposals/auth-mail/review.hy.json) contains candidate subjects and HTML, including new wording for provider-specific situations. Review the [source](../supabase/proposals/auth-mail/messages.hy.mjs) and run `node scripts/render-auth-mail.mjs` to reproduce the packet on standard output. This command has no delivery or configuration operations.

| Existing action | Auth message | Local source |
| --- | --- | --- |
| Student self-registration | Email confirmation | `web/account-access.js` |
| New student invitation | Invitation | `provision-student-account` |
| Existing student invitation | Sign-in link | `provision-student-account` |
| New or reissued staff invitation | Invitation | `provision-staff-account`, `manage-staff-invitation` |
| Password recovery from login or a signed-in account | Recovery | `web/account-access.js`, `web/privacy.js` |
| Change of sign-in email | Email change | `web/privacy.js` |
| Password or email updated | Optional security notification | `web/account-access.js`, `web/privacy.js` |
| Second factor added or removed | Optional security notification | `web/supabase-browser.mjs` |

Each action uses a single provider-supplied `{{ .ConfirmationURL }}` link. The provider owns its destination, recipient verification and expiry. The four conditional notices have no links. These drafts supply no recipient addresses, school or roster data, raw codes or custom redirects. The same invitation template covers staff and students without promising a specific placement. No invitation, enrollment, role check, sender budget or authorization logic changed.

The project has no separate assignment email delivery channel in these paths. The BF-22 GitHub observer messages are operational incident records with titles and markers used for deduplication. Their machine contracts remain unchanged.

## API and release inventory

Dashboard alerts, interventions and recommendations used inline words. The [dashboard catalogue](../supabase/functions/_shared/dashboard-copy.hy.mjs) supplies 63 references to 48 patterns. The [response catalogue](../supabase/functions/_shared/response-copy.hy.mjs) supplies 27 references to 25 patterns across learning and administration. API field names, status codes, grading, permissions and routing stay unchanged. The follow-up terminology pass replaced the English admin fallback, mastery and reviewer labels and aligned the unnamed student label with the interface. Older course-specific messages stay on their existing routes. Armenian wording still requires contextual review. The remaining Armenian text in Edge source is limited to grading-unit aliases, authoring validation rules and automatic audit rationales saved with guide revisions.

| Package | Edge entry points, including transitive consumers |
| --- | --- |
| Dashboard | `get-admin-dashboard`, `get-school-admin-overview`, `get-school-performance-analytics`, `get-student-dashboard`, `get-teacher-dashboard`, `get-teacher-student` |
| Response | `get-remediation-help`, `get-mastery-check-status`, `start-learning-session`, `submit-answer`, `manage-admin-account`, `manage-content-quality`, `get-session-item` |

Shared teacher analytics, teacher dashboard, teacher batch reads and the practice diagnostic gate also consume these catalogues. `get-session-item` reads the diagnostic gate transitively. Before a separately authorized release, compare all 13 bundles to the target deployment, update stale dependencies and verify installed files. Hosted bundles and provider settings were not read or changed.

## Verification and remaining acceptance

- Before the terminology pass, substituting the 90 message references back into the 16 directly changed TypeScript sources reconstructed the previous sources at `fd8a5a1` byte for byte. Offline bundling resolved both new modules for all 13 consuming entry points with the SDK left external.
- The affected Node run passed 358 of 359 tests. One assertion looked for the old literal inside the helper endpoint. It now checks both response branches and their resolved text. The 23-test focused rerun passed, including that file, the teacher and mastery checks, [mail](../tests/auth-mail-localization.test.mjs), [Edge](../tests/edge-localization.test.mjs) and [browser](../tests/browser/auth-mail.browser.test.mjs) tests.
- Isolated Chromium rendered all nine drafts at 320 and 1280 pixels with normal and doubled text using a fictional confirmation URL. No external network requests occurred. These checks do not establish provider template compilation or delivery in a particular email client.
- The browser QA dependency check passed. Affected suites include mobile, teacher feedback, resource assignments, English Units 1–3, Chapters III–VI, Sprint 14 actions and Sprint 14D analytics. Production QA not run (paused by owner).

Before enabling mail changes, review the Armenian in context, compare against the actual provider templates and settings, preserve the current configuration for rollback and verify the affected flows with isolated mail capture. No human language sign-off, provider acceptance or hosted account recovery is claimed.

Owner usability acceptance: not given.
