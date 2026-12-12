# Sprint 18 — explicit starting-result compatibility

**Later same-day checkpoint:** [Mapped-result disclosure and prepared erasure are now qualified locally](sprint-18-baseline-display-erasure-20261207.md), including the corrected audit race. The open browser/erasure statements below describe this earlier backend-only checkpoint; its source hashes and executed coverage remain historical evidence.

Record date: 7 December 2026, Asia/Yerevan. Base source `d4052ce561c652e5eb6ad05990c78db64073aac5`; uncommitted local candidate only. John authorized implementation locally, preserving original starting results, with no GitHub Actions, production QA or human-review claims.

## Implemented contract

The new path recognizes an original completed starting assessment as an explicitly accepted prerequisite for a direct successor release. It never creates a replacement Diagnostic, relabels the original result, copies answers/mastery, grants a Mastery pass or changes school marks.

| Stage | Required evidence and authority | Effect |
| --- | --- | --- |
| Preview | Verified active content admin/admin session | Server fingerprints of the registered source/target curriculum, assessment and runtime contracts; no data migration. |
| Create a version | Exact submitted fingerprints, direct predecessor, same programme/unit, explicit outcome/skill comparisons and allowed original Diagnostic blueprints | Immutable versioned definition; draft state and audit event. |
| Technical qualification | Current fingerprints and complete structural mapping checks | Records technical qualification separately from semantic acceptance. It does not approve real curriculum compatibility. |
| Explicit acceptance | Qualified exact version, decision reference, active authorized admin and actual MFA session | Records the explicit compatibility decision. Test acceptance is fictional; real human/SME review remains deferred. |
| Grant to a learner | Accepted version, original completed governed Diagnostic, exact same learner/enrollment/school/programme/unit, active successor, no unresolved open work | Stores a reference to the original starting session and its immutable evidence fingerprint. No learning result is copied. |
| Revoke | Active authorized MFA session; serialized operation | Withdraws recognition while preserving the mapping, audit trail and learning records. Every governed operation rechecks the mapping. |

The bounded version supports the same enrollment context across a direct release successor. It does not implement class/year/school transfers, transitive mappings or equivalence inferred from matching labels. Original baseline coverage is checked against the explicitly allowed source blueprint, its pinned binding and the actual delivered session items. Target Diagnostic skill coverage and registered outcome mappings must be explicit.

Fingerprints use ordered server-side JSON, including frozen release snapshots, reconciliation records, blueprint policies, exact item-version snapshots and model/runtime contracts. Operational status, activation pointers and review timestamps do not silently rewrite a content hash. Original result/binding/item/attempt evidence gets a separate learner-specific fingerprint. This is not a hash of all teaching materials or all database data.

## Source and consumer changes

- [Local SQL schema/RPC candidate](../supabase/proposals/baseline-compatibility/schema.sql) adds three private RLS-protected tables, immutable definitions/audit state, service-only administrative and privacy-count RPCs, and a locked enrollment-aware baseline resolver. No ordinary role or service-role table access is granted.
- [Generated consumer patch](../supabase/proposals/baseline-compatibility/consumers.sql) updates nine effective SQL consumers at eleven existing sites, plus the common saved-session revalidation gate. Session insertion, attempts, session items, guides, all three writing prerequisite checks, launch/status and dashboard follow the same recognition rule. The native three-argument helper remains exact.
- [Reproducible generator](../scripts/build-baseline-compatibility-consumers.py) reads the pinned baseline and ordered four-update definitions; it does not edit those historical sources. It fails on missing/duplicate patch anchors and validates its UTF-8 statement boundaries and complete call inventory.
- [New Edge handler](../supabase/functions/manage-baseline-compatibility/index.ts) accepts only POST `{action,payload}`, bounds the body to 16 KiB, derives actor/session/AAL after real token verification, checks the server profile, applies rate admission, and returns fixed error codes. Request metadata cannot choose identity, role or assurance.
- The existing privacy endpoint adds only counts for the verified user. It exposes no private mapping rows. FK cascade definitions preserve the existing privacy authority; no compatibility operation deletes records.

Dashboard, read-only launch and completed-Diagnostic responses add `baselineRecognition`. It names the actual source session/release and exact enrollment, target release and compatibility version, with `scope: baseline_prerequisite_only` and `carriesMastery: false`. Original baseline IDs, release, result and policy binding remain original. Target session histories and teacher/school aggregates continue to count actual target-release activity; the old Diagnostic is not counted again as target evidence.

