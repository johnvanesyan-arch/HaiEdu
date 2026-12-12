#!/usr/bin/env python3
"""Generate the explicitly applied, local-only baseline compatibility consumers.

Read the effective CREATE FUNCTION definitions from the immutable fresh baseline
and ordered update plan. Do not rewrite either source, register an update, or
execute SQL. The native three-argument baseline helper remains unchanged.

Requires the repository's integration dependency pglast. Run with --check to
verify reproducibility without writing a file. Browser labels and Edge response
projection are outside this candidate and remain unqualified for recognition.
"""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re
import sys

try:
    from pglast import parse_sql
    from pglast.ast import CreateFunctionStmt
except ImportError as exc:
    raise SystemExit("pglast is required; use the integration Python environment") from exc


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "supabase/proposals/baseline-compatibility/consumers.sql"
PLAN = "supabase/updates/plan.json"
BASELINE = "supabase/baseline/schema.sql"

# Each entry is (existing exact argument list, enrollment expression, count).
# These are the complete current consumers: nine functions, eleven call sites.
CALLERS = {
    "private.guard_governed_learning_session": (
        "new.student_id,b.curriculum_release_id,b.unit_id",
        "new.institutional_class_enrollment_id", 1,
    ),
    "private.service_written_work": (
        "p_actor_id,rel,unt", "enrollment", 3,
    ),
    "private.student_unit_guides": (
        "p_student_id,p_release_id,p_unit_id", "p_enrollment_id", 1,
    ),
    "public.guard_practice_diagnostic_attempt": (
        "new.student_id,v_session.curriculum_release_id,v_session.governed_unit_id",
        "v_session.institutional_class_enrollment_id", 1,
    ),
    "public.guard_practice_diagnostic_item": (
        "v_session.student_id,v_session.curriculum_release_id,v_session.governed_unit_id",
        "v_session.institutional_class_enrollment_id", 1,
    ),
    "public.guard_practice_diagnostic_session": (
        "new.student_id,new.curriculum_release_id,new.governed_unit_id",
        "new.institutional_class_enrollment_id", 1,
    ),
    "public.service_launch_governed_learning": (
        "p_student_id,bp.curriculum_release_id,bp.unit_id", "p_enrollment_id", 1,
    ),
    "public.service_start_governed_session_atomic": (
        "p_student_id,b.curriculum_release_id,b.unit_id", "p_enrollment_id", 1,
    ),
    "public.service_student_learning_dashboard": (
        "p_student_id,p_release_id,p_unit_id", "p_enrollment_id", 1,
    ),
}
LOCK = "private.lock_governed_learning_session"
TARGETS = (*CALLERS, LOCK)
HELPER = "private.scoped_chapter_baseline"
PROVENANCE = "private.baseline_compatibility_provenance"


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def require(condition: bool, code: str) -> None:
    if not condition:
        raise ValueError(code)


def replace_exact(sql: str, old: str, new: str, count: int, code: str) -> str:
    require(sql.count(old) == count, code)
    return sql.replace(old, new)


def function_statements(data: bytes) -> list[tuple[str, str, str]]:
    """Return name, signature, exact statement using pglast's text offsets.

    pglast translates PostgreSQL's UTF-8 byte offsets to Python string offsets.
    Slice the decoded source, otherwise earlier Armenian text corrupts a slice.
    """
    source = data.decode("utf-8")
    statements = []
    for raw in parse_sql(source):
        node = raw.stmt
        if not isinstance(node, CreateFunctionStmt):
            continue
        name = ".".join(part.sval for part in node.funcname)
        # Exclude parameter names/defaults: signature identifies an overload.
        signature = ",".join(
            ".".join(part.sval for part in param.argType.names)
            + "[]" * len(param.argType.arrayBounds or ())
            for param in node.parameters or ()
            if getattr(param.mode, "name", "") not in ("FUNC_PARAM_OUT", "FUNC_PARAM_TABLE")
        )
        end = raw.stmt_location + raw.stmt_len if raw.stmt_len else len(source)
        sql = source[raw.stmt_location:end].strip().rstrip(";") + ";"
        statements.append((name, signature, sql))
    return statements


