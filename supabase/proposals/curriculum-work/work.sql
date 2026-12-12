-- LOCAL CANDIDATE ONLY. Apply after student-history/history.sql and the
-- baseline-compatibility candidates. Not registered as a production update.
-- A hold is an immutable learner observation. It changes no learning state,
-- clears no prerequisite/open-work blocker and grants no retired delivery.

CREATE TABLE private.curriculum_work_holds (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 session_id uuid REFERENCES public.learning_sessions(id) ON DELETE CASCADE,
 writing_work_id uuid REFERENCES public.written_work(id) ON DELETE CASCADE,
 request_id uuid NOT NULL,
 expected_fingerprint text NOT NULL CHECK(expected_fingerprint ~ '^[0-9a-f]{64}$'),
 expected_revision integer CHECK(expected_revision>=0),
 reason text NOT NULL CHECK(char_length(reason) BETWEEN 1 AND 1000 AND btrim(reason)<>''),
 actor_auth_session_id uuid NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 disposition text NOT NULL DEFAULT 'held_unchanged' CHECK(disposition='held_unchanged'),
 CHECK((session_id IS NOT NULL AND writing_work_id IS NULL AND expected_revision IS NULL)
    OR (session_id IS NULL AND writing_work_id IS NOT NULL AND expected_revision IS NOT NULL)),
 UNIQUE(student_id,request_id)
);
CREATE INDEX curriculum_work_holds_session ON private.curriculum_work_holds(student_id,session_id,recorded_at DESC,id);
CREATE INDEX curriculum_work_holds_writing ON private.curriculum_work_holds(student_id,writing_work_id,recorded_at DESC,id);
ALTER TABLE private.curriculum_work_holds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.curriculum_work_holds FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.guard_curriculum_work_hold()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $function$
BEGIN
 IF TG_OP='DELETE' THEN
   IF pg_trigger_depth()<=1 THEN RAISE EXCEPTION 'curriculum_work_hold_immutable'; END IF;
   RETURN OLD;
 END IF;
 IF TG_OP='UPDATE' THEN RAISE EXCEPTION 'curriculum_work_hold_immutable'; END IF;
 IF NEW.session_id IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM public.learning_sessions s WHERE s.id=NEW.session_id AND s.student_id=NEW.student_id)
   THEN RAISE EXCEPTION 'curriculum_work_forbidden'; END IF;
 ELSE
   IF NOT EXISTS(SELECT 1 FROM public.written_work w WHERE w.id=NEW.writing_work_id AND w.student_id=NEW.student_id)
   THEN RAISE EXCEPTION 'curriculum_work_forbidden'; END IF;
 END IF;
 RETURN NEW;
END;$function$;

-- Called only after the outer RPC owns the learner advisory. This checks
-- existing original authority, never an exception for retired delivery.
CREATE OR REPLACE FUNCTION private.curriculum_work_can_continue(p_student uuid,p_auth uuid,p_kind text,p_id uuid,p_context jsonb)
RETURNS boolean LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE s public.learning_sessions%rowtype; w public.written_work%rowtype; b public.assessment_policy_bindings%rowtype; baseline_required boolean;
BEGIN
 IF p_context->>'status' IS DISTINCT FROM 'exact' THEN RETURN false; END IF;
 IF p_kind='session' THEN
   SELECT * INTO s FROM public.learning_sessions WHERE id=p_id AND student_id=p_student AND status='active';
   IF NOT FOUND OR s.assessment_policy_binding_id IS NULL THEN RETURN false; END IF;
   PERFORM private.lock_student_learning_context(p_student,p_auth,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id);
   SELECT * INTO b FROM public.assessment_policy_bindings WHERE id=s.assessment_policy_binding_id;
   IF NOT FOUND THEN RETURN false; END IF;
   IF b.policy_snapshot->'baselineRequired'='true'::jsonb
     AND private.scoped_chapter_baseline(p_student,s.curriculum_release_id,s.governed_unit_id,s.institutional_class_enrollment_id) IS NULL
   THEN RETURN false; END IF;
 ELSE
   SELECT * INTO w FROM public.written_work WHERE id=p_id AND student_id=p_student AND state IN ('draft','changes_requested');
   IF NOT FOUND THEN RETURN false; END IF;
   PERFORM private.lock_student_learning_context(p_student,p_auth,w.enrollment_id,w.curriculum_release_id,w.unit_id);
   SELECT t.definition->'baselineRequired'='true'::jsonb INTO baseline_required
     FROM public.written_task_versions t WHERE t.id=w.task_version_id AND t.status='approved';
   IF NOT FOUND OR (baseline_required AND private.scoped_chapter_baseline(p_student,w.curriculum_release_id,w.unit_id,w.enrollment_id) IS NULL)
   THEN RETURN false; END IF;
 END IF;
 RETURN true;
