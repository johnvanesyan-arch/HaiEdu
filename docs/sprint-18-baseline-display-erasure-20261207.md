# Sprint 18 — original-result disclosure and prepared student erasure

**Later same-day checkpoint:** [Read-only learner curriculum history is now qualified locally](sprint-18-learner-history-20261207.md). Remaining history statements below describe this earlier disclosure/erasure checkpoint; its executed evidence and hashes remain historical.

Record date: 7 December 2026, Asia/Yerevan. Base source `d4052ce561c652e5eb6ad05990c78db64073aac5`; unpublished local candidate. John authorized the learner-facing disclosure and normal prepared student-deletion qualification. No push, GitHub Actions, deployment, production access or settings change is authorized by this record. Production QA stays paused and human review stays deferred.

Owner usability acceptance: not given.

## Original-result disclosure

Previously, Home described a mapped earlier Diagnostic as completed, and course/assessment/progress pages displayed its score beside the selected release's assessment rules. The new presentation explicitly identifies the original result as belonging to the earlier curriculum, says that it is recognized for this section, and explains that no new assessment was taken and mastery is recorded separately in the current curriculum. The stored score, original session and learning eligibility are unchanged.

The shared [presentation helper](../web/baseline-recognition-presentation.mjs) validates the exact selected and returned enrollment/release/unit context, source session/release, mapping/version identities, same-enrollment scope and `baseline_prerequisite_only` / `carriesMastery: false` contract. It does not authorize learning. Explicit malformed or mismatched recognition hides the attributed score and requests a refresh. Native results retain their ordinary presentation; registered legacy cross-release results get a neutral earlier-version label without an invented compatibility decision.

Both [Home](../web/multi-subject-home.js) and the [course page](../web/course-page.js) use this helper, including the assessment and progress tabs. Explicitly recognized earlier results do not inherit the current release's policy description. Current-release histories retain their original scope; registered legacy mode cards preserve their existing behavior. No CSS or navigation redesign was included.

Fresh local evidence:

[Source-matched UI receipt](evidence/sprint-18-baseline-display-20261207.json). Capture/log digests refer to retained private local evidence, not a production browser run.

- **129/129 native Chromium checks** pass on the final browser sources: 124 Home/course checks plus five client-diagnostics checks. Service replies are controlled browser fixtures, not a deployed browser/backend journey.
- The helper and existing Home model have **9 passing checks**. Two new native cases fail on the previous UI source, proving the disclosure regression.
- Before and after each cover **16 rendered captures**: Home/course/assessment/progress, 390px/1280px, 100%/200% text. They record no browser errors, horizontal overflow or learning writes. Visual inspection confirms the new recognition paragraph wraps as words. The existing skill metric cells at 390px/200% already wrap nearly one character per line before this change and remain a readability limitation; overflow checks do not establish full enlarged-text usability.
- Local immutable build `5cc42e434848c5eba8ef915aeb316df4c76ebed4466acec13b88b6a8446756c9` covers 29 pages and 139 assets. Teacher bundle parity and asset/archive validation pass; 63 retained releases / 797 immutable files are verified. The teacher dependency bundle was rebuilt after the diagnostics inventory correction below.

The first final native invocation omitted `WRITING_QA_CHROMIUM` and could not find Playwright's downloaded browser; it executed no product assertions. The corrected invocation used installed `/usr/bin/chromium` and passed all 124 checks. This setup failure is retained separately from passing evidence.

The broader local code suite then found two integration omissions: the new compatibility endpoint lacked a fixed client-diagnostics category, and the endpoint inventory still expected 67 entrypoints. The catalog now maps it to existing `admin_action` without reading the compatibility request body, and the exact inventory requires 68 entrypoints (66 budgeted / two independently admitted). All 25 focused diagnostics/rate-budget checks pass. No telemetry contract, server admission or reporting activation was changed. The first full run's 1,987 passes / two failures remain recorded. The corrected final `npm test` passes **1,990/1,990**, including 15 gateway tests and the QA-trigger regressions, with zero failures/skips/cancellations. TypeScript compilation is part of that command.

