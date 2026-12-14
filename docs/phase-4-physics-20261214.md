# Phase 4 · Physics 7, Chapter III

14 December 2026 UTC · [Four-subject requirements](sprint-roadmap.md#grade-7-four-subject-mvp-gate) · [Prior exercise](phase-3-grade-7-20261214.md)

**Local decision.** The archived practice bank supports a complete learning and retry exercise. Keep the school pilot on hold. The [provisional activation](chapter-iii-pilot-release.md) records zero independently qualified forms, an open external specialist review and pending exposure decisions.

## Content and policy

- The [source record](evidence/chapter-iii-preparation-20261013.json) identifies Mechanical Motion, Physics 7 (2023), §§14–18, pp. 42–59 and the 2026 programme amendment. Eight proposed skills cover five mandatory outcomes and one additional outcome. Local checks compared the textbook digest across receipts and the programme attachment reference. Fresh verification against the current official text remains open.
- [Practice specifications](evidence/chapter-iii-batch-01-staging-specs-20261013.json) from batches 1–10 supply 80 distinct Armenian prompts, their options, difficulty, keys and four locally available illustrations. All 80 specification hashes matched. Each question code had a passing QA and approval record with unchanged learner content in the [review checkpoint](evidence/chapter-iii-batches-06-12-review-20261015.json). This relies on historical review continuity, with no fresh hosted comparison.
- **62 of 80** archived guide texts matched their published digests. We excluded the 18 earlier texts that differed. Before checking the remaining hints, use the exact published versions and compare their hashes. All 80 guides had publication records. The discrepancy concerns local versions.
- The [fixture](../tests/fixtures/phase4-physics.mjs) translates the [approved policy](evidence/chapter-iii-assessment-v2-configuration-20261015.json) into disposable IDs. Diagnostic and Mastery use fictional selected-response items on two and three forms respectively. Eight synthetic reserves stay out of these forms. No protected questions or answers were reconstructed. All four mode policies and the published 10/2/4 skill grouping remain intact.

## Local observations

1. The [connected test](../tests/phase4-physics.test.mjs) starts with zero evidence. A 16-item diagnostic unlocks practice. Deliberate mistakes exercise all 80 distinct archived items, the first hint from each of the 62 matching guides, and a second hint and worked example after an error. The practice budget varies from six to fourteen per skill. Eight planned responses do not imply eight different questions in every session.
2. Correct, unaided practice earns readiness for the four required skills while the other four remain below readiness. A failed Mastery attempt prevents immediate retry. A 12-item Review uses the same archived practice bank and enables a different 16-item form. Passing closes further attempts.
3. The teacher sees eight skills and ten scored items on the latest attempt. The school aggregate distinguishes 32 delivered from 20 scored responses across the two attempts. The [scoring tests](../tests/assessment-v2.test.mjs) also check that eight correct mandatory responses fail if one required skill has no correct response. A laboratory result still requires teacher observation.
4. A [compiled Chromium run](../tests/browser/phase4-physics.browser.test.mjs) displayed archived Armenian practice prompts and a verified first hint, submitted correct options with keyboard controls and checked horizontal fit at 1280 px with normal and double text, 390 px with normal text and 320 px with double text. This samples a practice session. The broader journey above runs through the application handlers and disposable SQL.

The exercise uses fictional accounts, local PGlite, a simulated service client and real handler bodies. It covers report calculations with an existing assignment. It does not establish live performance, human usability acceptance, full teacher assignment UI coverage or classroom competence. Use the [restricted evidence index](evidence/chapter-iii-qualification-preparation-20261017.json) and [revision closure](chapter-iii-revision-review-20261017.md) when independently reviewing the exact forms.

## Reproduce locally

With the locked dependencies, local Chromium and built web assets installed, run from the repository root.

```sh
YEAR_COMPILED=1 node --test --test-concurrency=2 tests/phase4-physics.test.mjs tests/browser/phase4-physics.browser.test.mjs tests/chapter-iii-{release-generator,pilot-read-acceptance}.test.mjs tests/assessment-v2.test.mjs
```

Production QA not run (paused by owner).

Owner usability acceptance: not given.
