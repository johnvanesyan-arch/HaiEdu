#!/usr/bin/env python3
"""Build the explicitly applied LOCAL two-body query-cost proposal; no DB/network.

Read pinned prior sources without rewriting them. Only the profiled observe
orphan lookup and four preview keyed-history reads are changed.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

from pglast import parse_sql, parser
from pglast.ast import CreateFunctionStmt, DoStmt

ROOT = Path(__file__).resolve().parents[1]
PLAN = 'supabase/updates/plan.json'
BASELINE = 'supabase/baseline/schema.sql'
FOLDER = ROOT / 'supabase/proposals/curriculum-transition'
TEMPLATE = FOLDER / 'query-cost.template.sql'
OUTPUT = FOLDER / 'query-cost.sql'
TRANSITION = 'supabase/proposals/curriculum-transition/transition.sql'
PINNED = {
    PLAN: 'abe1b6068ac0c769b2085bb5f3efeb49f22f8791cc39701f9eecc823afe7908d',
    'supabase/proposals/baseline-compatibility/schema.sql': 'eab2a14c2ce84c7e78b223bff876b5dc8b68589e4a6fc80ae4f1826fb0e073c7',
    'supabase/proposals/baseline-compatibility/consumers.sql': '49c98522fce4a6c5178fb0307c25bd897999f2f4ad66424a6d8cef353d0fd280',
    'supabase/proposals/baseline-compatibility/erasure.sql': 'c398534a1ed150ae8ef68dd8aa9b90f30dd3f85844f4e1a419c53d19cf121f1b',
    'supabase/proposals/student-history/history.sql': '3c5a9fbf29df17d42865749750d72e18f716d42c073fe90214275e18d64f9a6f',
    'supabase/proposals/curriculum-work/work.sql': 'ef06657d2542a93158988e64c338766814aac529ba66ea4257b64eeac69d9067',
    'supabase/proposals/curriculum-work/serialization.sql': '9eaa281d9d6ab92b91cbf0c6a228112459043c8e35b49fbde9d3d8b693622bb2',
    TRANSITION: 'eac34e6c514295e2576b342545ea73cf3c7641bb50a9e9356f011de553edbec2',
    'supabase/proposals/curriculum-transition/erasure.sql': '9b1500ccb8fda270a3677792e6ae09950889d339da79c933a7bda3b8550b5957',
    'supabase/proposals/learning-help/empty-draft.sql': 'b01baf8fa7484cff7a6ae50767a9f17f9e7cfe7ce18295eeec8ee5a04347cff7',
}
TARGETS = (
    {
        'name': 'private.curriculum_transition_observe',
        'signature': 'jsonb',
        'argumentNames': ['p_operation'],
        'configuration': ['search_path=""', 'TimeZone=UTC'],
        'originalSha256': '9b3290214534c35c629cfd96e94166ebbf6a667193a4c45146530ef1f583d5d7',
        'patchedSha256': '03531bd7276ee26c472425bb6bf2a37c41e8f07448d556698430c8bb36d4539a',
        'profiledCandidateSha256': '41d6a7031b98daf3dc1ed06c11862c012d3168a1ef84b15072f71491f15fc355',
        'rewrites': (
            (4, 'SELECT obs_a.id FROM public.attempts obs_a',
             'SELECT obs_a.id,obs_a.learning_session_id FROM public.attempts obs_a'),
            (1, '''   JOIN public.attempts obs_a ON obs_a.id=obs_candidate.id
   WHERE obs_a.learning_session_id IS NULL
     OR NOT EXISTS(SELECT 1 FROM public.learning_sessions obs_parent WHERE obs_parent.id=obs_a.learning_session_id))''',
             '''   LEFT JOIN public.learning_sessions obs_parent ON obs_parent.id=obs_candidate.learning_session_id
   WHERE obs_candidate.learning_session_id IS NULL OR obs_parent.id IS NULL)'''),
        ),
    },
    {
        'name': 'private.curriculum_transition_preview_state',
        'signature': 'jsonb,jsonb',
        'argumentNames': ['p_operation', 'p_observation'],
        'configuration': ['search_path=""', 'TimeZone=UTC', 'DateStyle=ISO, YMD'],
        'originalSha256': '12195fcb155774213767f2ffd40bee3bb5806e5f0de83789b1ff9b7b0fae7358',
        'patchedSha256': '5e2b6cb78184ed2c55d81f10c8bab96ae2e8f13391f64232f01bf79cad5055a8',
        'profiledCandidateSha256': 'cb6f5468a42b21877c37bb20385d222bd298a918dda0b76283c069ad32fd30a7',
        'rewrites': (
            (1, 'session_items AS MATERIALIZED (SELECT i.id FROM public.learning_session_items i JOIN sessions s ON s.id=i.session_id)',
             'session_items AS MATERIALIZED (SELECT i.id FROM public.learning_session_items i WHERE i.session_id=ANY(ARRAY(SELECT s.id FROM sessions s)))'),
            (1, 'attempts AS MATERIALIZED (SELECT a.id FROM public.attempts a JOIN sessions s ON s.id=a.learning_session_id',
             'attempts AS MATERIALIZED (SELECT a.id FROM public.attempts a WHERE a.learning_session_id=ANY(ARRAY(SELECT s.id FROM sessions s))'),
            (1, 'UNION SELECT i.item_id FROM public.learning_session_items i JOIN session_items x ON x.id=i.id',
             'UNION SELECT i.item_id FROM public.learning_session_items i WHERE i.id=ANY(ARRAY(SELECT x.id FROM session_items x))'),
            (1, 'UNION SELECT a.item_id FROM public.attempts a JOIN attempts x ON x.id=a.id)',
             'UNION SELECT a.item_id FROM public.attempts a WHERE a.id=ANY(ARRAY(SELECT x.id FROM attempts x)))'),
        ),
    },
)


def require(condition: bool, code: str) -> None:
    if not condition:
        raise ValueError(code)


def digest(data: bytes | str) -> str:
    return hashlib.sha256(data.encode() if isinstance(data, str) else data).hexdigest()


def sql_literal(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def functions(source: str):
    """Use pglast's decoded-text statement offsets, including Unicode sources."""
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


