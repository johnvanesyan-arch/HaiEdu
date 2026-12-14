# Phase 4 · Grade 7 Algebra and Armenian Language inventory

14 December 2026 · [Four-subject requirements](sprint-roadmap.md#grade-7-four-subject-mvp-gate) · [Inventory tests](../tests/phase4-inventory.test.mjs)

**Switching units cannot resolve the missing assessments.** All twelve publication records list only Diagnostic and Practice. None lists a bound chapter Review or Mastery Check. Even a unit with two starting forms still has only one starting assessment mode. A guide, extra Practice, internal approval of content or an empty Mastery placeholder does not establish a separately assessed Review or Mastery result.

The six Algebra chapters contain **396 question versions** and 47 guides. The six Armenian units contain **295 question versions** and 48 guides. This covers the recorded Algebra subset of Mathematics. Geometry is outside this comparison.

## Published inventory

Each unit code links to its historical publication receipt. The last column links to the corresponding preparation or owner review record. Starting counts show the size of each available Diagnostic form. Algebra students complete one of the two forms. Total counts sum the entire starting inventory and Practice. The response column counts exact-number items for Algebra and typed-field items for Armenian. Other items are single-choice.

| Release | Starting forms | Practice | Total | Exact or typed | Guides | Supporting record |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| [ALG7-U01](evidence/algebra-7-chapter-01-final-release-20261130.json) | 14 + 14 | 52 | 80 | 48 | 8 | [Source](content/algebra-7-chapter-01-launch-manifest-20261129.json) |
| [ALG7-U02](evidence/algebra-7-chapter-02-final-release-20261130.json) | 9 + 9 | 60 | 78 | 37 | 9 | [Source](content/algebra-7-chapter-02-local-manifest-20261130.json) |
| [ALG7-U03](evidence/algebra-7-chapter-03-publication-20261202.json) | 5 + 5 | 32 | 42 | 25 | 5 | [Source](content/algebra-7-chapter-03-release-manifest-20261202.json) |
| [ALG7-U04](evidence/algebra-7-chapter-04-publication-20261202.json) | 9 + 9 | 49 | 67 | 49 | 9 | [Source](content/algebra-7-chapter-04-local-manifest-20261202.json) |
| [ALG7-U05](evidence/algebra-7-chapter-05-publication-20261202.json) | 8 + 8 | 49 | 65 | 46 | 8 | [Source](content/algebra-7-chapter-05-local-manifest-20261202.json) |
| [ALG7-U06](evidence/algebra-7-chapter-06-publication-20261203.json) | 8 + 8 | 48 | 64 | 36 | 8 | [Source](content/algebra-7-chapter-06-publication-manifest-20261203.json) |
| **Algebra** | **106** | **290** | **396** | **241** | **47** | |
| [ARM7-U01](evidence/armenian-7-unit-01-publication-20261203.json) | 6 | 22 | 28 | 1 | 6 | [Source](content/armenian-7-unit-01-publication-manifest-20261203.json) |
| [ARM7-U02](evidence/armenian-7-unit-02-publication-20261203.json) | 10 | 59 | 69 | 6 | 10 | [Source](content/armenian-7-unit-02-publication-manifest-20261203.json) |
| [ARM7-U03](evidence/armenian-7-unit-03-publication-20261204.json) | 3 | 31 | 34 | 3 | 6 | [Source](content/armenian-7-unit-03-publication-manifest-20261203.json) |
| [ARM7-U04](evidence/armenian-7-unit-04-publication-20261204.json) | 6 | 34 | 40 | 6 | 7 | [Source](content/armenian-7-unit-04-publication-manifest-20261204.json) |
| [ARM7-U05](evidence/armenian-7-unit-05-publication-20261205.json) | 7 | 48 | 55 | 14 | 9 | [Source](content/armenian-7-unit-05-publication-manifest-20261204.json) |
| [ARM7-U06](evidence/armenian-7-unit-06-publication-20261205.json) | 7 | 62 | 69 | 9 | 10 | [Source](evidence/armenian-7-unit-06-publication-review-20261205.json) |
| **Armenian** | **39** | **256** | **295** | **39** | **48** | |

## Evidence and limits

Run `node --test tests/phase4-inventory.test.mjs` from the repository root. It reads the dated files locally, checks all twelve publication records against their supporting counts, and tests how changed bindings, missing evidence, a mismatched digest and inconsistent counts affect the conclusion. Algebra Chapter 6 provides a total and two starting forms in the receipt. Its implied Practice count of 48 agrees with the supporting record.

Ten complete public manifests reproduce their recorded SHA-256 digests after canonical JSON serialization. Algebra Chapter 2 and Armenian Unit 6 expose digest references. For those two, the tests compare the references across records and pin the public files separately. Those checks cannot reconstruct or validate private prompts, accepted answers or current hosted state.

The publication records still show pending independent specialist review. Before either subject can qualify, a selected unit needs evidence for the missing modes, including reviewed content, approved scoring and retry rules, and a complete learner journey through teacher and school reporting. Reusing starting items as independent Mastery evidence would need its own exposure and assessment review.

No application, policy, assessment or database changed in this inventory. No affected production QA suites.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
