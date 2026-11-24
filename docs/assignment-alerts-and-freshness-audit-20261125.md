# Assignment visibility, alerts and freshness — 25 November 2026

Follow-up: the owner approved all three proposals. [Implementation and qualification](assignment-activity-implementation-20261125.md) are on a separate local implementation branch; nothing is live. The remainder preserves the original diagnosis/proposal checkpoint.

Historical status: diagnosis complete; the proposed interface/service changes below were awaiting owner approval. No application fix, production write or fresh signed-in browser acceptance was claimed by that checkpoint.

## The reported submission is saved

Read-only SQL was limited to the designated test teacher, the reported student's test identity and relevant assignment metadata. No response text, file contents, private feedback, passwords, tokens or real learner data were retrieved for this diagnosis.

The latest delivery was created on **25 November at 00:49:43 Asia/Yerevan**. Its response was submitted at **00:50:34**. It is a **teacher-created task** in **Test Physics 7A, Physics Unit 2, «Նյութի կառուցվածքը», release 2**. There is one saved submission, current state `submitted`, no published review and no cancellation. The teacher assignment, learner enrollment, class and governed release/unit are active. The latest-submission predicate used by the review query matches one row in that exact context.

The screenshots select **Unit 1**, and the review screenshot selects **course writing**. Both are different from the saved task. Their empty lists do not establish loss or failure to submit. The Home count is explicitly course-writing-only; it excludes this task even after a successful manual refresh.

Current route: Teacher → Review → Test Physics 7A → Unit 2, «Նյութի կառուցվածքը» → «Իմ կազմած աշխատանքները» → submitted. The Sent view should use that same class and unit. This is a route derived from the saved context and current code, not a freshly signed-in production browser check. There is no reason to ask the student to submit again.

## Confirmed product gaps

1. **The default teacher summary does not surface teacher-created submissions.** `web/teacher-today.mjs` presents course-writing counts, a course-only global queue and a separate uncounted link for custom tasks. Scoped Review and Sent require the class/unit choice. A real pending custom task can coexist with a zero Home count and an empty default review page.
2. **Assignment notification delivery is not implemented.** Student My work has task-state counts, and teacher Home has a scoped course-writing count. These are not new-assignment/submission/feedback alerts. The inspected work controllers do not subscribe to assignment events or implement an assignment notification inbox. This finding concerns these application paths; it does not assert that Supabase itself lacks Realtime capabilities.
3. **The displayed work lists are snapshots.** Today, combined student My work and teacher Sent load on entry and explicit refresh. Review also reloads after its own actions/context changes. They do not automatically discover a different actor's new work when the open tab receives focus/visibility events. A manual refresh preserves the selected unit and kind of work; it cannot reveal another unit's assignment.

Source references: `web/teacher-today.mjs`, `web/teacher-review.mjs`, `web/teacher-sent-work.mjs`, `web/student-work-list.mjs`, `web/multi-subject-home.js`, and the exact assignment/release/unit/creator predicates in `supabase/migrations/20261030203409_teacher_task_review.sql`. No authentication or class boundary should be relaxed to make an item visible.

## Fresh isolated browser evidence

The audit ran the existing application files from main-equivalent source `809df85d2cc58c457905d1a9ee01b2a67b18b2aa` in native Chromium, without application changes or production credentials.

- **Teacher freshness:** a real written-work handler and SQL fixture saved/submitted a synthetic response while Teacher Home was open. Dispatching native focus/visibility events caused no additional read and the displayed count remained zero. Explicit refresh showed one. Authentication was the existing fixture adapter; the database was in-memory PGlite, not hosted Supabase.
- **Student freshness:** the actual student page and combined-list controller received synthetic API replies. A newly available assignment did not appear after the same events; explicit refresh displayed it. This is a renderer/event-loop check with a synthetic API adapter, not a provider integration test.
- **Rendered pages:** Teacher Home, scoped Review and combined My work each rendered at 390, 768 and 1280 px with 100% and 200% base text: 18 cases, no document-level horizontal overflow or page script errors. This is not a full accessibility review, a browser-zoom qualification or a test of every panel.
- Browser contexts, fixture database and Chromium were closed. Screenshots and the scratch reproduction script remain outside Git; the sanitized receipt is in `docs/evidence/assignment-alerts-and-freshness-audit-20261125.json`.

