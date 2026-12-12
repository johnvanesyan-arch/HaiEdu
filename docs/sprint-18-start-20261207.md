# Sprint 18 — local hardening start

Record date: 7 December 2026, Asia/Yerevan. Application source: `d4052ce561c652e5eb6ad05990c78db64073aac5` (PR584 main). This is a local working change, not a merged or deployed release.

John selected Sprint 18 after deferring the remaining subject acceptance work, the usability audit and Sprint 17 pilot. Those gates remain deferred, not passed. Production QA stays paused and human review stays deferred. No push, PR, merge, workflow dispatch, production read/write or service/settings change is part of this slice.

## Evidence and first priorities

| Sprint 18 area | Evidence reused | Actual remaining gap / next useful work |
| --- | --- | --- |
| Database and private-file recovery (first slice) | [Fresh baseline](qa/fresh-database-baseline-20261114.md), [forward updates](qa/fresh-database-forward-updates-20261115.md), [completed historical rebuild dispositions](qa/historical-data-review-20261115.md) | Rebuilding empty structure does not recover learners/files. Run a paired data-and-file restore into a fresh owned local stack. Hosted BF-02 recovery remains separately unverified. |
| CI cost and release gates | PR584 reviewed-head and merged-main CI already passed; current `ci.yml` | Avoid new Actions usage. Prepare bounded proposals without changing the five required checks or monitoring. Wall time alone does not establish billing. |
| Monitoring and client error reporting | [Public observer](qa/failure-observer-20261116.md), [signed-in reporting activation and later build registrations](qa/client-failure-activation-20261117.md) | Independent watchdog and fresh signed-in capture are not established by public delivery/build registration. Keep current coverage; no provider purchase or activation in this slice. |
| Performance, database optimization and capacity | [Teacher performance measurements](teacher-performance.md) | Reuse scoped measurements; do not call them platform capacity or current real-classroom qualification. Define a bounded synthetic workload and budgets before a new load test. |
| Security and tenant regression | [Sprint 16.4 ledger and 39 isolated check groups](sprint-16-4-isolated-integration-20261206.md) | Reuse unchanged contracts. Add recovery-specific identity, private-file and reciprocal school denials in this slice. No whole-platform security certification. |
| Integrity and incident response | Existing immutable answer receipts, source/provenance guards and [backend deployment plan](backend-deployment-plan.md) | Make recovery prerequisites, failed-attempt preservation, verification and stop conditions explicit. Hosted incident authority, recovery point/retention and configuration/key recovery still need an operational decision/evidence. |
| Controlled rollout / rollback | Existing release/activation preservation checks; [browser asset rollback limits](qa/browser-build-20261105.md) | Static asset rollback is not database/Edge rollback. Qualify a bounded curriculum revision/reversal while retaining original learner evidence before claiming operational rollback. |
| Localization and Armenian review | [Sprint 9 accessibility/localization](sprint-9-ux-accessibility-localization.md), [approved rollover/localization policy](academic-year-rollover-localization-policy.md) | Audit current dictionary, error mapping and translation coverage first. Human language review remains deferred; no interface wording changes here. |
| Curriculum-change operations | [Versioning, provenance and release gates](sprint-11k-curriculum-versioning-provenance-release-gates.md), existing governed releases | [Local successor/reversal now passes](sprint-18-curriculum-reversal-20261207.md), including exact saved-work recovery. The readiness manifest blocks unmapped baselines/open work; the actual compatibility mechanism and retired learner archive remain open. Expert review stays deferred. |

The old provider backup-page sign-in wall is not evidence that backups are absent. This work makes no claim about provider backup availability, a production restore point or recovery completeness.

[The CI cost audit](qa/sprint-18-ci-cost-audit-20261207.md) records the unchanged triggers and a future obsolete-PR cancellation proposal. It would not eliminate the required PR584 reviewed-head/main pair. No billing amount or savings estimate is inferred, no workflow is changed, and this work triggers no GitHub Actions.

## Local recovery procedure

Run only the owned-local entry point:

```sh
python tests/local-recovery-archive-test.py
python tests/local-recovery-runner-test.py
python scripts/rehearse-local-recovery.py --evidence-dir /tmp/haiedu-recovery-evidence
```

Use the existing Python dependencies in `tests/requirements-fresh-baseline.txt`, Node dependencies and fixed local Docker socket. The runner accepts an evidence directory only; no existing project/container, remote Docker host, DSN, credential or imported backup is accepted. Public pinned component images may need downloading on an uncached machine. The runner is not wired into GitHub Actions.

