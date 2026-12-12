# Sprint 18 managed Auth compatibility candidate — 12 December 2026

**Status: eight-group restricted-role local qualification passed; no production installation.** Supabase Support has closed the protected-owner execution route. This additive first-install candidate uses the documented normal-trigger boundary while retaining the original curriculum, learner-history and unfinished-work functions. Adopting its narrower privileged-maintenance guarantee requires John's decision before delivery is treated as complete.

## Provider decision and production state

In the reply supplied by John following ticket acknowledgement `SU-593843`, Supabase's AI support agent Sam declined provider execution, protected Auth ownership and per-project exceptions. Customers may create normal custom triggers on `auth.users` and `auth.sessions`, with application-controlled `SECURITY DEFINER` functions, `search_path=''` and fully qualified references. Support cannot enable ALWAYS on those provider-owned tables. Sources: [managed-schema restrictions](https://supabase.com/changelog/34270-restricting-access-on-auth-storage-and-realtime-schemas-on-april-21-2025), [Auth user data](https://supabase.com/docs/guides/auth/managing-user-data), and [Auth troubleshooting](https://supabase.com/kb/troubleshooting/dashboard-errors-when-managing-users-N1ls4A).

The published source remains `758063ca6f21a742f814b4a716f4753c2bd89046` in [PR #585](https://github.com/johnvanesyan-arch/HaiEdu/pull/585). [Required CI run 48995535139](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/48995535139) passed all five required jobs: Node 2,290/2,290, Chromium 1,234/1,234, institutional concurrency, PostgreSQL 17 and the aggregate Platform release checks. These are exact published-head results; they are not CI for this new local candidate. Earlier failures in the publication report remain historical evidence.

The corrected preview `dpl_7eQW6kAEKNzbtMpQK9wBy6HoqdFj` serves that source commit and byte-exact browser manifest `7b8ee6b8f3a909d0b29dae367ea3f54e823800a04806d5d3ac163324f9127d8f`. The manifest contains 30 pages, 149 assets and 278 inputs; the local retained inventory remains 1,308 assets and 80 manifests. Static preview readback does not establish signed-in usability or production acceptance.

Main and the last verified production aliases remain `d4052ce561c652e5eb6ad05990c78db64073aac5`; their most recent readback was before this local compatibility work. No merge, production SQL application, Edge deployment, Vercel production change, curriculum activation or learner migration has been performed. The old 969,770-byte guarded forward package and its before/after catalogue hashes apply to the stronger, blocked ALWAYS profile. They must not be reused as a qualified installer for this candidate.

Support's generic statement that no project changes were made does not specifically answer the separate request to withdraw the accidentally included diagnostic-access consent. Whether access was created, used or revoked remains unconfirmed. No further support message or account-setting change is part of this candidate.

## Exact scope and changed guarantee

The shared core remains subject-neutral. Both Auth relations are platform-wide consumers; no subject, school, learner role or course gets a privileged path.

| Surface | Candidate behavior |
| --- | --- |
| Original twelve standalone installers and coordination fragment | Preserved byte for byte |
| Transition installer input, seventh of twelve | Derived additive replacement; caller supplies one transaction |
| Runtime function declarations, bodies, settings and ACL text | All 53 preserved exactly in the derived transition input |
| Six coordination triggers on Auth users/sessions | Ordinary `O` mode: fire in origin/local mode |
| 309 coordination triggers on 103 application relations | Retain ALWAYS mode |
| Thirteen additional application guards | Retain ALWAYS mode |
| Existing Auth guard names, owner drift or missing TRIGGER privilege | Refuse; never drop, replace, adopt or change Auth ownership |
| Auth writes while a curriculum transition holds the incompatible gate | Retain conservative refusal/rollback; no promise that concurrent Auth succeeds |
| Auth writes in `session_replication_role=replica` | Outside the guarantee: ordinary guards are skipped |
| Provider-owner DDL, disabled triggers or privileged maintenance | Trusted maintenance boundary; no protection claimed |

The existing guard functions already meet the documented `SECURITY DEFINER` and empty-search-path pattern. Curriculum coordination and unfinished-work state remain in private application tables. No new Auth state, role membership, application runtime body, browser build, Edge bundle, permission escalation or content activation is introduced.

The source-only independent automated review found no material defect. It verified the three insertions against the original transition input, all original source pins, all 53 function declarations and the mode/type/count assertions. The source review is not a database execution or hosted-role qualification.

The hosted connection previously established TRIGGER authority without Auth-owner membership. A fresh bounded read-only retry also established SELECT and UPDATE on at least one column of each Auth relation for `postgres`, as required by the existing `FOR SHARE` checks. A further read-only check established DELETE on both relations; the fixture models only the session DELETE needed by the existing privacy purge at `supabase/baseline/schema.sql:6513`. It does not grant fixture `postgres` Auth-user DELETE, INSERT or table-wide UPDATE. The preceding broader query timed out and supplies no negative result. Exact hosted column ACLs and complete target catalogue/installer transport remain unqualified; no hosted grant was changed.

## Reproducible local candidate

- [Generator](../scripts/build-managed-auth-transition.py), SHA-256 `771edc88beac3ac7e415881bbb5791d5bf750d1e7028a69eba38482e09fc3ef1`.
- [Generated transition input](../supabase/proposals/curriculum-transition/managed-auth-transition.sql), 286,298 bytes, SHA-256 `b47d05be63271ebf542b94aa9ccab7eebc2d084748dbdbcd2c7a0ac4c3b654f3`.
- [Manifest](../supabase/proposals/curriculum-transition/managed-auth-transition.manifest.json), SHA-256 `9966ff1bf8978d679dddc3f8e8860827083e75bdf44ae850ed6525d15f9ba311`.
- [Restricted-role fixture](../tests/fixtures/managed_auth_profile.py) and [owned integration runner](../tests/managed-auth-profile-integration.py); they accept no remote target or supplied credentials.

`python3 scripts/build-managed-auth-transition.py --check` verifies exact derivation and pinned inputs. SQL parsing covered 104 statements and 54 PL/pgSQL bodies, including five anonymous blocks. This is syntax/source evidence only.

The fresh local matrix covers restricted installation and rollback/refusal controls; actual GoTrue signup, profile creation, login, user lookup, refresh and MFA; held-transition/Auth refusal; session expiry and exact receipt recovery; normal prepared no-file erasure; runtime privilege denials; a privileged, rolled-back replica bypass control; source stability and owned cleanup. Its provider, catalogue and role results must be recorded separately from source-only checks. Fixture-control observations and seeding do not constitute ordinary runtime authority.

The final **attempt 6 passed eight of eight groups** in one complete execution. Fifty server-authorized connections from the owned GoTrue peer established the actual restricted Auth identity. Five runtime roles could not set replica mode; four API roles also could not disable Auth guards. The installer/refusal/late-rollback controls, exact 6 O/309 A/13 additional A catalogue, ordinary signup/admin creation/login/user lookup/refresh/MFA, held-gate rollback, controlled session expiry, two-school forward preservation, revoked-session denial, exact new-MFA-session receipt recovery and prepared no-file erasure passed. Final roles/catalogue matched their installed snapshots, actual Auth sessions were zero and owned cleanup completed. Natural late expiry, stale-preview behavior and uploaded-file journeys remain unchanged-source reuse rather than fresh cases.

Raw passing receipt SHA-256: `b19082a1663128f6ed0e89ebebf4ba2922018507eaa1e5c97fefa47cc0b38118`. The [bounded provider receipt](evidence/sprint-18-managed-auth-provider-20261212.json) retains assertions/executed pins and the bundle-manifest digest. The [acceptance ledger](evidence/sprint-18-managed-auth-ledger-20261212.json) separates fresh/reused evidence and failed prefixes. Executed fixture: `4bf3a9c0e88e8a26da192a2d68a9785a60c165691c396dfa1445fce52e8e31fa`; driver: `2cdd34dc6d7ff0b5dc81647549b38d0fbf90d9b9848680d5da04928cfd23f04b`. These were working-tree inputs on base `758063ca`, not a new remote CI head.

Earlier failed whole runs are retained separately: attempt 1 could not demote PostgreSQL's bootstrap superuser; attempt 2 refused broad system-object ownership reassignment; attempt 3 passed two groups and ordinary Auth calls before the idle-connection observation failed (pool cause unknown), and exposed container-name shadowing; attempt 4 refused Docker's lowercase missing-container response before installation; attempt 5 passed six groups before the fixture's missing session DELETE privilege blocked existing privacy cleanup. The harness defects were corrected, required privilege classes were checked read-only on the target, and exact owned-resource cleanup receipts were retained. Prefix counts are not pooled into the final total. No business body or assertion was weakened.

The fixture uses a fresh restricted application/deployment role and transfers only application-owned objects, leaving the retained bootstrap superuser NOLOGIN and outside the tested roles' membership/SET paths. Auth service identity is matched to its owned network peer in PostgreSQL connection authorization records. This qualifies the Auth, deployment and API paths described here; it does not establish that every other bootstrapped service, Storage connection or internal background process uses a restricted role. No uploaded-file or whole-environment least-privilege claim follows.

## Evidence reuse and remaining delivery gates

The [final conservation readback](evidence/sprint-18-managed-auth-conservation-20261212.json) compares 1,782 baseline paths: 1,776 remain byte-exact and six status summaries reconstruct their original bytes after removing the new callout. This includes twelve original SQL inputs, the coordination fragment, 16 canonical files, 124 prior report/evidence artifacts, 235 runtime inputs and all 1,308 retained assets/80 manifests. Current and executed candidate/test pins match. Existing [promotion](sprint-18-promotion-20261212.md), [history preservation](sprint-18-learner-history-20261207.md), [recovery](sprint-18-full-recovery-20261212.md), [capacity](sprint-18-cohort-capacity-20261212.md), file erasure, SDK and browser evidence is reusable only at demonstrated unchanged source boundaries. It supplies no new managed-role Auth, uploaded-file, full restore, throughput, classroom-capacity, hosted or replica-mode acceptance.

Before production delivery: obtain John's decision on the ordinary-trigger maintenance boundary; qualify the exact target and prepare a new guarded package; publish the complete candidate once; pass all required CI at that exact head; follow the existing merge-concurrency rule; install the approved backend before exposing its frontend; deploy/read back every stale affected Edge consumer; then verify main CI and both production aliases. A READY preview does not replace these steps or the separate production Deployment Check. [AGENTS.md](../AGENTS.md) requires: "If a platform-wide change has an exception or cannot safely apply to an affected area, explain the reason to John and obtain his decision before treating the change as complete." The narrower replica-mode guarantee is treated as that exception; this is not a new human code-review requirement.

Remaining teacher/account/email/notification localization and human/language review stay deferred. **Production QA not run (paused by owner).** No production QA workflow or GitHub Actions was triggered by this local compatibility work. The previously denied repository-variable read remains unverified; do not infer its value. **Owner usability acceptance: not given.** No owner acceptance of the changed replica-mode boundary is recorded.