These tests reproduce snapshot behaviour. They do not measure a polling interval or establish that a two-user production session succeeds. The previously owner-requested [manual live QA run](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45481024796) remains failed at CAPTCHA sign-in preflight; its account/journey checks were not reached. It was not rerun or bypassed for this investigation.

## Proposed fix for owner review

These are numbered interface proposals under AGENTS.md's instruction: “Audit the current rendered pages first … then propose numbered items to John. Build only what he approves.” The audit above is complete; the changes below are not built.

1. **Show both submission types on Teacher Home and in the default review entry.** Keep course writing and teacher-created work explicitly distinguished, but include both in the pending summary and cross-class discovery. Each item must supply its authorized class, subject, unit, release and source and open the matching current submission. Class/unit filters remain available. Sent retains its explicitly selected class/unit scope. This fixes the need to guess the right unit or queue to discover pending work.
2. **Add in-app assignment alerts for both roles.** A student sees newly assigned work and published feedback/requests for correction; a teacher sees new submissions and resubmissions. Each alert opens the exact work/context. Reuse the existing navigation and state labels where possible. Any new Armenian wording must be reviewed in the implementation slice. Do not label a pending-work count as an unread-notification count: those are different contracts. This first slice is in-app only; email, push delivery and a cross-device read/unread history are outside it.
3. **Refresh those summaries safely.** Refresh on returning to a visible tab, with a bounded lightweight check while the relevant view remains visible. Provisional target: changes appear within 30 seconds in an active visible view; measure request size/rate before setting that interval. Use one bounded summary read rather than fetching every class/analytics panel. Pause hidden/signed-out views, debounce simultaneous focus/visibility events, back off after errors/rate limits, discard old account/context responses, and dispose listeners/timers. Never replace an open response/review editor, lose unsaved text, move keyboard focus or repeat a submission/publication. Preserve freshness timestamps and visibly distinguish unavailable data from a true zero.

The scope is shared, subject-neutral work discovery for school teachers and their enrolled students, across current permitted programmes/releases. Personal-account teachers must retain their supported data contract; unsupported institutional task counts must not be invented for them. Other staff roles do not acquire learner/submission access from a shared alert component. Keep server authorization, active context gates, private drafts and latest immutable-submission semantics intact.

### Acceptance required before proposing a release

- Two isolated teacher/student browser contexts: assign → student alert/discovery → submit → teacher alert/direct review → return → student correction alert → resubmit → teacher latest-version review → published feedback.
- Include course writing and teacher-created text/document/link tasks, plus material delivery without inventing material completion. Cover two schools/programmes and non-default units; do not hard-code the reported Physics unit as a platform default.
- Prove private student/review drafts do not emit submission/publication alerts; repeated reads do not repeat an alert; a resubmission replaces the pending current version without losing history.
- Native tests for focus/visibility coalescing, listener/timer disposal, hidden-tab suspension, account/class/unit changes, out-of-order replies, failed/partial reads, rate limits, keyboard focus and open unsaved editors. Add regressions that fail on previous source.
- Check phone/tablet/desktop and doubled text, rebuild affected browser assets/bundles, run required CI and update affected production QA scripts/triggers in the same product PR.
- Qualify actual provider integration separately from adapters. Production schema/function/settings writes and release need their specific approvals. Do not claim live acceptance until the CAPTCHA-constrained QA route is resolved and a reviewed owner-requested workflow reaches the checks.

## Delivery state

This is a local diagnosis and reviewable plan, on a clean branch from main. No notification system, combined review queue, automatic refresh, schema migration, Edge Function deployment, production setting or domain changed. No new production QA workflow ran. No messages were sent to teachers or students. Nothing was published, pushed, merged or activated. Notion remains unchanged until there is merged source to synchronize.

Owner usability acceptance: not given for the proposed changes.
