# Local CI/monitoring cost audit — 7 December 2026

Record date: Asia/Yerevan. Local proposal only; no workflow changes. Read-only source audit at HaiEdu main `d4052ce561c652e5eb6ad05990c78db64073aac5`.
No Actions, tests, production reads, settings changes, pushes, PRs or merges were performed for this audit. Actual billing and dollar charges were not inspected.

- `.github/workflows/ci.yml:3–6` runs all required jobs on every PR update and each main push, including documentation-only changes and draft PRs. It currently has no concurrency rule. The two PR584 runs were the required reviewed-head and merged-main pair; neither was an obsolete overlapping run.
- `ci.yml:65–86` runs all native browser checks with a 30-minute job cap. `ci.yml:163–229` includes baseline/update qualification and ten disposable local staging journeys. Each staging journey recompiles bundles and builds its own isolated stack (`scripts/run-local-staging.py:70–78`). Workflow wall time is not total runner minutes or proof of a bill.
- All four prerequisite jobs and the aggregate release gate remain required (`ci.yml:302–317`; `scripts/check-release-readiness.mjs`). Removing the PR or main run, broad path skips, shrinking necessary timeouts or accepting missing jobs would weaken the present release contract.
- Production QA keeps its manual-only guard (`mobile-browser-qa.yml:43–45`, plus the other guarded acceptance workflows). Skipped workflow records do not establish executed production QA.
- The failure observer is hourly and also follows main CI (`failure-observer.yml:3–8`). With both alert layers enabled, hourly execution may start four short jobs. Main-CI events do not fetch public pages (`scripts/observe-production.mjs:22`) or private client summaries (`scripts/observe-client-failures.mjs:9`). Hourly public checks make six logical static-file reads, with one bounded confirmation on failure (`scripts/failure-observer.mjs:135–145`). The private exporter is capped at 16 KiB and five seconds (`scripts/observe-client-failures.mjs:16–23`). These protections and independent publication permissions should remain.
- An independent watchdog is still a retained monitoring gap (`docs/qa/failure-observer-20261116.md:34`); reducing existing observation to save cost would not close it.

## Future bounded proposal

After separate publication/Actions approval, add workflow-level cancellation only for superseded executions of the same PR:

```yaml
concurrency:
  group: ci-${{ github.event_name }}-${{ github.event.pull_request.number || github.run_id }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
```

The unique run ID for non-PR events preserves every main execution and avoids replacing queued main runs. All latest-head checks, release aggregation, pause guards and monitoring remain. Existing monitoring ignores PR/canceled CI (`scripts/failure-observer.mjs:76–88`).

This saves only superseded overlapping PR work. It would **not** eliminate the two required PR584 runs or their reviewed/main verification cost. No savings amount is claimed.

A later measured optimization could reuse content-addressed, hash-verified compiled function bundles within one CI job while retaining a new database, all assertions and owned cleanup for each journey. Preserve security/SDK/source identity; do not reuse mutable databases or suppress independent checks. This remains a proposal, not an implemented change.
