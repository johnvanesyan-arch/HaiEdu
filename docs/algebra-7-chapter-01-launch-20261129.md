# Algebra 7 Chapter 1: first learning-pilot launch package

29 November 2026. **Prepared locally; live registration and publication are not approved or performed.** John's “Okay, proceed” authorizes the concrete preparation and focused local rehearsal following the [source-reference recheck](algebra-7-standards-reference-recheck-20261129.md). The earlier [capability/content delivery](algebra-7-chapter-01-delivery-20261128.md) remains the evidence for unchanged code and the 52 Practice questions.

This slice connects learning to educational management: a student finds the governed Algebra course, completes its starting check, uses guides and Practice, and the authorized teacher sees that class's evidence. It does not require another unchanged assignment → submission → revision journey.

## Proposed learner and teacher behavior

| Element | Bounded first release |
| --- | --- |
| Course | A new formal `algebra` subject, «Հանրահաշիվ», Grade 7, with its own programme, release and Chapter 1. The old Mathematics architecture fixture is untouched. Algebra is part of the Mathematics domain; Geometry is separate. |
| Starting check | One completed **14-question** baseline: two questions for each of seven core lesson skills. Two disjoint candidate forms contain 28 questions altogether, 14 exact-number and 14 choice. There is **no pass mark** or chapter-mastery award. |
| Guides and Practice | Baseline completion opens eight guides and 52 Practice questions. Sessions contain at most eight questions. Identity transformations (S06, lesson 1.6) remain available as additional learning and do not block the starting check. |
| Worked reasoning | Eight optional, import-ready `teacher-task-v1` definitions. Teachers create their own authorized class tasks using the existing route. No real teacher drafts/assignments are precreated; these activities are not imported as essay-style course writing. |
| Evidence model | Explicit new model/policy-v5 configuration adopts the pinned neutral technical evidence settings. It does not claim Algebra calibration or copy a Physics pass threshold or attempt budget. |
| Mastery and Chapter Review | Not configured in this first learning slice. There are no new pass, retry or required-review rules. |

The runtime schema requires a reference to an active academic-lifecycle policy even for Diagnostic/Practice. That foreign key does not configure playable Mastery/Review or adopt its three-attempt/twelve-review-question settings for Algebra. The new configuration copies only the neutral hint, evidence, practice, recovery and core recommendation fields; legacy fixed Diagnostic/Mastery settings are omitted.

The existing curriculum-activation gate also requires catalogue rows for all three modes. An explicit **empty, unavailable Mastery placeholder** supplies that structural row, as in the existing English learning-only release. Its blueprint reaches pilot catalogue status but has no assessment policy, items, forms or policy binding; a Mastery start must remain refused. Only Diagnostic and Practice are configured. No shared gate is weakened or new Mastery criteria adopted.

The current programme and subject standard are mapped with exact editions, source coordinates and appendix hashes. Printed national references remain intact; the checked current semantic links are explicitly editorial. This discrepancy creates no additional registration gate. The eight outcomes and skill mappings represent partial official Themes 1 and 3, not complete theme attainment or a completed Mathematics course.

## Exact review boundary

The [redacted launch manifest](content/algebra-7-chapter-01-launch-manifest-20261129.json) pins all 80 item IDs/current versions, eight material versions, two policies, eleven inactive-import transactions and the runtime/browser installation order. Prompts, options, keys, complete comparison corpus and original textbook remain restricted outside Git. Editing any candidate or source invalidates the affected receipt and requires fresh review of that version.

| Frozen input | SHA-256 |
| --- | --- |
| 52 Practice questions | `6d6384938e2ff3e914c1e041ffcb53e80c3c1819a2d584d5e14a0be88d51617e` |
| Eight guides and eight optional activities | `9ffdcd601f977daf17368e331360b3bdacbc75bda4146de4bb97b12f7e154989` |
| 28 starting-check candidates | `ec8591ae6088e6ae952be94ab05efe4d73cbb6ff0f30823d09d27eaa98943e7e` |