def source_ledger():
    plan_bytes = (ROOT / PLAN).read_bytes()
    require(digest(plan_bytes) == PINNED[PLAN], 'curriculum_query_cost_update_plan_drift')
    plan = json.loads(plan_bytes)
    require(plan.get('formatVersion') == 1, 'curriculum_query_cost_update_plan_format')
    ledger = [(PLAN, PINNED[PLAN])]
    for path, expected in plan['baselineFiles'].items():
        require(digest((ROOT / path).read_bytes()) == expected, 'curriculum_query_cost_baseline_drift')
        ledger.append((path, expected))
    for row in plan['updates']:
        require(digest((ROOT / row['file']).read_bytes()) == row['sha256'], 'curriculum_query_cost_ordered_update_drift')
        ledger.append((row['file'], row['sha256']))
    for path, expected in PINNED.items():
        if path == PLAN:
            continue
        require(digest((ROOT / path).read_bytes()) == expected, 'curriculum_query_cost_prior_proposal_drift')
        ledger.append((path, expected))
    require(len(ledger) == len({path for path, _ in ledger}), 'curriculum_query_cost_source_inventory_duplicate')
    require(BASELINE in dict(ledger), 'curriculum_query_cost_baseline_missing')
    return ledger


def build():
    ledger = source_ledger()
    source = (ROOT / TRANSITION).read_text()
    originals = list(functions(source))
    specs = []
    header = [
        '-- GENERATED LOCAL PROPOSAL ONLY. Not a migration or registered update.',
        '-- Reproduce: scripts/build-curriculum-query-cost.py --check',
        '-- Install after the pinned transition eac and empty-draft help b01 proposals.',
        '-- Atomic two-private-body query rewrite only; no helper, index, data or entry binding change.',
        '-- Query shape changes preserve the original scope predicates and return documents.',
        '-- No hosted, capacity, learner rollout or semantic approval is implied.',
    ]
    for target in TARGETS:
        matches = [row for row in originals if row[0] == target['name']]
        require(len(matches) == 1, 'curriculum_query_cost_target_missing_or_duplicate')
        _, signature, statement, body = matches[0]
        require(signature == target['signature'], 'curriculum_query_cost_target_signature_drift')
        require(digest(body) == target['originalSha256'], 'curriculum_query_cost_original_body_drift')
        require(statement.count(body) == 1, 'curriculum_query_cost_body_literal_drift')
        patched = body
        for count, old, new in target['rewrites']:
            require(old != new and patched.count(old) == count, 'curriculum_query_cost_patch_anchor_drift')
            patched = patched.replace(old, new, count)
        require(digest(patched) == target['patchedSha256'], 'curriculum_query_cost_profiled_body_mismatch')
        patched_statement = statement.replace(body, patched, 1)
        parser.parse_plpgsql_json(patched_statement)
        require(list(functions(patched_statement))[0][3] == patched, 'curriculum_query_cost_patched_body_serialization')
        specs.append({
            'target': target['name'] + '(' + signature + ')',
            'argumentNames': target['argumentNames'], 'configuration': target['configuration'],
            'originalSha256': target['originalSha256'], 'patchedSha256': target['patchedSha256'],
            'patchedBody': patched,
        })
        header += [
            '-- Target ' + target['name'] + '(' + signature + ') <- ' + TRANSITION,
            '-- Original prosrc sha256=' + target['originalSha256'],
            '-- Patched prosrc sha256=' + target['patchedSha256'],
            '-- Profiled standalone candidate sha256=' + target['profiledCandidateSha256'],
        ]
    template = TEMPLATE.read_text()
    require(template.count('@@TARGET_SPECS_LITERAL@@') == 1, 'curriculum_query_cost_template_placeholder_missing')
    template = template.replace('@@TARGET_SPECS_LITERAL@@', sql_literal(json.dumps(specs, ensure_ascii=False, separators=(',', ':'))))
    require('@@' not in template, 'curriculum_query_cost_template_placeholder_unknown')
    header += ['-- Source ' + path + ' sha256=' + sha for path, sha in ledger]
    header += ['-- Template sha256=' + digest(TEMPLATE.read_bytes()),
               '-- Generator sha256=' + digest(Path(__file__).read_bytes())]
    result = '\n'.join(header) + '\n\n' + template
    tree = parse_sql(result)
    require(len(tree) == 1 and isinstance(tree[0].stmt, DoStmt), 'curriculum_query_cost_installer_inventory')
    parser.parse_plpgsql_json(result)
    require(not list(functions(result)), 'curriculum_query_cost_generated_function_inventory')
    return result


def main():
    arguments = argparse.ArgumentParser(description=__doc__)
    arguments.add_argument('--check', action='store_true')
    args = arguments.parse_args()
    generated = build()
    if args.check:
        require(OUTPUT.exists() and OUTPUT.read_text() == generated, 'curriculum_query_cost_generated_sql_stale')
    else:
        OUTPUT.write_text(generated)
    print(json.dumps({'localOnly': True, 'current' if args.check else 'written': True,
                      'statements': 1, 'staticPlpgsqlBodies': 3, 'patchedBusinessBodies': 2,
                      'patchedBodySha256': {row['name']: row['patchedSha256'] for row in TARGETS},
                      'sqlSha256': digest(generated)}, sort_keys=True))


if __name__ == '__main__':
    main()
