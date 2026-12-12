#!/usr/bin/env python3
"""Build the explicitly applied LOCAL empty-draft help proposal; no DB/network.

Pinned prior sources are read only. The sole existing business-body change is
one anchored pre-answer check; all original service entry bindings stay exact.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re

from pglast import parse_sql, parser
from pglast.ast import CreateFunctionStmt, DoStmt

ROOT = Path(__file__).resolve().parents[1]
PLAN = 'supabase/updates/plan.json'
BASELINE = 'supabase/baseline/schema.sql'
FOLDER = ROOT / 'supabase/proposals/learning-help'
TEMPLATE = FOLDER / 'empty-draft.template.sql'
OUTPUT = FOLDER / 'empty-draft.sql'
TARGET = 'private.governed_operation_before_recovery'
SIGNATURE = 'uuid,uuid,uuid,text,jsonb'
ORIGINAL_BODY_SHA256 = '9c9846aee9ff4f988bd5b45e8f9b5bdbcbb3f3d13043f0f512503353bb0fbc6c'
PINNED = {
    PLAN: 'abe1b6068ac0c769b2085bb5f3efeb49f22f8791cc39701f9eecc823afe7908d',
    'supabase/proposals/baseline-compatibility/schema.sql': 'eab2a14c2ce84c7e78b223bff876b5dc8b68589e4a6fc80ae4f1826fb0e073c7',
    'supabase/proposals/baseline-compatibility/consumers.sql': '49c98522fce4a6c5178fb0307c25bd897999f2f4ad66424a6d8cef353d0fd280',
    'supabase/proposals/baseline-compatibility/erasure.sql': 'c398534a1ed150ae8ef68dd8aa9b90f30dd3f85844f4e1a419c53d19cf121f1b',
    'supabase/proposals/student-history/history.sql': '3c5a9fbf29df17d42865749750d72e18f716d42c073fe90214275e18d64f9a6f',
    'supabase/proposals/curriculum-work/work.sql': 'ef06657d2542a93158988e64c338766814aac529ba66ea4257b64eeac69d9067',
    'supabase/proposals/curriculum-work/serialization.sql': '9eaa281d9d6ab92b91cbf0c6a228112459043c8e35b49fbde9d3d8b693622bb2',
    'supabase/proposals/curriculum-transition/transition.sql': 'eac34e6c514295e2576b342545ea73cf3c7641bb50a9e9356f011de553edbec2',
    'supabase/proposals/curriculum-transition/erasure.sql': '9b1500ccb8fda270a3677792e6ae09950889d339da79c933a7bda3b8550b5957',
}
ANCHOR = """   post_answer:=li.answered_at is not null;
   if post_answer and li.correct then raise exception 'help_not_needed_after_correct_answer'; end if;
"""
INSERTION = """   if not post_answer and model#>'{hinting,preAnswerHelpRequiresBlankDraft}'='true'::jsonb then
     -- Re-read the actual saved draft under the original session/assignment locks.
     -- A missing row is empty; malformed or unsupported persisted work is not.
     select * into draft from public.learning_response_drafts
       where session_item_id=li.id and student_id=p_student_id for update;
     if draft.session_item_id is not null and
       private.learning_response_draft_is_blank(item.item_type::text,item.config->'responseDefinition',draft.response) is distinct from true
     then raise exception 'pre_answer_help_requires_blank_draft' using errcode='HNT02'; end if;
   end if;
"""


def require(condition: bool, code: str) -> None:
    if not condition:
        raise ValueError(code)


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def functions(source: str):
    """Use decoded-text offsets, matching pglast's Unicode offset conversion."""
    for raw in parse_sql(source):
        node = raw.stmt
        if not isinstance(node, CreateFunctionStmt):
            continue
        name = '.'.join(part.sval for part in node.funcname)
        signature = ','.join(
            '.'.join(part.sval for part in argument.argType.names)
            + '[]' * len(argument.argType.arrayBounds or ())
            for argument in node.parameters or ()
            if getattr(argument.mode, 'name', '') not in ('FUNC_PARAM_OUT', 'FUNC_PARAM_TABLE')
        )
        options = {option.defname: option.arg for option in node.options}
        end = raw.stmt_location + raw.stmt_len if raw.stmt_len else len(source)
        yield name, signature, source[raw.stmt_location:end], options['as'][0].sval


