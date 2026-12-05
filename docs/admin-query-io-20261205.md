# Admin query I/O reduction — 5 December 2026

Status: implemented for review; production deployment and exact-PR merge remain
pending. The user requested optimization of expensive admin reads and repeated
database-wide checks on `armenian-mastery-platform`.

## Change

The guide-list handler previously read `*` from
`remediation_guide_authoring_catalog_v`, carrying full runtime content, authoring
snapshots and reference metadata through joins, sorting and every response.
The page only uses the guide title and academic/lifecycle summary before opening
an editor, which already makes its own detail request.

A new service-only `security_invoker` view,
`remediation_guide_authoring_list_v`, exposes exactly those summary fields and
extracts the latest title before joining. The handler reads explicit columns
in 500-row database pages with a unique final ordering key, preserving the
complete list even beyond the API's default row cap. A failed page returns an
error rather than partial counts. An opened guide still retrieves full content
and its existing history/validation workflow. No browser asset changes are needed.

This is shared subject-neutral administration: all governed subjects, grades,
programmes, units and both skill/template scopes use the same query. The SQL
introduces no index, content/model activation or data rewrite.

The [operational runbook](database-io-operations.md) supplies lightweight health
and numeric query-statistic SQL and an offline scoped-preservation generator.
Duplicate scope labels share one scan and digest; each row hash is materialized
once and only narrow hashes are sorted. The existing historical release files
are retained. No scheduled database-wide fingerprint job was found to disable.

## Local verification

Isolated PGlite tests cover exact metadata/title parity with the original view,
multiple subjects and scopes, missing/null/empty/scalar authored titles, latest
version selection, service-only access, invoker RLS and unchanged detail reads.
Handler tests cover more than 1,000 guides, full/empty page boundaries, failed
pages, authorization and full editor payloads. Scoped-check tests exercise real
SQL, duplicate rows, changed rows, unrelated scopes, single-scan plans, NULLs and
quoted literals. These tests use synthetic data, not production records.

For 1,060 synthetic guides and a 1,000-row page with `work_mem=64kB`, the isolated
comparison returned 15,478,564 versus 1,034,504 response bytes (about 93% smaller),
and wrote 3,648 versus 374 temporary blocks (about 90% fewer). One observed plan
ran in approximately 62 versus 16 ms. These are fixture measurements, not a
production latency or disk-credit recovery guarantee. At the observed project setting of 2,184 kB, the same isolated fixture wrote
925 versus zero temporary blocks. Actual production improvement must still be
measured after the authorized release.

All 1,987 code tests passed with zero failures/skips; final focused handler/scope
checks (8), current view checks (7), and existing isolated Chromium checks (2)
also pass. Typecheck, SDK/teacher bundle parity, immutable web-asset/archive and
QA-trigger checks pass. The first dependency install used an unavailable default
cache path and the first archive check lacked a shallow parent; using a workspace
cache and fetching the missing parent resolved those setup failures. The native
checks used installed Chromium explicitly.

The real PostgreSQL 17.6 + Auth/Data API/Storage rehearsal changed only the new
view catalogue entry, preserved 191 table inventories and all 174 existing
synthetic rows, rolled back qualification, applied the fifth update through the
normal forward runner and verified a checked no-op on repeat. Real Data API
access succeeds for service-role and denies both anon and signed-in browser
roles. Owned containers are removed. [Sanitized evidence](evidence/admin-query-io-20261205.json).

The source checkout began at `db8e08758928058fd579489cf8ddc989e8c05829`.
Read-only deployed-source inspection found `manage-remediation-guides` version
16, `verify_jwt=true`, with the entrypoint and all three imported shared helpers
matching that source. Only this entrypoint changes; shared helper bytes stay
identical. Later deployment must recheck this bounded source inventory for drift.

## Deployment sequence for review

1. Pass exact-source CI and obtain the required PR/production change approval.
   Confirm no other agent is merging or releasing before the merge.
2. Confirm the existing catalog and deployed function still match the reviewed
   definitions. Apply only `20261205091018_admin_guide_list_io.sql` to the existing
   hosted project using its normal migration mechanism. The fresh-update plan
   is exclusively for owned local databases and cannot adopt the hosted project.
3. Verify the new view's owner, service-only grant, invoker flag and a bounded
   sample against original detail-derived summaries in one read-only snapshot.
4. Deploy only the reviewed `manage-remediation-guides` entrypoint with the three
   unchanged shared helpers, retaining `verify_jwt=true`; read back all four files.
5. Check unsigned/session/role denial controls and an authorized list/detail
   request, then compare lightweight I/O deltas during ordinary use. Do not run
   the full query-history view or database-wide fingerprints for these checks.

Rollback restores the previous entrypoint first. The additive, service-only view
can remain unused while a separately authorized removal is reviewed.

Production QA not run (paused by owner). Affected production QA: `sprint-15a3-authenticated-qa` (the unchanged
wrong-role/stale-session workflow whose trigger includes this entrypoint).
Catalogue consumers use summary fields on `list` and full content on `get`;
no browser source or locator changes. Fresh signed-in production
acceptance and deployed latency measurements have not been performed.

The repository's `AGENTS.md` requires explicit approval for the specific
production SQL/Edge change and for the exact PR merge. This record does not
assert deployment, merge, owner usability acceptance or a resolved disk warning.