The starting-check author compared every candidate with the complete 52-question Practice bank, guides/hints/worked examples and eight teacher activities, plus all within-batch pairs: 1,904 candidate-to-existing and 378 within-starting-check comparisons. The previous Practice comparison covers all 1,326 Practice pairs. Original PDF layouts were checked for the relevant concepts. Root separately derived all 28 starting-check answers before reading the author's keys; all agree. These are automated source/math/wording reviews, not independent human SME validation or empirical parallel-form equivalence.

The 28 starting questions are **proposed protected parallels** of taught procedures. They add no independent outcome or reasoning-path claim. Their protection, difficulty and reliability remain provisional, and qualified live-allocation capacity remains zero pending the exact owner decision and remaining qualification/release steps. Neither an English/Physics exposure exception nor a specialist-review deferral is inherited. The final decision must expressly accept this bounded low-stakes pilot, waive individual manual content review through the existing MVP workflow, and defer specialist/exposure validation for this scope if John chooses that route. Do not record those reviews as passed.

## Local verification

The complete current package passed its focused rehearsal on an owned, loopback-only disposable database/Auth/API/Edge stack with fictional accounts and explicit **synthetic** content approval. Synthetic approval tests the existing approval/runtime contracts; it is not an owner acceptance, real reviewer sign-in, or production approval.

Two import defects were found and corrected before any production use:

1. Pool reconciliation rows now supply their required item, skill, family and primary-outcome counts from the exact members.
2. Standalone question bibliography is saved as `textbookSource` in the immutable review attachment. The existing `source` field is reserved for registered shared task-set/audio stimuli. Full citations remain in the item provenance and reviewer snapshot; no fake stimulus family or QA bypass is introduced.

The first activation attempt also identified the existing three-mode catalogue requirement; the empty Mastery placeholder above addresses it without introducing a playable check or changing the application.

The corrected immutable version-1 package is imported into a clean owned fixture. Failed setup receipts are retained separately; immutable snapshots are never edited to force QA to pass. The final scoped result is recorded in [sanitized launch evidence](evidence/algebra-7-chapter-01-launch-local-20261129.json).

| Final connected check | Result |
| --- | --- |
| Actual imported content | All 80 questions pass the compiled current QA evaluator; 48 exact-number keys validate, 104 choice-option grading cases pass, and eight guides pass actual SQL QA. Normal service-only approval succeeds for the synthetic fixture. |
| Student course and baseline | Native student pages show Algebra with guides/Practice locked. Fourteen answers complete the starting check with no pass/fail rule; all eight guides then open, including additional S06. |
| Practice and teacher progress | One native S06 Practice answer is saved. The learner progress page and authorized class teacher show the new evidence; the teacher sees 15 total answers in the exact Algebra class. Foreign learner/school requests are denied. |
| Reserve and unavailable modes | The second disjoint 14-question form is admitted by the normal atomic service and projected through Auth/Edge. It is not another fully answered exam. An idle student gets `409 assessment_policy_unconfigured` for Mastery and `403 learning_context_unavailable` for Review. While Practice is open, those requests correctly resume that existing Practice instead of admitting a new mode. |
| Historical isolation | Final immutable v1 attachments match the exact registration; the model body matches the final proposal. There are two policy bindings, zero Mastery/Review bindings and zero teacher tasks. Existing rows across 152 application tables, the Mathematics subject and architecture fixture remain unchanged. |
| Native layout | Student and teacher pages at 390 px/200% and desktop have no horizontal overflow. Root inspected the enlarged-phone guide and class screenshots. Unchanged full guide-content layout evidence is reused. |
| Cleanup | Both the initial failed-import stack and final stack were removed; all owned containers/networks are gone. |