## Prepared student erasure

The existing prepared executor eventually called a legacy routine that deleted only the profile. Modern enrollment restrictions and immutable learning history made that insufficient. The new [local erasure candidate](../supabase/proposals/baseline-compatibility/erasure.sql) replaces only that effective routine and narrowly extends three immutable-history guards for its prepared transaction. Historical SQL, foreign keys and ordinary mutation prohibitions remain intact.

The candidate requires the existing approved, processing request and prepared job, an actually banned Auth identity, revoked sessions, completed task-data purge and cleared file queue. It takes the established request/job/learner locks and fences live academic rows before collecting audit identities: sorted membership advisory/row locks, then enrollment, invitation and consumed-code locks. This follows normal membership offboarding's parent/child order. It removes only the learner's records in dependency order, then permits the unchanged Auth delete and sanitized completion receipt. Mastery/Review dependencies are traversed with a bound derived from the learner's locked actual history, without a curriculum or attempt-count assumption.

The temporary private erasure scope binds transaction, backend, learner and request. No ordinary or service role can create it. Its exceptions authorize only target-row DELETE, and it is removed before return or rolled back with the operation. Direct erase calls, normal edits/deletes and unrelated immutable histories remain denied. Staff authorship or unknown profile references fail closed rather than deleting shared governance. Exact historical academic identities are handled by table-specific keys and locked event IDs; mixed learner history and historical staff roles fail closed. Consumed single-use join codes are deleted only for their actual former learner, preserving pending codes and other consumers rather than reviving a used code.

The local fixture now exposes 43 fixed Edge bundles; its actual manifest has 41 rate-budget importers and the two independently admitted client-failure endpoints. Only service-identity requests gain the exact Auth ban/delete, privacy REST patch and teacher-task Storage remove/list paths needed by the unchanged executor. All 15 gateway regressions pass, including browser-identity and broader-path rejection. These are disposable fixture routes, not production route changes. The earlier inventory of all 66 importing production entrypoints remains a future deployment/readback obligation; the local manifest is not a claim that all were deployed or exercised end to end.

The [frozen file-path checkpoint](evidence/sprint-18-erasure-file-checkpoint-20261207.json) passes nine groups with real local GoTrue/REST/Edge/Storage. An actual teacher-created document task receives the fictional learner's 329-byte PDF through the student upload/save/submit APIs. Execution returns HTTP202 with one pending file and retains Auth/profile during the unchanged 15-minute lease. Natural expiry permits actual Storage remove, independent list/ack and confirmation that the bytes are inaccessible; queue identifiers are cleared. These file steps execute **before** installing the erasure candidate. Other-school private bytes remain exact and all owned resources are removed.

That checkpoint's subsequent ordinary erasure also passes, but its SQL is the historical unfenced candidate. Final review found a real race: normal staff enrollment/membership/invitation updates can emit a raw historical snapshot after the eraser captures audit IDs. The live-row locks above correct that race.

The [final exact-source erasure receipt](evidence/sprint-18-prepared-erasure-20261207.json) passes **10/10 groups**. Final SQL SHA256 is `c398534a1ed150ae8ef68dd8aa9b90f30dd3f85844f4e1a419c53d19cf121f1b`; the executed runner and all recorded sources match disk. Independent source/receipt review finds no remaining blocker within this local scope.