EXCEPTION WHEN raise_exception THEN
 IF SQLERRM IN ('learning_context_unavailable','chapter_diagnostic_required','baseline_compatibility_unavailable') THEN RETURN false; END IF;
 RAISE;
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_work_item(p_student uuid,p_auth uuid,p_kind text,p_id uuid,p_detail boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE s public.learning_sessions%rowtype; w public.written_work%rowtype; context jsonb; fingerprint text; can_continue boolean;
 title text:=''; state text; mode text; occurred timestamptz; revision integer; progress jsonb; item jsonb; drafts jsonb;
BEGIN
 IF p_kind='session' THEN
   SELECT * INTO s FROM public.learning_sessions WHERE id=p_id AND student_id=p_student;
   IF NOT FOUND THEN RETURN NULL; END IF;
   context:=private.curriculum_work_session_context(p_student,p_id);
   state:=s.status; mode:=s.mode; occurred:=s.updated_at;
   progress:=jsonb_build_object('answered',s.answered_count,'planned',s.planned_item_count,'wordCount',NULL,
     'savedDraftCount',(SELECT count(*) FROM public.learning_response_drafts d JOIN public.learning_session_items i ON i.id=d.session_item_id
       WHERE i.session_id=s.id AND d.student_id=p_student));
 ELSE
   SELECT * INTO w FROM public.written_work WHERE id=p_id AND student_id=p_student;
   IF NOT FOUND THEN RETURN NULL; END IF;
   context:=private.curriculum_work_writing_context(p_student,p_id);
   state:=w.state; mode:='writing'; occurred:=w.updated_at; revision:=w.revision;
   SELECT CASE WHEN jsonb_typeof(t.definition->'title')='string' THEN t.definition->>'title' ELSE '' END INTO title
     FROM public.written_task_versions t WHERE t.id=w.task_version_id;
   progress:=jsonb_build_object('answered',NULL,'planned',NULL,'savedDraftCount',CASE WHEN w.draft_text<>'' THEN 1 ELSE 0 END,
     'wordCount',private.written_word_count(w.draft_text));
 END IF;
 IF context IS NULL THEN RETURN NULL; END IF;
 IF p_kind='session' THEN title:=coalesce(context->>'unitTitle',''); END IF;
 fingerprint:=private.curriculum_work_fingerprint(p_student,p_kind,p_id);
 can_continue:=private.curriculum_work_can_continue(p_student,p_auth,p_kind,p_id,context);
 item:=jsonb_build_object('kind',p_kind,'id',p_id,'state',state,'mode',mode,'title',title,'occurredAt',occurred,
   'revision',revision,'fingerprint',fingerprint,'context',context,'progress',progress,'canContinue',can_continue,
   'continueReason',CASE WHEN can_continue THEN NULL WHEN state='submitted' THEN 'pending_review'
     WHEN context->>'status'<>'exact' THEN 'unsupported_legacy' ELSE 'source_context_unavailable' END,
   'hold',private.curriculum_work_hold_json(p_student,p_kind,p_id,fingerprint));
 IF p_detail THEN
   IF p_kind='writing' THEN item:=item||jsonb_build_object('draftText',w.draft_text);
   ELSE
     SELECT coalesce(jsonb_agg(jsonb_build_object('sessionItemId',d.session_item_id,'revision',d.revision,
       'response',private.curriculum_work_typed_text(d.response)) ORDER BY i.ordinal,d.session_item_id),'[]'::jsonb)
     INTO drafts FROM public.learning_response_drafts d JOIN public.learning_session_items i ON i.id=d.session_item_id
     WHERE i.session_id=s.id AND d.student_id=p_student AND private.curriculum_work_typed_text(d.response) IS NOT NULL;
     item:=item||jsonb_build_object('responseDrafts',drafts);
   END IF;
 END IF;
 RETURN item;
END;$function$;
CREATE TRIGGER curriculum_work_holds_guard BEFORE INSERT OR UPDATE OR DELETE ON private.curriculum_work_holds
 FOR EACH ROW EXECUTE FUNCTION private.guard_curriculum_work_hold();

-- Only the known saved typed-text envelope is projected. No item definitions,
-- prompts, scoring configuration, presentation maps or response keys are read.
CREATE OR REPLACE FUNCTION private.curriculum_work_typed_text(p_value jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $function$
BEGIN
 IF jsonb_typeof(p_value) IS DISTINCT FROM 'object' OR octet_length(p_value::text)>65536
   OR (SELECT count(*) FROM jsonb_object_keys(p_value))<>2
   OR NOT(p_value ?& ARRAY['schemaVersion','fields'])
   OR p_value->>'schemaVersion' IS DISTINCT FROM 'haiedu-typed-fields-v1'
   OR jsonb_typeof(p_value->'fields') IS DISTINCT FROM 'object'
 THEN RETURN NULL; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(p_value->'fields'))>100
   OR EXISTS(SELECT 1 FROM jsonb_each(p_value->'fields') e
     WHERE char_length(e.key) NOT BETWEEN 1 AND 128 OR jsonb_typeof(e.value) IS DISTINCT FROM 'string'
       OR char_length(e.value#>>'{}')>20000)
 THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('schemaVersion','haiedu-typed-fields-v1','fields',p_value->'fields');
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_work_fingerprint(p_student uuid,p_kind text,p_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SET search_path='' AS $function$
DECLARE snapshot jsonb;
BEGIN
 IF p_kind='session' THEN
   SELECT jsonb_build_object('version','curriculum-work-snapshot-v1','kind','session','source',to_jsonb(s),
     'items',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.id) FROM public.learning_session_items i WHERE i.session_id=s.id),'[]'::jsonb),
     'attempts',coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.id) FROM public.attempts a
       JOIN public.learning_session_items i ON i.attempt_id=a.id WHERE i.session_id=s.id AND a.student_id=p_student),'[]'::jsonb),
     'drafts',coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY d.session_item_id) FROM public.learning_response_drafts d
       JOIN public.learning_session_items i ON i.id=d.session_item_id WHERE i.session_id=s.id AND d.student_id=p_student),'[]'::jsonb))
   INTO snapshot FROM public.learning_sessions s WHERE s.id=p_id AND s.student_id=p_student;
 ELSIF p_kind='writing' THEN
   SELECT jsonb_build_object('version','curriculum-work-snapshot-v1','kind','writing','source',to_jsonb(w),
     'submissions',coalesce((SELECT jsonb_agg(to_jsonb(sub) ORDER BY sub.id) FROM public.written_submissions sub WHERE sub.work_id=w.id),'[]'::jsonb),
     'publishedReviews',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id) FROM public.written_reviews r
       JOIN public.written_submissions sub ON sub.id=r.submission_id WHERE sub.work_id=w.id),'[]'::jsonb))
   INTO snapshot FROM public.written_work w WHERE w.id=p_id AND w.student_id=p_student;
 END IF;
 IF snapshot IS NULL THEN RETURN NULL; END IF;
 -- Raw source state is hashed inside the database and is never returned or
 -- copied into the receipt; its only externally visible representation is SHA.
 RETURN encode(sha256(convert_to(snapshot::text,'UTF8')),'hex');
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_work_hold_json(p_student uuid,p_kind text,p_id uuid,p_fingerprint text)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $function$
 SELECT jsonb_build_object('id',h.id,'disposition',h.disposition,'reason',h.reason,'recordedAt',h.recorded_at,
   'fingerprint',h.expected_fingerprint,'revision',h.expected_revision,'isStale',h.expected_fingerprint IS DISTINCT FROM p_fingerprint)
 FROM private.curriculum_work_holds h WHERE h.student_id=p_student
   AND ((p_kind='session' AND h.session_id=p_id) OR (p_kind='writing' AND h.writing_work_id=p_id))
 ORDER BY h.recorded_at DESC,h.id DESC LIMIT 1;
