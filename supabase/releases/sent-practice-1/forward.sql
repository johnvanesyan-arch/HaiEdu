-- Apply once, separately, with John's approval, before deploying the matching functions and pages.
-- A teacher sends a few practice questions on one skill to chosen pupils and sees the answers.
-- The questions come only from the approved, unprotected practice set of the unit. The answers are kept apart from
-- course practice: they change no skill total, starting check, final check or course step.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $guard$
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
    OR current_setting('session_replication_role') <> 'origin'
 THEN RAISE EXCEPTION 'sent_practice_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'sent_practice_install_busy' USING ERRCODE='55P03'; END IF;
END;
$guard$;

CREATE TABLE private.sent_practice (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_assignment_id uuid NOT NULL REFERENCES public.teacher_assignments(id),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  curriculum_release_id uuid NOT NULL REFERENCES public.curriculum_releases(id),
  unit_id uuid NOT NULL REFERENCES public.units(id),
  skill_id uuid NOT NULL REFERENCES public.skills(id),
  title text NOT NULL CHECK (btrim(title) <> ''),
  item_ids uuid[] NOT NULL CHECK (cardinality(item_ids) BETWEEN 1 AND 20),
  item_versions integer[] NOT NULL CHECK (cardinality(item_versions) = cardinality(item_ids)),
  due_on date,
  request_id uuid NOT NULL,
  request_hash text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (created_by, request_id)
);
CREATE INDEX sent_practice_class_idx ON private.sent_practice (teacher_assignment_id, curriculum_release_id, unit_id, sent_at DESC);
CREATE INDEX sent_practice_release_idx ON private.sent_practice (curriculum_release_id);
CREATE INDEX sent_practice_unit_idx ON private.sent_practice (unit_id);
CREATE INDEX sent_practice_skill_idx ON private.sent_practice (skill_id);

