-- LOCAL CANDIDATE ONLY: student-owned curriculum history, read-only.
-- Source contracts: fresh baseline + ordered updates/plan.json, especially
-- assert_student_dashboard_session, assessment_policy_bindings, immutable
-- written_submissions/public written_reviews and saved release-unit snapshots.
-- No migration/update registration, backfill, recognition lookup, current
-- enrollment selection, current policy recomputation or learning-row locks.

CREATE OR REPLACE FUNCTION private.student_history_numeric_object(p_value jsonb,p_criteria jsonb DEFAULT NULL,p_uuid_keys boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $function$
DECLARE e record; criterion jsonb;
BEGIN
 IF jsonb_typeof(p_value) IS DISTINCT FROM 'object' THEN RETURN NULL; END IF;
 IF octet_length(p_value::text)>16384 OR (SELECT count(*) FROM jsonb_object_keys(p_value))>100 THEN RETURN NULL; END IF;
 IF NOT p_uuid_keys THEN
   IF jsonb_typeof(p_criteria) IS DISTINCT FROM 'array' THEN RETURN NULL; END IF;
   IF jsonb_array_length(p_criteria) NOT BETWEEN 1 AND 100 OR octet_length(p_criteria::text)>65536 THEN RETURN NULL; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_criteria) c WHERE jsonb_typeof(c) IS DISTINCT FROM 'object'
     OR jsonb_typeof(c->'key') IS DISTINCT FROM 'string' OR jsonb_typeof(c->'descriptors') IS DISTINCT FROM 'array')
   THEN RETURN NULL; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_criteria) c WHERE jsonb_array_length(c->'descriptors')=0
       OR EXISTS(SELECT 1 FROM jsonb_array_elements(c->'descriptors') d WHERE jsonb_typeof(d)<>'string'))
   THEN RETURN NULL; END IF;
   IF (SELECT count(DISTINCT c->>'key') FROM jsonb_array_elements(p_criteria) c)<>jsonb_array_length(p_criteria) THEN RETURN NULL; END IF;
 END IF;
 FOR e IN SELECT key,value FROM jsonb_each(p_value) LOOP
   IF octet_length(e.key)>128 OR e.key='' OR jsonb_typeof(e.value)<>'number' THEN RETURN NULL; END IF;
   IF (e.value#>>'{}')::numeric<0 OR trunc((e.value#>>'{}')::numeric)<>(e.value#>>'{}')::numeric THEN RETURN NULL; END IF;
   IF p_uuid_keys THEN
     IF e.key!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN NULL; END IF;
   ELSE
     SELECT c INTO criterion FROM jsonb_array_elements(p_criteria) c WHERE c->>'key'=e.key;
     IF NOT FOUND THEN RETURN NULL; END IF;
     IF (e.value#>>'{}')::numeric>jsonb_array_length(criterion->'descriptors')-1 THEN RETURN NULL; END IF;
   END IF;
 END LOOP;
 RETURN p_value;
END;$function$;

CREATE OR REPLACE FUNCTION private.student_history_score(p_value jsonb,p_points boolean)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $function$
DECLARE result jsonb;
BEGIN
 IF jsonb_typeof(p_value) IS DISTINCT FROM 'object'
   OR jsonb_typeof(p_value->'correct') IS DISTINCT FROM 'number'
   OR jsonb_typeof(p_value->'answered') IS DISTINCT FROM 'number'
   OR coalesce(jsonb_typeof(p_value->'percent'),'missing') NOT IN ('number','null')
 THEN RETURN NULL; END IF;
 IF (p_value->>'correct')::numeric<0 OR (p_value->>'answered')::numeric<0
   OR trunc((p_value->>'correct')::numeric)<>(p_value->>'correct')::numeric
   OR trunc((p_value->>'answered')::numeric)<>(p_value->>'answered')::numeric
   OR (p_value->>'correct')::numeric>(p_value->>'answered')::numeric
   OR (jsonb_typeof(p_value->'percent')='number' AND ((p_value->>'percent')::numeric<0 OR (p_value->>'percent')::numeric>100))
 THEN RETURN NULL; END IF;
 result:=jsonb_build_object('correct',p_value->'correct','answered',p_value->'answered','percent',p_value->'percent');
 IF p_points THEN
   IF jsonb_typeof(p_value->'earned') IS DISTINCT FROM 'number'
     OR jsonb_typeof(p_value->'possible') IS DISTINCT FROM 'number'
   THEN RETURN NULL; END IF;
   IF (p_value->>'earned')::numeric<0 OR (p_value->>'possible')::numeric<0
     OR (p_value->>'earned')::numeric>(p_value->>'possible')::numeric THEN RETURN NULL; END IF;
   result:=result||jsonb_build_object('earned',p_value->'earned','possible',p_value->'possible');
 END IF;
 RETURN result;
END;$function$;

CREATE OR REPLACE FUNCTION private.student_history_reporting(p_value jsonb,p_allowed_skills jsonb DEFAULT NULL,p_scope_known boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $function$
DECLARE points boolean; result jsonb; groups jsonb:='[]'; g jsonb; score jsonb; criteria jsonb; minima jsonb; denominator jsonb;
BEGIN
 IF jsonb_typeof(p_value) IS DISTINCT FROM 'object'
   OR p_value->>'schemaVersion' NOT IN ('haiedu-assessment-result-v2','haiedu-assessment-result-v3')
   OR p_value->>'schemaVersion' IS NULL OR jsonb_typeof(p_value->'groups') IS DISTINCT FROM 'array'
   OR octet_length(p_value::text)>65536
 THEN RETURN NULL; END IF;
 IF jsonb_array_length(p_value->'groups')>100 THEN RETURN NULL; END IF;
 IF p_scope_known THEN
   IF jsonb_typeof(p_allowed_skills) IS DISTINCT FROM 'array' THEN RETURN NULL; END IF;
   IF jsonb_array_length(p_allowed_skills)>10000 OR octet_length(p_allowed_skills::text)>65536 THEN RETURN NULL; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_allowed_skills) v WHERE jsonb_typeof(v)<>'string'
     OR (v#>>'{}')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
   THEN RETURN NULL; END IF;
 END IF;
 points:=p_value->>'schemaVersion'='haiedu-assessment-result-v3';
 score:=private.student_history_score(p_value->'overallScore',points);
 IF score IS NULL THEN RETURN NULL; END IF;
 result:=jsonb_build_object('schemaVersion',p_value->'schemaVersion','overallScore',score);
 FOR g IN SELECT value FROM jsonb_array_elements(p_value->'groups') LOOP
   IF jsonb_typeof(g) IS DISTINCT FROM 'object' OR jsonb_typeof(g->'key') IS DISTINCT FROM 'string'
     OR jsonb_typeof(g->'label') IS DISTINCT FROM 'string' OR jsonb_typeof(g->'determinesPass') IS DISTINCT FROM 'boolean'
   THEN RETURN NULL; END IF;
   IF octet_length(g->>'key')>128 OR octet_length(g->>'label')>1024 THEN RETURN NULL; END IF;
   IF points THEN score:=private.student_history_score(g,true);
   ELSE
     -- Both actual saved v2 variants exist. Keep their original field names;
     -- this temporary denominator is for validation only, never recomputation.
     IF g ? 'answered' AND g ? 'total' AND g->'answered' IS DISTINCT FROM g->'total' THEN RETURN NULL; END IF;
     denominator:=coalesce(g->'answered',g->'total');
     score:=private.student_history_score(g||jsonb_build_object('answered',denominator),false);
     IF NOT (g ? 'answered') THEN score:=score-'answered'; END IF;
     IF g ? 'total' THEN score:=score||jsonb_build_object('total',g->'total'); END IF;
   END IF;
   IF score IS NULL THEN RETURN NULL; END IF;
   groups:=groups||jsonb_build_array(score||jsonb_build_object('key',g->'key','label',g->'label','determinesPass',g->'determinesPass'));
 END LOOP;
 result:=result||jsonb_build_object('groups',groups);
 IF points THEN
   IF p_value->>'scoringStrategy' IS DISTINCT FROM 'normalized-item-score-v1' THEN RETURN NULL; END IF;
   result:=result||jsonb_build_object('scoringStrategy','normalized-item-score-v1');
 END IF;
 IF p_value ? 'score' THEN
   score:=private.student_history_score(p_value->'score',points);
   IF score IS NULL THEN RETURN NULL; END IF;
   result:=result||jsonb_build_object('score',score);
 END IF;
 IF p_value ? 'passed' THEN
   IF jsonb_typeof(p_value->'passed') IS DISTINCT FROM 'boolean' THEN RETURN NULL; END IF;
   result:=result||jsonb_build_object('passed',p_value->'passed');
 END IF;
 IF p_value ? 'passCriteria' THEN
   criteria:=p_value->'passCriteria';
   IF jsonb_typeof(criteria) IS DISTINCT FROM 'object'
     OR jsonb_typeof(criteria->'minimumPercent') IS DISTINCT FROM 'number' THEN RETURN NULL; END IF;
   IF (criteria->>'minimumPercent')::numeric NOT BETWEEN 0 AND 100 THEN RETURN NULL; END IF;
   IF p_scope_known THEN
     minima:=private.student_history_numeric_object(criteria->'minimumCorrectBySkill',NULL,true);
     IF minima IS NULL THEN RETURN NULL; END IF;
     IF EXISTS(SELECT 1 FROM jsonb_object_keys(minima) k
       WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_allowed_skills) allowed WHERE lower(allowed)=lower(k)))
     THEN RETURN NULL; END IF;
     result:=result||jsonb_build_object('passCriteria',jsonb_build_object('minimumPercent',criteria->'minimumPercent','minimumCorrectBySkill',minima));
   ELSE
     -- A genuine legacy report can retain its recorded grades without an
     -- invented skill binding. Unbound minima maps are never returned.
     result:=result||jsonb_build_object('passCriteria',jsonb_build_object('minimumPercent',criteria->'minimumPercent'));
   END IF;
 END IF;
 RETURN result;
END;$function$;

CREATE OR REPLACE FUNCTION private.student_history_policy(p_value jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $function$
BEGIN
 IF jsonb_typeof(p_value) IS DISTINCT FROM 'object'
   OR p_value->>'schemaVersion' IS NULL OR p_value->>'schemaVersion' NOT IN
     ('haiedu-assessment-policy-v1','haiedu-assessment-policy-v2','haiedu-assessment-policy-v3','haiedu-assessment-policy-v4','haiedu-assessment-policy-v5')
   OR jsonb_typeof(p_value->'policyKey') IS DISTINCT FROM 'string'
   OR jsonb_typeof(p_value->'version') IS DISTINCT FROM 'number'
   OR jsonb_typeof(p_value->'mode') IS DISTINCT FROM 'string'
   OR jsonb_typeof(p_value->'scoringStrategy') IS DISTINCT FROM 'string'
   OR jsonb_typeof(p_value->'plannedQuestionCount') IS DISTINCT FROM 'number'
   OR (p_value ? 'minimumPercent' AND coalesce(jsonb_typeof(p_value->'minimumPercent'),'missing') NOT IN ('number','null'))
 THEN RETURN NULL; END IF;
 IF octet_length(p_value::text)>65536 OR octet_length(p_value->>'policyKey') NOT BETWEEN 1 AND 256
   OR octet_length(p_value->>'scoringStrategy') NOT BETWEEN 1 AND 128 OR octet_length(p_value->>'mode') NOT BETWEEN 1 AND 64
 THEN RETURN NULL; END IF;
 IF (p_value->>'version')::numeric NOT BETWEEN 1 AND 2147483647 OR trunc((p_value->>'version')::numeric)<>(p_value->>'version')::numeric
   OR (p_value->>'plannedQuestionCount')::numeric NOT BETWEEN 1 AND 2147483647
   OR trunc((p_value->>'plannedQuestionCount')::numeric)<>(p_value->>'plannedQuestionCount')::numeric
 THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('schemaVersion',p_value->'schemaVersion','policyKey',p_value->'policyKey',
   'version',p_value->'version','mode',p_value->'mode','scoringStrategy',p_value->'scoringStrategy',
   'plannedQuestionCount',p_value->'plannedQuestionCount','minimumPercent',p_value->'minimumPercent');
END;$function$;

CREATE OR REPLACE FUNCTION private.student_history_session(p_student uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $function$
DECLARE s public.learning_sessions%rowtype; r record; exact boolean; context jsonb; provenance jsonb;
 policy jsonb; reporting jsonb; percent jsonb; title text:=''; grade jsonb; basis text;
 correct_n jsonb; answered_n jsonb; planned_n jsonb; outcome jsonb;
BEGIN
 SELECT * INTO s FROM public.learning_sessions WHERE id=p_id AND student_id=p_student AND status='completed';
 IF NOT FOUND THEN RETURN NULL; END IF;
 -- Validate only saved identities, never active/status/date entitlements.
 SELECT e.id enrollment_id,e.school_id,e.academic_year_id,e.class_id,e.subject_program_id,
   cr.id release_id,cr.version_label release_label,cr.release_number,ru.unit_id,ru.unit_code_snapshot,ru.title_hy_snapshot,
   bp.id blueprint_id,bp.version_number blueprint_version,b.id binding_id,b.snapshot_fingerprint,
   b.policy_snapshot,b.skill_scope_snapshot,m.id model_id,m.version_label model_version,rb.id runtime_id,ap.id mastery_id,ap.version_number mastery_version
 INTO r
 FROM public.institutional_class_enrollments e
 JOIN public.institutional_memberships sm ON sm.id=e.student_membership_id AND sm.school_id=e.school_id AND sm.person_id=p_student AND sm.role='student'
 JOIN public.schools sch ON sch.id=e.school_id
 JOIN public.academic_years y ON y.id=e.academic_year_id AND y.school_id=e.school_id
 JOIN public.classes cl ON cl.id=e.class_id AND cl.school_id=e.school_id AND cl.academic_year_id=e.academic_year_id
 JOIN public.subject_programs sp ON sp.id=e.subject_program_id AND sp.subject_id=cl.subject_id AND sp.grade_id=cl.grade_id
 JOIN public.teacher_assignments a ON a.id=e.teacher_assignment_id AND a.school_id=e.school_id
   AND a.academic_year_id=e.academic_year_id AND a.class_id=e.class_id AND a.subject_program_id=e.subject_program_id
 JOIN public.institutional_memberships tm ON tm.id=a.teacher_membership_id AND tm.school_id=a.school_id AND tm.role='teacher'
 JOIN public.curriculum_releases cr ON cr.id=s.curriculum_release_id AND cr.subject_program_id=e.subject_program_id
 JOIN public.curriculum_release_units ru ON ru.curriculum_release_id=cr.id AND ru.unit_id=s.governed_unit_id AND ru.unit_code_snapshot=s.unit_code
 JOIN public.units u ON u.id=ru.unit_id AND u.subject_program_id=e.subject_program_id
 JOIN public.assessment_policy_bindings b ON b.id=s.assessment_policy_binding_id
   AND (b.curriculum_release_id,b.unit_id,b.subject_program_id,b.learning_model_configuration_id,b.academic_mastery_policy_id)
     =(s.curriculum_release_id,s.governed_unit_id,s.subject_program_id,s.learning_model_configuration_id,s.academic_mastery_policy_id)
 JOIN public.assessment_blueprints bp ON bp.id=b.assessment_blueprint_id AND bp.id=s.assessment_blueprint_id
   AND bp.curriculum_release_id=b.curriculum_release_id AND bp.unit_id=b.unit_id AND bp.purpose=s.mode
 JOIN public.learning_model_configurations m ON m.id=b.learning_model_configuration_id
 JOIN public.runtime_builds rb ON rb.id=s.runtime_build_id
 JOIN public.academic_mastery_policy_versions ap ON ap.id=b.academic_mastery_policy_id
 WHERE e.id=s.institutional_class_enrollment_id AND e.student_id=p_student
   AND (e.school_id,e.academic_year_id,e.class_id,e.teacher_assignment_id,e.subject_program_id)
     =(s.school_id,s.academic_year_id,s.class_id,s.teacher_assignment_id,s.subject_program_id)
   AND s.academic_context_status='exact' AND s.provenance_status='exact'
   AND s.model_provenance_status='exact' AND s.runtime_provenance_status='exact'
   AND s.metadata->>'assessmentPolicyFingerprint'=b.snapshot_fingerprint
   AND b.policy_snapshot->>'curriculumReleaseId'=s.curriculum_release_id::text
   AND b.policy_snapshot->>'unitId'=s.governed_unit_id::text
   AND b.policy_snapshot->>'subjectProgramId'=s.subject_program_id::text
   AND b.policy_snapshot->>'learningModelConfigurationId'=s.learning_model_configuration_id::text
   AND b.policy_snapshot->>'academicMasteryPolicyId'=s.academic_mastery_policy_id::text
   AND b.policy_snapshot->>'mode'=s.mode;
 exact:=FOUND;
 IF NOT exact AND s.assessment_policy_binding_id IS NOT NULL THEN RETURN NULL; END IF;
 -- Result evidence is independent of institutional context. Recognized saved
 -- reporting is authoritative for its own scalar grades, including legacy
 -- reports; an explicitly unknown/malformed report never falls back to counters.
 IF s.metadata ? 'assessmentResultReporting' THEN
   reporting:=private.student_history_reporting(s.metadata->'assessmentResultReporting',
     CASE WHEN exact THEN r.skill_scope_snapshot END,exact);
   IF reporting IS NULL THEN basis:='unavailable';
   ELSE
     basis:='saved_reporting';
     grade:=coalesce(reporting->'score',reporting->'overallScore');
     correct_n:=grade->'correct'; answered_n:=grade->'answered'; percent:=grade->'percent';
     IF reporting ? 'passed' THEN
       outcome:=CASE WHEN reporting->'passed'='true'::jsonb THEN '"passed"'::jsonb ELSE '"failed"'::jsonb END;
     END IF;
   END IF;
 ELSE
   basis:='saved_summary'; correct_n:=to_jsonb(s.correct_count); answered_n:=to_jsonb(s.answered_count);
   planned_n:=to_jsonb(s.planned_item_count); percent:=to_jsonb(s.score_percent); outcome:=to_jsonb(s.assessment_result);
 END IF;
 IF exact THEN
   context:=jsonb_build_object('status','exact','bindingBasis','session_snapshot','enrollmentId',r.enrollment_id,
     'schoolId',r.school_id,'academicYearId',r.academic_year_id,'classId',r.class_id,'subjectProgramId',r.subject_program_id,
     'curriculumReleaseId',r.release_id,'releaseLabel',r.release_label,'releaseNumber',r.release_number,
     'unitId',r.unit_id,'unitCode',r.unit_code_snapshot,'unitTitle',r.title_hy_snapshot);
   policy:=private.student_history_policy(r.policy_snapshot);
   title:=r.title_hy_snapshot;
   provenance:=jsonb_build_object('status',CASE WHEN policy IS NULL THEN 'unavailable' ELSE 'exact' END,
     'reason',CASE WHEN policy IS NULL THEN 'policy_snapshot_unavailable' END,'originalSubmissionEnrollmentUnavailable',false,
     'blueprintId',r.blueprint_id,'blueprintVersion',r.blueprint_version,'policyBindingId',r.binding_id,
     'policyFingerprint',r.snapshot_fingerprint,'learningModelId',r.model_id,'learningModelVersion',r.model_version,
     'runtimeBuildId',r.runtime_id,'academicMasteryPolicyId',r.mastery_id,'academicMasteryPolicyVersion',r.mastery_version);
 ELSE
   context:=jsonb_build_object('status','unavailable','bindingBasis','unavailable','enrollmentId',NULL,'schoolId',NULL,
     'academicYearId',NULL,'classId',NULL,'subjectProgramId',NULL,'curriculumReleaseId',s.curriculum_release_id,
     'releaseLabel',NULL,'releaseNumber',NULL,'unitId',NULL,'unitCode',s.unit_code,'unitTitle',NULL);
   provenance:=jsonb_build_object('status','unavailable','reason','saved_binding_unavailable','originalSubmissionEnrollmentUnavailable',false,
     'blueprintId',NULL,'blueprintVersion',NULL,'policyBindingId',NULL,'policyFingerprint',NULL,'learningModelId',NULL,
     'learningModelVersion',NULL,'runtimeBuildId',NULL,'academicMasteryPolicyId',NULL,'academicMasteryPolicyVersion',NULL);
 END IF;
 RETURN jsonb_build_object('kind','session','id',s.id,'occurredAt',s.completed_at,'title',title,'mode',s.mode,
   'context',context,'result',jsonb_build_object('status',CASE WHEN basis='unavailable' THEN 'unavailable' ELSE 'available' END,
     'basis',basis,'correct',correct_n,'answered',answered_n,'planned',planned_n,'percent',percent,
     'outcome',outcome,'reporting',reporting),'provenance',provenance,'policy',policy,'writing',NULL);
END;$function$;

CREATE OR REPLACE FUNCTION private.student_history_writing(p_student uuid,p_id uuid,p_detail boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $function$
DECLARE sub public.written_submissions%rowtype; w public.written_work%rowtype; t public.written_task_versions%rowtype;
 r record; exact boolean; context jsonb; result jsonb; outcome text; title text:=''; reviews jsonb:='[]';
BEGIN
 SELECT * INTO sub FROM public.written_submissions WHERE id=p_id;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO w FROM public.written_work WHERE id=sub.work_id AND student_id=p_student;
 IF NOT FOUND THEN RETURN NULL; END IF;
 -- Every submitted version belongs to its actual work, not to the work's
 -- replaceable current_submission_id pointer. Task scope must agree exactly.
 SELECT * INTO t FROM public.written_task_versions WHERE id=w.task_version_id
   AND (subject_program_id,curriculum_release_id,unit_id)=(w.subject_program_id,w.curriculum_release_id,w.unit_id)
   AND reviewed_at IS NOT NULL AND status IN ('approved','retired');
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT e.id enrollment_id,e.teacher_assignment_id assignment_id,e.school_id,e.academic_year_id,e.class_id,e.subject_program_id,
   cr.id release_id,cr.version_label release_label,cr.release_number,ru.unit_id,ru.unit_code_snapshot,ru.title_hy_snapshot
 INTO r
 FROM public.institutional_class_enrollments e
 JOIN public.institutional_memberships sm ON sm.id=e.student_membership_id AND sm.school_id=e.school_id AND sm.person_id=p_student AND sm.role='student'
 JOIN public.schools sch ON sch.id=e.school_id
 JOIN public.academic_years y ON y.id=e.academic_year_id AND y.school_id=e.school_id
 JOIN public.classes cl ON cl.id=e.class_id AND cl.school_id=e.school_id AND cl.academic_year_id=e.academic_year_id
 JOIN public.subject_programs sp ON sp.id=e.subject_program_id AND sp.subject_id=cl.subject_id AND sp.grade_id=cl.grade_id
 JOIN public.teacher_assignments a ON a.id=e.teacher_assignment_id AND a.school_id=e.school_id
   AND a.academic_year_id=e.academic_year_id AND a.class_id=e.class_id AND a.subject_program_id=e.subject_program_id
 JOIN public.institutional_memberships tm ON tm.id=a.teacher_membership_id AND tm.school_id=a.school_id AND tm.role='teacher'
 JOIN public.curriculum_releases cr ON cr.id=w.curriculum_release_id AND cr.subject_program_id=w.subject_program_id
 JOIN public.curriculum_release_units ru ON ru.curriculum_release_id=cr.id AND ru.unit_id=w.unit_id
 JOIN public.units u ON u.id=ru.unit_id AND u.subject_program_id=w.subject_program_id
 WHERE e.id=w.enrollment_id AND e.student_id=p_student
   AND (e.school_id,e.academic_year_id,e.class_id,e.subject_program_id)=(w.school_id,w.academic_year_id,w.class_id,w.subject_program_id);
 exact:=FOUND;
 IF NOT exact THEN RETURN NULL; END IF;
 IF exact THEN
   context:=jsonb_build_object('status','exact','bindingBasis','saved_work_context','enrollmentId',r.enrollment_id,
     'schoolId',r.school_id,'academicYearId',r.academic_year_id,'classId',r.class_id,'subjectProgramId',r.subject_program_id,
     'curriculumReleaseId',r.release_id,'releaseLabel',r.release_label,'releaseNumber',r.release_number,
     'unitId',r.unit_id,'unitCode',r.unit_code_snapshot,'unitTitle',r.title_hy_snapshot);
   IF jsonb_typeof(t.definition->'title')='string' THEN title:=t.definition->>'title'; END IF;
   SELECT v.decision INTO outcome FROM public.written_reviews v WHERE v.submission_id=sub.id
     AND (v.teacher_assignment_id IS NULL OR EXISTS(SELECT 1 FROM public.teacher_assignments a
       WHERE a.id=v.teacher_assignment_id AND (a.school_id,a.academic_year_id,a.class_id,a.subject_program_id)
         =(w.school_id,w.academic_year_id,w.class_id,w.subject_program_id)))
     ORDER BY v.version_no DESC,v.created_at DESC,v.id DESC LIMIT 1;
   IF p_detail THEN
     SELECT coalesce(jsonb_agg(jsonb_build_object('version',v.version_no,'decision',v.decision,
       'scores',private.student_history_numeric_object(v.criterion_scores,t.definition->'criteria',false),'feedback',v.feedback,'createdAt',v.created_at)
       ORDER BY v.version_no,v.created_at,v.id),'[]'::jsonb) INTO reviews
     FROM public.written_reviews v WHERE v.submission_id=sub.id
       AND (v.teacher_assignment_id IS NULL OR EXISTS(SELECT 1 FROM public.teacher_assignments a
         WHERE a.id=v.teacher_assignment_id AND (a.school_id,a.academic_year_id,a.class_id,a.subject_program_id)
           =(w.school_id,w.academic_year_id,w.class_id,w.subject_program_id)));
   END IF;
 END IF;
 result:=jsonb_build_object('kind','writing','id',sub.id,'occurredAt',sub.submitted_at,'title',title,'mode','writing','context',context,
   'result',jsonb_build_object('status',CASE WHEN outcome IS NULL THEN 'unavailable' ELSE 'available' END,
     'basis',CASE WHEN outcome IS NULL THEN 'unavailable' ELSE 'published_review' END,
     'correct',NULL,'answered',NULL,'planned',NULL,'percent',NULL,'outcome',outcome,'reporting',NULL),
   'provenance',jsonb_build_object('status','unavailable','reason','submission_enrollment_not_snapshotted',
     'originalSubmissionEnrollmentUnavailable',true,'blueprintId',NULL,'blueprintVersion',NULL,'policyBindingId',NULL,
     'policyFingerprint',NULL,'learningModelId',NULL,'learningModelVersion',NULL,'runtimeBuildId',NULL,
     'academicMasteryPolicyId',NULL,'academicMasteryPolicyVersion',NULL),'policy',NULL,
   'writing',jsonb_build_object('taskVersionId',CASE WHEN exact THEN t.id END,'taskVersion',CASE WHEN exact THEN t.version_no END,
     'submissionVersion',sub.version_no,'wordCount',sub.word_count));
 IF p_detail THEN result:=result||jsonb_build_object('responseText',sub.response_text,'reviews',reviews); END IF;
 RETURN result;
END;$function$;

CREATE OR REPLACE FUNCTION public.service_student_history(p_student_id uuid,p_auth_session_id uuid,p_action text,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE offset_n integer:=0; enrollment uuid; unit uuid; identity uuid; entry record; item jsonb; items jsonb:='[]';
 n integer:=0; more boolean:=false; result jsonb;
BEGIN
 PERFORM private.assert_student_dashboard_session(p_student_id,p_auth_session_id);
 IF p_action IS NULL OR p_action NOT IN ('list','detail') OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
   OR octet_length(p_payload::text)>16384
 THEN RAISE EXCEPTION 'student_history_invalid'; END IF;
 IF p_action='list' THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('offset','enrollmentId','unitId'))
     OR (p_payload ? 'enrollmentId')<>(p_payload ? 'unitId') THEN RAISE EXCEPTION 'student_history_invalid'; END IF;
   IF p_payload ? 'offset' THEN
     IF jsonb_typeof(p_payload->'offset') IS DISTINCT FROM 'number'
       OR (p_payload->>'offset')!~'^(0|[1-9][0-9]*)$' THEN RAISE EXCEPTION 'student_history_invalid'; END IF;
     IF (p_payload->>'offset')::numeric>100000 THEN RAISE EXCEPTION 'student_history_invalid'; END IF;
     offset_n:=(p_payload->>'offset')::integer;
   END IF;
   IF p_payload ? 'enrollmentId' THEN
     IF jsonb_typeof(p_payload->'enrollmentId') IS DISTINCT FROM 'string' OR jsonb_typeof(p_payload->'unitId') IS DISTINCT FROM 'string'
       OR (p_payload->>'enrollmentId')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR (p_payload->>'unitId')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     THEN RAISE EXCEPTION 'student_history_invalid'; END IF;
     enrollment:=(p_payload->>'enrollmentId')::uuid; unit:=(p_payload->>'unitId')::uuid;
   END IF;
   -- Fixed page size is an API transport bound, not a learning/content rule.
   FOR entry IN
     WITH candidates AS (
       SELECT 'session'::text kind,s.id,s.completed_at occurred_at,private.student_history_session(p_student_id,s.id) value
       FROM public.learning_sessions s WHERE s.student_id=p_student_id AND s.status='completed'
       UNION ALL
       SELECT 'writing'::text,sub.id,sub.submitted_at,private.student_history_writing(p_student_id,sub.id,false)
       FROM public.written_submissions sub JOIN public.written_work w ON w.id=sub.work_id WHERE w.student_id=p_student_id
     )
     SELECT kind,id,occurred_at,value FROM candidates WHERE value IS NOT NULL
       AND (enrollment IS NULL OR (value#>>'{context,enrollmentId}'=enrollment::text AND value#>>'{context,unitId}'=unit::text))
     ORDER BY occurred_at DESC NULLS LAST,kind,id DESC OFFSET offset_n LIMIT 26
   LOOP
     n:=n+1;
     IF n<=25 THEN items:=items||jsonb_build_array(entry.value); ELSE more:=true; END IF;
   END LOOP;
   result:=jsonb_build_object('version','student-curriculum-history-v1','readOnly',true,'items',items,
     'hasMore',more,'nextOffset',CASE WHEN more THEN offset_n+25 END);
 ELSE
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('kind','id'))
     OR jsonb_typeof(p_payload->'kind') IS DISTINCT FROM 'string'
     OR p_payload->>'kind' NOT IN ('session','writing') OR p_payload->>'kind' IS NULL
     OR jsonb_typeof(p_payload->'id') IS DISTINCT FROM 'string'
     OR (p_payload->>'id')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   THEN RAISE EXCEPTION 'student_history_invalid'; END IF;
   identity:=(p_payload->>'id')::uuid;
   IF p_payload->>'kind'='session' THEN item:=private.student_history_session(p_student_id,identity);
   ELSE item:=private.student_history_writing(p_student_id,identity,true); END IF;
   IF item IS NULL THEN RAISE EXCEPTION 'student_history_not_found'; END IF;
   result:=jsonb_build_object('version','student-curriculum-history-v1','readOnly',true,'item',item);
 END IF;
 PERFORM private.assert_student_dashboard_session(p_student_id,p_auth_session_id);
 RETURN result;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
 RAISE EXCEPTION 'student_history_invalid';
END;$function$;

REVOKE ALL ON FUNCTION private.student_history_numeric_object(jsonb,jsonb,boolean),private.student_history_score(jsonb,boolean),
 private.student_history_reporting(jsonb,jsonb,boolean),private.student_history_policy(jsonb),private.student_history_session(uuid,uuid),
 private.student_history_writing(uuid,uuid,boolean),public.service_student_history(uuid,uuid,text,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.service_student_history(uuid,uuid,text,jsonb) TO service_role;
