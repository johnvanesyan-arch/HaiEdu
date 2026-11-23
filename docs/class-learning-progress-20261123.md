# Learning and progress after joining — 23 November 2026

**Reviewed-source qualification checkpoint.** John authorized verification of learning/progress after joining. [PR541](https://github.com/johnvanesyan-arch/HaiEdu/pull/541) adds isolated test infrastructure; it does not change the delivered application or learning rules. All five required jobs in [CI 45167750582](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45167750582) and all three [CodeQL analyses](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45167741884) pass for pinned H4: 1,928 code checks and 891 native browser checks, zero failures/skips/cancellations. Connected v11, its explicit independent SQL PASS and owned cleanup pass in both fictional schools; retained v10 passes separately.

## Historical initial-head failure and correction

Initial H1 `0994341ee18d1ef16ae58e4772d2d95436a50389` failed [CI 45162330283](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45162330283) at `11:17:40.9645283Z`: the first teacher-detail request returned HTTP 404 `local_route_not_enabled`. The isolated route registry omitted the existing `get-teacher-student` service. School A's native diagnostic/practice, duplicate/conflict integrity, reload/account-switch persistence and roster checks passed before that request. School B learning, complete teacher/control assertions, final SQL verification and successful v11 cleanup were not reached. This is a test-infrastructure registry gap, not a demonstrated application defect. The retained v10 class-entry profile passed separately. Code 1,927/1,927, native browser 889/889, concurrency and all three CodeQL analyses passed; the aggregate CI correctly failed. [Initial failure receipt](evidence/class-learning-initial-ci-failure-20261123.json).

Corrected H2 adds the existing real service to the isolated allowlist and a gateway regression that fails with the old registry. All 14 local gateway/target checks pass with the correction; 38 offline functions compile. The empty second-class control also checks its assessment matrix. No product service or dependency was deployed or changed. A new explicit SQL PASS log is emitted only after the independent validator completes, allowing future receipts to distinguish executed assertions from source-path inference. The later qualified H4 result below supplies complete connected evidence without changing this failed H2 checkpoint. The failed initial run remains failed after any subsequent success.

## Subsequent failure history and qualified diagnostic protocol

H2 `71ce433b` failed [CI 45164473952](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45164473952) during the retained v10 entry profile's final network drain. All eight layout measurements and both roster checks passed first; two frontend script fetches then reported connection failure. Their exact files/timing were not captured. V11 was skipped, so its full browser sequence, final SQL and successful cleanup remain unqualified. Code 1,928/1,928, native browser 889/889, concurrency and CodeQL passed separately; aggregate CI failed. [H2 failure receipt](evidence/class-learning-second-ci-failure-20261123.json).

Native scratch keepalive/navigation probes did not reproduce these failures. Diagnostic-only infrastructure now records optional manifest-allowlisted public asset names, safe request identifiers/times and drain/pending state. No retry, keepalive, response classification or error-gate behavior changed. Two native controls cover this diagnostic/privacy behavior. The new v11 CI step uses `!cancelled()` so an earlier failure does not suppress its independent evidence; earlier failures still fail the aggregate.

H3 `77fb915e` introduced an email-shaped dummy filename in a privacy control. The public-identifier scan failed; that source was pushed despite the known local scan failure. The placeholder was synthetic, not personal data; its rejected literal is not reproduced here. H3 [CI 45167505125](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45167505125) remains failed solely on that fixture guard; its code tests were not reached. Its database job subsequently passed, including the new v11 step at **11:51:29–11:52:30 UTC**: both schools' learning/persistence, exact teacher history, sparse-evidence boundaries and second-class controls passed. The explicit SQL validator PASS logged four sessions/eight answers at `11:52:29.522Z`; owned cleanup passed at `11:52:30.682Z`. Retained v10 passed independently and native browser coverage passed 891 checks. This is bounded successful connected evidence for H3, not overall H3 CI success or qualification of a later head. [CodeQL 45167499236](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45167499236) is tracked separately. The [H3 diagnostic receipt](evidence/class-learning-diagnostic-ci-20261123.json) pins source `77fb915eba409cdddb8e2dfe65506e83e36b23bf`, synthetic checkout `0178aa5282f8f3b93653603d5c64de0b76729f4b` and equal tree `6357da6ad1c198154f2c8dd23d34e1b327e6b935`.

Current H4 replaces the rejected placeholder with a reserved placeholder; the public scan and focused privacy test pass locally. This corrects the control's scan failure, not the unexplained H2 transport failure. H4 [CI 45167750582](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45167750582) passes all five required jobs, code 1,928, native browser 891, concurrency and all three CodeQL analyses. Both connected profiles pass, including explicit v11 SQL and successful owned cleanup; this does not identify the H2 transport cause.

Current local evidence is 14 target/gateway checks, 36 relevant native checks, one real transport check, one focused privacy control and 38 compiled offline service bundles. These local results are distinct from the fresh connected CI evidence recorded below.

## Coverage gap and bounded scope

Previous connected checks proved fresh class joining and separately proved learning workflows. They did not establish the continuous sequence from the newly created enrollment through learning and saved teacher/student progress. Profile `two-school-class-learning-v11` closes that bounded isolated evidence gap using actual pages and unmodified services over owned loopback Auth, Edge, PostgREST and PostgreSQL, with fictional accounts in two schools and subjects.

The original `two-school-class-entry-v10` profile remains a separate negative control with unconfigured assessments: code joining must not activate an unavailable runtime. V11 deliberately provisions an existing synthetic governed runtime, policy bindings and synthetic items; it does not approve production content, change production scoring/model configuration, activate a production curriculum release or qualify real assessment validity.

## Verified isolated sequence

Each school's fresh learner creates its target enrollment through the existing class/code journey, enters the exact Home course, and is refused practice before its required diagnostic. Through the actual player it completes two diagnostic answers, begins practice, saves one answer, reloads and signs out mid-session. A different account cannot read that session or enrollment. Signing back into the original account resumes the identical pending item/options, then completes practice. Identical answer retries retain their attempt receipt; conflicting replies are refused without extra evidence. Correct answer fields are absent from learner item replies.

Student history, completion counts/times, saved learner/release skill readiness and mastery are checked through existing APIs and accessible history lists after reload and later login. The teacher's exact class view reads four attempts, one completed diagnostic and one completed practice, plus matching session history and dates. Sparse teacher assessment evidence remains `insufficient_evidence`/`not_assessed`; this does not invent calibrated achievement from a small synthetic sample.

The same learner then joins a second class against the same release/unit. Learner/release mastery remains shared, while the second enrollment has empty session history and zero teacher-class attempts/activity. Returning to the original class retains its four attempts. Foreign school/unit/context reads are refused. New internal history and player checks use accessible list/heading roles and existing stable test hooks.

The independent parent SQL validator discovers target/control enrollments rather than trust browser IDs. Verified totals are **four completed sessions, eight answered items/attempts, two learner/release mastery rows and two control enrollments with zero learning writes**. It verifies exact class/enrollment/release/unit/runtime/policy/item-version bindings, preserved baseline data and the existing cleanup/session/rate-budget assertions. The explicit SQL PASS at `11:57:52.6877308Z` confirms the validator executed successfully; owned cleanup passed at `11:57:53.8731623Z`. Evidence is the actual CI log and validator source, not a separately uploaded or independently inspected full result JSON.

## Local evidence and limits

Confirmed local checks: 14 target/gateway guards, 36 relevant native browser cases and one real transport test pass, along with one focused privacy control; Python AST/JavaScript syntax, 38 offline function bundles, teacher/browser bundle parity, retained-asset archive, QA dependency and email guards pass. These are separate forms of evidence, not the new connected sequence. The system Python lacked `psycopg`; the existing pinned BF22 virtual environment passed the transport check without installing dependencies. Local Docker was not attempted with 76 MB disk remaining.

Application build remains `74964bebafcda47269fe78b06d4ee76760a38bf6b4aa67a1d68fc5825974c48d`. No application HTML/CSS/module, API/schema, deployed backend, dependency, scoring, content, learning-model or production-setting change is included. The existing build registration and maintenance reminder require no new production write.

## Pinned reviewed source and CI

Qualified reviewed H4 is `e964abc6b90a12991211aaba3bddb9db3a38edbe`, tree `76b5f80a874d068ff67fc9161246859a125278cf`, against PR541 base `4187a38cb7ae296b71726a1db121220dfe1895a4`. [CI 45167750582](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45167750582) includes new `class-learning` alongside retained `class-entry`; v11 now runs independently unless cancelled. Current H4 [CodeQL 45167741884](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45167741884) is tracked separately. CI checkout `5ef9d98010d9e01e43b9e6bb1b82b2acdaf87ac7` is tree-equivalent to H4. All five required CI jobs and all three CodeQL analyses pass; code 1,928/1,928 and native browser 891/891 have zero failures, skips or cancellations. [Reviewed-source receipt](evidence/class-learning-reviewed-ci-20261123.json).

Retained v10 passed at **11:56:12–11:56:46 UTC**. V11 passed at **11:56:46–11:57:53 UTC** (**15:56:46–15:57:53 Asia/Yerevan**), including both full teacher/control sequences, the explicit SQL PASS and owned cleanup cited above. No production QA workflow triggered for this pull-request head; this is neither passed nor skipped production acceptance. These exact reviewed-source results do not substitute for eventual final-head or main checks.

| Test infrastructure file | Current H4 Git blob |
| --- | --- |
| `.github/workflows/ci.yml` | `188e0f1299094b967db687d43e9388838ce7056d` |
| `scripts/local-staging-browser-network.mjs` | `331285d62a6c03b36b814acd63d459c923b612b3` |
| `scripts/local-staging-class-entry.mjs` | `b40d0c6b77d7c2c4bcb1e5a503e59c18e68b282a` |
| `scripts/local-staging-class-learning.mjs` | `e3b5778c4149f5030ccc22a89b63eb800951e375` |
| `scripts/local-staging-journey.mjs` | `becfa46caf9238ec888d12061315ba00a26273fd` |
| `scripts/run-local-staging.py` | `525e0bb361d183dadbc320e15c5a2bad5a1e8f6d` |
| `tests/browser/local-staging-network.browser.test.mjs` | `6cc9601c715d4ae85d9a0035338c84d0873ef356` |
| `tests/fixtures/staging-services.json` | `9d5041b6b3b4b1d972aebe604aa3757c3e45dc2c` |
| `tests/fixtures/staging_class_entry.py` | `578ca29807be925f9c86dd67267094558cd60a4e` |
| `tests/fixtures/staging_class_learning.py` | `f6a009a7625bc8295ae974fe3f99bc1d11d4fda3` |
| `tests/staging-gateway.test.mjs` | `d1a6b3f862c77d4e9d64db77e31e146f26ed00ec` |

Qualification attaches to this exact reviewed test source. Later documentation commits may retain it only while relevant test/application/build/configuration sources remain equivalent. PR541 is the external closure record for eventual approved merge, exact-main CI, bounded public source/equivalence verification and source-verified Notion synchronization. None is asserted complete here; this record must not invent a future merge or reuse an older static receipt as proof of a new source identity.

## Production and remaining work

**Affected production QA: none for this test-only infrastructure. Production QA not run (paused by owner).** Existing product Home consumers remain as recorded in the stage 2a release. This profile uses owned synthetic data, not designated production learners, and performs no hosted acceptance or production QA.

This bounded sequence does not close the complete class journey or Sprint 16.5. Email invitation acceptance, response-loss recovery, personal-account legacy fixed-subject setup, broader learning/progress modes and formats, whole-class usability and the old unexplained Home warning remain open. No I-2 activation or teacher-account migration is included. The original `c96bc54f` layout-check failure remains historical with unconfirmed cause; PR540's protocol qualification remains separate.

Owner usability acceptance: not given.
