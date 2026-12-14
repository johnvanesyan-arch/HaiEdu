# Sprint 20 Physics scope and time estimate

14 December 2026 UTC · Grades 8–12 · Local curriculum planning

**Allow 40–80 working days for a local version of all five courses at the depth of the Grade 7 knowledge pilots.** That represents 8–16 five-day weeks of active work. The range assumes the applicable textbooks and other supporting materials are available when each theme starts. It excludes idle time, independent subject review, school trials, assessment calibration, full practical qualification and hosted release. No completion date is scheduled.

| Grade | Programme themes | Mandatory outcomes | Additional outcomes | Total | Working days |
| --- | ---: | ---: | ---: | ---: | ---: |
| 8 | 5 | 28 | 6 | 34 | 5–10 |
| 9 | 5 | 31 | 7 | 38 | 5–10 |
| 10 | 13 | 68 | 19 | 87 | 13–26 |
| 11 | 9 | 53 | 9 | 62 | 9–18 |
| 12 | 8 | 70 | 8 | 78 | 8–16 |
| **Total** | **40** | **250** | **49** | **299** | **40–80** |

## Basis and uncertainty

The [Grade 7 inventory](english-7-unit-01-whole-bank-review.md) recorded 53 programme outcomes, 67 skills and 1,251 question records. The [first Chapter III comparison](chapter-iii-batch-01-comparison.md) and [Chapter VI pilot](chapter-vi-pilot-release.md) span 13–20 October 2026. That interval covers four chapters and includes review and release activity. It provides a rough historical comparison, without measuring active hours.

The forecast allows one to two working days per theme on average, using the shared platform and existing authoring process. A programme theme can span several skills, textbook sections or assessment modes. Grades 10–12 account for 30 themes and 227 outcomes. Difficult diagrams, lab observations, calculation steps and sparse textbook coverage can extend the range. Question volume depends on meaningful evidence and whole-bank comparisons. There is no fixed number of items per outcome.

The first calibration point is Grade 8 Theme 1, kinematics. Check the applicable textbook edition and section boundaries, map the seven outcomes to observable skills, and separate graph construction from interpretation. Record active time for the first complete unit including Armenian language checks, physics checks, guide and assessment preparation, bank comparison and isolated rehearsal. Revise the estimate using that result and again after Grade 8. Carry forward explicit coverage gaps without inventing questions or claiming independent sign-off. The owner delegated routine decisions for this work. No recurring owner review time is included.

## Verified starting point

The [programme map](content/physics-8-12-programme-map-20261214.json) contains the Armenian headings, ordered outcomes, source positions and candidate references into each grade band's standard. Both downloaded appendix digests match the [previously registered baseline](sprint-11j-physics7-current-standard-reconciliation.md).

- The [Physics standard](https://www.arlis.am/hy/acts/229259) provides the Grades 7–9 and 10–12 bands in the first two tables. References are one-based within the relevant table. The published labels are preserved, including source inconsistencies. Thematic leads require skill-level reconciliation before authoring.
- The [Physics programme](https://www.arlis.am/hy/acts/229331) supplies the grade-specific sequence. The map normalizes whitespace and preserves printed numbering. Planning IDs distinguish level and source order. They confer no curriculum registration, publication or approval.
- Grade 8 Theme 4 and Grade 10 Theme 6 continue into another table. Grade 11 Themes 7 and 8 share a table. Grade 12 Themes 3 and 6 each contain two independently numbered statements in a single paragraph. Independent extraction with python-docx reconstructed all 297 source paragraphs from the 299 statements, in order within each paragraph.

To reproduce the map, download the two attachments listed in the JSON source metadata. Run the following from the project root. The script checks both SHA-256 fingerprints before parsing and compares against the saved map by default. A changed official revision needs a separate reconciliation.

```sh
python3 scripts/physics-programme-map.py 229259.docx 229331.docx
node --test tests/physics-programme-map.test.mjs
```

This checkpoint contains source preparation and sizing. Skill definitions, textbook reconciliation, questions, guides and assessments remain open. Grade 7 history and all hosted services are unchanged.