def effective_source():
    plan_bytes = (ROOT / PLAN).read_bytes()
    require(digest(plan_bytes) == PINNED[PLAN], 'learning_help_update_plan_drift')
    plan = json.loads(plan_bytes)
    require(plan.get('formatVersion') == 1, 'learning_help_update_plan_format')
    ledger = [(PLAN, PINNED[PLAN])]
    for path, expected in plan['baselineFiles'].items():
        require(digest((ROOT / path).read_bytes()) == expected, 'learning_help_baseline_drift')
        ledger.append((path, expected))
    updates = plan['updates']
    for row in updates:
        require(digest((ROOT / row['file']).read_bytes()) == row['sha256'], 'learning_help_ordered_update_drift')
        ledger.append((row['file'], row['sha256']))
    prior = [path for path in PINNED if path != PLAN]
    for path in prior:
        require(digest((ROOT / path).read_bytes()) == PINNED[path], 'learning_help_prior_proposal_drift')
        ledger.append((path, PINNED[path]))
    paths = [BASELINE, *(row['file'] for row in updates), *prior]
    require(len(paths) == len(set(paths)), 'learning_help_source_inventory_duplicate')
    effective = None
    for path in paths:
        matches = [row for row in functions((ROOT / path).read_text()) if row[0] == TARGET]
        require(len(matches) <= 1, 'learning_help_target_overload_or_duplicate')
        if matches:
            require(matches[0][1] == SIGNATURE, 'learning_help_target_signature_drift')
            effective = (path, *matches[0][2:])
    require(effective is not None, 'learning_help_target_missing')
    path, statement, body = effective
    require(path == 'supabase/updates/sql/20261128130813_exact_number.sql', 'learning_help_target_source_changed')
    require(digest(body.encode()) == ORIGINAL_BODY_SHA256, 'learning_help_original_body_drift')
    return path, statement, body, ledger


def build():
    path, statement, body, ledger = effective_source()
    require(body.count(ANCHOR) == 1, 'learning_help_patch_anchor_drift')
    patched = body.replace(ANCHOR, ANCHOR + INSERTION, 1)
    require(patched.replace(INSERTION, '', 1) == body, 'learning_help_change_outside_single_guard')
    require(statement.count(body) == 1, 'learning_help_raw_body_literal_drift')
    patched_statement = statement.replace(body, patched, 1)
    parser.parse_plpgsql_json(patched_statement)
    require(list(functions(patched_statement))[0][3] == patched, 'learning_help_patched_body_serialization')
    template = TEMPLATE.read_text()
    helper = re.search(r'CREATE OR REPLACE FUNCTION private[.]learning_response_draft_is_blank\(.*?AS \$function\$(.*?)\$function\$;', template, re.S)
    require(helper is not None, 'learning_help_helper_template_missing')
    helper_sha = digest(helper.group(1).encode())
    patched_sha = digest(patched.encode())
    values = {
        '@@HELPER_BODY_SHA256@@': helper_sha,
        '@@ORIGINAL_BODY_SHA256@@': ORIGINAL_BODY_SHA256,
        '@@PATCHED_BODY_SHA256@@': patched_sha,
        '@@PATCHED_BODY_LITERAL@@': "'" + patched.replace("'", "''") + "'",
    }
    for placeholder, value in values.items():
        require(placeholder in template, 'learning_help_template_placeholder_missing')
        template = template.replace(placeholder, value)
    require('@@' not in template, 'learning_help_template_placeholder_unknown')
    header = [
        '-- GENERATED LOCAL PROPOSAL ONLY. Not a migration or registered update.',
        '-- Reproduce: scripts/build-learning-help-empty-draft.py --check',
        '-- Install only after the pinned compatibility/history/work/transition proposals.',
        '-- Existing business-body changes: exactly one; all 78 entry bindings remain exact.',
        '-- Effective target: ' + TARGET + '(' + SIGNATURE + ') <- ' + path,
        '-- Original prosrc sha256=' + ORIGINAL_BODY_SHA256,
        '-- Patched prosrc sha256=' + patched_sha,
        '-- New owner-only blank helper prosrc sha256=' + helper_sha,
    ]
    header += ['-- Source ' + name + ' sha256=' + sha for name, sha in ledger]
    header += ['-- Template sha256=' + digest(TEMPLATE.read_bytes()),
               '-- Generator sha256=' + digest(Path(__file__).read_bytes())]
    result = '\n'.join(header) + '\n\n' + template
    tree = parse_sql(result)
    bodies = 0
    for raw in tree:
        if not isinstance(raw.stmt, (CreateFunctionStmt, DoStmt)):
            continue
        end = raw.stmt_location + raw.stmt_len if raw.stmt_len else len(result)
        parser.parse_plpgsql_json(result[raw.stmt_location:end])
        bodies += 1
    inventory = [(name, signature) for name, signature, _, _ in functions(result)]
    require(inventory == [('private.learning_response_draft_is_blank', 'text,jsonb,jsonb')], 'learning_help_generated_function_inventory')
    require(sum(isinstance(raw.stmt, DoStmt) for raw in tree) == 2, 'learning_help_installer_inventory')
    return result, len(tree), bodies, patched_sha, helper_sha


def main():
    parser_args = argparse.ArgumentParser(description=__doc__)
    parser_args.add_argument('--check', action='store_true')
    args = parser_args.parse_args()
    generated, statements, bodies, patched_sha, helper_sha = build()
    if args.check:
        require(OUTPUT.exists() and OUTPUT.read_text() == generated, 'learning_help_generated_sql_stale')
    else:
        OUTPUT.write_text(generated)
    print(json.dumps({'localOnly': True, 'current' if args.check else 'written': True,
                      'statements': statements, 'staticPlpgsqlBodies': bodies,
                      'patchedBusinessBodies': 1, 'patchedBodySha256': patched_sha,
                      'blankHelperBodySha256': helper_sha, 'sqlSha256': digest(generated.encode())}, sort_keys=True))


if __name__ == '__main__':
    main()
