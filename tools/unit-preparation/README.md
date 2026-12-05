# HaiEdu comprehensive unit preparation validator

Use this package before a chat calls a unit prepared, publication-ready or released. It contains 41 versioned evidence gates, a practical runbook and an offline Python validator. Read `UNIT-PREPARATION-RUNBOOK.md` first, then `EVIDENCE-FORMAT.md` when wiring a real packet.

The validator checks actual file hashes, complete inventories, exact version/fingerprint coverage, individual option and typed-control results, dependency bindings and recorded review evidence. It rejects missing/stale evidence and explicit skips of required gates. It never calls an API, starts a database/browser, runs project tests, triggers GitHub Actions or writes to production.

## Use in the new chat

1. Read the current repository instructions and status, then the runbook. Show the gate ledger before proceeding.
2. Inventory the actual source files and preparation packet. Adapt their format through a documented, lossless source binding if necessary; do not modify immutable originals or manufacture observation receipts.
3. Bind actual files and complete source arrays in a manifest. Use the CLI below to obtain dependency and coverage fingerprints.
4. Validate the requested phase. Include the actual report and resolve required blockers before calling that phase complete.

```bash
python3 validate_unit_preparation.py template --out unit-manifest.json
python3 validate_unit_preparation.py fingerprints --manifest unit-manifest.json --root /path/to/evidence
python3 validate_unit_preparation.py validate --manifest unit-manifest.json --root /path/to/evidence --phase preparation --report report.json
```

Phases are cumulative: `sources`, `authoring`, `preparation`, `publication_ready`, `released`. Preparation does not require publication approval. Later publication gates require their own exact-unit authority and actual release evidence. Applicable recorded judgments remain necessary even when mechanical checks pass. There is no command that marks a gate complete for you.

Exit 0 means the requested phase's evidence is complete and internally consistent. Exit 1 means required evidence is blocked. Exit 2 means invalid inputs or an unsafe output request. Existing outputs are never overwritten.

## Included examples and tests

`unit6-PENDING.json` is an intentionally unfinished starter for Armenian Language 7 Unit 6 «Բայ», pp.125–174. It is expected to fail validation. It is not an audit of whatever the other chat has already done; populate a separate manifest from that chat's actual files and receipts.

`examples/synthetic/` demonstrates the complete format with fictional evidence. Its passing report is only a software contract example and grants no educational or production acceptance. `test_validator.py` tests missing evidence, substitutions, stale hashes, optional omissions, grading refusals, old question versions and execution bindings. It tests this validator only.

## Limits that matter

This is an evidence validator, not a semantic oracle or a security attestation. It cannot independently prove that a source was understood, a reviewer was truthful, an answer key is educationally correct, or a privately created receipt came from an external service. Every qualitative gate requires actual source/subject/language/semantic judgment and honest provenance; use raw tool/service receipts and independent review rather than back-filled success JSON.

The gate catalogue is pinned in the validator, and reports identify both source hashes. Do not remove gates, change the phase, replace actual evidence with synthetic examples or weaken assertions to obtain a green report. Missing dependencies remain blocked. Reuse only exactly qualified unchanged evidence with its original limitations; rerun only affected checks and mandatory release gates.

This portable package is not yet wired into repository CI or production publication services. Its required use is recorded in the handoff. No project code, scoring, schema, production settings or existing release was changed to create it. Unit 5 remains fully closed; recordings and production browser QA remain deferred/paused as previously agreed.
