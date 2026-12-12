#!/usr/bin/env python3
"""Assemble the reviewed LOCAL transition candidate; no database/network access."""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path
from pglast import parse_sql, parser

ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / 'supabase/proposals/curriculum-transition'
SOURCES = ('state.sql', 'observe.sql', 'preview.sql', 'coordination.sql',
           'learner-coordination.sql', 'answer-links.sql', 'apply-scope.sql',
           'transition.template.sql', 'footprint.sql', 'entries.sql')


def build():
    plan = json.loads((ROOT / 'supabase/updates/plan.json').read_text())
    ledger = ['supabase/baseline/schema.sql', 'supabase/updates/plan.json']
    ledger += [row['file'] for row in plan['updates']]
    ledger += ['supabase/proposals/baseline-compatibility/schema.sql',
               'supabase/proposals/baseline-compatibility/consumers.sql',
               'supabase/proposals/baseline-compatibility/erasure.sql',
               'supabase/proposals/student-history/history.sql',
               'supabase/proposals/curriculum-work/work.sql',
               'supabase/proposals/curriculum-work/serialization.sql']
    for path, expected in plan['baselineFiles'].items():
        if hashlib.sha256((ROOT / path).read_bytes()).hexdigest() != expected:
            raise ValueError('transition_baseline_source_drift')
    for row in plan['updates']:
        if hashlib.sha256((ROOT / row['file']).read_bytes()).hexdigest() != row['sha256']:
            raise ValueError('transition_update_source_drift')
    header = ['-- GENERATED LOCAL CANDIDATE ONLY. Not registered in migrations or update plan.',
              '-- Reproduce with scripts/build-curriculum-transition.py --check.',
              '-- Apply after the pinned compatibility/history/unfinished-work candidates.',
              '-- Preview is optimistic; commit uses programme gates and an exact own-write firewall.',
              '-- No scale/performance approval is implied.',
              '-- Standard deferred constraints must remain deferred to the outer COMMIT.',
              '-- Trusted owner DDL/constraint-mode/trigger bypass is outside this app boundary.']
    for name in ledger:
        header.append('-- ' + name + ': ' + hashlib.sha256((ROOT / name).read_bytes()).hexdigest())
    parts = []
    for name in SOURCES:
        data = (FOLDER / name).read_bytes()
        header.append('-- ' + name + ': ' + hashlib.sha256(data).hexdigest())
        parts.append(data.decode())
    result = '\n'.join(header) + '\n\n' + '\n\n'.join(parts)
    statements = parse_sql(result)
    encoded_result = result.encode('utf-8')
    functions = 0
    for raw in statements:
        if raw.stmt.__class__.__name__ != 'CreateFunctionStmt':
            continue
        options = {item.defname: item.arg for item in raw.stmt.options}
        if getattr(options.get('language'), 'sval', None) == 'plpgsql':
            sql = (encoded_result[raw.stmt_location:raw.stmt_location + raw.stmt_len]
                   if raw.stmt_len else encoded_result[raw.stmt_location:]).decode('utf-8')
            parser.parse_plpgsql_json(sql)
            functions += 1
    return result, len(statements), functions


def main():
    argument_parser = argparse.ArgumentParser(description=__doc__)
    argument_parser.add_argument('--check', action='store_true')
    arguments = argument_parser.parse_args()
    generated, statements, functions = build()
    output = FOLDER / 'transition.sql'
    if arguments.check:
        if output.read_text() != generated:
            raise SystemExit('transition.sql differs from its reviewed sources')
    else:
        output.write_text(generated)
    print(f'Local transition candidate: {statements} statements, {functions} PL/pgSQL bodies; ' + ('current.' if arguments.check else 'written.'))


if __name__ == '__main__':
    main()
