#!/usr/bin/env python3
"""Generate local-only unfinished-work fences from the exact effective SQL.

No database access, migration registration, or historical source edits. Apply
work.sql first, then the generated serialization.sql in a disposable fixture.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'supabase/proposals/curriculum-work/serialization.sql'
spec = importlib.util.spec_from_file_location('compatibility_generator', ROOT / 'scripts/build-baseline-compatibility-consumers.py')
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)


def patch(text, old, new):
    if text.count(old) != 1:
        raise ValueError('curriculum_work_patch_anchor_drift')
    return text.replace(old, new, 1)


def generate():
    plan = json.loads((ROOT / 'supabase/updates/plan.json').read_text())
    paths = ['supabase/baseline/schema.sql'] + [row['file'] for row in plan['updates']]
    # Verify the immutable baseline/update chain before reading later candidates.
    base.effective_sources()
    paths += ['supabase/proposals/baseline-compatibility/schema.sql',
              'supabase/proposals/baseline-compatibility/consumers.sql',
              'supabase/proposals/baseline-compatibility/erasure.sql']
    functions = {}
    for path in paths:
        for name, signature, sql in base.function_statements((ROOT / path).read_bytes()):
            functions[name] = (path, signature, sql)

    name = 'private.service_written_work'
    writer = functions[name][2]
    writer = patch(writer, 'offset_n integer; revision_n integer;',
                   'offset_n integer; revision_n integer; cw_student uuid;')
    teacher_anchor = '  ctx:=private.lock_written_teacher_context(p_actor_id,p_auth_session_id,assignment,rel,unt,mutating);'
    writer = patch(writer, teacher_anchor, teacher_anchor + """
  if p_action='review' then
   select student_id into cw_student from public.written_work
    where id=(p_payload->>'workId')::uuid
      and school_id=(ctx->>'schoolId')::uuid and academic_year_id=(ctx->>'academicYearId')::uuid
      and class_id=(ctx->>'classId')::uuid and subject_program_id=(ctx->>'subjectProgramId')::uuid
      and curriculum_release_id=rel and unit_id=unt and current_submission_id is not null;
   if not found then raise exception 'written_work_unavailable'; end if;
   perform pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||cw_student::text,0));
  end if;""")
    student_anchor = '  e:=private.lock_student_learning_context(p_actor_id,p_auth_session_id,enrollment,rel,unt);'
    writer = patch(writer, student_anchor, """  -- Before own profile/context SHARE and before first work INSERT/row lock.
  if p_action in ('save','submit') then
   perform pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||p_actor_id::text,0));
  end if;
""" + student_anchor)

    feedback = functions['private.service_teacher_feedback'][2]
    feedback = patch(feedback, 'request_data jsonb; review uuid;',
                     'request_data jsonb; review uuid; cw_student uuid;')
    anchor = "  ctx:=private.lock_written_teacher_context(p_actor,p_auth,assignment,rel,unt,p_action<>'open');"
    feedback = patch(feedback, anchor, anchor + """
  -- The feedback workflow locks work before calling the private writer, so
  -- its mutating actions must obtain the same fence at this outer boundary.
  if p_action<>'open' then
   select student_id into cw_student from public.written_work
    where id=work and school_id=(ctx->>'schoolId')::uuid
      and academic_year_id=(ctx->>'academicYearId')::uuid and class_id=(ctx->>'classId')::uuid
      and subject_program_id=(ctx->>'subjectProgramId')::uuid and curriculum_release_id=rel and unit_id=unt
      and current_submission_id is not null;
   if not found then raise exception 'feedback_context_unavailable'; end if;
   perform pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||cw_student::text,0));
  end if;""")

    compatibility = functions['public.service_baseline_compatibility'][2]
    anchor = '     IF private.scoped_chapter_baseline(student,v.target_release_id,v.unit_id) IS NOT NULL'
    compatibility = patch(compatibility, anchor, """     -- After the unchanged exact-mapping idempotency path. A hold is only
     -- an observation and never waives this initial-transition barrier.
     IF private.curriculum_work_blocks_transition(student,e.subject_program_id,v.unit_id)
       THEN RAISE EXCEPTION 'baseline_compatibility_open_work'; END IF;
