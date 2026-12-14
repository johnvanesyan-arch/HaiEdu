# Curriculum coverage and teacher review

14 December 2026 UTC · `analytics-24-v1` · Local rehearsal with fictional records

The [server projection](../supabase/functions/academic-year-workspace/coverage24.mjs) reads a single authorized school, academic year and curriculum release. The [report adapter](../supabase/functions/academic-year-workspace/analytics24.mjs) validates the joins and applies role and export rules before aggregation. A teacher reads one assignment. School leadership sees the combined release in that school. Neither view combines subjects by name or merges releases.

## Reading the coverage report

| Measure | What counts | How to interpret a missing observation |
| --- | --- | --- |
| Units | Distinct release units with at least one linked, answered item | A completed session without a linked answer gives no observation. |
| Skills | Distinct released skills linked to at least one answered item | A skill can exist in the curriculum before a student answers a question about it. |
| Mapped official outcomes | Distinct release outcomes that appear as a question family’s primary outcome in an eligible assessment blueprint | An unmapped outcome needs a curriculum review. It might be taught outside the platform or require a different assessment method. |
| Observed official outcomes | Distinct mapped outcomes with at least one linked answer | A mapped but unseen outcome has an assessment path with no qualifying answers in the selected scope. Inspect delivery and participation before changing the curriculum. |

Each denominator is the relevant release inventory. The [database service](../supabase/releases/sprint-24/00-evidence.sql) matches the original blueprint and item, session, reciprocal attempt and exact learner context before supplying an answer. The same outcome may be reached through several skills and questions. It counts once. An answer with help contributes to coverage because it records exposure to the material. These measures do not establish mastery or certify compliance with a standard. The report covers the official outcomes in the selected release. A standard missing from the release itself requires an independent curriculum audit.

## Question review

1. Within each blueprint and concrete item, take each learner’s earliest answer by answer timestamp. Use the session identifier to break exact ties. An item in another blueprint has a separate summary even if its display code is the same.
2. Exclude a learner whose first answer used a hint. Later retries never replace the first result. The numerator counts first answers marked correct by the original scoring service. The denominator counts distinct eligible learners.
3. Below ten respondents the rate and interval are unavailable. Otherwise show the percent correct and a two-sided Wilson score interval at 95% confidence. The displayed rate rounds to the nearest whole percent. The lower and upper bounds round outwards.
4. Use unrounded bounds for triage. If the entire interval is at or below 35% correct, review the item’s difficulty and wording. At or above 95%, consider whether the item distinguishes levels of learning. Otherwise continue observation.

The two review boundaries draw on the [existing pilot’s operational flags](sprint-11e-pilot-analytics.md). The stricter first-answer sample and interval rules are local engineering choices. They are uncalibrated. The interval describes sampling uncertainty under independent binary responses. Shared classrooms, repeat exposure in other contexts and selection into an assessment can all affect interpretation. A flag alone does not show an item is defective. Reviewers receive the item code, unit, purpose and publishable sample statistics. The report excludes prompts, answer keys, raw answers and individual scores.

## From repeated difficulty to an inspectable suggestion

- For each learner and skill, find the two most recent completed sessions with an unhinted answer on that skill. Break equal completion times by session identifier. Both observations must belong to the same assignment and model. A mixture across a handover or a model change is insufficient.
- Within each session, count each item once. A recurring difficulty requires more than half of the unhinted answers to be incorrect in each session and at least two distinct missed item identities across the pair. One repeatedly missed question cannot form a group on its own. A newer observation can clear an older signal.
- A teacher’s group needs at least two such learners. Review the skill and ask the learners to explain their approaches. Only a current teacher sees the available names from the authorized active roster. Former students can contribute historical evidence without appearing by name. A historical view has no names.
- A cluster counts learners who meet the rule for both skills. A pair that would combine the same learner’s evidence from different assignments or models is withheld. A hypothesis also needs a [direct reviewed prerequisite](sprint-23-prerequisites-20261214.md) between those precise skill snapshots in the same release. The teacher can check that source skill with the overlapping group. An overlap does not establish cause or imply that every learner in the larger group has both difficulties.
- A misconception pattern requires an eligible mapped error on at least two distinct items across at least two learners, within the same skill and the selected session pairs. The database uses the item version’s exact, unambiguous mapping to an active misconception. The projection groups by the skill and mapped title. It counts a learner at most once per pattern. A pattern describes prior answers. It can remain visible when a learner improves, and it does not diagnose that learner.

No suggestion assigns work, opens an intervention case, changes a score or grants access. A teacher decides whether the evidence warrants follow-up. Teacher-controlled assignment and follow-up tracking belong to Sprint 24.5.

## Privacy and limits

The school and aggregate download paths require five active learners and suppress small positive cells and complements of one to four. The checks include participation relative to the roster, question respondents, correct and incorrect first answers, and group overlaps. The report also withholds a cluster if a difference between groups or the group union would expose a small complement. For a coverage category with a sensitive subgroup the full observed count is withheld. The unseen outcome list is withheld with that count. The unmapped list describes the release inventory and remains available. A hidden value is unknown. No names appear in leadership reports or downloads.

The report lists at most 20 entries of each kind and at most 20 names per visible group. It marks shortened lists with `truncated`. Review flags come before monitoring and insufficient-sample questions. Groups are ordered by the number of learners, with stable skill ordering on ties. Pair comparisons cover only the displayed groups. A recommendation to check a prerequisite is issued only when its supporting link is displayed. Coverage totals are calculated before shortening. The assessment summary counts all blueprint questions by purpose, the number meeting the evidence and privacy requirements, and how many of these warrant review. A question present on two blueprints contributes once to each. An empty or shortened list cannot establish that all other students or questions have sufficient evidence.

## Verification

Run `node --test tests/analytics24-coverage.test.mjs`. Twelve focused tests passed. They exercise empty and unmapped outcomes, hinted first responses, retries, microsecond ordering, confidence intervals, current and historical access, recurring errors, reviewed links, handovers, overlapping groups, small-cell suppression and deterministic list limits.

The reduced local SQL fixture also produced two observed skills for the teacher and one overlapping group of five. The school view suppressed the observed skill count because one skill had a one-learner complement. The aggregate reported no learner names. A separate synthetic run exercised 500 learners, 50 skills, 10,000 sessions and 50,000 answers in memory. It verified bounded lists and full coverage totals. These runs do not establish real cohort validity, production latency or readiness to publish reports.