- The receipt-pinned [historical unfenced control](evidence/sprint-18-erasure-unfenced-control-20261207.sql.txt) reproduces the defect on a separate normally prepared fictional Auth learner: the actual staff enrollment RPC holds a transaction, an independent eraser visibly waits, and the committed late audit survives inside successful erasure. The eraser probe rolls back; the corrected API subsequently removes this control account.
- With final SQL, both actual staff enrollment and membership RPCs visibly block the independent eraser, observed through `pg_blocking_pids`. After the staff commit, the eraser removes the late audit before success. Each probe rolls back and verifies restoration and an empty private capability table.
- Normal self-request, actual MFA-admin approval, cancellability before execution, cached-client protocol refusal, ban/session revocation, same-request retry and idempotent completion pass. Raw erasure and ordinary immutable-row deletes remain denied. Exact mixed/reassigned/historical-staff probes fail closed and roll back.
- The final normal API deletes the mapped fictional learner's six sessions / eleven answers, Mastery/Review dependency cycle, writing, private child receipts/options, compatibility mapping/linked events, acceptance, pilot/recommendation history, consumed code, institutional records, profile and actual Auth identity. No target UUID remains in application-table JSON. Shared compatibility definitions, curriculum snapshots, 617 unrelated application rows and the other school's actual private PDF remain intact. Retained completion receipts contain sanitized identities and counts.
- All actual Auth sessions close, private scopes are empty, and only owned containers/network/bundles are removed. Historical migrations, foreign keys, unrelated content and teacher resources are preserved.

The final SQL run deliberately has **zero target uploads**. It verifies exact equivalence of 91 Edge inputs, providers, gateway/registry, fixture and compatibility schema/consumers to the earlier actual file phase. Only that pre-candidate upload/lease/Storage phase is reused; the final SQL and races are freshly executed. This is bounded composite evidence, not a single-run proof of the later whole source tree, hosted acceptance or forensic storage wiping.

Earlier failures remain recorded: the initial provider run stopped at missing private-server PATCH fixture routes; the next completed erasure but exposed a test ownership-classification omission for Mastery state IDs. Both fixture issues were corrected. The real legacy enrollment restriction and the later audit race were separately reproduced and corrected; failed receipts are not passing evidence.

To reproduce the current SQL/race slice locally without repeating the already qualified upload lease:

```sh
python tests/baseline-compatibility-erasure.py \
  --without-target-upload \
  --reuse-file-phase-evidence docs/evidence/sprint-18-erasure-file-checkpoint-20261207.json \
  --unfenced-control-sql docs/evidence/sprint-18-erasure-unfenced-control-20261207.sql.txt \
  --evidence-dir /tmp/haiedu-prepared-erasure
```

## QA currency and release boundaries

The new helper is a shared browser dependency. Five paused acceptance workflow path lists now include it: teacher feedback and Chapter III/IV/V/VI pilot reads. These are local dependency-path additions only. Required CI jobs, credential/main/fixture guards, manual dispatch behavior and `PRODUCTION_QA_AUTORUN` gates are unchanged. Nothing was pushed or dispatched.

`node scripts/check-browser-qa-triggers.mjs` passes all 20 workflow guards and computes twelve affected suite graphs; its 13 regression checks pass. Affected production QA: mobile browser acceptance, teacher feedback, supplementary resources, English Units 1/2/3, Chapter III/IV/V/VI pilot reads, Sprint 14 authenticated actions and release-aware analytics. These suites were not run against production. Any later approved release must retain all required exact-source CI checks and the owner pause.

The schema, consumer and erasure candidates remain outside `supabase/updates/plan.json` and the hosted migration ledger. Their dependent Edge sources must not be deployed independently. The earlier [compatibility backend receipt](sprint-18-baseline-compatibility-20261207.md) remains evidence for its unchanged schema/consumer scope; later fixture or erasure hashes must not be substituted into that historical receipt.

Real-content compatibility acceptance, open-work disposition, retired learner-history access, transfers, hosted recovery, full release CI and an authorized rollout remain separate work. Synthetic technical decisions are not human/SME approval or Sprint 18 closure. No Notion release synchronization was performed for an unpublished local tree.

Production QA not run (paused by owner). Human review deferred. GitHub Actions not triggered.