def effective_sources() -> tuple[dict[str, tuple[str, str, str]], list[tuple[str, str]]]:
    plan_data = (ROOT / PLAN).read_bytes()
    plan = json.loads(plan_data)
    require(plan.get("formatVersion") == 1, "unsupported_update_plan")
    updates = plan.get("updates")
    require(isinstance(updates, list), "invalid_update_plan")
    paths = [BASELINE] + [entry["file"] for entry in updates]
    require(len(paths) == len(set(paths)), "duplicate_source_path")
    effective = {}
    signatures = {}
    evidence = [(PLAN, sha256(plan_data))]
    for index, path in enumerate(paths):
        require(isinstance(path, str) and path.startswith("supabase/"), "invalid_source_path")
        require((ROOT / path).resolve().is_relative_to(ROOT), "invalid_source_path")
        data = (ROOT / path).read_bytes()
        digest = sha256(data)
        expected = plan["baselineFiles"][BASELINE] if index == 0 else updates[index - 1]["sha256"]
        require(digest == expected, "source_hash_does_not_match_plan")
        evidence.append((path, digest))
        seen = set()
        for name, signature, sql in function_statements(data):
            if name not in TARGETS:
                continue
            require(name not in seen, "duplicate_target_definition_in_source")
            seen.add(name)
            require(name not in signatures or signatures[name] == signature, "target_signature_drift")
            signatures[name] = signature
            effective[name] = (path, digest, sql)
    require(set(effective) == set(TARGETS), "missing_effective_target")

    # Audit every effective function, not only the known nine, to fail closed
    # when a new caller would otherwise be silently omitted.
    all_effective = {}
    for path in paths:
        for name, signature, sql in function_statements((ROOT / path).read_bytes()):
            all_effective[(name, signature)] = sql
    consumers = {name for (name, _), sql in all_effective.items()
                 if name != HELPER and f"{HELPER}(" in sql}
    require(consumers == set(CALLERS), "baseline_consumer_inventory_drift")
    require(sum(sql.count(f"{HELPER}(") for (name, _), sql in all_effective.items()
                if name != HELPER) == 11,
            "baseline_consumer_site_count_drift")
    return effective, evidence


def patch_function(name: str, sql: str) -> str:
    if name in CALLERS:
        args, enrollment, count = CALLERS[name]
        sql = replace_exact(sql, f"{HELPER}({args})", f"{HELPER}({args},{enrollment})",
                            count, "baseline_call_shape_drift:" + name)
    if name == LOCK:
        # Existing enrollment/identity/policy locks remain ahead of this gate.
        anchor = "then raise exception 'learning_context_unavailable'; end if;\n return s;"
        gate = """then raise exception 'learning_context_unavailable'; end if;
 -- Revalidate recognition on every governed serve/help/status/resume/replay.
 -- Recognition grants only the prerequisite; it never copies mastery/history.
 if b.policy_snapshot->'baselineRequired'='true'::jsonb
 and private.scoped_chapter_baseline(s.student_id,s.curriculum_release_id,s.governed_unit_id,s.institutional_class_enrollment_id) is null
 then raise exception 'chapter_diagnostic_required'; end if;
 return s;"""
        sql = replace_exact(sql, anchor, gate, 1, "session_gate_anchor_drift")
    elif name == "public.service_student_learning_dashboard":
        sql = replace_exact(
            sql, "   'baseline',case when baseline.id is null then null else jsonb_build_object(",
            "   'baselineRecognition',private.baseline_compatibility_provenance(p_student_id,p_release_id,p_unit_id,p_enrollment_id),\n"
            "   'baseline',case when baseline.id is null then null else jsonb_build_object(",
            1, "dashboard_provenance_anchor_drift",
        )
    elif name == "public.service_launch_governed_learning":
        sql = replace_exact(
            sql, "'lifecycle',to_jsonb(state),'readOnly',true",
            "'baselineRecognition',private.baseline_compatibility_provenance(p_student_id,bp.curriculum_release_id,bp.unit_id,p_enrollment_id),"
            "'lifecycle',to_jsonb(state),'readOnly',true", 1, "launch_provenance_anchor_drift",
        )
    elif name == "public.service_start_governed_session_atomic":
        sql = replace_exact(
            sql, "jsonb_build_object('diagnosticCompleted',true,'baselineSessionId',baseline)",
            "jsonb_build_object('diagnosticCompleted',true,'baselineSessionId',baseline,"
            "'baselineRecognition',private.baseline_compatibility_provenance(p_student_id,b.curriculum_release_id,b.unit_id,p_enrollment_id))",
            1, "completed_baseline_provenance_anchor_drift",
        )
    return sql


