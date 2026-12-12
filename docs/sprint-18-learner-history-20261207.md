# Sprint 18 — read-only curriculum history for learners

Record date: 7 December 2026, Asia/Yerevan. Base source `d4052ce561c652e5eb6ad05990c78db64073aac5`; unpublished local candidate on the existing Sprint 18 branch. John authorized read-only previous-curriculum history, reuse of existing evidence and local qualification. GitHub Actions, source push, publication and production access remain outside this work. Production QA is paused and human review is deferred.

Owner usability acceptance: not given.

## Delivered behavior

The existing course history shows completed records for the selected release. Existing “My work” history concerns assignments and does not provide a curriculum archive. The new shared archive is available from “My work,” including when no active course is available, and from the completed-work section of course/assessment/progress pages. Opening it reads saved history lazily; opening a record reads its detail. Course selection and current learning progress stay separate.

The archive shows completed learning sessions and immutable submitted curriculum-writing revisions across releases. Original saved scores, reporting groups, decisions, task/submission versions and published feedback retain their original meaning. It does not regrade, copy mastery, start/resume work or make retired learning delivery available. Unfinished sessions, writing drafts, private feedback and file operations are outside this slice.

Historical authorization starts with the verified current actor and actual live active student session. It then checks the saved record's ownership and original relational scope. Ended, archived or revoked old enrollments/memberships and retired curriculum do not remove access to the learner's completed history. The archive does not require a current compatibility grant or current teacher authority. Current delivery/write authorization is unchanged.

## Source and API contract

- [Local SQL proposal](../supabase/proposals/student-history/history.sql) adds a service-role-only `service_student_history` RPC and private projection helpers. It adds no persistent history tables, backfill, update-plan entry or learner-data writes. Historical migrations are preserved.
- [Authenticated Edge route](../supabase/functions/get-student-history/index.ts) and [bounded handler](../supabase/functions/_shared/student-history-handler.mjs) accept only POST list/detail requests, derive student/session from the provider-verified credential, use normal rate admission, recheck live access before returning and expose fixed error codes without SQL diagnostics.
- [Shared archive module](../web/student-history.mjs) is mounted on Home “My work” and course pages. It escapes saved text, validates reply/context/version boundaries, handles empty/error/paged reads, and discards replies after account changes or disposal.

The response version is `student-curriculum-history-v1` with `readOnly: true`. `list` accepts a bounded offset and optional enrollment/unit intersection; pages contain at most 25 items. Foreign and nonexistent filters both return an empty self-owned intersection. `detail` accepts an item kind and ID; foreign/missing items share the same not-found result. No request field chooses the actor or Auth session.

Only explicit public result/policy fields, original version identifiers and own submitted text/published review projections are returned. The route does not return question banks, protected keys, item/stimulus snapshots, arbitrary metadata, drafts, private reviews or file access. Existing direct-own-row RLS contracts are outside this added read route; this is not a platform-wide removal of those earlier grants.

## Provenance limits

Learning history binds original session, enrollment, school/year/class, programme, release/unit, blueprint, model/runtime and policy data. A genuine unbound legacy record is clearly marked as lacking original context; no current enrollment or policy is substituted. An inconsistent governed binding is refused rather than relabelled as legacy. Known saved result formats are projected without recomputing values; unreadable formats remain unavailable.

Immutable writing submissions preserve text and version, but their older schema has no enrollment snapshot per submission. A later save can change `written_work.enrollment_id` within the same stored school/year/class. The archive therefore labels writing as `bindingBasis: saved_work_context` with `originalSubmissionEnrollmentUnavailable: true`; it preserves the frozen task/submission version and published review, and makes no claim to recover an unstored original enrollment. No historical row is rewritten.

## Verification and reused evidence

The [actual-provider receipt](evidence/sprint-18-learner-history-provider-20261207.json) passes **10/10 groups** on frozen SQL SHA256 `3c5a9fbf29df17d42865749750d72e18f716d42c073fe90214275e18d64f9a6f`. Its 44 staged bundles and 193 Edge input hashes, runner and candidate match the executed source. Independent source/receipt review passed. This is an owned disposable local Auth/REST/Edge/database qualification, not a deployed browser journey or production acceptance.

