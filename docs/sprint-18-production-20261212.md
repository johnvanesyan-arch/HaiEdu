# Sprint 18 production delivery, 12 December 2026 UTC

**The approved code is live on [haiedu.am](https://haiedu.am) and [www.haiedu.am](https://www.haiedu.am).** The deployment delivered curriculum compatibility and history safeguards, authenticated operator tools, programme-scoped learning, recovery and monitoring, MFA account isolation and the first Armenian interface changes. It activated no curriculum release and migrated no learners.

The [deployment receipt](evidence/sprint-18-production-20261212.json) records the verified database state, each Edge route and version, CI results, skipped workflows, production aliases and public response hashes. The [preparation report](sprint-18-release-20261212.md) and [managed Auth decision](sprint-18-managed-auth-20261212.md) retain the earlier blocked attempts and isolated test results.

## Database and function rollout

1. Eight read-only diagnostics matched the expected source. Five segments needed a read retry. These separate snapshots helped diagnose the earlier timeouts. Their results did not establish what caused the timeouts.
2. The complete [preflight](../supabase/releases/sprint-18-managed-auth/preflight-read-only.sql) finished in 10.137 seconds. It matched the pinned starting state, all six metadata groups and required execution authority. The same checks passed again immediately before installation.
3. Supabase recorded one forward migration, `20261212220100`, moving the ledger from 220 to 221 entries. The 973,732-byte installer matched the [release manifest](../supabase/releases/sprint-18-managed-auth/manifest.json). Readback returned `exact_managed_after` and matched all six metadata groups. A supplementary count query initially lacked a FROM clause (42703). Only the corrected SELECT was rerun. The installer ran once.
4. Eight batches of eight existing functions preceded a final five SQL-dependent routes. Of 71 active functions, 65 were updated and four were created. The new routes are `get-student-history`, `manage-baseline-compatibility`, `manage-curriculum-work` and `manage-curriculum-transition`. The last batch also updated `get-my-privacy`. The two unchanged functions, `get-client-failure-summary` and `record-client-failure`, retained their versions and artifact hashes.

The database readback counted six ordinary Auth guards, 309 coordination ALWAYS guards, thirteen other application ALWAYS guards and 78 technical entry bindings. The transition ledger and compatibility mappings were empty. The approved boundary excludes privileged replica-mode Auth writes and owner maintenance.

All 354 emitted file occurrences across the 69 affected functions matched source bytes. The 355th file supplied at upload, `_shared/types.ts` for `submit-answer`, contained only types and was absent from the runtime bundle. Gateway JWT verification stayed disabled only for `get-teacher-student`, `manage-supplementary-resources` and `get-client-failure-summary`. Rate mode was unchanged.

## Phase 5 publication and verification

[PR #585](https://github.com/johnvanesyan-arch/HaiEdu/pull/585) advanced main from `d4052ce5` to [`2934bd17`](https://github.com/johnvanesyan-arch/HaiEdu/commit/2934bd17a18d744d218f2c9b40130c005243430f). The merge tree exactly matches tested head `01f7915d`. All five jobs passed in [PR CI](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/49016690729) and [main CI](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/49033636949), including isolated Chromium, PostgreSQL 17, institutional concurrency, Node and the aggregate Platform release checks.

At 2026-12-12 22:49:02 UTC both aliases pointed to the [production deployment](https://vercel.com/kupershtokh-7785/armenian-mastery-platform/6Td9fwYDhNP2J229j5w53NTmP9MW). The apex domain redirected to www. Public reads from both names returned the merged commit in `release.json`. The manifest matched [build `7b8ee6b8`](../web-build/releases/7b8ee6b8f3a909d0b29dae367ea3f54e823800a04806d5d3ac163324f9127d8f.json) byte for byte, covering 30 pages, 149 assets and 278 inputs. The homepage, curriculum transition page and its JavaScript bundle also matched the manifest hashes. These are static checks. No manual promotion or domain assignment was performed. The [October Deployment Check record](evidence/vercel-deployment-check-verification-20261020.json) remains the basis for the persistent setting. The connector did not expose that setting for fresh verification.

## Production acceptance and remaining work

**Production QA not run (paused by owner).** The owner confirmed the Actions variable `PRODUCTION_QA_AUTORUN` was absent after the integration returned 403. The trigger audit passed. GitHub marked all 16 affected acceptance workflows skipped on the merge. No manual run was dispatched.

Affected suites cover chapters II–VI, English units 1–3, mobile, resource assignments, Sprint 14 actions, Sprint 14D analytics, Sprint 15A.3 authenticated closure, teacher feedback, teacher loading and teacher performance. When requested, prioritize the affected mobile, resource assignment and teacher flows for signed-in checks. The owner controls broader acceptance testing.

Teacher, account, email and notification localization remain open, along with human review and Armenian language and terminology acceptance. Content approval and curriculum activation still require separate decisions.

Owner usability acceptance: not given.
