# Project change policy

System changes apply platform-wide to every affected role, page, subject, grade, class, API and deployed dependency. Audit all consumers of shared code; fixing one visible page is not sufficient.

If a platform-wide change has an exception or cannot safely apply to an affected area, explain the reason to John and obtain his decision before treating the change as complete. Existing authorization boundaries and explicit rollout/content gates remain in force; platform-wide consistency does not authorize opening new curriculum releases or changing learning criteria.

For Edge Function shared-code changes, identify every importing function, compare its deployed bundle with the intended repository source, deploy every affected stale runtime dependency, and read back the deployed files. A merged shared helper does not update already-deployed functions. Record affected consumers, verification, and any exceptions in the deployment evidence.

## Capability and evidence honesty — owner instruction, 2026-11-01

If a requested action cannot be performed or its result cannot be verified, tell John promptly and plainly. State the specific blocker, what was actually completed, and what access or input is missing. Do not imply that blocked, planned or merely attempted work is being performed or has succeeded.

Distinguish fresh signed-in live checks, isolated or simulated tests, visual inspection, reused source-equivalent evidence and unexercised steps. Never invent owner acceptance, silently waive an approval gate, or describe technical verification as a personal usability decision. Continue independently authorized work while making the remaining limitation explicit.

## Documentation status policy

`docs/project-status.md` is the authoritative current delivery/gate register. Update it with dated evidence when status changes, then align affected roadmap, backlog, README and API summaries in the same change. The roadmap defines scope/sequence; dated sprint reports preserve historical evidence. Do not interpret technical or sequencing closure as SME approval, empirical calibration or production release. Sync Notion summaries to the merged source commit while preserving native child pages. API descriptions must match the relevant implementation and state the scope of any deployed verification.

## Release reliability policy

Every dashboard or shared browser-code release must pass the CI workflow, including its isolated Chromium regressions, and the aggregate `Platform release checks` job. Keep every required CI job in that aggregate. A successful build or a Vercel `READY` state alone does not establish that a page is usable. The persistent production Deployment Check must be configured and verified separately; do not describe release blocking as enforced from the CI job alone.

For observer, listener or asynchronous UI fixes, add a regression that reproduces the reported failure and check every affected consumer. Verify that observers settle, repeated initialization does not multiply handlers, pending actions are not submitted twice, and old responses do not update a new item or account where those behaviours are affected. Use native browser coverage for browser event-loop behaviour; describe VM tests and mocked services accurately.

Shared dependency changes must retain the relevant browser QA triggers. Run `node scripts/check-browser-qa-triggers.mjs`, update its entrypoints when an acceptance flow changes, and review computed imports or URLs that its static dependency graph cannot resolve. Production acceptance must verify the intended frontend commit before starting, keep its reviewed-main and designated-fixture guards, and clean up only records created by that run. Isolated PR checks must not acquire production credentials as a shortcut.

## Subject-neutral core policy

The platform core must be subject-neutral. Put subject-specific behavior in explicit, versioned configuration or extension points; do not add subject, grade, course-code, unit-size, response-format, scoring-rule, language or content-model assumptions to shared schemas, services, APIs, navigation, analytics or authorization logic.

For every change, identify whether it belongs to the shared core or to a subject-aware extension. Shared core behavior must work from governed curriculum/programme/release data. Subject-aware extensions must declare their scope, version and contracts, preserve tenant and authorization boundaries, and remain replaceable without redesigning the core. Use `docs/subject-neutral-core.md` as the normative acceptance standard.

No subject may be treated as the platform default, reference implementation or privileged path. Existing subject-specific behavior is not precedent for new core coupling. If an existing assumption blocks compliant work, record it as migration debt and remediate it in a bounded slice. Do not claim platform-wide compliance until the relevant acceptance criteria and multi-subject isolation checks pass.

## Whole-skill question-bank authoring policy

Before deploying any new or revised question batch, compare it with the entire applicable skill bank and within the proposed batch, across families, templates, releases and assessment purposes. Include draft, approved, retired and historically exposed versions; inspect related/equivalent skill mappings where the same outcome is represented under another code. Compare scenarios, illustrations, solution steps, required inferences, answers and distractor logic—not just wording, IDs or evidence-purpose labels. Follow the mandatory evidence record and decisions in `docs/assessment-evidence-blueprint-policy.md`.

Every question must be supported by the applicable textbook/programme. Creative applications may vary the context only within taught concepts and explicit assumptions; they must not introduce untaught science or procedures. Numeric bank targets (including twelve practice questions per skill) do not authorize padding. Record useful intentional practice variants separately from new reasoning coverage; rework or omit redundant questions. If defensible content falls short, record the shortfall and obtain John's decision on the bank plan without weakening assessment/release gates. Existing approvals/history are preserved; substantive corrections require new versions and fresh review. Exact-text and metadata QA are not a semantic-diversity check. Missing or stale whole-bank comparison evidence blocks the authoring/deployment handoff.


