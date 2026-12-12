#!/usr/bin/env python3
"""Derive the local transition-participant erasure addition without old edits."""
import argparse
import hashlib
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = 'supabase/proposals/curriculum-work/serialization.sql'
SOURCE_SHA256 = '9eaa281d9d6ab92b91cbf0c6a228112459043c8e35b49fbde9d3d8b693622bb2'
OUTPUT = ROOT / 'supabase/proposals/curriculum-transition/erasure.sql'


def generate():
    spec = importlib.util.spec_from_file_location('transition_erasure_parser', ROOT / 'scripts/build-baseline-compatibility-consumers.py')
    parser = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(parser)
    parser.effective_sources()
    data = (ROOT / SOURCE).read_bytes()
    if hashlib.sha256(data).hexdigest() != SOURCE_SHA256:
        raise ValueError('curriculum_transition_erasure_source_drift')
    matches = [(signature, text) for name, signature, text in parser.function_statements(data)
               if name == 'private.erase_student_data_legacy']
    if len(matches) != 1:
        raise ValueError('curriculum_transition_erasure_function_inventory')
    signature, body = matches[0]
    for old, new in [
        ("   'private.curriculum_work_holds.student_id',", "   'private.curriculum_work_holds.student_id',\n   'private.curriculum_transition_participants.student_id',"),
        ("   'curriculum_work_holds',(SELECT count(*) FROM private.curriculum_work_holds WHERE student_id=p_student_id),",
         "   'transition_participations',(SELECT count(*) FROM private.curriculum_transition_participants WHERE student_id=p_student_id),\n   'curriculum_work_holds',(SELECT count(*) FROM private.curriculum_work_holds WHERE student_id=p_student_id),"),
        ("   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_events WHERE actor_id=p_student_id)",
         "   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_events WHERE actor_id=p_student_id)\n   OR EXISTS(SELECT 1 FROM private.curriculum_transition_receipts WHERE actor_id=p_student_id)"),
    ]:
        if body.count(old) != 1:
            raise ValueError('curriculum_transition_erasure_anchor_drift')
        body = body.replace(old, new, 1)
    result = ('-- GENERATED LOCAL CANDIDATE ONLY; install after transition.sql.\n'
              '-- Reproduce: python scripts/build-curriculum-transition-erasure.py --check\n'
              '-- Source: ' + SOURCE + ' sha256=' + SOURCE_SHA256 + '\n'
              '-- Adds the owned profile FK/count and preserves the staff-history offboarding gate.\n'
              '-- Multi-learner operation headers are retained; owned participants cascade.\n\n' + body + '\n')
    parsed = parser.function_statements(result.encode())
    if len(parsed) != 1 or parsed[0][:2] != ('private.erase_student_data_legacy', signature):
        raise ValueError('curriculum_transition_erasure_generated_inventory')
    return result


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--check', action='store_true')
    check = args.parse_args().check
    generated = generate()
    if check:
        if OUTPUT.read_text() != generated:
            raise SystemExit('Transition erasure proposal is stale.')
        print('Transition erasure proposal matches pinned effective source.')
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_text(generated)
        print('Wrote local transition-participant erasure proposal.')


if __name__ == '__main__':
    main()