-- One pupil's sheet. Answers are {question: the reviewed option key or the number as typed}.
CREATE TABLE private.sent_practice_recipients (
  practice_id uuid NOT NULL REFERENCES private.sent_practice(id) ON DELETE CASCADE,
  enrollment_id uuid NOT NULL REFERENCES public.institutional_class_enrollments(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  option_orders jsonb NOT NULL DEFAULT '{}',
  answers jsonb NOT NULL DEFAULT '{}',
  correct_ids uuid[] NOT NULL DEFAULT '{}',
  started_at timestamptz,
  finished_at timestamptz,
  cancelled_at timestamptz,
  PRIMARY KEY (practice_id, enrollment_id),
  CHECK (finished_at IS NULL OR started_at IS NOT NULL),
  CHECK (cancelled_at IS NULL OR started_at IS NULL)
);
CREATE INDEX sent_practice_pupil_idx ON private.sent_practice_recipients (student_id);
CREATE INDEX sent_practice_enrollment_idx ON private.sent_practice_recipients (enrollment_id);
ALTER TABLE private.sent_practice ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.sent_practice_recipients ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.sent_practice,private.sent_practice_recipients FROM PUBLIC,anon,authenticated,service_role;

-- What was sent, and a finished sheet, never change.
CREATE FUNCTION private.sent_practice_final() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $function$
BEGIN RAISE EXCEPTION 'sent_practice_final'; END;$function$;
CREATE TRIGGER sent_practice_final BEFORE UPDATE ON private.sent_practice FOR EACH ROW EXECUTE FUNCTION private.sent_practice_final();
CREATE TRIGGER sent_practice_final BEFORE UPDATE ON private.sent_practice_recipients FOR EACH ROW
 WHEN (old.finished_at IS NOT NULL OR old.cancelled_at IS NOT NULL) EXECUTE FUNCTION private.sent_practice_final();

-- The number input rule of the answer service: spaces group digits, and a comma or a point marks decimals.
CREATE FUNCTION private.sent_practice_number(p_value text)
RETURNS double precision LANGUAGE plpgsql IMMUTABLE STRICT SET search_path='' AS $function$
DECLARE n text;
BEGIN
 IF length(p_value)>120 THEN RETURN NULL; END IF;
 n:=btrim(translate(p_value,'−–—٫,'||chr(160)||chr(8239),'---..  '),E' \n\t\r');
 IF n !~ '^[+-]?(([0-9]{1,3}( [0-9]{3})+|[0-9]+)([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$' THEN RETURN NULL; END IF;
 RETURN replace(n,' ','')::double precision;
EXCEPTION WHEN numeric_value_out_of_range OR invalid_text_representation THEN RETURN NULL;
END;$function$;

-- NULL when this saved question version cannot be shown and marked here. No answer leaves this function.
CREATE FUNCTION private.sent_practice_options(p_snapshot jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE STRICT SET search_path='' AS $function$
DECLARE k jsonb:=p_snapshot->'answerKey'; opts jsonb:=p_snapshot->'options'; mapped jsonb;
BEGIN
 IF jsonb_typeof(opts) IS DISTINCT FROM 'array' OR k->>'canonical_unit' IS NOT NULL
  OR coalesce(nullif(k->'accepted_units','null'::jsonb),'[]'::jsonb)<>'[]'::jsonb THEN RETURN NULL; END IF;
 IF p_snapshot#>>'{item,item_type}'='numeric' AND opts='[]'::jsonb AND private.sent_practice_number(k->>'answer') IS NOT NULL
  AND (k->>'tolerance' IS NULL OR private.sent_practice_number(k->>'tolerance')>=0) THEN RETURN '[]'::jsonb; END IF;
 IF p_snapshot#>>'{item,item_type}'='single_choice' AND jsonb_array_length(opts) BETWEEN 2 AND 26 THEN
  SELECT jsonb_agg(jsonb_build_object('id',o->>'option_key','text',o->>'content_hy') ORDER BY n) INTO mapped
  FROM jsonb_array_elements(opts) WITH ORDINALITY x(o,n)
  HAVING bool_and(((o->>'option_key') COLLATE "C" ~ '^[A-Z]$' AND btrim(o->>'content_hy')<>'') IS TRUE)
   AND count(DISTINCT o->>'option_key')=count(*) AND count(DISTINCT btrim(o->>'content_hy'))=count(*)
   AND bool_or(o->>'option_key'=k->>'answer');
 END IF;
 RETURN mapped;
END;$function$;

CREATE FUNCTION private.sent_practice_correct(p_snapshot jsonb,p_value text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path='' AS $function$
 SELECT CASE WHEN p_snapshot#>>'{item,item_type}'='numeric'
  THEN abs(private.sent_practice_number(p_value)-private.sent_practice_number(p_snapshot#>>'{answerKey,answer}'))
   <=coalesce(private.sent_practice_number(p_snapshot#>>'{answerKey,tolerance}'),1e-9::double precision)
  ELSE p_value=p_snapshot#>>'{answerKey,answer}' END;
$function$;

-- An answer as people read it: the option's words, or the number.
CREATE FUNCTION private.sent_practice_answer_text(p_snapshot jsonb,p_value text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $function$
 SELECT coalesce((SELECT o->>'content_hy' FROM jsonb_array_elements(p_snapshot->'options') o WHERE o->>'option_key'=p_value),
  CASE WHEN p_snapshot#>>'{item,item_type}'='numeric' AND p_value=p_snapshot#>>'{answerKey,answer}' AND p_value ~ '^-?[0-9]+[.]?[0-9]*$'
   THEN replace(trim_scale(p_value::numeric)::text,'.',',') END,p_value);
$function$;

-- The approved practice questions of one skill in one released unit. A question that also serves a starting check,
-- a final check or any protected set is left out, in this or another release.
CREATE FUNCTION private.sent_practice_bank(p_release uuid,p_unit uuid,p_skill uuid)
RETURNS TABLE(id uuid,version integer,code text,prompt text,kind text,options jsonb,skill_name text)
LANGUAGE sql STABLE SET search_path='' AS $function$
 SELECT DISTINCT ON (i.code,i.id) i.id,i.version_no,i.code,i.prompt_hy,
  CASE WHEN i.item_type::text='numeric' THEN 'numeric' ELSE 'choice' END,private.sent_practice_options(v.snapshot),s.name_hy_snapshot
 FROM public.assessment_blueprints b
 JOIN public.assessment_pools pool ON pool.id=b.assessment_pool_id AND pool.purpose='practice' AND pool.status='active' AND NOT pool.is_protected
 JOIN public.assessment_blueprint_items bi ON bi.assessment_blueprint_id=b.id
 JOIN public.assessment_pool_items pi ON pi.pool_id=pool.id AND pi.item_id=bi.item_id AND pi.enabled
 JOIN public.items i ON i.id=bi.item_id AND i.version_no=bi.item_version_snapshot AND i.status='published'
  AND i.review_status='approved' AND i.retired_at IS NULL AND i.stimulus='{}'::jsonb
  AND i.item_type::text IN ('numeric','single_choice') AND btrim(i.prompt_hy)<>''
  AND (i.item_type::text<>'single_choice' OR coalesce(i.config->>'shuffleOptions','true')='true' OR btrim(coalesce(i.config->>'optionOrderRationale',''))<>'')
 JOIN public.curriculum_release_skills s ON s.curriculum_release_id=b.curriculum_release_id AND s.skill_id=i.skill_id AND btrim(s.name_hy_snapshot)<>''
 JOIN public.item_versions v ON v.item_id=i.id AND v.version_no=i.version_no AND v.snapshot#>>'{item,prompt_hy}'=i.prompt_hy
  AND v.snapshot#>>'{item,item_type}'=i.item_type::text
 WHERE b.curriculum_release_id=p_release AND b.unit_id=p_unit AND b.purpose='practice' AND b.status IN ('pilot','production')
  AND i.skill_id=p_skill AND private.sent_practice_options(v.snapshot) IS NOT NULL
  AND NOT EXISTS(SELECT 1 FROM public.assessment_pool_items x JOIN public.assessment_pools p ON p.id=x.pool_id
   WHERE x.item_id=i.id AND (p.purpose NOT IN ('practice','chapter_review') OR p.is_protected))
  AND NOT EXISTS(SELECT 1 FROM public.assessment_blueprint_items x JOIN public.assessment_blueprints p ON p.id=x.assessment_blueprint_id
   WHERE x.item_id=i.id AND p.purpose NOT IN ('practice','chapter_review'))
 ORDER BY i.code,i.id;
$function$;

-- One pupil's own sheet. Right answers appear only after the last question.
CREATE FUNCTION private.sent_practice_sheet(p private.sent_practice,r private.sent_practice_recipients)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $function$
 SELECT jsonb_build_object('id',p.id,'title',p.title,'dueOn',p.due_on,'total',cardinality(p.item_ids),
  'answered',(SELECT count(*) FROM jsonb_object_keys(r.answers)),'finishedAt',r.finished_at,
  'subjectName',(SELECT s.name_hy FROM public.curriculum_releases c JOIN public.subject_programs sp ON sp.id=c.subject_program_id
    JOIN public.subjects s ON s.id=sp.subject_id WHERE c.id=p.curriculum_release_id),
  'correct',CASE WHEN r.finished_at IS NOT NULL THEN cardinality(r.correct_ids) END,
  'question',CASE WHEN r.finished_at IS NULL THEN (SELECT jsonb_build_object('id',q.item,'prompt',v.snapshot#>>'{item,prompt_hy}',
     'type',CASE WHEN v.snapshot#>>'{item,item_type}'='numeric' THEN 'numeric' ELSE 'choice' END,
     'options',coalesce((SELECT jsonb_agg(jsonb_build_object('id',chr(64+k.n::int),'text',private.sent_practice_answer_text(v.snapshot,k.key)) ORDER BY k.n)
       FROM jsonb_array_elements_text(r.option_orders->q.item::text) WITH ORDINALITY k(key,n)),'[]'::jsonb))
    FROM unnest(p.item_ids,p.item_versions) WITH ORDINALITY q(item,version,n)
    JOIN public.item_versions v ON v.item_id=q.item AND v.version_no=q.version
    WHERE NOT r.answers ? q.item::text ORDER BY q.n LIMIT 1) END,
  'mistakes',CASE WHEN r.finished_at IS NOT NULL THEN coalesce((SELECT jsonb_agg(jsonb_build_object('prompt',v.snapshot#>>'{item,prompt_hy}',
     'given',private.sent_practice_answer_text(v.snapshot,r.answers->>q.item::text),
     'right',private.sent_practice_answer_text(v.snapshot,v.snapshot#>>'{answerKey,answer}')) ORDER BY q.n)
    FROM unnest(p.item_ids,p.item_versions) WITH ORDINALITY q(item,version,n)
    JOIN public.item_versions v ON v.item_id=q.item AND v.version_no=q.version WHERE NOT q.item=ANY(r.correct_ids)),'[]'::jsonb) END);
$function$;

-- What this pupil has been sent in classes they are still in. Opening one repeats the full class check.
CREATE FUNCTION private.sent_practice_rows(p_student uuid,p_state text)
RETURNS TABLE(sent_at timestamptz,id uuid,entry jsonb) LANGUAGE sql STABLE SET search_path='' AS $function$
 SELECT p.sent_at,p.id,jsonb_build_object('id',p.id,'title',p.title,'state',CASE WHEN r.finished_at IS NOT NULL THEN 'finished'
    WHEN r.started_at IS NOT NULL THEN 'started' ELSE 'not_started' END,'cancelled',r.cancelled_at IS NOT NULL,
   'questionCount',cardinality(p.item_ids),'answeredCount',(SELECT count(*) FROM jsonb_object_keys(r.answers)),
   'correct',CASE WHEN r.finished_at IS NOT NULL THEN cardinality(r.correct_ids) END,'dueOn',p.due_on,'sentAt',p.sent_at,
   'subjectName',s.name_hy,'className',c.name,'schoolName',sch.name,'academicYearLabel',y.label,'unitTitle',ru.title_hy_snapshot,
   'teacherName',nullif(btrim(t.display_name),''),
   'context',jsonb_build_object('enrollmentId',e.id,'curriculumReleaseId',p.curriculum_release_id,'unitId',p.unit_id))
 FROM private.sent_practice_recipients r JOIN private.sent_practice p ON p.id=r.practice_id
 JOIN public.institutional_class_enrollments e ON e.id=r.enrollment_id AND e.student_id=p_student AND e.status='active'
  AND e.valid_from<=clock_timestamp() AND (e.valid_to IS NULL OR e.valid_to>clock_timestamp())
 JOIN public.classes c ON c.id=e.class_id AND c.is_active JOIN public.schools sch ON sch.id=e.school_id
 JOIN public.academic_years y ON y.id=e.academic_year_id AND y.status='active' AND current_date BETWEEN y.starts_on AND y.ends_on
 JOIN public.teacher_assignments a ON a.id=e.teacher_assignment_id AND a.id=p.teacher_assignment_id AND a.status='active'
 JOIN public.institutional_memberships m ON m.id=a.teacher_membership_id JOIN public.profiles t ON t.id=m.person_id
 JOIN public.subject_programs sp ON sp.id=e.subject_program_id JOIN public.subjects s ON s.id=sp.subject_id
 JOIN public.curriculum_releases cr ON cr.id=p.curriculum_release_id AND cr.status IN ('pilot','production')
 JOIN public.curriculum_release_units ru ON ru.curriculum_release_id=p.curriculum_release_id AND ru.unit_id=p.unit_id
 WHERE r.student_id=p_student AND (r.cancelled_at IS NOT NULL)=(p_state='history');
$function$;

-- Counted with the other work to do on the pupil's Home.
CREATE FUNCTION private.sent_practice_waiting(p_student uuid)
RETURNS integer LANGUAGE sql STABLE SET search_path='' AS $function$
 SELECT count(*)::integer FROM private.sent_practice_rows(p_student,'current') WHERE entry->>'state'<>'finished';
$function$;

CREATE FUNCTION public.service_sent_practice_teacher(p_actor uuid,p_auth uuid,p_action text,p_context jsonb,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET "TimeZone"='UTC' AS $function$
DECLARE ctx jsonb; roster jsonb; result jsonb; p private.sent_practice%rowtype; digest text; versions integer[]; skill uuid; skill_title text;
 items uuid[]; pupils uuid[]; due date; today date:=(clock_timestamp() AT TIME ZONE 'Asia/Yerevan')::date; year_end date; unit_code text; n integer;
 ta uuid:=(p_context->>'assignmentId')::uuid; rel uuid:=(p_context->>'curriculumReleaseId')::uuid; unt uuid:=(p_context->>'unitId')::uuid;
BEGIN
 IF jsonb_typeof(p_context) IS DISTINCT FROM 'object' OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR ta IS NULL OR rel IS NULL OR unt IS NULL
  OR (SELECT count(*) FROM jsonb_object_keys(p_context))<>3 OR p_action IS NULL OR p_action NOT IN ('choices','send','list','results','cancel')
 THEN RAISE EXCEPTION 'assignment_request_invalid'; END IF;
 PERFORM private.ct_native_entry('written',p_action,p_context,'{}'::jsonb);
 ctx:=private.lock_written_teacher_context(p_actor,p_auth,ta,rel,unt,p_action IN ('choices','send','cancel'));
 SELECT ends_on INTO year_end FROM public.academic_years WHERE id=(ctx->>'academicYearId')::uuid;
 IF p_action IN ('choices','send') THEN
  skill:=(p_payload->>'skillId')::uuid;
  IF skill IS NULL THEN RAISE EXCEPTION 'assignment_request_invalid'; END IF;
  SELECT unit_code_snapshot INTO unit_code FROM public.curriculum_release_units WHERE curriculum_release_id=rel AND unit_id=unt;
  -- Course practice opens after the unit's starting check. The same rule holds here.
  SELECT coalesce(jsonb_agg(x||jsonb_build_object('ready',EXISTS(SELECT 1 FROM public.current_learning_sessions_v l
    WHERE l.student_id=(x->>'studentId')::uuid AND l.unit_code=unit_code_wanted AND l.mode='diagnostic' AND l.status='completed'))
    ORDER BY x->>'studentName',x->>'enrollmentId'),'[]'::jsonb) INTO roster
  FROM jsonb_array_elements(private.resource_assignment_roster(ta,ctx)) x, (SELECT unit_code AS unit_code_wanted) u;
 END IF;
 IF p_action='choices' THEN
  IF p_payload-'skillId'<>'{}'::jsonb THEN RAISE EXCEPTION 'assignment_request_invalid'; END IF;
  SELECT s.name_hy_snapshot INTO skill_title FROM public.curriculum_release_skills s WHERE s.curriculum_release_id=rel AND s.skill_id=skill;
  IF skill_title IS NULL THEN RAISE EXCEPTION 'assignment_unavailable'; END IF;
  SELECT jsonb_build_object('skill',jsonb_build_object('id',skill,'name',skill_title),'today',today,'endsOn',year_end,
   'pupils',(SELECT coalesce(jsonb_agg(x ORDER BY o),'[]'::jsonb) FROM jsonb_array_elements(roster) WITH ORDINALITY r(x,o)),
   'questions',coalesce(jsonb_agg(jsonb_build_object('id',b.id,'prompt',b.prompt,'type',b.kind,'options',b.options,
     'answeredBy',(SELECT coalesce(jsonb_agg(x->>'enrollmentId'),'[]'::jsonb) FROM jsonb_array_elements(roster) x
       WHERE EXISTS(SELECT 1 FROM public.attempts a WHERE a.student_id=(x->>'studentId')::uuid AND a.item_id=b.id)
        OR EXISTS(SELECT 1 FROM private.sent_practice_recipients old WHERE old.student_id=(x->>'studentId')::uuid AND old.answers ? b.id::text)))
     ORDER BY b.code,b.id),'[]'::jsonb)) INTO result
  FROM private.sent_practice_bank(rel,unt,skill) b;
 ELSIF p_action='send' THEN
  IF NOT p_payload ?& array['skillId','itemIds','enrollmentIds','dueOn','requestId']
   OR p_payload-array['skillId','itemIds','enrollmentIds','dueOn','requestId']<>'{}'::jsonb OR p_payload->>'requestId' IS NULL
   OR jsonb_typeof(p_payload->'itemIds') IS DISTINCT FROM 'array' OR jsonb_typeof(p_payload->'enrollmentIds') IS DISTINCT FROM 'array'
  THEN RAISE EXCEPTION 'assignment_request_invalid'; END IF;
  SELECT array_agg(v::uuid ORDER BY o) INTO items FROM jsonb_array_elements_text(p_payload->'itemIds') WITH ORDINALITY q(v,o);
  SELECT array_agg(v::uuid ORDER BY v::uuid) INTO pupils FROM jsonb_array_elements_text(p_payload->'enrollmentIds') q(v);
  due:=(p_payload->>'dueOn')::date;
  digest:=encode(sha256(convert_to(jsonb_build_array(p_context,skill,items,pupils,due)::text,'UTF8')),'hex');
  PERFORM pg_advisory_xact_lock(hashtextextended('sent-practice:'||p_actor::text||':'||(p_payload->>'requestId')::uuid::text,0));
  SELECT * INTO p FROM private.sent_practice WHERE created_by=p_actor AND request_id=(p_payload->>'requestId')::uuid;
  IF FOUND THEN
   IF p.request_hash<>digest THEN RAISE EXCEPTION 'assignment_conflict'; END IF;
  ELSE
   IF items IS NULL OR cardinality(items)>20 OR cardinality(items)<>(SELECT count(DISTINCT v) FROM unnest(items) v)
    OR due<today OR due>year_end THEN RAISE EXCEPTION 'assignment_request_invalid'; END IF;
   IF pupils IS NULL OR cardinality(pupils)<>(SELECT count(DISTINCT v) FROM unnest(pupils) v)
    OR EXISTS(SELECT 1 FROM unnest(pupils) v WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(roster) x WHERE (x->>'enrollmentId')::uuid=v AND (x->>'ready')::boolean))
   THEN RAISE EXCEPTION 'assignment_recipients_invalid'; END IF;
   SELECT array_agg(b.version ORDER BY q.o),min(b.skill_name) INTO versions,skill_title
   FROM unnest(items) WITH ORDINALITY q(item,o) JOIN private.sent_practice_bank(rel,unt,skill) b ON b.id=q.item;
   IF cardinality(versions) IS DISTINCT FROM cardinality(items) THEN RAISE EXCEPTION 'assignment_preview_stale'; END IF;
   INSERT INTO private.sent_practice(teacher_assignment_id,created_by,curriculum_release_id,unit_id,skill_id,title,item_ids,item_versions,due_on,request_id,request_hash)
    VALUES(ta,p_actor,rel,unt,skill,skill_title,items,versions,due,(p_payload->>'requestId')::uuid,digest) RETURNING * INTO p;
   INSERT INTO private.sent_practice_recipients(practice_id,enrollment_id,student_id)
    SELECT p.id,(x->>'enrollmentId')::uuid,(x->>'studentId')::uuid FROM jsonb_array_elements(roster) x WHERE (x->>'enrollmentId')::uuid=ANY(pupils);
  END IF;
  result:=jsonb_build_object('id',p.id,'title',p.title,'pupilCount',(SELECT count(*) FROM private.sent_practice_recipients WHERE practice_id=p.id));
 ELSIF p_action='list' THEN
  IF p_payload<>'{}'::jsonb THEN RAISE EXCEPTION 'assignment_request_invalid'; END IF;
  SELECT coalesce(jsonb_agg(entry ORDER BY sent_at DESC,id) FILTER(WHERE o<=50),'[]'::jsonb),count(*) INTO result,n FROM (
   SELECT s.sent_at,s.id,row_number() OVER(ORDER BY s.sent_at DESC,s.id) o,jsonb_build_object('id',s.id,'skillId',s.skill_id,'title',s.title,
     'questionCount',cardinality(s.item_ids),'dueOn',s.due_on,'sentAt',s.sent_at,'pupilCount',count(*) FILTER(WHERE r.cancelled_at IS NULL),
     'finishedCount',count(r.finished_at),'cancelledCount',count(r.cancelled_at)) entry
   FROM private.sent_practice s LEFT JOIN private.sent_practice_recipients r ON r.practice_id=s.id
   WHERE s.teacher_assignment_id=ta AND s.curriculum_release_id=rel AND s.unit_id=unt GROUP BY s.id ORDER BY s.sent_at DESC,s.id LIMIT 51) q;
  result:=jsonb_build_object('sent',result,'hasMore',n>50);
 ELSE
  IF p_payload<>jsonb_build_object('id',p_payload->'id') THEN RAISE EXCEPTION 'assignment_request_invalid'; END IF;
  SELECT * INTO p FROM private.sent_practice WHERE id=(p_payload->>'id')::uuid AND teacher_assignment_id=ta AND curriculum_release_id=rel AND unit_id=unt;
  IF NOT FOUND THEN RAISE EXCEPTION 'assignment_unavailable'; END IF;
  IF p_action='cancel' THEN
   UPDATE private.sent_practice_recipients SET cancelled_at=clock_timestamp() WHERE practice_id=p.id AND started_at IS NULL AND cancelled_at IS NULL;
  END IF;
  SELECT jsonb_build_object('id',p.id,'skillId',p.skill_id,'title',p.title,'questionCount',cardinality(p.item_ids),'dueOn',p.due_on,'sentAt',p.sent_at,
   'pupils',(SELECT coalesce(jsonb_agg(jsonb_build_object('enrollmentId',enrollment_id,'name',name,'state',state,'correct',correct,'finishedAt',finished_at)
      ORDER BY name,enrollment_id),'[]'::jsonb) FROM (SELECT r.enrollment_id,private.classroom_pupil_name((ctx->>'classId')::uuid,r.student_id) name,r.finished_at,
        CASE WHEN r.finished_at IS NOT NULL THEN cardinality(r.correct_ids) END correct,
        CASE WHEN r.cancelled_at IS NOT NULL THEN 'cancelled' WHEN r.finished_at IS NOT NULL THEN 'finished' WHEN r.started_at IS NOT NULL THEN 'started' ELSE 'not_started' END state
       FROM private.sent_practice_recipients r WHERE r.practice_id=p.id) q),
   'questions',(SELECT jsonb_agg(jsonb_build_object('id',q.item,'prompt',v.snapshot#>>'{item,prompt_hy}',
      'right',private.sent_practice_answer_text(v.snapshot,v.snapshot#>>'{answerKey,answer}'),
      'answered',(SELECT count(*) FROM private.sent_practice_recipients r WHERE r.practice_id=p.id AND r.finished_at IS NOT NULL),
      'correct',(SELECT count(*) FROM private.sent_practice_recipients r WHERE r.practice_id=p.id AND r.finished_at IS NOT NULL AND q.item=ANY(r.correct_ids))) ORDER BY q.n)
     FROM unnest(p.item_ids,p.item_versions) WITH ORDINALITY q(item,version,n)
     JOIN public.item_versions v ON v.item_id=q.item AND v.version_no=q.version)) INTO result;
 END IF;
 -- The class, the teacher and the sign-in must still be good after any wait.
 PERFORM private.lock_written_teacher_context(p_actor,p_auth,ta,rel,unt,p_action IN ('choices','send','cancel'));
 RETURN jsonb_build_object('version','sent-practice-v1','readOnly',ctx->'readOnly')||result;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR invalid_datetime_format OR datetime_field_overflow THEN
 RAISE EXCEPTION 'assignment_request_invalid';
END;$function$;

CREATE FUNCTION public.service_sent_practice_student(p_actor uuid,p_auth uuid,p_action text,p_context jsonb,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET "TimeZone"='UTC' AS $function$
DECLARE p private.sent_practice%rowtype; r private.sent_practice_recipients%rowtype; result jsonb; off integer; n integer; item uuid; snapshot jsonb; given text; orders jsonb;
 enr uuid:=(p_context->>'enrollmentId')::uuid; rel uuid:=(p_context->>'curriculumReleaseId')::uuid; unt uuid:=(p_context->>'unitId')::uuid;
BEGIN
 IF jsonb_typeof(p_context) IS DISTINCT FROM 'object' OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR p_action IS NULL OR p_action NOT IN ('inbox','open','answer')
 THEN RAISE EXCEPTION 'task_work_invalid'; END IF;
 IF p_action='inbox' THEN
  PERFORM private.ct_native_entry('student_inbox',NULL,'{}'::jsonb,'{}'::jsonb);
  IF private.supplementary_session(p_actor,p_auth)<>'student' THEN RAISE EXCEPTION 'task_work_forbidden'; END IF;
  off:=coalesce((p_payload->>'offset')::integer,0);
  IF p_context<>'{}'::jsonb OR p_payload-array['offset','state']<>'{}'::jsonb OR off NOT BETWEEN 0 AND 100000
   OR coalesce(p_payload->>'state','current') NOT IN ('current','history') THEN RAISE EXCEPTION 'task_work_invalid'; END IF;
  SELECT coalesce(jsonb_agg(entry ORDER BY sent_at DESC,id) FILTER(WHERE o<=50),'[]'::jsonb),count(*) INTO result,n
   FROM (SELECT q.*,row_number() OVER(ORDER BY q.sent_at DESC,q.id) o
    FROM (SELECT * FROM private.sent_practice_rows(p_actor,coalesce(p_payload->>'state','current')) ORDER BY sent_at DESC,id OFFSET off LIMIT 51) q) q;
  RETURN jsonb_build_object('version','sent-practice-v1','assignments',result,'hasMore',n>50,'nextOffset',off+50);
 END IF;
 IF enr IS NULL OR rel IS NULL OR unt IS NULL OR (SELECT count(*) FROM jsonb_object_keys(p_context))<>3 THEN RAISE EXCEPTION 'task_work_invalid'; END IF;
 PERFORM private.ct_native_entry('written',p_action,p_context,'{}'::jsonb);
 PERFORM private.lock_student_learning_context(p_actor,p_auth,enr,rel,unt);
 SELECT s.* INTO p FROM private.sent_practice s JOIN public.institutional_class_enrollments e ON e.id=enr AND e.teacher_assignment_id=s.teacher_assignment_id
  WHERE s.id=(p_payload->>'id')::uuid AND s.curriculum_release_id=rel AND s.unit_id=unt;
 SELECT * INTO r FROM private.sent_practice_recipients WHERE practice_id=p.id AND enrollment_id=enr AND student_id=p_actor AND cancelled_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'task_work_unavailable'; END IF;
 IF p_action='open' THEN
  IF p_payload-'id'<>'{}'::jsonb THEN RAISE EXCEPTION 'task_work_invalid'; END IF;
  IF r.started_at IS NULL THEN
   -- The first opening fixes the order of the options, as course practice does.
   SELECT coalesce(jsonb_object_agg(q.item,g.option_order),'{}'::jsonb) INTO orders
   FROM unnest(p.item_ids,p.item_versions) q(item,version) JOIN public.item_versions v ON v.item_id=q.item AND v.version_no=q.version
    AND v.snapshot#>>'{item,item_type}'='single_choice' CROSS JOIN LATERAL private.generate_mcq_option_order(p_actor,q.item) g;
   IF EXISTS(SELECT 1 FROM unnest(p.item_ids,p.item_versions) q(item,version) JOIN public.item_versions v ON v.item_id=q.item AND v.version_no=q.version
     WHERE v.snapshot#>>'{item,item_type}'='single_choice' AND (SELECT array_agg(k ORDER BY k) FROM jsonb_array_elements_text(orders->q.item::text) k)
      IS DISTINCT FROM (SELECT array_agg(o->>'option_key' ORDER BY o->>'option_key') FROM jsonb_array_elements(v.snapshot->'options') o))
   THEN RAISE EXCEPTION 'task_work_unavailable'; END IF;
   UPDATE private.sent_practice_recipients SET started_at=clock_timestamp(),option_orders=orders WHERE practice_id=p.id AND enrollment_id=enr RETURNING * INTO r;
  END IF;
 ELSE
  item:=(p_payload->>'itemId')::uuid; given:=btrim(p_payload->>'value');
  IF p_payload-array['id','itemId','value']<>'{}'::jsonb OR jsonb_typeof(p_payload->'value') IS DISTINCT FROM 'string' OR r.started_at IS NULL
   OR array_position(p.item_ids,item) IS NULL THEN RAISE EXCEPTION 'task_work_invalid'; END IF;
  SELECT v.snapshot INTO snapshot FROM public.item_versions v WHERE v.item_id=item AND v.version_no=p.item_versions[array_position(p.item_ids,item)];
  IF snapshot#>>'{item,item_type}'='numeric' THEN
   IF private.sent_practice_number(given) IS NULL THEN RAISE EXCEPTION 'task_work_format'; END IF;
  ELSE
   IF given COLLATE "C" !~ '^[A-Z]$' THEN RAISE EXCEPTION 'task_work_format'; END IF;
   given:=r.option_orders->(item::text)->>(ascii(given)-65);
   IF given IS NULL THEN RAISE EXCEPTION 'task_work_format'; END IF;
  END IF;
  IF r.answers ? item::text THEN
   -- A lost reply can be asked again; a saved answer cannot be changed.
   IF r.answers->>item::text<>given THEN RAISE EXCEPTION 'task_work_conflict'; END IF;
  ELSE
   UPDATE private.sent_practice_recipients SET answers=r.answers||jsonb_build_object(item,given),
     correct_ids=CASE WHEN private.sent_practice_correct(snapshot,given) THEN r.correct_ids||item ELSE r.correct_ids END,
     finished_at=CASE WHEN (SELECT count(*) FROM jsonb_object_keys(r.answers))+1=cardinality(p.item_ids) THEN clock_timestamp() END
    WHERE practice_id=p.id AND enrollment_id=enr RETURNING * INTO r;
  END IF;
 END IF;
 PERFORM private.lock_student_learning_context(p_actor,p_auth,enr,rel,unt);
 RETURN jsonb_build_object('version','sent-practice-v1','practice',private.sent_practice_sheet(p,r));
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
 RAISE EXCEPTION 'task_work_invalid';
END;$function$;

REVOKE ALL ON FUNCTION private.sent_practice_final(),private.sent_practice_number(text),private.sent_practice_options(jsonb),
 private.sent_practice_correct(jsonb,text),private.sent_practice_answer_text(jsonb,text),private.sent_practice_bank(uuid,uuid,uuid),
 private.sent_practice_sheet(private.sent_practice,private.sent_practice_recipients),private.sent_practice_rows(uuid,text),private.sent_practice_waiting(uuid),
 public.service_sent_practice_teacher(uuid,uuid,text,jsonb,jsonb),public.service_sent_practice_student(uuid,uuid,text,jsonb,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.service_sent_practice_teacher(uuid,uuid,text,jsonb,jsonb),
 public.service_sent_practice_student(uuid,uuid,text,jsonb,jsonb) TO service_role;

DO $edits$
DECLARE pin record; edit record; source text;
BEGIN
 CREATE TEMP TABLE sent_practice_pins ON COMMIT DROP AS SELECT * FROM (VALUES
  ('private.student_assignment_activity(uuid,uuid)',
   'ad5f76749a67e2ea30609b525c026579099a9c160f1d6c313d567e925c4a4928',
   'eed2040b7c7f449ed4eeae196065ed16b097a783670ddc9a95a9893709273f99'),
  ('private.erase_student_data_legacy(uuid)',
   '5dafdc4a87f6fd90340aff26c68531c7296899f944515b5e3705b2bc25348c1f',
   'a49c897e815a3301942edb4587da9275182e4c7c27598d827230197854883d43')
 ) AS v(signature,before_hash,after_hash);
 FOR pin IN SELECT * FROM pg_temp.sent_practice_pins LOOP
  IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure(pin.signature))
     IS DISTINCT FROM pin.before_hash THEN RAISE EXCEPTION 'sent_practice_source_drift: %',pin.signature; END IF;
 END LOOP;
 CREATE TEMP TABLE sent_practice_edits ON COMMIT DROP AS SELECT * FROM (VALUES
  ('private.student_assignment_activity(uuid,uuid)',
   $t$ for item in select value from jsonb_array_elements(items) order by$t$,
   $t$ todo:=todo+private.sent_practice_waiting(p_actor);
 for item in select value from jsonb_array_elements(items) order by$t$),
  ('private.erase_student_data_legacy(uuid)',
   $t$   'private.course_starts.student_id',$t$,
   $t$   'private.sent_practice_recipients.student_id',
   'private.course_starts.student_id',$t$)
 ) AS v(signature,old_text,new_text);
 FOR pin IN SELECT * FROM pg_temp.sent_practice_pins LOOP
  source:=pg_get_functiondef(to_regprocedure(pin.signature));
  FOR edit IN SELECT * FROM pg_temp.sent_practice_edits e WHERE e.signature=pin.signature LOOP
   IF length(source)-length(replace(source,edit.old_text,''))<>length(edit.old_text)
   THEN RAISE EXCEPTION 'sent_practice_place_changed: %',edit.signature; END IF;
   source:=replace(source,edit.old_text,edit.new_text);
  END LOOP;
  EXECUTE source;
 END LOOP;
 FOR pin IN SELECT * FROM pg_temp.sent_practice_pins LOOP
  IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure(pin.signature))
     IS DISTINCT FROM pin.after_hash THEN RAISE EXCEPTION 'sent_practice_result_changed: %',pin.signature; END IF;
  -- The curriculum-change guard records the exact body of some functions.
  UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256=pin.after_hash
   WHERE function_oid=to_regprocedure(pin.signature) AND guarded_sha256=pin.before_hash;
 END LOOP;
END;
$edits$;

COMMIT;
