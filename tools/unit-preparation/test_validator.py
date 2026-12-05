#!/usr/bin/env python3
"""Offline adversarial tests. ALL fixtures are synthetic, never real unit evidence.

Only the standalone validator is imported. No project tests, network, database,
browser, Git command, external service or production operation is performed.
"""
from __future__ import annotations

import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest


HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location(
    "haiedu_evidence_validator", HERE / "validate_unit_preparation.py"
)
ENGINE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(ENGINE)
CATALOG = ENGINE.json_load((HERE / "gate-catalog.json").read_text())
NOTICE = "SYNTHETIC VALIDATOR TEST ONLY; this is not real unit evidence."


class SyntheticPacket:
    """A mechanically complete, explicitly fictional preparation packet."""

    def __init__(self, root):
        self.root = Path(root)
        self.manifest = ENGINE.template(CATALOG)
        self.manifest["unit"] = {
            "id": "SYNTHETIC-UNIT-NOT-REAL", "subject": "fixture",
            "grade": "fixture", "title": NOTICE, "profile": "learning_only",
        }
        self.manifest["contract"] = {
            "configuredModes": ["practice"], "deferred": ["recordings"],
            "unassessedOutcomes": ["SYNTHETIC-O1", "SYNTHETIC-O2"], "notice": NOTICE,
        }
        self.documents = {
            role: {"notice": NOTICE, "role": role, "sourceObservation": role}
            for role in ENGINE.ROLES
        }
        for role in ENGINE.ROLES:
            self.manifest["artifacts"][role] = {
                "role": role, "path": role + ".json", "sha256": "0" * 64,
            }
        questions = [
            {"id": "Q-CHOICE", "version": 1, "grading": "option",
             "prompt": "SYNTHETIC: select alpha", "options": ["alpha", "beta"]},
            {"id": "Q-FINITE", "version": 1, "grading": "finite",
             "prompt": "SYNTHETIC: enter one", "key": "1"},
            {"id": "Q-FINITE", "version": 2, "grading": "finite",
             "prompt": "SYNTHETIC: enter two", "key": "2"},
            {"id": "Q-HUMAN", "version": 1, "grading": "human",
             "prompt": "SYNTHETIC: explain a fictional decision"},
            {"id": "Q-UNGRADED", "version": 1, "grading": "ungraded",
             "prompt": "SYNTHETIC: optional reflection"},
        ]
        self.documents["content"].update({
            "questions": questions,
            "guides": [{"id": "G1", "version": 1, "body": NOTICE}],
            "outcomes": [
                {"id": "SYNTHETIC-O" + str(index), "version": 1, "literal": NOTICE,
                 "nationalRefs": [{"artifact": "national_framework",
                                   "locator": "SYNTHETIC national section " + str(index),
                                   "relation": "editorial_partial", "rationale": NOTICE,
                                   "limits": "Fictional partial link; no educational claim"}],
                 "subjectRefs": [{"artifact": "subject_standard",
                                  "locator": "SYNTHETIC subject section " + str(index),
                                  "relation": "editorial_partial", "rationale": NOTICE,
                                  "limits": "Fictional partial link; no educational claim"}]}
                for index in (1, 2)
            ],
            "components": [{"id": "C1", "version": 1, "outcome": "SYNTHETIC-O1"}],
            "templates": [{"id": "T1", "version": 1, "body": NOTICE}],
            "texts": [{"id": "TXT1", "version": 1, "body": NOTICE}],
            "controls": [],
        })
        for question in questions:
            if question["grading"] != "finite":
                continue
            for category, correct in (("positive", True), ("negative", False)):
                fields = {"answer": question["key"] if correct else "wrong"}
                self.source("controls").append({
                    "id": "CTRL-%s-%s" % (question["version"], category),
                    "version": 1, "questionId": question["id"],
                    "questionVersion": question["version"],
                    "questionSha256": ENGINE.digest(ENGINE.canonical(question)),
                    "category": category, "expectedCorrect": correct,
                    "expectedScore": 1 if correct else 0,
                    "expectedSchemaVersion": "synthetic-answer-v1",
                    "input": fields,
                    "executed": {"schemaVersion": "synthetic-answer-v1",
                                 "fields": copy.deepcopy(fields)},
                })
        observations = {}
        for gate in CATALOG["gates"]:
            observations[gate["id"]] = {
                check: {"notice": NOTICE, "gate": gate["id"], "check": check,
                        "observed": "Fictional fixed observation for " + check}
                for check in gate["checks"]
            }
        self.documents["local_run"].update({
            "observations": observations, "passed": True,
            "originalReceipt": {"notice": NOTICE, "scope": "same fictional unit"},
        })
        self.documents["review"]["reviewer"] = {
            "kind": "automated", "identity": "synthetic fixture generator",
            "method": "Fictional deterministic fixture construction; no SME review",
            "keyAccess": "visible", "limitations": [NOTICE, "No real judgments"],
        }
        self.rebuild_inventory()
        self.make_receipts()
        self.make_gates()
        self.seal()
        self.bind()

    def source(self, kind):
        return self.documents["content"][kind]

    @staticmethod
    def ref(artifact, pointer):
        return {"artifact": artifact, "pointer": pointer}

    def rebuild_inventory(self):
        """Refresh source declarations after an intentional coherent fixture edit."""
        for kind in ENGINE.KINDS:
            declared = []
            for index, source in enumerate(self.source(kind)):
                base = "/%s/%s" % (kind, index)
                row = {"id": source["id"], "version": source["version"],
                       "sha256": ENGINE.digest(ENGINE.canonical(source)),
                       "identityPointer": "/id", "content": self.ref("content", base)}
                if kind == "questions":
                    row["grading"] = source["grading"]
                    row["requiresControls"] = source["grading"] == "finite"
                if kind == "controls":
                    for field in ("questionId", "questionVersion", "questionSha256",
                                  "category", "expectedCorrect", "expectedScore",
                                  "expectedSchemaVersion"):
                        row[field] = copy.deepcopy(source[field])
                    for field, hash_key in (("input", "inputSha256"),
                                            ("executed", "executedSha256")):
                        row[field + "Content"] = self.ref("content", base + "/" + field)
                        row[hash_key] = ENGINE.digest(ENGINE.canonical(source[field]))
                declared.append(row)
            self.manifest["inventory"][kind] = declared
            self.manifest["inventoryBindings"][kind] = {
                **self.ref("content", "/" + kind), "idPointer": "/id",
                "versionPointer": "/version",
            }

    def make_receipts(self):
        receipts = self.documents["local_run"]
        for kind in ("questions", "guides", "controls"):
            receipts[kind + "QA"] = [
                {"id": row["id"], "version": row["version"],
                 "fingerprint": row["sha256"], "passed": True}
                for row in self.manifest["inventory"][kind]
            ]
        receipts["optionCases"] = [
            {"questionId": question["id"], "version": question["version"],
             "optionId": option, "passed": True}
            for question in self.source("questions") if question["grading"] == "option"
            for option in question["options"]
        ]
        receipts["gradedControls"] = [
            {"id": row["id"], "version": row["version"],
             "questionId": row["questionId"], "questionVersion": row["questionVersion"],
             "questionSha256": row["questionSha256"],
             "validationRefused": False, "actualCorrect": row["expectedCorrect"],
             "actualScore": row["expectedScore"],
             "inputSha256": row["inputSha256"],
             "executedSha256": row["executedSha256"]}
            for row in self.manifest["inventory"]["controls"]
        ]
        receipts["SemanticDispositions"] = [
            {"id": row["id"], "version": row["version"],
             "questionSha256": row["sha256"],
             "disposition": "intentional_practice_variant", "rationale": NOTICE,
             "demandProfile": {
                 "scenario": "SYNTHETIC fictional scenario for " + row["id"],
                 "solutionSteps": ["SYNTHETIC fixed fixture step"],
                 "inference": "SYNTHETIC inference observation only",
                 "answerReasoning": "SYNTHETIC key or reviewer rationale only",
                 "distractorReasoning": "SYNTHETIC option rationale or no-option rationale",
                 "illustration": "SYNTHETIC no-image fixture rationale",
             }, "nearestMatches": [],
             "noNearestRationale": NOTICE + " Fictional frozen bank has no nearest match."}
            for row in self.manifest["inventory"]["questions"]
        ]

    def make_gates(self):
        for gate in CATALOG["gates"]:
            row = self.manifest["gates"][gate["id"]]
            row.update(status="complete", note=NOTICE, bindings={}, covers={})
            if gate.get("review"):
                row["reviewer"] = copy.deepcopy(self.documents["review"]["reviewer"])
            for check in gate["checks"]:
                observation = self.documents["local_run"]["observations"][gate["id"]][check]
                ref = {**self.ref("local_run", "/observations/" + gate["id"] + "/" + check),
                       "op": "equals", "expected": copy.deepcopy(observation)}
                if check in gate.get("sets", {}):
                    kind = gate["sets"][check]
                    ref = {**self.ref("local_run", "/" + kind + "QA"),
                           "op": "inventory_ids", "kind": kind,
                           "hashPointer": "/fingerprint"}
                elif gate["id"] == "I02" and check == "every_choice_option":
                    ref = {**self.ref("local_run", "/optionCases"), "op": "option_cases"}
                elif gate["id"] == "I03" and check == "actual_grades_vs_expected":
                    ref = {**self.ref("local_run", "/gradedControls"), "op": "graded_controls"}
                elif gate["id"] == "S05" and check in (
                        "per_outcome_national_links", "per_outcome_subject_links"):
                    ref = {**self.ref("content", "/outcomes"), "op": "outcome_links",
                           "versionPointer": "/version"}
                elif gate["id"] == "R04" and check == "meaningful_disposition":
                    ref = {**self.ref("local_run", "/SemanticDispositions"),
                           "op": "semantic_dispositions"}
                row["checks"][check] = [ref]
        self.set_applicability()

    def set_applicability(self):
        applicable = {
            "supplementary": bool(self.source("templates") or self.source("texts")),
            "typed": any(q["grading"] == "finite" for q in self.source("questions")),
            "assessed": self.manifest["unit"]["profile"] == "assessed",
        }
        for gate in CATALOG["gates"]:
            if gate.get("when"):
                row = self.manifest["gates"][gate["id"]]
                row["status"] = "complete" if applicable[gate["when"]] else "not_applicable"
                row["note"] = NOTICE + " Condition: " + gate["when"]

    def seal(self):
        for name, document in self.documents.items():
            raw = ENGINE.canonical(document) + b"\n"
            (self.root / (name + ".json")).write_bytes(raw)
            self.manifest["artifacts"][name]["sha256"] = ENGINE.digest(raw)

    def bind(self):
        validator = ENGINE.Validator(self.manifest, self.root, CATALOG)
        validator.prepare()
        for gate in CATALOG["gates"]:
            row = self.manifest["gates"][gate["id"]]
            row["bindings"] = {group: validator.groups[group] for group in gate["groups"]}
            row["covers"] = validator.expected_coverage(gate)

    def refresh(self):
        self.seal()
        self.bind()

    def coherent_source_edit(self):
        self.rebuild_inventory()
        self.make_receipts()
        self.set_applicability()
        self.refresh()

    def report(self, phase="preparation"):
        validator = ENGINE.Validator(self.manifest, self.root, CATALOG)
        validator.prepare()
        return validator.report(phase)


class ValidatorAdversarialTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="haiedu-synthetic-tests-")
        self.addCleanup(self.temp.cleanup)
        self.packet = SyntheticPacket(self.temp.name)

    def blocked(self, fragment, phase="preparation"):
        # A validator crash is a test error, never accepted as a blocked result.
        result = self.packet.report(phase)
        self.assertFalse(result["passed"], result)
        self.assertIn(fragment, "\n".join(result["blockers"]))
        return result

    def test_complete_synthetic_preparation_is_explicitly_limited(self):
        result = self.packet.report()
        self.assertTrue(result["passed"], result["blockers"])
        self.assertEqual(len(result["gates"]), 33)
        self.assertIn("Does not establish educational correctness", result["meaning"])
        self.assertTrue(result["qualitativeReviewStillRequiresActualJudgment"])
        self.assertTrue(all(value is False for value in result["sideEffects"].values()))
        self.assertEqual(result["counts"]["questions"], 5)

    def test_all_41_gates_have_distinct_fixed_observations_and_all_roles_are_hashed(self):
        self.assertEqual(len(CATALOG["gates"]), 41)
        self.assertEqual(set(self.packet.documents), set(ENGINE.ROLES))
        for gate in CATALOG["gates"]:
            checks = self.packet.manifest["gates"][gate["id"]]["checks"]
            self.assertEqual(set(checks), set(gate["checks"]))
            self.assertGreaterEqual(len({refs[0]["pointer"] for refs in checks.values()}), 2)
        for artifact in self.packet.manifest["artifacts"].values():
            raw = (self.packet.root / artifact["path"]).read_bytes()
            self.assertEqual(artifact["sha256"], ENGINE.digest(raw))
            self.assertIn("SYNTHETIC", json.loads(raw)["notice"])

    def test_preparation_needs_no_publication_authority(self):
        del self.packet.manifest["artifacts"]["authority"]
        self.packet.manifest["gates"]["U01"]["status"] = "pending"
        self.assertTrue(self.packet.report()["passed"])
        self.blocked("Missing, pending or blocked gate", "publication_ready")

    def test_sources_phase_can_bind_actual_empty_question_and_guide_arrays(self):
        for kind in ("questions", "guides", "components", "controls", "templates", "texts"):
            self.packet.documents["content"][kind] = []
        self.packet.coherent_source_edit()
        result = self.packet.report("sources")
        self.assertTrue(result["passed"], result["blockers"])
        self.assertEqual(result["counts"]["questions"], 0)
        self.assertEqual(result["counts"]["guides"], 0)

    def reused_gate(self):
        row = self.packet.manifest["gates"]["S02"]
        row["status"] = "reused"
        row["reuse"] = {
            "reason": "Synthetic identical source reuse test", "originalScope": "same fictional unit",
            "unchangedInputs": "Exact bound fixture file hashes and unit scope",
            "originalLimitations": [NOTICE], "rerunPerformed": False,
            "originalEvidence": {**self.packet.ref("local_run", "/originalReceipt"),
                                 "op": "equals", "expected": copy.deepcopy(
                                     self.packet.documents["local_run"]["originalReceipt"])},
        }
        return row

    def test_explicit_unchanged_scope_reuse_is_valid(self):
        self.reused_gate()
        result = self.packet.report()
        self.assertTrue(result["passed"], result["blockers"])
        self.assertEqual(result["gates"][1]["status"], "REUSED")

    def test_reuse_cannot_omit_original_scope_or_claim_a_fresh_run(self):
        row = self.reused_gate()
        del row["reuse"]["originalScope"]
        self.blocked("Reused evidence needs exact scope")
        row["reuse"]["originalScope"] = "same fictional unit"
        row["reuse"]["rerunPerformed"] = True
        self.blocked("Do not describe reused proof as a fresh run")

    def without_conditionals(self):
        self.packet.documents["content"]["questions"] = [
            row for row in self.packet.source("questions") if row["grading"] != "finite"
        ]
        for kind in ("controls", "templates", "texts"):
            self.packet.documents["content"][kind] = []
        self.packet.coherent_source_edit()

    def test_genuine_conditional_absences_are_explicit_not_applicable(self):
        self.without_conditionals()
        result = self.packet.report()
        self.assertTrue(result["passed"], result["blockers"])
        statuses = {row["id"]: row["status"] for row in result["gates"]}
        self.assertEqual({statuses[key] for key in ("A03", "I03", "F01")}, {"NOT_APPLICABLE"})

    def test_conditional_omission_needs_a_notice(self):
        self.without_conditionals()
        self.packet.manifest["gates"]["I03"]["note"] = ""
        self.blocked("Record not_applicable and explain")

    def test_missing_artifact_file_is_blocked(self):
        (self.packet.root / "textbook.json").unlink()
        self.blocked("Artifact missing or outside --root")

    def test_undeclared_asset_in_full_source_array_is_blocked(self):
        self.packet.manifest["inventory"]["questions"].pop()
        self.packet.bind()
        self.blocked("Source inventory contains undeclared asset")

    def test_even_optional_empty_inventory_requires_source_binding(self):
        self.without_conditionals()
        del self.packet.manifest["inventoryBindings"]["texts"]
        self.blocked("Full source inventory binding missing: texts")

    def test_changed_file_bytes_are_rejected(self):
        path = self.packet.root / "content.json"
        path.write_bytes(path.read_bytes() + b" ")
        self.blocked("Artifact bytes changed")

    def test_asset_must_select_complete_full_array_row(self):
        source = self.packet.source("questions")[0]
        partial = {key: value for key, value in source.items() if key != "prompt"}
        self.packet.documents["content"]["partialQuestion"] = partial
        row = self.packet.manifest["inventory"]["questions"][0]
        row["content"] = self.packet.ref("content", "/partialQuestion")
        row["sha256"] = ENGINE.digest(ENGINE.canonical(partial))
        self.packet.refresh()
        self.blocked("Declared asset is not its complete full-array source row")

    def test_changed_dependency_without_rebinding_is_stale(self):
        self.packet.documents["configuration"]["revision"] = 2
        self.packet.seal()
        self.blocked("Missing/stale dependency binding: configuration")

    def test_control_metadata_cannot_relabel_frozen_category(self):
        self.packet.manifest["inventory"]["controls"][0]["category"] = "negative"
        self.packet.bind()
        self.blocked("Control metadata differs from frozen row: category")

    def test_question_grading_metadata_cannot_hide_option_capability(self):
        self.packet.manifest["inventory"]["questions"][0]["grading"] = "human"
        self.packet.bind()
        self.blocked("Declared grading capability differs from frozen question row")

    def test_every_question_must_declare_grading_capability(self):
        del self.packet.manifest["inventory"]["questions"][0]["grading"]
        self.packet.bind()
        self.blocked("Every question must declare its actual grading capability")

    def test_old_question_version_controls_do_not_cover_new_question_version(self):
        old_question = self.packet.source("questions")[1]
        for control in self.packet.source("controls"):
            if control["questionVersion"] == 2:
                control["questionVersion"] = 1
                control["questionSha256"] = ENGINE.digest(ENGINE.canonical(old_question))
        self.packet.coherent_source_edit()
        self.blocked("Typed question needs its own positive and negative control: Q-FINITE@2")

    def test_adapter_cannot_replace_original_answer_even_when_hashes_are_updated(self):
        self.packet.source("controls")[0]["executed"]["fields"] = {"answer": "replacement"}
        self.packet.coherent_source_edit()
        self.blocked("Executed answer fields differ from original frozen input")

    def test_refusal_is_not_a_negative_grading_result(self):
        self.packet.documents["local_run"]["gradedControls"][1]["validationRefused"] = True
        self.packet.refresh()
        self.blocked("Control was refused before grading")

    def test_wrong_actual_correct_flag_is_blocked(self):
        self.packet.documents["local_run"]["gradedControls"][0]["actualCorrect"] = False
        self.packet.refresh()
        self.blocked("Actual correct flag differs from frozen expectation")

    def test_wrong_actual_score_is_blocked(self):
        self.packet.documents["local_run"]["gradedControls"][0]["actualScore"] = 0
        self.packet.refresh()
        self.blocked("Actual numeric score differs from frozen expectation")

    def test_wrong_option_version_cannot_replace_an_actual_option_case(self):
        self.packet.documents["local_run"]["optionCases"][0]["version"] = 99
        self.packet.refresh()
        self.blocked("Actual option cases omit, duplicate or add an option/version")

    def test_duplicate_json_keys_are_rejected_in_bound_evidence(self):
        path = self.packet.root / "content.json"
        raw = b'{"notice":"duplicate",' + path.read_bytes()[1:]
        path.write_bytes(raw)
        self.packet.manifest["artifacts"]["content"]["sha256"] = ENGINE.digest(raw)
        self.packet.bind()
        self.blocked("JSON selection requires valid JSON: content")

    def test_artifact_traversal_is_rejected(self):
        self.packet.manifest["artifacts"]["textbook"]["path"] = "../outside.json"
        self.blocked("Artifact path traversal rejected")

    def test_symlink_artifact_is_rejected(self):
        link = self.packet.root / "linked.json"
        link.symlink_to(self.packet.root / "textbook.json")
        self.packet.manifest["artifacts"]["textbook"]["path"] = "linked.json"
        self.blocked("Symlink artifact/path rejected")

    def test_root_aggregate_pass_cannot_replace_source_checks(self):
        row = self.packet.manifest["gates"]["S02"]
        for check in row["checks"]:
            row["checks"][check] = [{**self.packet.ref("local_run", "/passed"),
                                     "op": "equals", "expected": True}]
        self.blocked("An aggregate status alone is not evidence")

    def test_same_specific_pointer_cannot_replace_distinct_checks(self):
        row = self.packet.manifest["gates"]["S02"]
        first = copy.deepcopy(next(iter(row["checks"].values())))
        for check in row["checks"]:
            row["checks"][check] = copy.deepcopy(first)
        self.blocked("Repeated aggregate evidence cannot stand in for distinct checks")

    def test_missing_negative_control_is_blocked_even_with_coherent_receipts(self):
        self.packet.documents["content"]["controls"] = [
            row for row in self.packet.source("controls")
            if not (row["questionVersion"] == 2 and row["category"] == "negative")
        ]
        self.packet.coherent_source_edit()
        self.blocked("Typed question needs its own positive and negative control: Q-FINITE@2")

    def test_exact_qa_result_set_cannot_omit_a_question(self):
        self.packet.documents["local_run"]["questionsQA"].pop()
        self.packet.refresh()
        self.blocked("Per-ID result set has missing/extra assets")

    def test_exact_qa_result_set_cannot_duplicate_a_question(self):
        rows = self.packet.documents["local_run"]["questionsQA"]
        rows.append(copy.deepcopy(rows[0]))
        self.packet.refresh()
        self.blocked("Duplicate per-ID result rows")

    def test_exact_version_qa_must_actually_pass(self):
        self.packet.documents["local_run"]["guidesQA"][0]["passed"] = False
        self.packet.refresh()
        self.blocked("An exact-version technical QA row failed")

    def test_changed_asset_bytes_cannot_retain_old_canonical_hash(self):
        self.packet.source("questions")[0]["prompt"] += " changed"
        self.packet.refresh()
        self.blocked("Asset content changed")

    def test_malformed_assertion_is_blocked_without_engine_crash(self):
        checks = self.packet.manifest["gates"]["S02"]["checks"]
        checks[next(iter(checks))] = [None]
        self.blocked("assertion must be an object")

    def test_catalogue_pin_rejects_in_memory_gate_removal(self):
        altered = copy.deepcopy(CATALOG)
        altered["gates"].pop()
        with self.assertRaisesRegex(ENGINE.Invalid, "Gate catalogue changed"):
            ENGINE.Validator(self.packet.manifest, self.packet.root, altered)
        self.assertEqual(ENGINE.digest(ENGINE.canonical(CATALOG)),
                         ENGINE.CATALOG_CANONICAL_SHA256)

    def test_positive_and_negative_categories_must_tell_the_truth(self):
        original = copy.deepcopy(self.packet.source("controls"))
        for category, invalid_correct, message in (
            ("positive", False, "Positive control must expect a correct response"),
            ("negative", True, "Negative control must expect an incorrect response"),
        ):
            with self.subTest(category=category):
                self.packet.documents["content"]["controls"] = copy.deepcopy(original)
                row = next(row for row in self.packet.source("controls")
                           if row["category"] == category)
                row["expectedCorrect"] = invalid_correct
                row["expectedScore"] = int(invalid_correct)
                # Update every declaration/receipt: the category itself must remain truthful.
                self.packet.coherent_source_edit()
                self.blocked(message)

    def test_actual_grading_error_fields_must_be_null_or_absent(self):
        rows = self.packet.documents["local_run"]["gradedControls"]
        for field in ("sqlState", "errorMessage", "error"):
            rows[0][field] = None
        self.packet.refresh()
        self.assertTrue(self.packet.report()["passed"])
        for field in ("sqlState", "errorMessage", "error"):
            with self.subTest(field=field):
                rows[0][field] = "SYNTHETIC ERROR ONLY"
                self.packet.refresh()
                self.blocked("Actual grading result contains an error")
                rows[0][field] = None

    def synthetic_production_assertion(self):
        """Construct fictional file bindings; never run a query or use a connector."""
        self.packet.manifest["unit"]["productionProjectRef"] = "SYNTHETIC-NOT-A-PROJECT"
        names = ("synthetic-production-results", "synthetic-production-query",
                 "synthetic-production-execution")
        for name in names:
            self.packet.documents[name] = {"notice": NOTICE}
            self.packet.manifest["artifacts"][name] = {
                "role": "production", "path": name + ".json", "sha256": "0" * 64,
            }
        self.packet.documents[names[0]]["rows"] = copy.deepcopy(
            self.packet.documents["local_run"]["gradedControls"])
        self.packet.documents[names[1]]["syntheticQuery"] = (
            "FICTIONAL READ-ONLY QUERY OBSERVATION; NEVER EXECUTED")
        self.packet.seal()
        self.packet.documents[names[2]]["binding"] = {
            "projectRef": "SYNTHETIC-NOT-A-PROJECT", "readOnlyExecuted": True,
            "connector": "synthetic fixture; no actual connector or execution",
            "resultFileSha256": self.packet.manifest["artifacts"][names[0]]["sha256"],
            "querySha256": self.packet.manifest["artifacts"][names[1]]["sha256"],
            "executedAt": "2026-12-05T00:00:00+00:00",
        }
        self.packet.seal()
        return {
            **self.packet.ref(names[0], "/rows"), "op": "production_graded_controls",
            "queryArtifact": names[1],
            "executionBinding": self.packet.ref(names[2], "/binding"),
        }

    def assert_production_ref(self, ref):
        validator = ENGINE.Validator(self.packet.manifest, self.packet.root, CATALOG)
        validator.prepare()
        self.assertEqual(validator.errors, [])
        return validator.assert_ref(ref)

    def test_synthetic_production_controls_bind_project_query_results_and_aware_time(self):
        ref = self.synthetic_production_assertion()
        self.assertIsNone(self.assert_production_ref(ref))

    def test_production_controls_reject_wrong_execution_project(self):
        ref = self.synthetic_production_assertion()
        binding = self.packet.documents["synthetic-production-execution"]["binding"]
        binding["projectRef"] = "SYNTHETIC-WRONG-PROJECT"
        self.packet.seal()
        with self.assertRaisesRegex(ENGINE.Invalid, "execution project differs/missing"):
            self.assert_production_ref(ref)

    def test_production_controls_reject_stale_graded_result_file_hash(self):
        ref = self.synthetic_production_assertion()
        # Semantically identical JSON with different bytes must invalidate execution binding.
        name = "synthetic-production-results"
        path = self.packet.root / (name + ".json")
        raw = path.read_bytes() + b" "
        path.write_bytes(raw)
        self.packet.manifest["artifacts"][name]["sha256"] = ENGINE.digest(raw)
        with self.assertRaisesRegex(ENGINE.Invalid, "actual graded-result file bytes"):
            self.assert_production_ref(ref)

    def test_production_controls_reject_stale_query_file_hash(self):
        ref = self.synthetic_production_assertion()
        self.packet.documents["synthetic-production-query"]["syntheticQuery"] += " CHANGED"
        self.packet.seal()
        with self.assertRaisesRegex(ENGINE.Invalid, "query-byte binding differs"):
            self.assert_production_ref(ref)

    def assert_actual_grader_mutation_rejected(self, field, value, message):
        # The answer, expected score and execution hashes remain valid throughout.
        row = self.packet.documents["local_run"]["gradedControls"][2]
        original = row[field]
        row[field] = value
        self.packet.refresh()
        self.blocked(message)
        row[field] = original
        self.packet.refresh()
        ref = self.synthetic_production_assertion()
        self.packet.documents["synthetic-production-results"]["rows"][2][field] = value
        self.packet.seal()
        binding = self.packet.documents["synthetic-production-execution"]["binding"]
        binding["resultFileSha256"] = self.packet.manifest["artifacts"][
            "synthetic-production-results"]["sha256"]
        self.packet.seal()
        with self.assertRaisesRegex(ENGINE.Invalid, message):
            self.assert_production_ref(ref)

    def test_actual_grader_old_question_version_is_rejected_locally_and_in_production(self):
        self.assert_actual_grader_mutation_rejected(
            "questionVersion", 1, "Actual grader used a different question ID/version")

    def test_actual_grader_old_key_hash_is_rejected_locally_and_in_production(self):
        old_hash = self.packet.manifest["inventory"]["questions"][1]["sha256"]
        self.assert_actual_grader_mutation_rejected(
            "questionSha256", old_hash, "Actual grader used a different saved key fingerprint")

    def test_old_qa_receipt_cannot_vouch_for_a_fingerprint_override(self):
        old_hash = self.packet.manifest["inventory"]["questions"][0]["sha256"]
        row = self.packet.manifest["inventory"]["questions"][0]
        row["evidenceFingerprint"] = old_hash
        row["evidenceFingerprintRef"] = self.packet.ref("local_run", "/questionsQA/0/fingerprint")
        self.packet.bind()
        self.blocked("Saved-result fingerprint must come from its complete current source row")
        # Even a source field cannot make an old QA result into a derivation receipt.
        self.packet.source("questions")[0]["serviceFingerprint"] = old_hash
        self.packet.coherent_source_edit()
        row = self.packet.manifest["inventory"]["questions"][0]
        row.update(evidenceFingerprint=old_hash, evidenceFingerprintPointer="/serviceFingerprint",
                   evidenceFingerprintDerivation=self.packet.ref("local_run", "/questionsQA/0"))
        self.packet.documents["local_run"]["questionsQA"][0]["fingerprint"] = old_hash
        self.packet.refresh()
        self.blocked("Saved-result fingerprint requires current content-bound derivation")

    def test_current_source_fingerprint_needs_fresh_derivation_after_content_changes(self):
        saved = ENGINE.digest(b"SYNTHETIC service fingerprint fixture")
        self.packet.source("questions")[0]["serviceFingerprint"] = saved
        self.packet.coherent_source_edit()
        row = self.packet.manifest["inventory"]["questions"][0]
        override = {
            "evidenceFingerprint": saved, "evidenceFingerprintPointer": "/serviceFingerprint",
            "evidenceFingerprintDerivation": self.packet.ref("review", "/fingerprintDerivation"),
        }
        row.update(override)
        self.packet.documents["review"]["fingerprintDerivation"] = {
            "schemaVersion": "haiedu-source-fingerprint-derivation-v1",
            "sourceAssetSha256": row["sha256"], "savedFingerprint": saved,
            "method": "SYNTHETIC deterministic source-to-service derivation observation only",
        }
        self.packet.documents["local_run"]["questionsQA"][0]["fingerprint"] = saved
        self.packet.refresh()
        result = self.packet.report()
        self.assertTrue(result["passed"], result["blockers"])
        self.packet.source("questions")[0]["prompt"] += " CHANGED CURRENT CONTENT"
        self.packet.rebuild_inventory()
        self.packet.make_receipts()
        self.packet.manifest["inventory"]["questions"][0].update(override)
        self.packet.documents["local_run"]["questionsQA"][0]["fingerprint"] = saved
        self.packet.refresh()
        self.blocked("Saved-result fingerprint requires current content-bound derivation")

    def test_each_outcome_needs_its_own_structured_national_references(self):
        self.packet.source("outcomes")[1]["nationalRefs"] = []
        self.packet.coherent_source_edit()
        self.blocked("Each outcome needs structured national references")

    def test_editorial_partial_outcome_link_needs_explicit_limits(self):
        self.packet.source("outcomes")[0]["subjectRefs"][0]["limits"] = ""
        self.packet.coherent_source_edit()
        self.blocked("Partial/editorial links need rationale and limits")

    def test_semantic_dispositions_cannot_omit_one_retained_question(self):
        self.packet.documents["local_run"]["SemanticDispositions"].pop()
        self.packet.refresh()
        self.blocked("Semantic dispositions omit/duplicate a retained question")

    def test_semantic_disposition_cannot_use_a_stale_question_hash(self):
        self.packet.documents["local_run"]["SemanticDispositions"][0]["questionSha256"] = "0" * 64
        self.packet.refresh()
        self.blocked("Semantic review belongs to different question content")


if __name__ == "__main__":
    unittest.main(verbosity=2)
