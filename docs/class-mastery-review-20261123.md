# Mastery and review after fresh joining — 23 November 2026

**Implementation under review; not released.** Draft [PR542](https://github.com/johnvanesyan-arch/HaiEdu/pull/542) extends the unmerged PR541 learning checks. It now includes an actual browser correction as well as profile `two-school-class-mastery-v12`. PR541 and PR542 are not approved for merge; no new connected result or release is claimed.

[PR542](https://github.com/johnvanesyan-arch/HaiEdu/pull/542) is the current qualification and closure record: it pins the actual reviewed head, exact CI/CodeQL runs and counters, connected browser/SQL/cleanup receipts, and any later approved merge/main/public-source/Notion evidence. This source document records implemented behavior and local evidence; it does not assert results from a future run or release.

## Reproduced browser defect and bounded correction

Course/assessment eligibility ignored `review_required_attempt_N` when the required skills were already ready. It displayed a Mastery start that the existing backend correctly refused. Home's priority model likewise advertised the check as available ahead of the required review. These are reproduced browser presentation/eligibility defects; backend enforcement, scoring and lifecycle rules are unchanged.

Course eligibility now gives required-review state priority before offering a new Mastery start, while retaining the existing active-session, retry-ready and terminal-state behavior. Home locks that Mastery step and directs the existing next-step card to Review using existing approved labels/cards. No new design or learner-facing copy is introduced.

Four original-source course regression controls failed before the correction. The corrected course native suite passes 35 checks, including 24 new cases across English/Biology and course/assessment views: initial readiness, required review, partial active sessions, retry readiness and terminal states. The original Home model failed one new unit regression and the original 390 px Home failed one native regression. Corrected model coverage passes six checks and corrected native Home passes 50. The final twelve-case new Home matrix covers required-review states across widths and text sizes, superseding the earlier four-case checkpoint. Six additional course controls exercise doubled text. These are local isolated/unit results, not fixed-source connected CI, production QA or owner usability acceptance.

Historical initial draft: test-only source `1e05fd11` and [CI 45176972437](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45176972437) preceded the UI correction. It predates these UI corrections and must not be treated as qualification of the fixed source. The earlier outside-repository documentation described test-only work before this defect was confirmed; that scope is superseded by this record.

## Purpose and preserved boundaries

Profile `two-school-class-mastery-v12` is designed to connect newly created class enrollment to the existing complete governed learning lifecycle. It first retains the v11 class/code entry, exact Home course, diagnostic/practice, reload/login persistence, teacher history/sparse-evidence and second same-release enrollment controls. It then exercises native Mastery and chapter review with actual pages and unmodified application services in an owned isolated Auth/Edge/PostgREST/PostgreSQL stack.

Two fictional schools/subjects use synthetic governed fixtures. Existing runtime, policy and protected-form behavior is the subject of the check, not a newly approved learning model or content batch. The scope now includes course/Home browser modules and rebuilt assets alongside test runners, fixtures, service/target guards and CI. Browser build is `b6a4437156ecc1419834fd85549ad95540bb8598f4d4f197af7eaf9df910f006` (29 pages, 137 current assets). Source comparison is separate from runtime execution: it cannot establish successful execution of the new connected sequence. The old unchanged-application static-verification shortcut is not valid for this fixed source. Fresh full public static verification is required after an approved release.

## Designed browser sequence

School A's first Mastery check scores 50% and fails. Required review is completed before its second check passes at 100%. A later optional review must preserve that passed terminal state. School B fails three checks, with two intervening required reviews. Optional review after the third failure must preserve the final failure and the three-attempt limit even though a fourth protected form remains unused.

The native player sequence checks deferred feedback and unavailable hints during Mastery. Reload and mid-check sign-out/account switch must preserve the original learner's pending item/options without exposing it to the other account. Concurrent/duplicate starts resume the same session; duplicate answers retain one receipt and conflicting answers are refused. Saved lifecycle, next suggested action, exact teacher-class results and history must survive returning to the pages.

The same learner's second enrollment against the same release/unit retains the existing distinction: learner/release evidence may be shared, while class/enrollment session history and teacher activity remain scoped. The control class must have zero session history, attempts and class-based review state. Foreign school/class/unit reads and writes remain refused. Newly created records must retain exact enrollment, class, assignment, runtime, policy, protected form and item-version bindings.

## Planned independent evidence

Expected aggregate totals are **14 sessions, 28 unique answers, 21 correct answers, five Mastery attempts, five reviews and three satisfied review requirements**. These are fixture expectations, not observed results. School A follows failed→required-review→passed→optional-review; School B follows three failures with two required reviews→optional-review. The independent SQL validator is intended to discover the new learner/enrollment scopes, verify protected forms/lifecycle/exposure history and answer uniqueness, retain baseline fixture students without learning writes, and check both control enrollments have no learning writes.

Actual executed SQL PASS, observed totals, binding/lifecycle assertions, browser/network shutdown and owned cleanup must be evidenced by the exact reviewed run in PR542. The designed totals above are not themselves proof of runtime success. Actual CI logs remain distinct from a separately uploaded or inspected full result JSON.

The retained unconfigured v10 class-entry profile and v11 diagnostic/practice profile remain distinct evidence. A result from one profile does not qualify the new v12 sequence. Prior registry, transport and synthetic-control failures remain recorded in the [v11 evidence history](class-learning-progress-20261123.md); this candidate does not identify the unexplained transport cause or turn those failures into passes.

## Local qualification and source fingerprints

Local controls pass: six Home model checks, 35 course native checks plus six doubled-text cases, 50 Home native checks with a final twelve-case new matrix, 14 target/gateway guards and nine network checks. The complete local code suite also passes 1,929/1,929 with zero failures, skips or cancellations. Fresh exact-head CI remains separately recorded in PR542; the local count does not establish connected backend execution.

Teacher bundle parity and browser build/archive checks pass. The archive retains 51 releases and 659 assets, adding four generated JavaScript assets and one release file. The new build is `b6a4437156ecc1419834fd85549ad95540bb8598f4d4f197af7eaf9df910f006`; earlier unchanged-application static proof does not qualify this changed build. Full independent static verification is required after approved delivery. Existing earlier-build registration/reminder evidence does not register the new build. Production registration or deployment needs its own explicit release authorization.

The isolated fixture uses the existing v1 policy: versioned reporting objects remain null, with the existing legacy saved result/percentage fields. It does not qualify v2 reporting groups or change readiness, scoring or School B's existing lifecycle rules.

These SHA-256 fingerprints identify the prepared source independently of the eventual commit. PR542 supplies the authoritative reviewed commit/tree and exact-head results; any later file change requires updating the corresponding fingerprint and relevant checks.

| Source file | SHA-256 |
| --- | --- |
| `web/course-page.js` | `26a827c75d169ddfc3cc7d192c1a594ce1b591db6556f2371d7cb6dab8342d57` |
| `web/student-home-model.mjs` | `62a241e40d757deddd4319a58e325cdf1d968a3c84044f8237cb9e3436331e93` |
| `scripts/local-staging-class-mastery.mjs` | `cfa93f38e2118c0256a980e06fd8287e0de2ac6cb240eac9b0fbc45633bb3243` |
| `tests/fixtures/staging_class_mastery.py` | `e29d448931c80029f0f2938093559f8cf2ced9aefb5f930a55038834251a2988` |
| `scripts/run-local-staging.py` | `45c1e255ef6ffb8d776d6b783bd88175f726da641119eee5ff822c19a217e0b8` |
| `scripts/local-staging-journey.mjs` | `38644ff87432a6eb7fd209161b207db6fe4886ebd7cd157e638f12665af5dbe1` |
| `scripts/staging-target.mjs` | `7bc0b7b65a6870503894768f536c3ea334ba8afe089054f8a7850f1ba874f6b7` |
| `tests/fixtures/staging_class_entry.py` | `788b0342b88804abbe3a00fe8d82f96604a7d612acfcd706db17474c55eac678` |
| `.github/workflows/ci.yml` | `ad4a9e16246261b99297fdbd4b3be186bc5539c70ce22f31d0c169c9be670716` |
| `tests/staging-target.test.mjs` | `89608544cca16a25ea6f91e00b99c1f74538a548ceaa9bda3ebccd6a46498135` |
| `tests/browser/student-course-page.browser.test.mjs` | `fa78274317f8759169468e90b4c1d531352d66df0c868f9cfd88d35b65859df1` |
| `tests/browser/student-home.browser.test.mjs` | `40eff81536c8fdad9bc287fab699e177b3d6d1ba91ab720c0e762273ba0114c7` |
| `tests/fixtures/student-home-fixture.mjs` | `98bf28612bbc5526445e94b6a5439d526a61f1976d300790482a96c9e59478b5` |
| `tests/student-home-model.test.mjs` | `71dd132f5f4a36aa11765a2973218bdd2cfb92925396fcc1caf41c6ed07c9f8b` |

Later qualification must pin the actual reviewed code and result receipt. Eventual merge coordination/approval, exact merged-source CI, bounded public-source/equivalence verification and source-verified Notion synchronization are separate closure checkpoints. No future merge, public check or Notion publication is asserted; no new Notion record is prepared before an approved merge.

## Remaining limits

**Production QA not run (paused by owner).** No production QA dispatch or fresh signed-in hosted journey is included. The ten direct application consumers are mobile, teacher feedback, resource assignments, English Units 1–3 pilot reads and Chapters III–VI pilot reads. Sprint 14 actions/14D are not direct consumers of this correction; global build-metadata triggers are a separate concern. Existing read-only scripts already distinguish active/baseline states and do not assert the false availability; no obsolete locators need changing. Dependency/workflow gates pass. New native controls and connected v12 cover the changed gate. Recommend a targeted manual affected journey only when John authorizes production QA.

This remains a bounded synthetic two-school sequence, not completion of every learning format or the whole class journey. Email invitation acceptance, response-loss recovery, personal legacy setup, broader formats, whole-class usability and the original unexplained Home warning remain open. It does not close Sprint 16.5, activate I-2 or qualify real learner assessment validity.

Owner usability acceptance: not given.