def build() -> bytes:
    effective, evidence = effective_sources()
    sections = [
        "-- GENERATED by scripts/build-baseline-compatibility-consumers.py; do not edit.",
        "-- Explicit local candidate only; not registered in the update plan or migrations.",
        "-- Apply schema.sql first. No production promotion or human/content approval is conferred.",
        "-- Preserve native three-argument lookup, original baseline results, history and mastery.",
        "-- Browser labels and Edge projection remain unqualified; this is SQL consumer evidence only.",
        "-- Inventory: 9 existing consumers / 11 sites, plus 1 common session revalidation gate.",
        "-- Source ledger (SHA-256; baseline then update-plan order):",
        *[f"-- {path}: {digest}" for path, digest in evidence],
    ]
    for name in TARGETS:
        path, digest, original = effective[name]
        sections.extend(["", f"-- Effective source for {name}: {path} ({digest})",
                         patch_function(name, original)])
    result = ("\n".join(sections) + "\n").encode("utf-8")
    parsed = function_statements(result)
    require(len(parsed) == 10 and {name for name, _, _ in parsed} == set(TARGETS),
            "generated_function_inventory_invalid")
    text = result.decode("utf-8")
    calls = re.findall(r"private\.scoped_chapter_baseline\(([^()]*)\)", text)
    require(len(calls) == 12 and all(len(args.split(",")) == 4 for args in calls),
            "generated_baseline_call_inventory_invalid")
    require(text.count(f"{PROVENANCE}(") == 3, "generated_provenance_inventory_invalid")
    return result


def self_test() -> None:
    # Ensure pglast's translated offsets stay correct around Armenian text.
    sample = ("-- Հայերեն\ncreate function private.a() returns integer language sql as $$select 1$$;\n"
              "-- բառ\ncreate function private.b() returns integer language sql as $$select 2$$;").encode()
    statements = function_statements(sample)
    require([name for name, _, _ in statements] == ["private.a", "private.b"], "utf8_offset_test_failed")
    for _, _, sql in statements:
        require(len(parse_sql(sql)) == 1, "utf8_statement_boundary_test_failed")
    for bad in ("", "x x"):
        try:
            replace_exact(bad, "x", "y", 1, "expected_count_rejection")
        except ValueError as exc:
            require(str(exc) == "expected_count_rejection", "unexpected_rejection")
        else:
            raise ValueError("missing_count_rejection")
    data = build()  # Includes the full current-source inventory and SQL parse checks.
    require(data == build(), "generation_not_deterministic")
    print("Passed: UTF-8 statement boundaries, missing/duplicate anchors, 9/11 source inventory, 10/12 generated inventory, reproducibility.")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify output without writing")
    parser.add_argument("--self-test", action="store_true", help="run offline parser/inventory checks without writing")
    args = parser.parse_args()
    try:
        if args.self_test:
            self_test()
            return 0
        data = build()
        if args.check:
            require(OUTPUT.is_file() and OUTPUT.read_bytes() == data, "generated_output_out_of_date")
        else:
            OUTPUT.parent.mkdir(parents=True, exist_ok=True)
            OUTPUT.write_bytes(data)
        action = "Verified" if args.check else "Generated"
        print(f"{action} {OUTPUT.relative_to(ROOT)}: 10 functions, 12 context-bound baseline calls, sha256={sha256(data)}")
        return 0
    except (ValueError, KeyError, OSError, TypeError) as exc:
        print(f"Generation failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