The actual native **staging** browser build is `85746212efae607554449da43b58a318e80c914a764ef599403dd58db1762eb1`. A byte-comparison and identical rebuild confirm that only `web/config.js` (owned loopback backend/fictional public key) and `web/auth-challenge-config.mjs` (local CAPTCHA disabled) differ from repository inputs. All other frontend input bytes match. This does not substitute that staging build for the reviewed production-configured `4996a89f…` build or claim production sign-in acceptance.

Unchanged exact-number grading/player/authoring/persistence, guide rendering, phone gutter and unrelated teacher-writing journeys reuse the earlier delivery's evidence. No full code/browser suite or hosted Actions run is repeated solely for this content/configuration preparation. New or repaired contracts receive focused checks.

The three preparers under `scripts/content/prepare-algebra-7-chapter-01-*.py` read the restricted packets and generate review files only; none connects to a database or records an approval. Reproduction uses the preserved restricted inputs/metadata: compile curriculum with the frozen Diagnostic packet, then configuration with explicit `--source-commit a9b9c0a1acefaa87fb4cc7e0ec80708903671a12`, then the launch-review manifest. The configuration builder verifies every runtime source hash against that commit, so a later documentation commit does not silently change the reviewed runtime provenance. Regenerating the final configuration and review manifest is byte-identical to the rehearsed proposal.

## Release order and specific approval

The concrete approval request concerns this exact bank/material/model contract and the following production changes:

1. Install and verify [the reviewed exact-number forward SQL](../supabase/updates/sql/20261128130813_exact_number.sql), SHA-256 `014bfd009ba75b68500ffa999e587f384f62710b1b2260005096eca401b5305b`. It appends one enum value, replaces twelve functions and adds eight private helpers/three triggers. Historical migrations remain unchanged.
2. Compare live bundles, deploy every stale affected Edge consumer and read back the intended source: `start-learning-session`, `get-session-item`, `submit-answer`, `submit-mastery-answer`, `get-remediation-help`, `get-mastery-check-status`, `get-chapter-mastery-lifecycle`, `get-student-classes`, `record-recommendation-event`, `get-student-dashboard`, `get-learning-context`, `manage-content-quality`. SQL must precede consumers that query the new enum value.
3. Complete required exact-head CI, specifically approved PR merge/coordination, and reviewed browser-build registration/release. Candidate build: `4996a89fa91d719dcd66719da30f4933de7332bad0e9bb43abc9936cbef03d15`. It is not registered or deployed.
4. Import the exact new curriculum/content, run fresh actual-row QA, record the authorized exact-version approvals via `approve_item_if_family_qa_current`, approve the eight guides through their normal guarded material path, and activate only the accepted Diagnostic/Practice pilot. Insert the accepted immutable model as approved on its **first** insertion; do not insert a candidate now and mutate it later. Preserve existing courses, question versions, policies and learning history.

The repository's [production rule](../AGENTS.md#owner-rules-for-agent-sessions--2026-11-10) explicitly requires John's approval for the particular SQL/Edge/settings changes; its [MVP bank rule](mvp-bank-approval-policy.md) requires exact bounded-bank acceptance. This preparation records neither. A fresh bank/source inventory and exact draft fingerprints must still match immediately before eventual publication. The guarded import transactions preserve complete pre-existing application-row digests; any identity collision stops the import.

No production write, real-account sign-in, push, PR, merge, deployment or reporting-reminder change is performed by this local package. The pending Unit 6 frontend record remains separate. Notion synchronization follows an approved merged source, not this local candidate.

A fresh [read-only comparison of all twelve deployed Edge bundles](evidence/algebra-7-chapter-01-edge-before-20261129.json) confirms that each still differs from the intended exact-number implementation. Every retrieved source file maps to repository source, and all twelve retain `verify_jwt: true`. These are expected unreleased changes, not twelve current course failures. No deployment occurred; later source readback must verify all twelve complete intended bundles, including newly imported dependencies.

Affected production QA: the existing twelve suites listed in the exact-number delivery. **Production QA not run (paused by owner).** Owner usability acceptance: not given. Bank/material acceptance and independent specialist acceptance: not given.
