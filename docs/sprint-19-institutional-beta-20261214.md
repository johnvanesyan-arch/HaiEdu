# Sprint 19 institutional beta rehearsal

14 December 2026 UTC · Development branch `codex/sprint19-institutional-beta` · Based on the [Sprint 18.5 checkpoint](sprint-18-5-continuity-closeout-20261214.md) at `0fe3f0c`

**Decision.** The local rehearsal is complete. Keep the institutional beta closed. Two fictional schools completed the onboarding process and reached three correctly placed learners each. A third school followed the original process. No production service, domain, setting or account was changed. The [project register](project-status.md) tracks the release decision.

## Try the two school views

From the repository root with the project dependencies installed, run `node scripts/preview-institutional-beta.mjs`. Open the loopback address it prints. All three identities share one temporary database. The identity picker belongs only to this [local demo](../scripts/preview-institutional-beta.mjs).

1. At the first school, check the class and release details, acknowledge the register, record the review and then place it on hold. Open support and check the routine case.
2. At the second school, inspect the missing steps and its urgent outage. It cannot confirm the first school's work.
3. As the platform administrator, claim the outage and record an outcome. Switch back to the second school to confirm it or reopen it. Escalate the first school's routine case to make it appear in the platform queue.
4. Stop the process with Ctrl+C to discard the rehearsal. Do not enter real data. School or family contact, email delivery and provider login are outside the simulation.

## Entry conditions

| Roadmap condition | Local evidence | What remains before external use |
| --- | --- | --- |
| School setup | [Two independent registrations and an unmanaged control](sprint-19-onboarding-20261214.md) | Verify each institution, register and authority independently. |
| School administrator onboarding | First administrator invitation, recipient binding and second-factor checks with simulated identity | Verify provider delivery, real AAL2 and administrator continuity. |
| Teacher onboarding | Scoped subject invitation, authorization, assignment and classroom creation | Check the actual school register and assignment dates. |
| Controlled enrollment | Recipient-specific offers and one-use joins. A managed late join requires a matching approval. | Provide an authorized operator and trustworthy account-to-student mapping. |
| Institutional accounts | Invitation revocation, [transfer and departure](sprint-18-5-transitions-20261214.md), own history and [assisted recovery](sprint-18-5-assisted-20261214.md) | Rehearse incident operations with the real provider and authorized staff. |
| Tenant isolation | School-specific reads, writes and receipts, expired authority, a second school and a platform-only inbox | Verify deployed permissions, role fixtures and scope with separate approval. |
| Privacy documentation | [Armenian family notice and staff guide](sprint-19-privacy-20261214.md) | Approve notices, contacts, processor terms and retention. Verify inventory and erasure for the new references. |
| Support process | [Triage guide, incident fallback and case lifecycle](sprint-19-support-20261214.md) | Name the duty team and privacy lead, set coverage and response times, and test the independent contact. |
| Explicit academic scope | Current year, class, assignment, subject programme, release and units survive onboarding. Two disjoint releases retain their own identities. | Compare each real programme and unit with approved school content. |
| Stable production deployment | Offline installation, browser build and independent restore | Hosted sign-in, performance, provider restoration, reviewed deployment and live acceptance remain unverified. |
| Repeatable configuration | [Checklist and review](sprint-19-configuration-20261214.md) with a revision tied to the current school and exact evidence | Reconcile each cohort and repeat after changes. A hold does not revoke existing access. |
| Structured escalation | School triage, urgent privacy and outage escalation, platform assignment, outcome and school confirmation or reopening | Monitor the queue. It sends no outside notification. |

Existing integration, curriculum, school pilot, privacy and owner approvals still apply. A configuration review cannot authorize a pilot, publish content or switch on a school.

## What the rehearsal caught

