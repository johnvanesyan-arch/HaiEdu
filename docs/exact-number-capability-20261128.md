# Exact number and fraction responses

28 November 2026. **Implemented locally; not deployed or activated.** This is a subject-neutral, opt-in response capability. Chapter 1 content preparation does not activate a curriculum, select a learning model or change any existing assessment rule.

## Contract

The registered item type is `exact_number`; the closed contract is `haiedu-exact-number-v1`.

Public response definition:

```json
{"schemaVersion":"haiedu-exact-number-v1","locale":"hy","label":"Պատասխան","maxLength":160}
```

Private answer key and learner response use the same shape, in separate trust boundaries:

```json
{"schemaVersion":"haiedu-exact-number-v1","value":"2/5"}
```

The learner projection supplies only the definition and that learner's draft. It never supplies the accepted value. Authoring has a private answer field and an empty learner preview. Unknown versions, extra fields, choice options and malformed keys are rejected by authoring QA and the revision service.

The parser accepts signed integers, finite decimal fractions with a dot or comma, Unicode minus, unambiguous three-digit grouping with ordinary/nonbreaking/narrow nonbreaking spaces, and simple integer/integer fractions, including a signed denominator. It accepts `1/2`, `2/4`, `0.5` and `0,5` as the same value. It preserves the entered text and separately stores reduced numerator/positive denominator strings. No floating-point conversion is used: `9007199254740992` and `9007199254740993` remain distinct.

Input is bounded to 160 Unicode code points and 128 digits in total; authored `maxLength` may be smaller. A denominator cannot be zero. Empty, malformed, overlong or overly large input produces a bounded actionable validation error before an attempt is recorded. Exponent notation, mixed numbers, mathematical expressions, units, arbitrary symbolic equivalence and tolerances are outside v1. Use `0.5`, rather than an omitted leading zero, and `a/b` with integer numerator/denominator. This capability compares **values**, not required factorization or algebraic form. Neither JavaScript `eval` nor a computer algebra service is used.

## Requests, drafts and scoring

Existing governed `get-session-item`, `submit-answer` and `submit-mastery-answer` routes are reused. Send the closed response above with the bound session/session-item/item identifiers and `draftRevision`. `saveDraft: true` retains shape-valid incomplete text up to the authored limit, with no score or attempt. Stale draft revisions, changed contexts and uncertain submission retries retain the existing safeguards. A known format rejection keeps the input editable and does not consume an attempt; an uncertain response retries the same immutable body rather than a newly edited answer.

Valid responses score exactly 0 or 1 and contribute at most one point per item. Original text, canonical response, result and exact item-version evidence remain distinct. Active assessment keys/components remain hidden until the declared completion boundary. Existing normalized-point result v3 is reused; there is no new Algebra threshold or learning-model default.

Admission requires an immutable **assessment policy v5** binding with `scoringStrategy: normalized-item-score-v1`, `itemWeight: 1`, `responseTypes` explicitly including `exact_number`, and:

```json
{"responseCapabilities":{"exact_number":"haiedu-exact-number-v1"}}
```

Other declared response capabilities must also match their exact versions. V5 retains the normalized scoring/scopes of v3 and permits assessed audio only when explicitly configured. Policies v1–v4 cannot admit this type; their branches and historical bindings remain unchanged. No active policy/model is upgraded in place.

Older standalone lesson players do not render this capability. Database assignment/attempt guards, adaptive exclusion and explicit legacy Edge refusals prevent accidental legacy serving/scoring; an unsupported page is not allowed to silently treat a number as a choice answer. Governed rendering follows the existing text-field layout with a text keyboard so minus and slash remain available. School/personal-account entitlement boundaries are unchanged.

## Implementation and installation boundary

- Server: `_shared/exact-number.mjs`, explicit v5 policy/runtime dispatch, content QA, authoring revision and snapshot guards.
- Browser: `exact-number-contract.mjs` mirrors the closed contract; `exact-number-ui.mjs` and `exact-number-editor.mjs` provide input, instructions, validation, authoring and a key-free preview. Shared result/audio readers recognize the explicit capability.
- SQL: the CLI-created update is [20261128130813_exact_number.sql](../supabase/updates/sql/20261128130813_exact_number.sql), placed in the repository's forward-update directory. The frozen historical migration inventory is unchanged. The update adds the enum value, private validators/grader and exact-only admission/history guards, and replaces the relevant policy/runtime/authoring definitions. It creates no course, content row, active policy, learner record or new public API permission.
- Exact item snapshots include `responseDefinition`; same-version published key/definition edits and recorded exact-attempt changes are refused. The private grader recomputes canonical grade before accepting an exact attempt. Existing recovery/hint public wrappers remain in place.

Shared Edge dependency closure for a future approved release: `start-learning-session`, `get-session-item`, `submit-answer`, `submit-mastery-answer`, `get-remediation-help`, `get-mastery-check-status`, `get-chapter-mastery-lifecycle`, `get-student-classes`, `record-recommendation-event`, `get-student-dashboard`, `get-learning-context`, and `manage-content-quality`. Before production changes, compare and deploy all affected stale bundles and read them back. Local tests do not establish deployed source equivalence.

Installation order matters: install and verify the approved SQL first, then the affected Edge consumers, then the registered/reviewed browser build. In particular, the new legacy adaptive exclusion names the new enum value, so deploying that reader against the old enum would fail. Keep Algebra content inactive throughout capability installation; curriculum/material publication is a separate bounded action.

## Verification and remaining gates

Focused tests exercise JS/SQL parity, precision and grammar bounds, drafts, invalid input without attempts, immutable retry/reporting, forged scoring rejection, key privacy, authoring revisions, old-policy/frozen-binding refusal, legacy admission and class/release/session isolation. Native tests use compiled Edge handlers and isolated SQL, with phone/tablet/desktop, normal/200% text and the signed-in shell. They cover keyboard fraction entry, incomplete draft/reload, known rejection and uncertain retry. Existing typed/matching/ordering and shared result-reader checks remain relevant.

[Chapter 1 delivery](algebra-7-chapter-01-delivery-20261128.md) records exact local results and limits. Hosted exact-head CI, specifically approved production installation/dependency deployment, reviewed browser-build registration, merge and live source verification remain future release gates. Production QA not run (paused by owner). The browser dependency graph affects the existing 12 configured production QA suites; none is dispatched by this implementation.

Owner usability acceptance: not given. Owner authorization to implement the capability is recorded; it is separate from acceptance of the rendered input or of the authored Algebra bank.
