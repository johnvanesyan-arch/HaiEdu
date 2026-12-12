# Sprint 18 — programme-scoped APPLY protection

Record date: 11 December 2026, UTC. Unpublished local candidate on `codex/sprint-18-local-recovery-20261207`, base `d4052ce561c652e5eb6ad05990c78db64073aac5`. Production QA is paused; human review is deferred. No GitHub Actions, hosted target, push, merge, deployment or settings change.

Owner usability acceptance: not given

The configured owned-provider baseline passes **nine groups and 34 transition HTTP responses**. New APPLY uses programme coordination and an exact transaction write firewall in place of the earlier 105-table EXCLUSIVE fence. The demonstrated disjoint-programme student draft and teacher review can commit while A's outer APPLY transaction remains open. This is bounded functional qualification; no new 600-learner, latency, classroom-scale concurrency, SLO or rollout acceptance follows.

The [sanitized native receipt](evidence/sprint-18-programme-fence-provider-20261211.json) preserves the checks and all 55 runner/197 Edge source bindings. Its SHA256 is `982aaac5239dd1a2cfb8ce4ec0521a2c676885bc4e56abaeef1b86f464e14bb3`; the raw archived receipt is `45c1814af4c03bc76e6b7fe247b5f261740557c1f84a6a69e795cfca9e537967`. Ephemeral run/network labels are removed. The [source/evidence ledger](evidence/sprint-18-programme-fence-ledger-20261211.json) binds the final sources and retained attempts.

## Qualified protection

Participating writers acquire transaction gates before their original service work. APPLY exclusively owns its programme while sharing the global gate. Reviewed native writers share their programme; shared, unknown, unbound, routing and most deletion paths require global exclusion. Existing actor, tenant, MFA and business checks still run. The gate is exclusion, not authorization.

All original **105 protected relations** have **315 ALWAYS statement/before/after guards**, including the two provider Auth tables. The installed **76 service-entry prefixes** preserve original OIDs, owners, ACLs, settings, defaults and types. The reviewed row-routing policy classifies 70 relations as potentially native and 35 as global fallback; those counts do not mean every native operation was functionally exercised. Only two verified leaf deletions receive native treatment: saved response drafts and feedback drafts. Other deletions/routing remain conservative.

APPLY additionally has an exact own-transaction allowlist for intended rows, field changes, generated identities, timestamps and cardinalities. Unexpected protected writes default-deny even in another programme. Sealing clears row permits and mapping-link digests while retaining a scope/transaction marker that actively denies further protected writes through COMMIT. Only markers from older committed transactions are inert. Forcing constraints immediate does not reopen permission. Private gate/footprint tables are denied to runtime roles.

## What ran

- Actual schema/function upgrade preserves old row projections and the global-v1 reference kernel. Existing preview/CAS and old committed receipt replay survive. Entry/catalogue and existing-trigger metadata are checked on the owned provider.
- A valid native `tasks` entry retains programme-shared admission with **zero protected DML**; separate HTTP APPLY refuses while that transaction is open. The entry returns approved context tasks; this is not a paused/resumed save claim.
- With A's RPC returned and outer transaction deliberately held open, a disjoint B student's draft save and B teacher's normal review commit before A. An existing feedback draft is invalidated normally. Both A originals and latest B work survive forward/reverse; legitimate B progress changes the global reference history without invalidating the scoped-v2 APPLY.
- A never-activated successor R3 receives the exact actor/transaction-clock activation and two fresh mappings, then reverses durably with original two-school results intact. This does not qualify bootstrap activation without an existing source release.
- **13 direct vectors** refuse without application changes: shared/Auth writes, native A writes, deletion/routing, missing or legacy provenance, ON CONFLICT, MERGE, COPY, TRUNCATE and erasure. An A entry refuses before invalid original business context runs.
- **Seven uncooperative row-lock cases** return fixed busy before mutation, including the release-unit composite-FK parent. **Four post-RPC own-transaction cases** fully roll back, including constraints set immediate before RPC or forced after it. Three additional-trigger cases deny nested B writes, an undeclared audit event and a write after the candidate finalizer.
- An additive nine-second deferred timing trigger crosses an eight-second fixture Auth deadline at actual PostgREST COMMIT. HTTP 403 returns with full rollback and no receipt; existing triggers remain enabled. This controlled seam is excluded from performance evidence.

The same fictional learner shared across A and B still encounters the existing learner lock: the control admits B's programme gate, then reaches the fixture lock deadline and rolls both transactions back. No same-person availability improvement is claimed. Source/catalogue checks and owned cleanup pass; row permits are gone, the sealed marker denies further protected writes through COMMIT, and older committed markers remain inert.

## Digest and source compatibility

Public preview CAS payload, SHA and preview-history domains remain unchanged. The helper adds internal scoped data, preservation-history and authority digests. A private receipt `digest_version` distinguishes historical `global-v1` from new `scoped-v2` post/history meanings; the public receipt projection is unchanged. Scoped-v2 is the scoped projection plus mandatory coordination and all-105 own-write protection, not the old global history checksum.

Final generated SQL SHA256: `19f3d3c07b362dd42cda24cdc297ac9cea20a98f520129067b46dd995a823619`. Eight components match the generated candidate: 77 statements, 35 PL bodies and 39 static function definitions. Four of the 18 earlier definitions change; 14 remain exact after excluding comments/whitespace/source offsets. Schema/privileges and the complete RPC are not claimed source-equivalent. The 76 in-place service prefixes are a separate installed-catalogue assertion.

One shared Edge runtime input changes: exact `curriculum_transition_busy` maps to the existing sanitized governed-learning 503. The focused command in [the existing test file](../tests/governed-learning-runtime.test.mjs) passes two selected tests; its DB-backed test is not selected. Legacy answer/start paths are not qualified native routes here. The other 196 Edge inputs and all 260 browser inputs/141 assets/30 pages remain exact; browser build stays `060b92803dbc768762bdee6a94544d15c8162dcf9ef7cd5e226699cb516ed117`.

## Retained attempts and limits

Every attempt/source version is archived. Smoke attempt 1 exposed an actual installer delimiter/trailing-newline bug, which was fixed. Smoke attempt 2 was a catalogue-format comparison assumption. Smoke 3 passed four partial groups with qualification explicitly incomplete. Two full-run failures were R3 fixture presentation/row-existence assumptions; the corrected helper preserves an absent row. The final baseline passes all nine groups. These partial/failed groups are not added to the final total. No failed attempt is erased or reclassified as a full pass.

All transaction holds and timing seams are functional proofs, not natural lock intervals or latency samples. The qualifier covers this fixed baseline and demonstrated routes. Many session, answer, shared/Auth/configuration and erasure roots still conservatively exclude APPLY; same-person work and unrelated writers sharing other locked rows can contend. Preview/scoped capture may still scan global parent/orphan-key buckets. No coherent whole-transaction snapshot or general SERIALIZABLE isolation is promised. Trusted owner/catalogue/trigger maintenance remains outside the runtime protocol.

Earlier [APPLY-duration evidence](sprint-18-apply-fence-duration-20261210.md) and prior reports/receipts remain unchanged historical records. No broad npm, native UI, 600-tier or fifteen-minute file phase is rerun. Remaining native paths and capacity on this protocol are future qualification work; there is no automatic expansion. Real-content/SME decisions, UI/usability acceptance, hosted recovery, required CI and rollout remain open. Production QA stays paused and human review deferred.
