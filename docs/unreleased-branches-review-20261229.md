# Last check of unreleased work: older branches

Date: 29 December 2026. Status: **reviewed; nothing changed on production by this review.** Later the same day John approved the Unit 2 rule and it was [installed](physics-7-unit-02-pass-rule-20261229.md). The [Unit 1 rule](physics-7-unit-01-pass-rule-20261229.md) followed on 30 December. Readiness is still undecided.

All numbered Codex sprints (18 to 26, Sprint 20 and Phases 1 to 5) were already reviewed in [stages 1 to 7](stage-7-follow-up-repairs-review-20261228.md). This check covers every other branch without a merged pull request. Production was only read. No Supabase logs were read.

## Branches

| Branch | Content | Result |
| --- | --- | --- |
| `codex/unit-preparation-validator-reference-20261205` | Offline checker for unit preparation records, 41 checks | Not released. No page uses it. Its 49 tests pass. It confirms that records are complete, not that questions are correct. |
| `codex/client-failure-clock-boundary-20261122` | One test repair | Already on `main` |
| `codex/english-7-unit-06-20261128`, `codex/teacher-menu-release-record-20261126`, `fix/bf01-review-ownership`, `codex/chapter-review-coverage-first` | Pull requests 556, 553, 407 and 43 | Covered by the [earlier review](older-pull-requests-review-20261225.md) |
| `claude/ecstatic-goodall-fpmil4`, `claude/teacher-v13-i2-design` | Pass and readiness rules for Physics 7, November | **Approved for rehearsal on 20 November, never released.** Finding 1 and 2 |
| `claude/optimistic-ptolemy-f3gex8`, `claude/gifted-maxwell-toy1j4` | Teacher account page, November | Page design replaced by later releases. Finding 3 remains |
| `deploy-latest-batched` | September page design | Judged from commit titles only: replaced by later designs |

## Findings on the current platform

1. **Additional outcomes can fail a pupil in Physics 7 Units 1 and 2.** Every skill needs at least one correct answer, including one additional skill in Unit 1 (S07) and two in Unit 2 (S07, S09). They also hold back the start of the final check. Unit 3 reports additional outcomes separately. The rules were read from production for Unit 2 and from the source for Unit 1.
2. **A pupil can become ready for the final check with help on every question.** The score route asks for a score of 0.72 and enough answers; it does not ask for one correct answer without a hint. This is the shared rule of all newer courses, and Unit 1 has its own copy. The final check itself allows no hints, so no pass is unearned; the risk is losing one of three attempts.
3. **A rejected account deletion request gives no reason.** The master admin records a reason, but the person sees only that the request was rejected.

Physics use on production is very small: one completed Unit 1 final check and none in Unit 2. No real effect can be measured.

## John's choice of 20 November, for rehearsal only

- Unit 1: 18 of 20 questions decide, at least 15 correct, one in each of nine skills. S07 is shown separately.
- Unit 2: 12 of 16 questions decide, at least 10 correct, one in each of six skills. S07 and S09 are shown separately.
- Readiness by score also needs one correct answer without a hint in that skill.

Trade-off: 80% of 18 or 12 questions is not a whole number, so the working limit becomes 83%. In a simplified calculation from November, a pupil at 85% on everything passes Unit 1 less often (73% before, 66% after), and Unit 2 about equally (72% and 71%). A pupil at 85% on mandatory and 50% on additional questions passes more often (52% to 66%, and 34% to 71%).

## Order, if approved

1. Unit 2: its rules are stored as versions, and the change was rehearsed in November. It must be repeated against today's database.
2. The readiness rule for all newer courses.
3. Unit 1: an older format; its November code no longer fits without rework.
4. The reason for a rejected deletion.

These change learning criteria. Each needs John's confirmation, a rehearsal and a separate approval to install. Do not merge the old branches.

Affected production QA: none for this review. Production QA not run (paused by owner). Owner usability acceptance: not given.
