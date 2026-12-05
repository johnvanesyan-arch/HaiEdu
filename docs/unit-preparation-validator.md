# HaiEdu unit preparation validator

Reusable preparation procedure and offline evidence validator: [start here](../tools/unit-preparation/README.md), [mandatory runbook](../tools/unit-preparation/UNIT-PREPARATION-RUNBOOK.md), [evidence format](../tools/unit-preparation/EVIDENCE-FORMAT.md).

This reference contains 41 gates across sources, authoring/review, focused backend verification, preparation, publication readiness and release closure. Audit the current unit's existing work before repeating checks. Bind actual files/receipts and show the gate ledger and validation report. Missing or stale required evidence remains blocked. No report confers educational correctness, human specialist validation or production authority.

Run from a checkout containing this reference:

```sh
python3 tools/unit-preparation/validate_unit_preparation.py template --out unit-manifest.json
python3 tools/unit-preparation/validate_unit_preparation.py fingerprints --manifest unit-manifest.json --root /path/to/evidence
python3 tools/unit-preparation/validate_unit_preparation.py validate --manifest unit-manifest.json --root /path/to/evidence --phase preparation --report report.json
```

49 standalone adversarial tests passed against fictional fixtures. The Unit6 starter is intentionally pending; it is not an assessment of work in another chat. The tool performs no network, project tests, production SQL, browser journey or GitHub Actions.

Published as a durable reference branch. It is not merged into main, added to AGENTS.md or installed as a CI/publication enforcement hook. Existing project instructions and exact-unit approvals remain authoritative. Recordings stay deferred and production QA remains paused unless explicitly authorized.
