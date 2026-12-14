# Sprint 24 progress, engagement and assessment evidence

14 December 2026 UTC · Local rehearsal · Shared, subject-neutral core · `analytics-24-v1`

The [server projection](../supabase/functions/academic-year-workspace/progress24.mjs) describes an authorized course cohort. Every figure belongs to one school, academic year and curriculum release. A teacher reads a single authorized assignment. A school report counts each learner once across that programme’s assignments. Enrollment includes learners with no completed work. No person, session, attempt, raw response or item identifier appears in this projection.

These working definitions are for testing with fictional records. They do not change grading, mastery rules, school access, curriculum decisions or student assignments. They require review with representative evidence before any live interpretation. Future changes to the definitions need their own version.

## Scope and time

The [evidence function](../supabase/releases/sprint-24/00-evidence.sql) keeps exact completed sessions in the eligible enrollment, assignment, programme, release, model and blueprint. The [report adapter](../supabase/functions/academic-year-workspace/analytics24.mjs) validates the scope, bounded result and reference keys before calculation. It rejects duplicate identities. The projection also deduplicates exact replays when tested independently and refuses conflicting copies. Each item key includes its blueprint.

| Measure | Calculation | Interpretation limits |
| --- | --- | --- |
| Enrolled | Distinct learners in the selected roster, including valid historical placements. | A second assignment for the same learner adds no new person. |
| Active | Distinct enrolled learners with at least one eligible completed session in this scope. | Sign-in and page views cannot make a learner active. The earlier participation board uses a different definition. |
| Completed | Count of distinct completed sessions, including retries. | Volume of activity. The mastery denominator counts people separately. |
| Answers | Number of answered items with matching evidence, including helped responses. | A completed session can have no eligible answers. |
| Trend | Distinct active learners and completions for each observed week starting Monday UTC, by completion timestamp. | Missing weeks remain absent. Weekly counts overlap when a learner returns. Changes in class membership can affect the trend. |
| Return within 7–28 days | Distinct eligible learners with a second completion on UTC days 7 through 28, divided by learners whose first completion was at least 28 UTC dates before the latest observed completion in this selection. | A person who first completed work recently stays out of both counts. This measures observed return to activity. It cannot establish knowledge retention, uninterrupted access or the reason for an absence. |

The return window starts at the first eligible completion in this release and year. It can include later units in the same release. The last observed day is a conservative data cutoff. If activity stops early or enrollment changes, the visible population can be selective. No comparison to today's system clock is made.

## Estimated active seconds

For each eligible answer, use the earlier of reported response duration and elapsed time since the previous answer in that session. The first answer uses the session start. Ignore missing or nonpositive durations, tied answer timestamps and intervals where either the reported duration or the observed gap exceeds 120 seconds. Such gaps end the previous interval, so the next answer can start a fresh interval.

Place each accepted interval immediately before its answer. Merge overlaps per learner, including simultaneous sessions. Sum the merged milliseconds across learners and divide by 1,000. `timedAnswers` counts contributing answers before the overlap correction. Both fields stay null when no usable duration exists. The report exposes the total answered count so timing coverage can be inspected.

This is a limited estimate of response activity. It excludes the rest of a session, tab-open duration and long pauses. Short pauses may still be counted. Reading, listening, assistive technology or work away from the device may need longer than the cutoff, so the estimate may omit real effort. Do not use it as attendance or compare speed across learners.

## Baseline, growth and confidence

Require at least five distinct eligible learners for a rate or paired change. Each assessment summary uses one unit, one learning model and one blueprint per purpose. Mixed versions yield an unavailable measure. With several observed units, these results appear separately in release order for at most 20 units. `truncated` reports any additional rows. Activity and return measures still span the selected release.

1. **Baseline** uses each learner’s earliest completed diagnostic. It requires at least two distinct unhinted answered items in that diagnostic. Calculate the fraction marked correct for each eligible learner, then average the fractions with equal weight. No follow-up is needed for this measure.
2. **Paired change** uses that diagnostic and the latest verified mastery check on the same assignment, unit, model and release. The check must start at least seven full days after the diagnostic ended. Exclude hinted answers. Remove item identities present in both samples. For each skill with at least two remaining distinct items on each side, compute its correct fraction at each time. Average matched skills equally within each learner, then average learners equally. The matched baseline may differ from the standalone baseline. Subtract the displayed paired percentages to obtain the change in percentage points.
3. **Mastery evidence** uses the latest check with an exact verified pass or fail per learner. An unverified outcome is unknown. Practice, chapter review and diagnostic accuracy cannot award a pass. A learner who failed and then passed contributes one pass to the latest-check share. Tied first or last timestamps with competing records are ambiguous, so that learner is omitted from the affected measure.
4. **Uncertainty** uses the two-sided 95% Wilson score interval for the latest verified pass share, with one binary outcome per learner and `z = 1.959963984540054`. For observed share `p` and `n` learners, the centre is `(p + z²/(2n)) / (1 + z²/n)` and the half-width is `z × sqrt(p(1 − p)/n + z²/(4n²)) / (1 + z²/n)`. Bound the interval to 0–100%. Percentages and bounds use one decimal place.

For example, five passes among ten distinct learners produce a 50% share and a 23.7–76.3% interval. This interval conveys the imprecision of a small sample under a binomial model. It cannot establish an individual learner's ability or account for shared teaching, selective participation and correlated observations. The two assessment purposes can differ in difficulty. The paired result is a descriptive change in observed correctness, with no claim of test equating, causal impact or confirmed learning gain.

## Timing review

Use unhinted diagnostic and mastery answers with eligible timing in at least two sessions and at least five measured answers for that learner. A response is rapid only if both the reported duration and observed gap are under one second. Count a learner for review when at least five such responses span at least two assessed sessions and cover at least 80% of their eligible assessed responses. The count is null without eligible measurements and zero when measurements suffice but no pattern qualifies.

A reviewer should check timing quality, accessibility needs, question format and prior familiarity. The aggregate can invite inspection only. There is no pupil label, finding of misconduct, automatic sanction or change to a result.

## Publication rules and verification

An unavailable metric is null. An unavailable series is empty. A measured zero has its ordinary meaning. School reports and aggregate downloads suppress groups of one to four learners and their small complements. The same checks cover participants, contributing respondents, eligibility, outcomes and repeat activity. Averages are withheld if only a small subset contributes successes, mistakes, improvements or declines. The entire weekly series is withheld when a hidden week could be reconstructed from totals. The same protection applies to observed unit breakdowns. These safeguards cannot eliminate all inference from outside knowledge. No cross-school comparison is made.

Run `node --test tests/analytics24-progress.test.mjs` for the [synthetic regression cases](../tests/analytics24-progress.test.mjs). They cover equal weighting, low evidence, assignment changes, version boundaries, timing gaps, overlapping sessions, ambiguity, retries, hidden cells and cohort windows. The separate database exercise verifies the service projections. Production QA not run (paused by owner).