The [consumer patch](../supabase/proposals/baseline-compatibility/consumers.sql) is deliberately **not** added to `supabase/updates/plan.json` or the hosted migration ledger. The new Edge/privacy sources depend on this SQL. They must remain together locally until an exact rollout is separately authorized and qualified; deploying the privacy source alone would call a missing RPC. No deployment or merge readiness is claimed.

## Fresh local verification

```sh
node --test tests/baseline-compatibility-handler.test.mjs tests/rate-budget-endpoints.test.mjs tests/privacy-role-inventory.test.mjs
python scripts/build-baseline-compatibility-consumers.py --self-test
python scripts/build-baseline-compatibility-consumers.py --check
python tests/baseline-compatibility-integration.py --evidence-dir /tmp/haiedu-compatibility-evidence
```

The [owned integration runner](../tests/baseline-compatibility-integration.py) accepts no project, DSN, existing container, credentials or imported activation plan. It installs the unchanged baseline/four-update head and these explicit candidates atomically, retaining a precise catalogue delta. Real local GoTrue TOTP enrollment, challenge and verification produce the administrator's actual `aal2` session; no token or AAL is fabricated.

**Current verification passed: 15 real-provider/SQL check groups, 25 focused Node groups, generator self-tests/reproducibility and the browser QA trigger guard.** [Current exact-source receipt](evidence/sprint-18-baseline-compatibility-20261207.json).

- Mapped and unmapped learners in two schools behave independently. The original full baseline API JSON, original release-linked content/results and existing mastery remain unchanged by recognition. It creates no target learning/mastery. Mapped target Practice, guides and baseline-required writing work; a native successor learner still uses the ordinary starting path.
- Stale submitted fingerprints, actual reversible draft-snapshot drift, wrong source sessions and wrong learner/enrollment/school selections are refused. An identical grant after target work starts is idempotent and adds no duplicate audit event.
- Mapping revocation denies serve, resume, new answers, saved-result replay and status. Guide/writing gating follows it. Version revocation is also effective and idempotent. Records remain stored.
- Independent SQL connections observe a reader's lock delaying revocation; the successful probe revocation rolls back. A second observed advisory-lock wait outlives the real administrator session's temporary expiry; the SQL operation refuses it after the wait and rolls back. The original expiry and mapping/events are restored.
- Mapped self-privacy counts are one and unmapped counts zero; direct ordinary-role RPC/table access and user-ID spoofing are denied.
- Seven learning sessions and twelve answers remain in the final fictional fixture. All local Auth sessions close and all owned containers/network and temporary code/credentials are removed.

The rollback-only profile-deletion probe is **blocked** by the existing `public.institutional_class_enrollments_student_id_fkey` (`ON DELETE RESTRICT`, SQLSTATE23503). All public/private application rows are restored exactly. This is not a successful full deletion-cascade qualification, and no guard was bypassed or deletion persisted. The complete prepared erasure workflow needs its own evidence before release qualification.

Earlier successful receipts retain their exact hashes and coverage boundaries: the first run qualified the core mapping with 39 bundles, before privacy counts; the second extended run qualified the privacy delta and 41 bundles; the final source-matched run records the precise existing deletion blocker. These are separate executed checkpoints, not interchangeable source proofs. The initial endpoint rate regression exposed an anonymous 403/401 convention mismatch in the new handler; it now returns standard401, and all registered endpoint admission/anonymous checks pass. Earlier subject and recovery evidence is reused only within its unchanged scope.

## Remaining gates

This is a local backend/API implementation with synthetic compatibility decisions. No real curriculum packet is accepted, no human/SME review is invented, and production promotion remains false. Open work must be finished or receive a separately implemented disposition before a new mapping is granted.

Mapped-result disclosure on the existing Home/course pages remains unqualified: those pages currently describe starting results under the selected release. They need a clear original-result/recognition presentation before this candidate can be activated for real learners. No browser wording/layout was changed, and no owner usability acceptance is claimed. Retired learner-history access, class/year transfers and full migration orchestration remain separate open work.

The shared rate-budget registration affects 66 importing Edge entrypoints (45 direct, 21 transitive). Of 41 staged bundles, 39 import it; the two client-failure observer endpoints retain their separate admission mechanism. No consumers were deployed. The same shared change potentially affects the twelve browser suites listed by `scripts/check-browser-qa-triggers.mjs`; their dependency guards pass, all production execution remains paused, and no workflow file or setting was changed. Any later authorized release must retain all five required current-head CI checks and deploy/read back every affected consumer.

Production QA not run (paused by owner). Human review deferred. No source push, PR, merge, GitHub Actions, production read/write, paid service, configuration change or Notion release synchronization was performed.