""" + anchor)

    erasure = functions['private.erase_student_data_legacy'][2]
    erasure = patch(erasure, "   'private.baseline_compatibility_mappings.student_id',",
                     "   'private.baseline_compatibility_mappings.student_id',\n   'private.curriculum_work_holds.student_id',")
    erasure = patch(erasure, "   'compatibility_mappings',(SELECT count(*) FROM private.baseline_compatibility_mappings WHERE student_id=p_student_id),",
                     "   'curriculum_work_holds',(SELECT count(*) FROM private.curriculum_work_holds WHERE student_id=p_student_id),\n   'compatibility_mappings',(SELECT count(*) FROM private.baseline_compatibility_mappings WHERE student_id=p_student_id),")

    blocker = """CREATE OR REPLACE FUNCTION private.curriculum_work_blocks_transition(p_student uuid,p_programme uuid,p_unit uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $function$
 SELECT EXISTS(
   SELECT 1 FROM public.learning_sessions s
   JOIN public.curriculum_releases cr ON cr.id=s.curriculum_release_id
   WHERE s.student_id=p_student AND s.status='active'
     AND (s.subject_program_id=p_programme OR cr.subject_program_id=p_programme)
     AND (s.governed_unit_id=p_unit OR (s.governed_unit_id IS NULL AND
       (EXISTS(SELECT 1 FROM public.curriculum_release_units ru
          WHERE ru.curriculum_release_id=s.curriculum_release_id AND ru.unit_id=p_unit AND ru.unit_code_snapshot=s.unit_code)
        OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_units ru
          WHERE ru.curriculum_release_id=s.curriculum_release_id AND ru.unit_code_snapshot=s.unit_code)))))
 OR EXISTS(SELECT 1 FROM public.written_work w
   WHERE w.student_id=p_student AND w.subject_program_id=p_programme AND w.unit_id=p_unit
     AND (w.state IN ('changes_requested','submitted')
       OR (w.state='draft' AND (w.draft_text<>'' OR w.current_submission_id IS NOT NULL))));
$function$;
REVOKE ALL ON FUNCTION private.curriculum_work_blocks_transition(uuid,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
"""
    targets = [('private.service_written_work', writer),
               ('private.service_teacher_feedback', feedback),
               ('public.service_baseline_compatibility', compatibility),
               ('private.erase_student_data_legacy', erasure)]
    header = ['-- GENERATED LOCAL CANDIDATE ONLY. Do not edit historical SQL or deploy alone.',
              '-- Apply after curriculum-work/work.sql; no global release-activation guard is added.',
              '-- Reproduce: scripts/build-curriculum-work-patches.py --check',
              '-- The source ledger pins each complete effective definition before bounded insertion.']
    for name, _ in targets:
        path, signature, sql = functions[name]
        header.append('-- ' + name + '(' + signature + ') <- ' + path
                      + ' definition-sha256=' + hashlib.sha256(sql.encode()).hexdigest())
    result = '\n'.join(header) + '\n\n' + blocker + '\n\n' + '\n\n'.join(sql for _, sql in targets) + '\n'
    parsed = base.function_statements(result.encode())
    if len(parsed) != 5 or {name for name, _, _ in parsed} != {name for name, _ in targets} | {'private.curriculum_work_blocks_transition'}:
        raise ValueError('curriculum_work_generated_definition_inventory')
    # The completed original-baseline/assessment contract and all three writing
    # prerequisite consumers must remain enrollment-aware in the derived body.
    if writer.count('private.scoped_chapter_baseline(p_actor_id,rel,unt,enrollment)') != 3:
        raise ValueError('curriculum_work_prerequisite_consumer_drift')
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    result = generate()
    if args.check:
        if OUTPUT.read_text() != result:
            raise SystemExit('serialization.sql is stale; run this generator')
        print('Curriculum work patches match pinned effective sources.')
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_text(result)
        print('Wrote local-only curriculum work serialization/grant/erasure patches.')


if __name__ == '__main__':
    main()