1. Create a fresh owned PostgreSQL17.6 + pg_cron, Auth, Data API, file-backed Storage and local mail stack. Install the reviewed baseline and all four pinned forward updates. Use unchanged locally bundled Edge services to create four completed fictional Diagnostic/Practice sessions and eight answers in two schools. Upload two fictional private PDFs.
2. Stop all three provider services before the dump/archive. A fresh labeled Storage volume survives service stop but is removed with its owned stack. This avoids Docker's unsupported cgroup freezer and preserves a consistent offline file tree. Existing fixture callers retain their default tmpfs backend.
3. Export a custom PostgreSQL dump with ownership/ACLs and the entire physical Storage tree. Bind both to a strict manifest and an independently retained SHA256 seal. Refuse missing, mismatched, corrupted or unsafe artifacts before restore. Private backups, credentials, row hashes and physical paths remain temporary/private; only sanitized receipt summaries are publishable. The seal is an integrity check, not encryption or an authenticated offsite backup design.
4. Destroy the source database, containers, network and Storage volume. Only then create a separate fresh target with the same pinned provider versions and fresh local signing/role credentials. Validate the packet, restore the full dump transactionally under bounded locks/timeouts, and copy the physical file tree without reuploading objects.
5. Before serving requests, require equality of all table row multiplicities/IDs in the eight enumerated schemas, sequence state, schema/function/RLS/ACL/default-grant definitions, compared nonsecret role properties/memberships, extension versions, and physical file contents/UID/GID/mode. Repeat equality after normal provider startup. Repeat the existing standalone fixture's removal of its development-only authenticator grant before starting the Data API.
6. Sign in normally as the restored learners, read their original histories, deny foreign-school history/direct private file access, read exact private bytes via the service and verify the next identity value preserves a deliberate gap. Close test sessions. Remove both owned stacks/volumes, private backup packet and temporary credentials/bundles. Keep diagnostic logs private and retain any failed receipt as failed.

The eight compared schemas are `public`, `private`, `auth`, `storage`, `extensions`, `cron`, `haiedu_local_updates` and the disposable `haiedu_recovery_probe`. Cluster role passwords, server settings, provider configuration, encryption keys, WAL/PITR, hosted/S3 objects and real production data are outside this rehearsal. Any elapsed time is a local observation, not an agreed production RTO; no RPO is inferred.

## Local results

**Passed locally.** [The compact receipt](evidence/sprint-18-local-recovery-20261207.json) retains the full local receipt hash, exact runner hashes, all 38 bundled-function hashes and deduplicated input hashes, pinned images and both original failed-attempt summaries. The final runner files were unchanged throughout execution.

- Compared 196 tables / 508 rows across the eight enumerated schemas, six sequences, 231 relation definitions, 631 function definitions, 165 triggers, 15 enums and nine default-grant records. All row multiplicities and schema/security metadata match before and after provider startup.
- Six fictional Auth identities, two school contexts, four completed learning sessions and eight distinct answers survived source destruction. Both ordinary learner sign-ins recovered the exact original history; reciprocal foreign-school requests were denied. Two private PDFs match byte-for-byte while public/anonymous/learner direct file access is denied. The deliberate identity gap is preserved and the next insert returns 4.
- Source and target containers, networks and private Storage volumes were verified absent; temporary raw backups, credentials and runtime bundles were removed. Unknown Docker inspection errors do not count as proof of absence.
- 23 archive integrity/safety tests, eight destruction/target-refusal tests and eight existing baseline unit tests and 16 existing forward-update unit tests pass. The existing default tmpfs fixture passes all 18 real-provider, privilege and concurrency check groups; its full result is included in the compact receipt. The browser QA trigger guard passes. No required hosted CI or production acceptance was run.
- Final execution: 7 December, **01:42:25–01:44:02 Asia/Yerevan** (machine receipt preserves UTC and microseconds). The measured 47.326 seconds from target creation through verification describes this small local fixture only.

| Attempt / diagnostic | Actual outcome | Correction |
| --- | --- | --- |
| Rehearsal 1 | Failed at the ownership guard before export; source cleaned up | Docker's `--tmpfs` is recorded in `HostConfig.Tmpfs`, not `Mounts`. The guard now checks the configured temporary mount. |
| Separate local pause preflight | Docker explicitly refused pause because this environment has no cgroup freezer | Stop providers and use a fresh owned named Storage volume. No privileged/cgroup workaround was attempted. |
| Rehearsal 2 | Database/raw-file equality passed, then service readiness failed; stacks/backups cleaned up | Restart assigned new ephemeral loopback ports. Refresh the exact published mapping before health checks and further API requests. |
| Rehearsal 3 | All six end-to-end check groups passed, including post-restart equality, real Auth/Edge/Data API/Storage checks and verified cleanup | Final unchanged runner and compact receipt recorded. Earlier failures stay failed. |

The archive tests also exposed Python tar parsing's silent truncation of embedded NUL path bytes. The validator now inspects raw headers before parsing, rejects malformed paths and bounds extended-header sizes; the original case remains a negative control. Review tightened destruction checks so daemon/permission errors cannot masquerade as removed data. These are corrections to the new local harness, not claims of a production defect or a production fix.

Two current runbook paragraphs incorrectly said the application update plan was empty; both now link to its authoritative current list. The baseline SQL, seed, migration history, four update contracts, application source, browser assets, production QA scripts and workflows remain unchanged.

Sprint 18 and hosted BF-02 remain open. [The subsequent local curriculum reversal slice](sprint-18-curriculum-reversal-20261207.md) now verifies that narrow path and records the actual transition blockers. Next implementation: explicit compatibility mapping and open-work disposition without rewriting original results. Production recovery inventory/configuration, secure backup retention, provider/S3 restoration and agreed RPO/RTO still require their own bounded evidence; this local pass does not close them. No Notion release synchronization is claimed for this unpublished branch.

Production QA not run (paused by owner); affected production QA: none. Human review deferred; no SME, language or owner usability acceptance claimed.
