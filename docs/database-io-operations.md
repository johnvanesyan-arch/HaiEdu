# Database I/O checks and scoped verification

Use `scripts/sql/disk-io-health.sql` for routine read-only observations. Compare
two samples with the same `stats_reset`; `temp_bytes` is cumulative traffic, not
space waiting to be deleted. These counters do not prove row preservation.

When a counter delta warrants query-level investigation, run
`scripts/sql/disk-io-query-counters.sql` once and retain the numeric result. It
uses `extensions.pg_stat_statements(false)`, omitting full query text. A `LIMIT`
or `left(query, ...)` on the ordinary view still materializes all stored SQL
internally, which can spill on a small instance. Keep known query text locally
and resolve fresh text only when it is necessary. No diagnostic here resets
statistics, vacuums, writes application data or creates a recurring job.

## Preservation checks

First determine the affected relations and rows, including triggers, dependent
services and explicit release requirements. Reuse one verified baseline for the
same bounded operation and snapshot, and verify its intended postconditions
once. Do not repeat database-wide fingerprints after each read-only diagnostic.
Concurrent writes and changed source/definitions invalidate earlier evidence;
elapsed time alone never establishes that a baseline is current.

The offline generator `scripts/build-scoped-preservation-check.mjs` accepts an
explicit scope manifest and prints read-only SQL. It scans each distinct scope
once, computes each row's MD5 once, and shares the count/digest across duplicate
scope labels. Sorts contain fixed-width row hashes instead of entire JSON rows.
The digest is MD5 of the concatenated, sorted row MD5s; row multiplicity matters.
It must be compared with a baseline captured using that same algorithm.

```json
{
  "formatVersion": 1,
  "scopes": [
    {
      "name": "selected guide history",
      "schema": "public",
      "table": "remediation_guide_authoring_versions",
      "equals": {
        "guide_scope": "template",
        "guide_source_id": "00000000-0000-4000-8000-000000000001"
      }
    }
  ]
}
```

```sh
node scripts/build-scoped-preservation-check.mjs /path/to/reviewed-scopes.json
```

No database connection or credentials are accepted. Predicates support equality
to scalar values or SQL NULL. Use strings for exact decimals or integers outside
JavaScript's safe integer range; identifiers must fit PostgreSQL's 63-byte limit.
An explicit `"wholeTable": true` is required for
a whole-table scope. Review the generated SQL before executing it through the
usual authorized database tooling. Keep any sensitive scope identifiers private.

Release contracts that require preservation of every application table retain
that requirement. Supply all required scopes for such a release; replacing
required row checks with statistics, sampling or a smaller scope is not a valid
optimization. Historical applied SQL and its recorded fingerprints are immutable.
Provider/Auth/Storage preservation remains with the established runner; this
generator deliberately accepts only application `public`/`private` scopes.

## Findings on 5 December 2026

The two observed production cron jobs perform bounded rate-counter and
client-failure retention every 15 minutes, with their own seven-day history
retention. No scheduled database-wide fingerprint job was found. The expensive
fingerprints in retained history were operator/release verification statements;
this change supplies a more efficient path for future checks, rather than
claiming that a running fingerprint scheduler was disabled.

The admin guide-list optimization and its local evidence are recorded in
[the delivery note](admin-query-io-20261205.md). Full guide content remains a
selected-guide read; list browsing uses metadata and title only.

References: [PostgreSQL statement-statistics function](https://www.postgresql.org/docs/17/pgstatstatements.html#PGSTATSTATEMENTS-FUNCS),
[Supabase query optimization](https://supabase.com/docs/guides/database/query-optimization).