Use natural, age-appropriate Armenian in learner-facing questions, options, explanations and guides. Consult the applicable approved textbook/programme for established terminology and subject facts. Check language and subject meaning separately: avoid literal translations, mixed-script words, unnecessary qualifiers and reading complexity that adds no useful evidence. Explicit model assumptions must stay clear. Preserve approved wording when no correction is needed; substantive corrections still require a new version and fresh review.

The owner-authorized `haiedu-protected-parallel-pilot-v1` addendum permits a separately recorded protected parallel assessment variant only within an explicitly approved, bounded candidate manifest. Use its complete source, comparison, stimulus/protection and review criteria; it is not a general exception to whole-bank review. Repeated claims/procedures do not become new independent reasoning coverage. Outside the authorized pilot, existing dispositions remain in force. See the policy addendum and the Chapter II owner decision record for the current explicitly bounded manifests, including the owner-authorized final 37-slot two-batch scope.

## Owner-approved working cadence — 2026-10-15

Use one primary agent for routine work; use additional agents only when John explicitly requests them. Batch authorized work and reviewer handoffs, preserve textbook/Armenian/physics/whole-bank checks, and reuse verified unchanged evidence instead of repeating it. Run checks again for relevant changes and required release gates. Pending human reviews may coexist with authorized preparation but never confer release approval. Close each delivery cycle with evidence, aligned merged documentation and source-commit-verified Notion synchronization.


## Owner-approved temporary MVP bank acceptance — 2026-10-26

John authorizes an expedited bank-approval workflow for the MVP. For each explicitly owner-accepted, bounded bank manifest, record version-specific content approvals through the existing approval service, with an audit note that individual manual review was waived. Retain current QA, source registration, whole-bank comparison, authorization and preservation checks; preserve earlier approvals. New questions or edited versions need fresh explicit acceptance and QA. Do not claim individual review, independent SME validation or learner activation from this acceptance. Materials and release decisions stay separate. This is an administrative workflow, not a global automatic-approval setting. The current execution is the unchanged English7 Unit3 bank under C43; future banks need their own owner acceptance. See [temporary MVP bank policy](docs/mvp-bank-approval-policy.md).

## Owner-approved production QA pause — 2026-11-10

To keep the Supabase Free organization under its egress quota, John has switched production browser QA to manual-only. The 16 production acceptance workflows still trigger on `main`, but their jobs skip unless the repository variable `PRODUCTION_QA_AUTORUN` is `true`; a manual `workflow_dispatch` run always executes. Do not dispatch production QA unless John asks for it. The required CI workflow (`ci.yml`) is unchanged and still gates every merge. Report each release accurately as "production QA not run (paused by owner)", never as passed. John restores automatic runs by setting `PRODUCTION_QA_AUTORUN` to `true`; no code change is needed.

## Owner rule: keep production QA current — 2026-11-10

Production QA scripts are part of the product. A stale script produces false failures and hides real ones.

- Any change that alters something a production QA suite relies on must update that suite's script and its tests in the same PR. This includes design-only changes: renamed or removed CSS classes or ids, moved or renamed buttons, links, tabs and headings, changed default views or tab placement, new navigation elements, changed wording the script matches, and changes to the state a designated fixture account is expected to be in.
- Before merging, run `node scripts/check-browser-qa-triggers.mjs` and use its dependency map to state in the PR description `Affected production QA:` followed by the affected suites, or `none`.
- Automatic production QA is paused (see the 2026-11-10 pause rule above). After a release that affects suites, tell John which suites are affected and recommend a targeted manual run of only those. Unaffected suites are not run while the pause is on; there is no weekly full run. John decides when to run a full round (for example, before real students start or after a long gap without releases).
- When a suite fails because its script is out of date, report it to John as "QA script out of date", not as a product defect, and fix the script before closing the change.
- New or changed production QA locators should use stable hooks: a `data-testid` attribute added to the page, or the element's accessible role and name. Do not add new locators that depend on CSS classes, layout or position. Migrate existing locators to stable hooks when a change touches them.

## Owner rules for agent sessions — 2026-11-10

These rules record instructions John gave to agent sessions up to 10 November 2026. They apply to every agent: Codex, Claude Code and any other session. Open work at the time of writing is listed in the [agent handover note](docs/agent-handover-20261110.md).

