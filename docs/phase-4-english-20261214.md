# Phase 4 · English 7, Unit 3

14 December 2026 · [Pilot conditions](sprint-roadmap.md#grade-7-four-subject-mvp-gate) · [Tests](../tests/phase4-english.test.mjs) · [Local setup](../tests/fixtures/phase4-english.mjs)

**Five local checks passed. The complete lesson still needs verification.** The [historical activation](english-7-unit-03-pilot-activation.md) records a provisional pilot on 26 October. This check uses the registered metadata and policies. Private question bodies, answer keys, recordings, guide bodies and the full W01 definition were unavailable locally.

## What the records establish

- The [registered source chain](english-7-unit-03-curriculum-registration.md) connects twelve Grade 7 programme outcomes and one written-interaction target to 13 skills. The references resolve in the local records to the [programme](https://www.arlis.am/hy/acts/229425) and [standard](https://www.arlis.am/hy/acts/229389). Their current legal status was not independently rechecked.
- All 160 public question identifiers match the [approved versions](content/english-7-unit-03-batch-approval-manifest.json), saved QA status and curriculum families. There are 87 first versions and 73 second versions linked to 30 source families. The 16 recording references have distinct registered hashes. Thirteen enter the core route.
- The [configuration](content/english-7-unit-03-configuration-summary.json), [read contract](content/english-7-unit-03-read-contract.json) and [release decision](content/english-7-unit-03-release-decision.json) match the hashes recorded at activation. Four policies passed the application reader. The public inventory supports 52 core and eight optional Practice questions, two Diagnostic forms and three Mastery forms. Each form has 20 questions with the recorded skill distribution.

## What ran in disposable SQL

The test used the application’s governed session, playback, scoring and dashboard functions in PGlite. It kept the nine skill identities and [Unit 3 rules](english-7-unit-03-policy-proposal.md) and mapped application identities to a fictional school. Test questions, passages and tones replaced private content. The fixture advanced playback timestamps to exercise server accounting. No recording was heard or decoded.

| Exercise | Result |
| --- | --- |
| Progression | Practice was blocked before the baseline. The 20-answer Diagnostic reported no pass decision. Mastery remained locked until the student completed enough Practice. Fifteen distinct Practice answers brought all nine skills to readiness without injecting a readiness state. |
| Mastery and remediation | The first 18/20 failed because the reader answered only two of four detail questions correctly. The next 15/20 missed the overall threshold. Each failure required a 12-answer Review. A 16/20 with the single S02 response wrong passed. A fourth launch was refused. |
| Records | Across that journey 119 recorded answers corresponded to 119 distinct session items. Dashboard history showed the four denominators of 3 vocabulary, 7 grammar, 6 reading and 4 listening items on each completed assessment. |
| Listening | Each pair of questions shared two plays. The server blocked answers before playback and refused a third play. Repeating the completion event left the counter unchanged. A separate simulated failure ended the first Diagnostic unscored, retained earlier answers and kept Practice locked until the alternate form was completed. |
| Writing | The W01 title, version, word range and criterion structure matched the public records. A separate generic writing fixture saved a private draft, submitted 80 words, returned it, accepted a 100-word revision and showed the learner four teacher scores totalling 10/12. The service rejected a 4/3 criterion. Writing created no automatic learning sessions or attempts. |

## Remaining evidence

Run the actual approved versions in an authorized private test environment. Compare protected form membership and order, recording files, eight guides and W01 against the retained definition hashes. Check playback and interruption on desktop and phone. Follow actual submissions through teacher return, revision and scoring, and reconcile student history and teacher and school views across both schools. Observe usability with participants. Speaking remains classroom-assessed. Independent specialist review remains deferred. These tests created no approval, publication or access change.

Run from the repository root with locked dependencies.

```sh
node --test --test-concurrency=1 tests/phase4-english.test.mjs
```

Affected production QA: none for this test and documentation change.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