- Ten actual completed v1 sessions cover Diagnostic, Practice, failed Mastery, required Review/retest and a separate successor learner across two schools/two programmes. Their 21 answers, original saved summaries, outcomes, policies/fingerprints and complete learning-row hashes are preserved. One actual unfinished Practice remains stored and outside the archive; no resume permission is added.
- The actual v1 fixtures have no structured `assessmentResultReporting`: the receipt's `originalResultJsonSha256` is the digest of JSON `null`. Richer saved v2 selected-response and v3 points/pass/group projection is tested with **26 explicitly synthetic, constraint-valid legacy import headers**, including recognized and malformed/unknown reports. Those headers are not represented as delivered assessments. Unknown context is not attached to a current course, and unreadable explicit reporting does not fall back to a different raw grade.
- An actual submitted writing revision and published return feedback remain readable, with identical submitted text. A later private draft and a separate unsubmitted work are excluded. Frozen task/rubric/submission versions and the saved-work-context limitation are retained.
- Retirement and rollback keep both release identities readable. Original learning evidence before retirement equals the post-rollback digest `21c90c7476c0e547666ba1d82384aaa8798798bad3fe2df3f1a10cae6e5c7b00`. Ended enrollment/membership/teacher assignment, archived class and closed year leave no active course or old launch/serve/dashboard permission, while self-history remains readable.
- Paging is deterministic and duplicate-free across the 25-row boundary. Foreign/missing item details share 404; foreign/nonexistent course filters yield an empty self-owned page. Anonymous/nonstudent, actor-field substitution, malformed requests and ordinary-role RPC execution are refused. An actual Auth session expires after an independently observed lock wait and is refused; its original expiry is restored. Revocation also removes access.
- Every history-read batch preserves all public/private application-table hashes. The final canonical catalogue and source hashes stay stable. Actual Auth sessions close and all owned containers/network/bundles are removed.

The [browser/build receipt](evidence/sprint-18-learner-history-ui-20261207.json) records **2,008 passing code checks**, **129 existing Home/course/client-diagnostics browser checks** and **11 new archive browser cases**. A final display-copy clarification was rechecked with 18 focused handler/presentation checks and the writing browser case; the other unchanged cases were reused. The full code suite was not repeated for that copy-only delta. Browser Auth/read services are controlled fixtures; they are distinct from the actual provider qualification above.

New native cases cover all three course tabs, global access with zero active courses, lazy reads without learning writes, original scores/groups/pass decisions and points, legacy null dates, submitted text/published feedback escaping, strict paging, overlapping detail/page loads, account changes and page disposal. The previous UI has no archive entry. Render auditing includes 24 before captures and 12 after captures at 390px/1280px and 100%/200% text. The after matrix covers My work with a saved result, My work without active courses, and filtered course Progress; course/assessment tabs are also exercised functionally. These are not 24 mirrored after captures. The existing 390px/200% skill-metric readability limitation remains separate; owner usability acceptance is not supplied by overflow checks.

Final immutable build `ab31f375ac9035c819a8e74b012457a393316b4b5d88df2d998602363443dbd9` covers 29 pages/139 assets. Teacher bundle parity and asset/archive checks pass. The 20 workflow serialization/main/fixture guards and twelve computed QA dependency graphs pass. Five paused workflow path lists now include `web/student-history.mjs`; no job, autorun gate, required CI job or credential guard changed. Affected production QA: mobile, teacher feedback, supplementary resources, English Units 1/2/3, Chapters III/IV/V/VI, Sprint 14 actions and release-aware analytics. None ran against production.

The shared rate-registration import inventory is 67 Edge consumers (45 direct/22 transitive), plus the two independently admitted client-failure endpoints. Actual all-route admission/anonymous checks pass, and the new read route has 11 focused boundary checks. The 44 staged bundles are a bounded local fixture, not a deployment of every consumer.

Earlier failed receipts are retained: an incorrect catalogue-key helper, an invalid extra-Practice fixture after final Mastery, an assumption that v1 fixtures had structured reporting, and a final catalogue capture outside its required transaction. These were driver/setup corrections; the frozen history SQL/Edge needed no correction during the provider attempts. The final receipt includes the corrected catalogue transaction and verified cleanup. No failed attempt is counted as passing qualification.

Earlier [recovery](sprint-18-start-20261207.md), [curriculum reversal](sprint-18-curriculum-reversal-20261207.md), [compatibility](sprint-18-baseline-compatibility-20261207.md) and [disclosure/erasure](sprint-18-baseline-display-erasure-20261207.md) records remain evidence for their executed source scopes. Their unchanged SQL/data-preservation contracts are reused; no backup-destroy/restore, compatibility acceptance or 15-minute upload lease is replayed for this read-only feature. The new rate-route registration changes the shared Edge source hash, so earlier whole-bundle hashes are not claimed as current-source proofs.

## Release boundaries

The new SQL remains outside `supabase/updates/plan.json` and the hosted migration ledger. The new Edge source depends on that RPC. Any future rollout requires its own exact-source qualification/authorization, required CI and deployment/readback of affected shared consumers. No deploy, Notion release synchronization or public-domain check was performed for an unpublished local tree.

At this checkpoint, open-work disposition during a curriculum switch remained separate. The later [unfinished-work safeguards record](sprint-18-unfinished-work-20261207.md) qualifies exact original continuation and observational holds; global cutover and exceptional blocker clearance remain open. Real-content compatibility decisions, owner usability, academic-year transfers, hosted recovery and the rest of Sprint 18 remain separate. Human review is deferred; technical local qualification does not supply human/SME approval.

Production QA not run (paused by owner). GitHub Actions not triggered.