**Access and production limits**
- John does not type passwords, even when an agent asks. Never send him a password or ask him to enter one.
- Production is read-only unless John approves a specific change. The standing exception is test actions with the designated QA fixture accounts inside a production QA workflow.
- Schema changes, migrations, Edge Function deploys and SQL writes on production need John's explicit approval for that specific change. Read-only SQL lookups are allowed.
- Promoting a Vercel deployment, assigning domains or changing Vercel, Supabase or GitHub settings are production changes and need John's explicit approval.
- Do not sign in as the designated QA students outside a QA workflow, and do not use their accounts by hand.
- Do not print personal data. Mask email addresses (for example `j***@g***.com`) in messages, logs, PRs and records.
- Do not work around network or proxy restrictions. Report the blocker instead.

**One merge at a time**
Several agents work on this repository. Before every merge:
1. Ask John to confirm that no other agent is merging or releasing.
2. Check that no workflow is running or queued on `main`, and do not merge while a production QA run is in progress or failing.
3. Bring the branch up to date with `main` and wait for the required CI checks to pass on that exact commit.
4. Merge only with John's explicit approval for that PR. Documentation-only PRs that record an already approved release may be merged under his standing approval; policy changes (such as this file) need explicit approval.

**Before opening a PR that changes browser code**
- Rebuild what the change affects and commit the output: `npm run build:web-assets`; `npm run build:teacher` when a module bundled into teacher pages changes (for example `web/learning-navigation.mjs` or `web/assessment-reporting.mjs`).
- Run `npm test`, the relevant native browser tests (`node --test tests/browser/<file>.browser.test.mjs`), `npm run check:teacher-bundle`, `npm run check:web-assets` and `node scripts/check-browser-qa-triggers.mjs`.
- Add a regression that fails on the previous source for each fixed defect or new behaviour.

**After a merge (while production QA is paused)**
1. Confirm CI passed on the merged commit.
2. Confirm the production domains serve the new build (Vercel aliases for `haiedu.am` and `www.haiedu.am`). Domain assignment has taken up to about 15 minutes. If it has not switched after that, tell John; do not promote without his approval.
3. Report production QA as "production QA not run (paused by owner)" and list the affected suites, as the pause and QA-currency rules above require.

**Design changes to user-facing pages**
- Audit the current rendered pages first (synthetic fixtures, phone and desktop widths, 200% text), then propose numbered items to John. Build only what he approves.
- Each delivery gets a dated record in `docs/` with the scope, before and after, production QA audit, verification and release evidence, and the line "Owner usability acceptance: not given" until John gives it.
- After the release, update `docs/project-status.md` (newest first) and align README, roadmap and backlog as the documentation policy requires, then add a dated callout to the Notion Sprint Roadmap above the newest one.

## Owner rule: Supabase log reading limits — 2026-12-26

Supabase counts every gigabyte scanned by a log read (Log Query). The Free organization has 100 GB a month across all its projects, and the dashboard showed 120.6 GB on 26 December 2026. These limits apply to every agent session and every tool that reads logs, including `query_logs` and the dashboard.

- Read logs only to investigate a specific reported or observed failure. Do not read them as a routine check after a deploy or merge; use the function read-back, HTTP responses, CI results or read-only SQL instead.
- Always pass an explicit start and end time. Start with 15 minutes or less around the event. Widen only when the first read does not answer the question, and never use the 24-hour default.
- Filter by `source` and by route, status or request id inside the query. Select only the fields needed. Do not run `select *` or list all sources.
- Never poll logs, repeat an identical query or read logs from a scheduled task, CI job or script.
- Plan for at most three log reads per incident. Ask John before going beyond that.
- The allowance is already exceeded for the billing cycle that includes 26 December 2026. Ask John before any log read until that cycle ends on 13 January 2027. Exception: during a live outage, one filtered read of 15 minutes or less is allowed without asking; report it to John. If John reports a later overage, the same restriction applies until that cycle ends.
- When logs were read, state in the delivery record how many reads were made and why.

## Owner rule: design framework and native pictures — 2027-01-02

- Every user-facing page follows [`docs/design-framework.md`](docs/design-framework.md). Use its shared parts and values. If something is missing, propose an addition to John; do not create a one-off.
- Every picture taken from a book is made native before it is used: drawings are redrawn in the platform's style, exactly as in the book where the task needs it; photographs stay the same and are adapted to the platform. Raw page crops and scans are not used. Follow the definition and source record in [`docs/question-illustration-policy.md`](docs/question-illustration-policy.md).
- Replacing a picture in an existing question is a content change: a new version, a comparison with the book and fresh approval.
- Run `node scripts/check-design-framework.mjs`. Do not raise its recorded limits or add to its list of older pictures without John's approval.
