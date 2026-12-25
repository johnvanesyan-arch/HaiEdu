# Future updates after the fresh database baseline

**5 December 2026 — fifth local update qualified; not deployed.** The new service-only invoker view narrows admin guide-list reads to metadata and title. The owned PostgreSQL 17.6 rehearsal preserves 191 table inventories and 174 existing synthetic rows, admits the service Data API and denies browser roles, then checks repeat application as a no-op. The catalogue advances `26105f35…` to `b9939071…`; exact hashes are in `plan.json`. This adds no index or application-data write. Hosted SQL and the paired Edge release remain pending. [Scope and evidence](../../docs/admin-query-io-20261205.md).

**1 December 2026 — fourth local update qualified; not deployed.** The Practice
skill-selection update changes only the existing launcher definition, preserves
all 152 prior application tables and keeps grants/RLS/schema unchanged. Its
qualified catalogue advances `6055705c…` to `26105f35…`; the actual hashes are
pinned in `plan.json`. It activates no content/model and resets no activity.
Hosted SQL/runtime/Edge release remains separately unapproved. See the
[implementation and evidence](../../docs/practice-skill-selection-20261201.md).

Historical review: owner-approved [PR490](https://github.com/johnvanesyan-arch/HaiEdu/pull/490) is merged and verified at `74128e40bc6f970398330a04f57ddab8c53870f2`; all five PR/main checks and three-domain static checks pass. The [dated review](../../docs/qa/historical-data-review-20261115.md) completes the pinned historical treatment and records nine setup requirements. Recovery and hosted adoption remain separate.

Status: [PR488](https://github.com/johnvanesyan-arch/HaiEdu/pull/488) is merged and verified at `1d65c1f9c476c9c3f9b89511b1d045090219b6dc`; all required PR/main checks and three-domain public static checks pass. See the [verified delivery and remaining gates](../../docs/qa/fresh-database-forward-updates-20261115.md).

This is the BF-20 **local qualification bridge**. It defines a separate, versioned
update list for databases created from the reviewed fresh baseline. It does not
adopt or modify an existing local/hosted database and is not a production deployer.
The committed list contains five locally qualified updates: BF-22 client-failure
reports, assignment activity, exact-number capability, Practice skill selection,
and the admin guide-list projection. The exact-number entry changes the item-type enum, function
definitions and admission/history guards; it provisions no content, assessment
policy, release binding or learner data. Its local qualification is separate from
production application, which has not been authorized or performed. This list qualifies fresh local
databases; it does not itself deploy either entry. The separate, explicitly
approved production application of assignment activity is recorded as hosted
migration `20261125042609` in the [verified release](../../docs/assignment-activity-release-20261125.md).
The local qualification bridge has not adopted or deployed to the hosted database. The two
synthetic examples used by tests are created in a temporary directory and removed.

## Rules

1. Preserve the original 208 source migrations, archived operation, 218 recorded
   production entries, baseline schema, technical defaults and source crosswalk.
   Never replay those files after the snapshot or mark them applied in a new
   Supabase migration ledger. `supabase db push/reset/repair` on the old directory
   is not this workflow.
2. Append each future update to `plan.json` with a unique increasing timestamp ID,
   exact SQL SHA-256, required starting/resulting catalogue hashes, explicit data
   prerequisites and a preservation policy. Both SQL bytes and the entire entry
   become immutable after application. An unlisted file, broken chain, changed
   historical file, unknown applied update or unexpected schema stops the run.
3. Create a new owned local stack and install the pinned baseline and four technical
   policies. Record its **actual baseline origin**, not fictional historical runs.
   The private local receipt schema is separate from Supabase's migration history
   and inaccessible to browser/service roles.
4. Apply only the pending suffix. One transaction and an advisory lock cover the
   whole pending batch, including its receipts. Data prerequisites and resulting
   catalogues are checked before committing. Failure rolls back transactional
   schema/data changes and receipts. A repeat is a checked no-op; an older plan or
   altered applied entry is refused. Competing runners are refused rather than
   queued silently.
5. Preserve every existing row's original column values and multiplicity in
   `public`, `private`, `auth` and `storage`. New columns/rows can be added. Hashes
   stay in memory; row contents never enter the evidence report. Table locks prevent
   background writes from being mistaken for update damage. Post-update real Auth,
   Data API and Storage checks separately verify the tested access boundaries.

This v1 contract supports transactional updates that preserve existing rows.
Enum changes may append a label to an explicitly named application enum;
renaming labels, positioning them before/after existing labels, and altering
provider or unqualified enums are refused.
Intentional data rewrites/deletions, provider settings/schemas, cron jobs, external
effects, procedural blocks, transaction control and adoption of hosted/existing
databases require a separately reviewed extension or deployment plan. PostgreSQL
sequence increments can leave gaps after rollback; this is not a full data/Storage
recovery mechanism. The statement checks catch accidental misuse; reviewed SQL is
trusted code, **not sandboxed untrusted input**. No hosted target is selectable.

## Validate and rehearse

Use the pinned Python requirements and Docker setup from
[`../baseline/README.md`](../baseline/README.md).

```sh
python scripts/rehearse-fresh-updates.py
python scripts/inventory-historical-data-effects.py --check
python scripts/check-historical-data-review.py
python tests/historical-data-review-unit.py
python tests/fresh-data-requirements-integration.py --evidence-dir /tmp/haiedu-fresh-data-tests
python tests/fresh-update-unit.py
python tests/fresh-update-integration.py --evidence-dir /tmp/haiedu-update-tests
python scripts/rehearse-fresh-updates.py --rehearse --evidence-dir /tmp/haiedu-update-plan
```

The validation-only command opens no database. Rehearsal creates and removes its
own PostgreSQL 17.6, GoTrue, PostgREST, Storage and mail-catcher components. It accepts
no DSN, project ref, existing container or remote Docker host. Evidence is limited
to safe counts, hashes and refusal reasons; keep `private-diagnostics/` private.
This retains the earlier real-component qualification boundary, not full Supabase
CLI parity, hosted provider equivalence, classroom capacity or production QA.

## Preparing an actual future update

1. Inspect the existing schema and consumers; define the bounded change and its
   data prerequisites. Generate a new SQL filename using the installed Supabase
   CLI's discovered `migration new` command **in an isolated scratch workspace**,
   then place the reviewed file under `supabase/updates/sql/`. Do not append to the
   preserved historical directory. No actual update file is introduced by this PR.
2. Qualify the SQL against the pinned starting state and relevant synthetic data.
   Review the complete resulting catalogue, including privileges, RLS, functions,
   triggers and views, then commit its hash in the appended plan entry. Do not
   automatically accept whatever schema the candidate happens to produce.
3. Add purpose-specific preservation/access tests. Each `requiredData` entry names
   a `public`/`private` table, a nonempty map of column/value matches and a positive
   minimum count. Missing governed configuration is a stop, not permission to copy
   live content or replay old migrations.
4. Pass the required fresh-install, forward-update and existing CI checks. Obtain
   the usual exact-PR merge approval. Hosted release/recovery/coordination checks
   remain separate; this local runner cannot perform that release.

## Historical data effects

`historical-data-inventory.json` is a deterministic, non-executing inventory of all
209 pinned source/operation files. It identifies explicit DML targets, executable
statements and structural operations that may affect data, without literal values
or SQL bodies. 79 files contain explicit data writes and 66 contain executable
statements needing semantic review; those sets overlap. The crosswalk retains all
218 production records. This narrows review; it does not prove the effects of
dynamic SQL, triggers, procedural/function bodies or production-only operations.

The subsequent [historical review](historical-data-review.json) completes fresh-rebuild
dispositions for all 209 sources and 218 recorded entries. It follows procedural,
helper/trigger, dynamic and data-dependent effects and reconciles 186 normalized
matches, seven recorded variants and 25 recorded-only/alias entries. No historical
replay is authorized. CI checks this record's coverage and fingerprints; it does
not repeat the semantic review or retrieve private SQL. See the [method, findings
and qualification boundary](../../docs/qa/historical-data-review-20261115.md).

Only the four reviewed actor-rate policies remain automatic technical defaults.
The [fresh-feature requirements](fresh-data-requirements.json) explicitly cover MCQ
activation, two empty private buckets, governed programmes/policies, target runtime
bindings, accounts/history, scheduling and provider/file setup. Schools, content,
approvals and learner work keep their governed provisioning/recovery paths. See the
[data dispositions](../baseline/data-dispositions.md). BF-02 recovery, hosted
qualification/adoption and production automation remain separate work; a review of
historical operations does not establish current production data completeness.

The Supabase docs were consulted for migration-history and seed semantics. Their
normal `db pull` workflow can write the remote ledger, so it is intentionally not
used for this preservation task. The September 2026 PostgreSQL 17.11 upgrade notice
also describes extension/index compatibility work; this delivery retains the
existing isolated 17.6 fixture and makes no provider-upgrade claim or live change.