- **Before adopting a year**, a newly invited teacher could have an open-ended assignment that blocked mapping. The operator can now preview proposed end dates against the year, membership and grant. A verified administrator confirms the exact revision before mapping.
- **After adoption**, a valid invitation could create a lesson enrollment without a managed placement. The rehearsal reproduced this in a rolled-back transaction. The late admission service requires prior approval for the exact person, group and subject classroom. Actual redemption must still succeed. A change to the binding blocks the old approval. A second, earlier-ending curriculum release limits the approval and resulting enrollment. Cancellation and concurrent redemption cannot both win.
- **During onboarding**, older responses could replace a new school's subject list or clear a different draft. The dashboard now keeps the selected school and subject, ignores outdated replies, prevents duplicate pending submissions and removes the first administrator's controls on an account change. The [regressions](../tests/browser/beta-onboarding.browser.test.mjs) also simulate a lost confirmation and verify that retrying uses the original request ID.

## Approved screens and layout review

John approved three local changes after review of the two administrator dashboards at phone and desktop sizes, with normal and doubled text. School administrators get the Armenian readiness checklist with review and hold, plus a categorized support form. Platform administrators get a separate escalation list. The existing setup form can wrap on narrow screens. No role receives a launch button.

The initial platform page was 356 pixels wide in a 320-pixel viewport at doubled text. It now fits 320 pixels. The school overview also fits its 737-pixel desktop column at doubled text, down from 749 pixels. The checklist, school support, platform inbox and resolution form were exercised at 1280 and 390 pixels at normal size and 1280 and 320 pixels at double size. The visible viewport and keyboard skip link were checked separately.

A broader regression reproduced an older platform administrator privacy page overflow on `0fe3f0c` at 320 pixels with doubled text. John separately approved shortening the heading and description. The account page uses the shorter Armenian role wording in those two lines. To preserve whole words at the same size, the role label uses medium weight up to 340 pixels. The page previously used 334 pixels and now fits the viewport. Keyboard logout and word checks passed for all five roles.

Owner usability acceptance: not given.

## Interfaces and operating boundaries

Use an empty disposable database and follow the [Sprint 18.5 schema order](sprint-18-5-continuation-schema-20261214.md) through step 13. The [five candidates](../supabase/releases/sprint-19/) then run in filename order. They are outside the hosted update plan.

| Step | Purpose | Exposure |
| --- | --- | --- |
| 00 | Review and bound open assignments | Operator service only, before adoption |
| 01 | Exact configuration, stale review detection and hold | School administrator |
| 02 | Case records, actions and immutable event receipts | School administrators and authorized platform escalations |
| 03 | Outstanding escalations grouped by school, urgent first | Platform administrator |
| 04 | Late admission preview, approval, cancellation and redemption checks | Operator service and enrollment triggers |

**Deployment dependency.** Step 04 affects invitation-backed enrollments at every enabled managed school as soon as the SQL is installed. Disabling dashboard discovery cannot undo those checks. Keep it off hosted systems until the operator workflow is available. Do not remove triggers or edit receipts to reverse a decision. Stop onboarding, reconcile outstanding offers, requests and enrollments, and use the reviewed correction or restoration plan. A rollback of browser assets alone leaves database and provider actions in place.

The [Edge handler](../supabase/functions/institutional-beta/index.ts) requires `HAIEDU_INSTITUTIONAL_BETA_MODE=rehearsal-v1` in the isolated fixture. Missing or different values leave it unavailable. The existing authorized invitation list can return `betaTools.actorId` for an administrator with AAL2 in that mode. Otherwise no beta controls or extra discovery call appear. The hint never grants access. The new handler verifies identity, requires the server-side rate budget, validates the active administrator and session, and routes to a service that checks current authority.

Send JSON POST bodies up to 4,096 bytes. The [strict command map](../supabase/functions/institutional-beta/commands.mjs) accepts `action`, `schoolId` and only the documented operation fields. The platform inbox requires a null school. Every other action requires a school UUID. Do not supply identities, messages, credentials or attachment data.

