-- LOCAL CANDIDATE ONLY. Gates are mandatory; these row locks additionally
-- handle SQL readers which use FOR UPDATE without performing protected DML.
-- All locks are NOWAIT so tuple/advisory order inversions fail closed.
CREATE OR REPLACE FUNCTION private.curriculum_transition_preflight_actor(p_actor uuid,p_auth uuid)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $function$
BEGIN
 PERFORM 1 FROM public.profiles p WHERE p.id=p_actor FOR SHARE NOWAIT;
 PERFORM 1 FROM auth.users u WHERE u.id=p_actor FOR SHARE NOWAIT;
 PERFORM 1 FROM auth.sessions a WHERE a.id=p_auth AND a.user_id=p_actor FOR SHARE NOWAIT;
EXCEPTION WHEN lock_not_available THEN
 RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03';
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_transition_preflight_rows(p_operation jsonb)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE ct_programme uuid:=(p_operation->>'subjectProgramId')::uuid;
 ct_pair uuid[]:=ARRAY[(p_operation->>'fromReleaseId')::uuid,(p_operation->>'toReleaseId')::uuid];
BEGIN
 -- These headers are read/locked by lifecycle and baseline consumers. Gate
 -- ownership is acquired first, before any actor, context or tuple assertion.
 PERFORM 1 FROM public.subject_programs p WHERE p.id=ct_programme ORDER BY p.id FOR SHARE NOWAIT;
 PERFORM 1 FROM public.curriculum_releases r WHERE r.id=ANY(ct_pair) ORDER BY r.id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.units u WHERE u.id IN(SELECT ru.unit_id FROM public.curriculum_release_units ru
   WHERE ru.curriculum_release_id=ANY(ct_pair)) ORDER BY u.id FOR SHARE NOWAIT;
 -- The active-claim INSERT checks its composite FK on release-unit rows.
 -- Locking public.units alone does not exclude an arbitrary FOR UPDATE reader
 -- of that FK parent, which would otherwise make the nested INSERT wait.
 PERFORM 1 FROM public.curriculum_release_units ru WHERE ru.curriculum_release_id=ANY(ct_pair)
   ORDER BY ru.curriculum_release_id,ru.unit_id FOR KEY SHARE NOWAIT;
 PERFORM 1 FROM private.active_curriculum_release_units a WHERE a.curriculum_release_id=ANY(ct_pair)
   ORDER BY a.unit_id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.institutional_class_enrollments e WHERE e.subject_program_id=ct_programme
   ORDER BY e.id FOR SHARE NOWAIT;
 PERFORM 1 FROM public.profiles p WHERE p.id IN(SELECT e.student_id FROM public.institutional_class_enrollments e
   WHERE e.subject_program_id=ct_programme) ORDER BY p.id FOR SHARE NOWAIT;
 PERFORM 1 FROM public.schools s WHERE s.id IN(SELECT e.school_id FROM public.institutional_class_enrollments e
   WHERE e.subject_program_id=ct_programme) ORDER BY s.id FOR KEY SHARE NOWAIT;
 PERFORM 1 FROM private.baseline_compatibility_versions v WHERE v.source_release_id=ANY(ct_pair)
   OR v.target_release_id=ANY(ct_pair) ORDER BY v.id FOR SHARE NOWAIT;
 PERFORM 1 FROM private.baseline_compatibility_mappings m WHERE m.target_release_id IN(
   SELECT r.id FROM public.curriculum_releases r WHERE r.subject_program_id=ct_programme)
   ORDER BY m.id FOR UPDATE NOWAIT;
 -- Baseline consumers can lock historical sources as well as declared grants.
 PERFORM 1 FROM public.learning_sessions s WHERE s.subject_program_id=ct_programme
   OR s.curriculum_release_id IN(SELECT r.id FROM public.curriculum_releases r WHERE r.subject_program_id=ct_programme)
   OR s.id IN(SELECT (g->>'sourceSessionId')::uuid FROM jsonb_array_elements(p_operation->'plannedGrants') g)
   ORDER BY s.id FOR SHARE NOWAIT;
EXCEPTION WHEN lock_not_available THEN
 RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03';
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_transition_apply_state(p_operation jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE ct_facts jsonb;
BEGIN
 ct_facts:=private.curriculum_transition_preview_state(p_operation,
   private.curriculum_transition_observe(p_operation));
 RETURN jsonb_build_object('dataSha256',ct_facts->>'dataSha256',
   'historySha256',ct_facts->>'preservationHistorySha256',
   'authoritySha256',ct_facts->>'authoritySha256');
END;$function$;

REVOKE ALL ON FUNCTION private.curriculum_transition_preflight_actor(uuid,uuid),
 private.curriculum_transition_preflight_rows(jsonb),private.curriculum_transition_apply_state(jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
