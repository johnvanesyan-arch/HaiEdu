# Phase 2 local release rehearsal

14 December 2026 · [Repair register](phase-2-repair-register-20261214.md#5-qualify-a-reproducible-release)

## Verified in this check

All five [focused tests](../tests/local-release.test.mjs) passed. The isolated PostgreSQL 17.6 run restored the database in a second cluster. All 218 table digests, 213 application table layouts and 625 routine definitions matched. The legacy inventory, three admission triggers, classroom navigation and teacher labels matched after restore. The SQL label also matched the Edge implementation. Browser QA trigger coverage passed.

Phase 2 checked the stages individually. [Phase 3](phase-3-integration-usability-20261214.md#verification) then passed all thirteen together on the Phase 2 checkpoint and expanded the compiled role checks on the updated build. See the [repair report](phase-2-platform-repairs-20261214.md) for the separate native Deno checks and open issues.

## Reproduce locally

From the project root, install the locked dependencies with `npm ci`. Full runs need Chromium for this Playwright version, the local Docker socket and cached `postgres:17.6` and `postgrest/postgrest:v14.1` images. The database fixtures use fictional records, local provider substitutes and isolated containers. They never pull images. The runner accepts no target or credentials.

| Command | Effect |
| --- | --- |
| `node scripts/check-local-release.mjs` | Check the historical plan, SQL inventory, SDK declarations, installed versions and staging inputs. Read only. |
| `node scripts/check-local-release.mjs --plan` | Verify and list the commands in order. |
| `node scripts/check-local-release.mjs --run` | Verify, run all thirteen stages in sequence and recheck the pins. Stops on the first error. Rebuilds the disposable `dist-web` directory. |
| `node scripts/check-local-release.mjs --refresh` | Regenerate only [the local candidate](../scripts/local-release-candidate.json) after reviewing a source change. Inspect the diff and repeat the checks. |

A new SQL file requires an explicit classification in [the checker](../scripts/check-local-release.mjs). Refreshing cannot add unclassified SQL or replace the historical plan. The two 02 steps in 18.5 and the jump to 05 in 26 are deliberate.

## What the checks establish

**R1 — Ordered upgrade.** The [ordered test](../tests/local-release-ordered.mjs) checks the original four updates, installs synthetic schools, then processes 37 pinned inputs. These comprise two Sprint 18 forward scripts, 34 files from 18.5 through 26 and the Phase 2 classroom reference repair. One of the 34 is a read-only legacy inventory. The test compares school records, student navigation and teacher labels across a restore into a second cluster. The [national rehearsal](../tests/national-full.mjs) separately repeats the Sprint 26 installation with populated records. The runner also calls both new handlers through local PostgREST fixtures and runs the year and beta browser journeys against compiled assets.

**R2 — SDK resolution.** [All 73 handlers](evidence/phase-2-offline-functions-20261214.csv) produced identical output hashes across two independent clean installations of the lockfile. The [comparison](../tests/local-release-bundles.mjs) also builds each graph twice in memory and compares the input hashes. The local resolver maps 39 major-only declarations to 2.118.0, retains nine explicit 2.118.0 imports and preserves 24 on 2.57.4. The remaining handler, `get-learning-context`, uses a new local package alias for its existing 2.95.0 pin. This preserves the original source declarations. All 46 services registered for the staging gateway matched the standalone bundles. The other 27 were packaged without exposing new staging routes.

These hashes describe test bundles with the local HTTP wrapper. Native and hosted Deno dependency resolution are independent. Confirm deployed SDK versions and the affected service inventory before a release. A source import of major version 2 still floats outside this resolver.

**R3 — Activation order.** The regression loads three dashboards before and after installing the actual year RPC. Enabling early returns 503. Once the backend and handler work, all three dashboards can open the school workspace. Turning discovery off restores each original dashboard response. The three installed admission triggers remain active independently of discovery. The [operator rehearsal](phase-2-admission-rehearsal-20261214.md) followed two known offers and verified their receipts across hiding and restoring the feature. A real pending-offer inventory and operator access still need verification.

**R4 — Operations.** The [enrollment worker](../tests/year-worker.test.mjs) and [recovery tests](../tests/year-provider-recovery.test.mjs) exercise bounded processing, interrupted work, retry and replay with local substitutes. Actual schedulers, provider delivery, incident ownership, monitoring and hosted recovery are deferred.

The runner is opt-in. Wiring this check into release automation, confirming project-specific settings and approving hosted changes are separate tasks. Production QA not run (paused by owner).