- School configuration supports `configuration`, `reviewConfiguration` and `holdConfiguration`. Every successful configuration result has `launchAllowed: false`.
- Schools can open, escalate, close and reopen cases. Both role types can list, claim and resolve within scope. Only the platform administrator can call `supportSchools`. See the [case contract](sprint-19-support-20261214.md) for revision, request ID and paging rules.
- For a lost write response retry only the identical request. Refresh after a conflict. A successful receipt establishes the original decision, so read current status before acting. Read failures and changes are classified using existing dashboard and administration categories without adding case fields to reporting.

## Verification and release evidence

- The full Node suite passed 2,520 tests before the final privacy wording adjustment. The subsequent focused run passed 180 tests including the revised privacy assertions, all beta service tests, localization, browser assets and request budgets.
- All 206 isolated Chromium tests passed across 16 files. The six onboarding tests passed on source as well as compiled pages. The final account wording also passed a separate six-test run for five roles and the password and challenge layout. The invitation refusal fixture now loads a valid subject through the normal service response. A transient transfer test failure cleared on a standalone rerun and the broader rerun.
- Native Deno type checking and a loopback Supabase SDK transport test passed for the new handler. An independent PostgREST 14.1 run exercised all 11 commands over 81 local HTTP requests. Auth, email and provider operations used simulations.
- PostgreSQL 17.6 passed five configuration groups, including 130 approvals, and seven support concurrency tests. The [full restore](../tests/beta-support-full.mjs) matched all 197 table counts and ordered digests in a second cluster. It rechecked four private beta tables, five service grants, both schools' queues, decisions, permissions and replay.
- The SHA-256 of SQL steps 00–04 concatenated in order is `d49a672b820b239adb288463056951a6364432ccdda91439f650950b91b17276`. Browser build `bce5574b12d2773afb9bba1d5702558488d020289ce71046c622036a1fb87b1c` contains 30 pages and 157 assets. Archive verification covered 88 releases and 1,569 files.
- The shared budget inventory covers 71 importing routes. The other two entrypoints are the independent client reporting and summary services. No hosted comparison or deployment took place. Before a future approved release, compare every importing runtime bundle, deploy all stale authorized dependencies and read them back. The browser trigger audit retained the two new dashboard modules in both Sprint 14 workflows. Existing production scripts use the same default views and controls.

Affected production QA: mobile browser, teacher feedback, resource assignments, English Units 1–3, Chapters III–VI, Sprint 14 actions and Sprint 14D analytics.

Production QA not run (paused by owner).

## Reproduce locally

Use installed project dependencies and Chromium. Database scripts require a local Docker socket and cached PostgreSQL 17.6 and PostgREST 14.1 images. The Deno commands use the installed SDK and temporary loopback fixtures. Run each database script independently.

```sh
npm test
npm run check:teacher-bundle
npm run check:web-assets
npm run build:web
node scripts/check-browser-qa-triggers.mjs
node scripts/check-interface-localization.mjs
YEAR_COMPILED=1 node --test --test-concurrency=2 tests/browser/{beta-preview,beta-onboarding,account-signout,admin-account-isolation,admin-dynamic-copy,admin-error-localization,admin-mfa-account,auth-mail,auth-onboarding,school-class-history,student-utilities,year-roles,year-admin,year-preview,rate-budget,client-failure-reporting}.browser.test.mjs
node tests/beta-onboarding.mjs
node tests/beta-configuration-concurrency.mjs
node tests/beta-support-concurrency.mjs
node tests/beta-support-full.mjs
node tests/beta-postgrest.mjs
deno check --no-config --node-modules-dir=manual --no-lock supabase/functions/institutional-beta/index.ts
deno run --no-config --node-modules-dir=manual --no-lock --allow-net=127.0.0.1 --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,HAIEDU_INSTITUTIONAL_BETA_MODE,HAIEDU_NATIONAL_MODE tests/beta-edge-deno.mjs
```

The branch is a development checkpoint. Production login recovery, actual Supabase capacity, hosted deployment, provider messaging, human usability acceptance, live school operations and approval to launch remain open. No merge, hosted change or external roadmap update is part of this rehearsal.