$function$;

-- Saved relational identity only. Ended/revoked membership and retired releases
-- remain readable; current delivery authority is checked separately below.
CREATE OR REPLACE FUNCTION private.curriculum_work_session_context(p_student uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $function$
DECLARE s public.learning_sessions%rowtype; r record;
BEGIN
 SELECT * INTO s FROM public.learning_sessions WHERE id=p_id AND student_id=p_student;
 IF NOT FOUND THEN RETURN NULL; END IF;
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
 IF FOUND THEN RETURN jsonb_build_object('status','exact','bindingBasis','session_snapshot','enrollmentId',r.enrollment_id,
     'schoolId',r.school_id,'academicYearId',r.academic_year_id,'classId',r.class_id,'subjectProgramId',r.subject_program_id,
     'curriculumReleaseId',r.release_id,'releaseLabel',r.release_label,'releaseNumber',r.release_number,
     'unitId',r.unit_id,'unitCode',r.unit_code_snapshot,'unitTitle',r.title_hy_snapshot); END IF;
 IF s.assessment_policy_binding_id IS NOT NULL OR s.academic_context_status NOT IN ('unbound_legacy','unbound_noninstitutional') THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('status','unavailable','bindingBasis','unavailable','enrollmentId',NULL,'schoolId',NULL,
   'academicYearId',NULL,'classId',NULL,'subjectProgramId',NULL,'curriculumReleaseId',s.curriculum_release_id,
   'releaseLabel',NULL,'releaseNumber',NULL,'unitId',NULL,'unitCode',s.unit_code,'unitTitle',NULL);
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_work_writing_context(p_student uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $function$
DECLARE w public.written_work%rowtype; t public.written_task_versions%rowtype; r record;
BEGIN
 SELECT * INTO w FROM public.written_work WHERE id=p_id AND student_id=p_student;
 IF NOT FOUND THEN RETURN NULL; END IF;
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
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('status','exact','bindingBasis','saved_work_context','enrollmentId',r.enrollment_id,
     'schoolId',r.school_id,'academicYearId',r.academic_year_id,'classId',r.class_id,'subjectProgramId',r.subject_program_id,
     'curriculumReleaseId',r.release_id,'releaseLabel',r.release_label,'releaseNumber',r.release_number,
     'unitId',r.unit_id,'unitCode',r.unit_code_snapshot,'unitTitle',r.title_hy_snapshot);
END;$function$;

CREATE OR REPLACE FUNCTION public.service_curriculum_work(p_student_id uuid,p_auth_session_id uuid,p_action text,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE offset_n integer:=0; enrollment uuid; unit uuid; identity uuid; kind text; item jsonb; items jsonb:='[]';
 entry record; n integer:=0; more boolean:=false; result jsonb; expected text; revision_n integer; request uuid;
 receipt private.curriculum_work_holds%rowtype; receipt_json jsonb; duplicate boolean:=false;
 s public.learning_sessions%rowtype; w public.written_work%rowtype; safe_session jsonb; safe_writing jsonb; baseline_required boolean;
BEGIN
 -- Also used for read actions: never acquire this after profile/context locks.
 -- Normal answer/draft/writing writers and privacy erasure use this same fence.
 PERFORM pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||p_student_id::text,0));
 PERFORM private.assert_student_dashboard_session(p_student_id,p_auth_session_id);
 IF p_action IS NULL OR p_action NOT IN ('list','detail','record_hold','resume')
   OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR octet_length(p_payload::text)>16384
 THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
 IF p_action='list' THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('offset','enrollmentId','unitId'))
     OR (p_payload ? 'enrollmentId')<>(p_payload ? 'unitId') THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
   IF p_payload ? 'offset' THEN
     IF jsonb_typeof(p_payload->'offset') IS DISTINCT FROM 'number' OR (p_payload->>'offset')!~'^(0|[1-9][0-9]*)$'
       OR (p_payload->>'offset')::numeric>100000 THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
     offset_n:=(p_payload->>'offset')::integer;
   END IF;
   IF p_payload ? 'enrollmentId' THEN
     IF jsonb_typeof(p_payload->'enrollmentId') IS DISTINCT FROM 'string' OR jsonb_typeof(p_payload->'unitId') IS DISTINCT FROM 'string'
       OR (p_payload->>'enrollmentId')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR (p_payload->>'unitId')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
     enrollment:=(p_payload->>'enrollmentId')::uuid; unit:=(p_payload->>'unitId')::uuid;
   END IF;
   FOR entry IN
     WITH candidates AS (
       SELECT 'session'::text kind,cw_session_source.id,cw_session_source.updated_at occurred_at,
         private.curriculum_work_item(p_student_id,p_auth_session_id,'session',cw_session_source.id,false) value
       FROM public.learning_sessions cw_session_source
       WHERE cw_session_source.student_id=p_student_id AND cw_session_source.status='active'
       UNION ALL
       SELECT 'writing'::text,cw_writing_source.id,cw_writing_source.updated_at,
         private.curriculum_work_item(p_student_id,p_auth_session_id,'writing',cw_writing_source.id,false)
       FROM public.written_work cw_writing_source WHERE cw_writing_source.student_id=p_student_id
         AND (cw_writing_source.state IN ('changes_requested','submitted')
           OR (cw_writing_source.state='draft' AND (cw_writing_source.draft_text<>'' OR cw_writing_source.current_submission_id IS NOT NULL)))
     )
     SELECT c.kind,c.id,c.occurred_at,c.value FROM candidates c WHERE c.value IS NOT NULL
       AND (enrollment IS NULL OR (c.value#>>'{context,enrollmentId}'=enrollment::text AND c.value#>>'{context,unitId}'=unit::text))
     ORDER BY c.occurred_at DESC NULLS LAST,c.kind,c.id DESC OFFSET offset_n LIMIT 26
   LOOP
     n:=n+1; IF n<=25 THEN items:=items||jsonb_build_array(entry.value); ELSE more:=true; END IF;
   END LOOP;
   result:=jsonb_build_object('version','curriculum-work-v1','readOnly',true,'items',items,
     'hasMore',more,'nextOffset',CASE WHEN more THEN offset_n+25 END);
 ELSE
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN
       ('kind','id','expectedFingerprint','expectedRevision','reason','requestId'))
     OR NOT(p_payload ?& ARRAY['kind','id']) OR jsonb_typeof(p_payload->'kind') IS DISTINCT FROM 'string'
     OR p_payload->>'kind' NOT IN ('session','writing')
     OR jsonb_typeof(p_payload->'id') IS DISTINCT FROM 'string'
     OR (p_payload->>'id')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
   kind:=p_payload->>'kind'; identity:=(p_payload->>'id')::uuid;
   IF p_action='detail' THEN
     IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('kind','id')) THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
   ELSE
     IF NOT(p_payload ?& ARRAY['expectedFingerprint','expectedRevision'])
       OR jsonb_typeof(p_payload->'expectedFingerprint') IS DISTINCT FROM 'string'
       OR (p_payload->>'expectedFingerprint')!~'^[0-9a-f]{64}$'
     THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
     expected:=p_payload->>'expectedFingerprint';
     IF kind='session' THEN
       IF p_payload->'expectedRevision'<>'null'::jsonb THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
     ELSE
       IF jsonb_typeof(p_payload->'expectedRevision') IS DISTINCT FROM 'number'
         OR (p_payload->>'expectedRevision')!~'^(0|[1-9][0-9]*)$'
         OR (p_payload->>'expectedRevision')::numeric>2147483647 THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
       revision_n:=(p_payload->>'expectedRevision')::integer;
     END IF;
     IF p_action='resume' THEN
       IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('kind','id','expectedFingerprint','expectedRevision'))
       THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
     ELSE
       IF NOT(p_payload ?& ARRAY['reason','requestId'])
         OR jsonb_typeof(p_payload->'reason') IS DISTINCT FROM 'string'
         OR char_length(p_payload->>'reason') NOT BETWEEN 1 AND 1000 OR btrim(p_payload->>'reason')=''
         OR jsonb_typeof(p_payload->'requestId') IS DISTINCT FROM 'string'
         OR (p_payload->>'requestId')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
       request:=(p_payload->>'requestId')::uuid;
     END IF;
   END IF;
   -- Obtain any ordinary active-context locks before source work UPDATE locks.
   -- An unavailable/retired context returns a read-only item and does not veto
   -- observational holds. Corrupt saved relationships remain invisible.
   item:=private.curriculum_work_item(p_student_id,p_auth_session_id,kind,identity,true);
   IF item IS NULL THEN RAISE EXCEPTION 'curriculum_work_not_found'; END IF;
   IF p_action='detail' THEN
     result:=jsonb_build_object('version','curriculum-work-v1','readOnly',true,'item',item);
   ELSIF p_action='record_hold' THEN
     SELECT * INTO receipt FROM private.curriculum_work_holds h WHERE h.student_id=p_student_id AND h.request_id=request;
     IF FOUND THEN
       IF (receipt.session_id,receipt.writing_work_id,receipt.expected_fingerprint,receipt.expected_revision,receipt.reason)
         IS DISTINCT FROM (CASE WHEN kind='session' THEN identity END,CASE WHEN kind='writing' THEN identity END,
           expected,revision_n,p_payload->>'reason')
       THEN RAISE EXCEPTION 'curriculum_work_conflict'; END IF;
       duplicate:=true;
     ELSE
       -- Same release->source-row ordering as normal writers. Release status is
       -- deliberately not a new authority gate for recording an observation.
       IF kind='session' THEN
         SELECT * INTO s FROM public.learning_sessions WHERE id=identity AND student_id=p_student_id;
         PERFORM 1 FROM public.curriculum_releases WHERE id=s.curriculum_release_id FOR SHARE;
         SELECT * INTO s FROM public.learning_sessions WHERE id=identity AND student_id=p_student_id FOR UPDATE;
       ELSE
         SELECT * INTO w FROM public.written_work WHERE id=identity AND student_id=p_student_id;
         PERFORM 1 FROM public.curriculum_releases WHERE id=w.curriculum_release_id FOR SHARE;
         PERFORM 1 FROM public.written_task_versions WHERE id=w.task_version_id FOR SHARE;
         SELECT * INTO w FROM public.written_work WHERE id=identity AND student_id=p_student_id FOR UPDATE;
       END IF;
       IF NOT FOUND THEN RAISE EXCEPTION 'curriculum_work_not_found'; END IF;
       -- A new observation concerns actual unfinished work. A committed receipt
       -- may still be replayed above after normal completion changes its source.
       IF (kind='session' AND s.status<>'active')
         OR (kind='writing' AND (w.state NOT IN ('draft','changes_requested','submitted')
           OR (w.state='draft' AND w.draft_text='' AND w.current_submission_id IS NULL)))
       THEN RAISE EXCEPTION 'curriculum_work_cannot_continue'; END IF;
       IF private.curriculum_work_fingerprint(p_student_id,kind,identity) IS DISTINCT FROM expected
         OR (kind='writing' AND w.revision IS DISTINCT FROM revision_n)
       THEN RAISE EXCEPTION 'curriculum_work_conflict'; END IF;
       INSERT INTO private.curriculum_work_holds(student_id,session_id,writing_work_id,request_id,expected_fingerprint,
         expected_revision,reason,actor_auth_session_id)
       VALUES(p_student_id,CASE WHEN kind='session' THEN identity END,CASE WHEN kind='writing' THEN identity END,
         request,expected,revision_n,p_payload->>'reason',p_auth_session_id) RETURNING * INTO receipt;
     END IF;
     receipt_json:=jsonb_build_object('id',receipt.id,'disposition',receipt.disposition,'reason',receipt.reason,'recordedAt',receipt.recorded_at,
       'fingerprint',receipt.expected_fingerprint,'revision',receipt.expected_revision,
       'isStale',receipt.expected_fingerprint IS DISTINCT FROM item->>'fingerprint');
     item:=item||jsonb_build_object('hold',receipt_json);
     result:=jsonb_build_object('version','curriculum-work-v1','readOnly',false,'observational',true,
       'learningChanged',false,'blockersCleared',false,'hold',receipt_json,'item',item,'idempotent',duplicate);
   ELSE
     IF item->'canContinue' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'curriculum_work_cannot_continue'; END IF;
     IF kind='session' THEN
       s:=private.lock_governed_learning_session(p_student_id,p_auth_session_id,identity);
       IF s.status<>'active' THEN RAISE EXCEPTION 'curriculum_work_cannot_continue'; END IF;
     ELSE
       SELECT * INTO w FROM public.written_work WHERE id=identity AND student_id=p_student_id;
       PERFORM private.lock_student_learning_context(p_student_id,p_auth_session_id,w.enrollment_id,w.curriculum_release_id,w.unit_id);
       SELECT t.definition->'baselineRequired'='true'::jsonb INTO baseline_required
         FROM public.written_task_versions t WHERE t.id=w.task_version_id AND t.status='approved' FOR SHARE;
       IF NOT FOUND THEN RAISE EXCEPTION 'curriculum_work_cannot_continue'; END IF;
       SELECT * INTO w FROM public.written_work WHERE id=identity AND student_id=p_student_id FOR UPDATE;
       IF NOT FOUND OR w.state NOT IN ('draft','changes_requested')
         OR (baseline_required AND private.scoped_chapter_baseline(p_student_id,w.curriculum_release_id,w.unit_id,w.enrollment_id) IS NULL)
       THEN RAISE EXCEPTION 'curriculum_work_cannot_continue'; END IF;
     END IF;
     IF private.curriculum_work_fingerprint(p_student_id,kind,identity) IS DISTINCT FROM expected
       OR (kind='writing' AND w.revision IS DISTINCT FROM revision_n)
     THEN RAISE EXCEPTION 'curriculum_work_conflict'; END IF;
     item:=private.curriculum_work_item(p_student_id,p_auth_session_id,kind,identity,true);
     IF item IS NULL OR item->'canContinue' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'curriculum_work_cannot_continue'; END IF;
     IF kind='session' THEN
       safe_session:=jsonb_build_object('id',s.id,'mode',s.mode,'status',s.status,
         'planned_item_count',s.planned_item_count,'answered_count',s.answered_count);
     ELSE
       safe_writing:=jsonb_build_object('workId',w.id,'taskId',w.task_version_id,'revision',w.revision,'context',item->'context');
     END IF;
     result:=jsonb_build_object('version','curriculum-work-v1','readOnly',true,'kind',kind,'id',identity,
       'session',safe_session,'writing',safe_writing,'item',item);
   END IF;
 END IF;
 -- Re-read wall time after every potential lock wait. No stale JWT/session
 -- check is relied on for a returned draft, receipt or resume authorization.
 PERFORM private.assert_student_dashboard_session(p_student_id,p_auth_session_id);
 RETURN result;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
 RAISE EXCEPTION 'curriculum_work_invalid';
END;$function$;

CREATE OR REPLACE FUNCTION public.service_curriculum_work_privacy_counts(p_user_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $function$
 SELECT jsonb_build_object('holds',count(*)) FROM private.curriculum_work_holds WHERE student_id=p_user_id;
$function$;

REVOKE ALL ON FUNCTION private.guard_curriculum_work_hold(),private.curriculum_work_typed_text(jsonb),
 private.curriculum_work_fingerprint(uuid,text,uuid),private.curriculum_work_hold_json(uuid,text,uuid,text),
 private.curriculum_work_session_context(uuid,uuid),private.curriculum_work_writing_context(uuid,uuid),
 private.curriculum_work_can_continue(uuid,uuid,text,uuid,jsonb),private.curriculum_work_item(uuid,uuid,text,uuid,boolean),
 public.service_curriculum_work(uuid,uuid,text,jsonb),public.service_curriculum_work_privacy_counts(uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.service_curriculum_work(uuid,uuid,text,jsonb),public.service_curriculum_work_privacy_counts(uuid) TO service_role;

-- Deliberate boundary: no global release activation/cutover guard is installed.
-- A receipt never changes eligibility, mastery lifetime, task criteria, answers,
-- draft revisions, review status or the existing compatibility grant blockers.
