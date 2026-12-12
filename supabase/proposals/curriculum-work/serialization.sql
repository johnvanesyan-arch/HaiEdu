-- GENERATED LOCAL CANDIDATE ONLY. Do not edit historical SQL or deploy alone.
-- Apply after curriculum-work/work.sql; no global release-activation guard is added.
-- Reproduce: scripts/build-curriculum-work-patches.py --check
-- The source ledger pins each complete effective definition before bounded insertion.
-- private.service_written_work(uuid,uuid,text,jsonb,jsonb) <- supabase/proposals/baseline-compatibility/consumers.sql definition-sha256=50d14be99ad4dc17ad5bbfceaa637f33aa90a6bfbc62631925b200d1bf811761
-- private.service_teacher_feedback(uuid,uuid,text,jsonb,jsonb) <- supabase/baseline/schema.sql definition-sha256=8f850dee55e923eb1ecbc5c0c39414dcb5122db705ff7376115ecc177b1f2bc4
-- public.service_baseline_compatibility(uuid,uuid,text,text,jsonb) <- supabase/proposals/baseline-compatibility/schema.sql definition-sha256=90002e5c15dae86e254f02a7b7ef940b99df7cc360462d1ed6cc5b2ed4ca4db5
-- private.erase_student_data_legacy(uuid) <- supabase/proposals/baseline-compatibility/erasure.sql definition-sha256=d98655bf9076eed5b7170c363c9d2517aaaf90e1df38386e2a46574797ea845e

CREATE OR REPLACE FUNCTION private.curriculum_work_blocks_transition(p_student uuid,p_programme uuid,p_unit uuid)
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


-- Effective source for private.service_written_work: supabase/baseline/schema.sql (ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e)
CREATE OR REPLACE FUNCTION private.service_written_work(p_actor_id uuid, p_auth_session_id uuid, p_action text, p_context jsonb, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
#variable_conflict use_column
declare teacher boolean; ctx jsonb; e public.institutional_class_enrollments%rowtype;
 task public.written_task_versions%rowtype; w public.written_work%rowtype; sub public.written_submissions%rowtype;
 old_review public.written_reviews%rowtype; cr public.written_reviews%rowtype;
 rel uuid:=(p_context->>'curriculumReleaseId')::uuid; unt uuid:=(p_context->>'unitId')::uuid;
 assignment uuid:=(p_context->>'assignmentId')::uuid; enrollment uuid:=(p_context->>'enrollmentId')::uuid;
 mutating boolean:=p_action in ('save','submit','review'); result jsonb; entries jsonb; histories jsonb;
 c jsonb; scores jsonb; decision text; txt text; state_filter text; offset_n integer; revision_n integer; cw_student uuid;
begin
 if jsonb_typeof(p_context) is distinct from 'object' or jsonb_typeof(p_payload) is distinct from 'object'
 or rel is null or unt is null or (assignment is null)=(enrollment is null)
 or p_action not in ('tasks','open','save','submit','queue','inspect','review') then raise exception 'written_request_invalid';end if;
 teacher:=assignment is not null;
 if teacher then
  if p_action not in ('queue','inspect','review') then raise exception 'written_context_unavailable';end if;
  ctx:=private.lock_written_teacher_context(p_actor_id,p_auth_session_id,assignment,rel,unt,mutating);
  if p_action='review' then
   select student_id into cw_student from public.written_work
    where id=(p_payload->>'workId')::uuid
      and school_id=(ctx->>'schoolId')::uuid and academic_year_id=(ctx->>'academicYearId')::uuid
      and class_id=(ctx->>'classId')::uuid and subject_program_id=(ctx->>'subjectProgramId')::uuid
      and curriculum_release_id=rel and unit_id=unt and current_submission_id is not null;
   if not found then raise exception 'written_work_unavailable'; end if;
   perform pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||cw_student::text,0));
  end if;
 else
  if p_action not in ('tasks','open','save','submit') then raise exception 'written_context_unavailable';end if;
  -- Before own profile/context SHARE and before first work INSERT/row lock.
  if p_action in ('save','submit') then
   perform pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||p_actor_id::text,0));
  end if;
  e:=private.lock_student_learning_context(p_actor_id,p_auth_session_id,enrollment,rel,unt);
  ctx:=jsonb_build_object('schoolId',e.school_id,'academicYearId',e.academic_year_id,'classId',e.class_id,'subjectProgramId',e.subject_program_id,'readOnly',false);
 end if;
 if p_action='tasks' then
  if p_payload<>'{}'::jsonb then raise exception 'written_request_invalid';end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'title',t.definition->>'title','locale',t.definition->>'locale','version',t.version_no,
   'state',coalesce(w.state,'not_started'),'workId',w.id,'available',t.status='approved',
   'baselineRequired',(t.definition->>'baselineRequired')::boolean,'baselineCompleted',private.scoped_chapter_baseline(p_actor_id,rel,unt,enrollment) is not null)
   order by t.task_key,t.version_no),'[]') into entries
  from public.written_task_versions t left join public.written_work w on w.task_version_id=t.id and w.student_id=p_actor_id and w.school_id=e.school_id and w.academic_year_id=e.academic_year_id and w.class_id=e.class_id
  where t.curriculum_release_id=rel and t.unit_id=unt and t.subject_program_id=e.subject_program_id and (t.status='approved' or w.id is not null);
  result:=jsonb_build_object('version','written-work-v1','tasks',entries);
 elsif p_action='queue' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('state','offset')) then raise exception 'written_request_invalid';end if;
  state_filter:=coalesce(p_payload->>'state','submitted');offset_n:=coalesce((p_payload->>'offset')::integer,0);
  if state_filter not in ('all','submitted','changes_requested','reviewed') or offset_n not between 0 and 100000 then raise exception 'written_request_invalid';end if;
  select coalesce(jsonb_agg(entry order by updated_at desc,id),'[]') into entries from (
   select w.id,w.updated_at,jsonb_build_object('id',w.id,'studentName',coalesce(p.display_name,'Աշակերտ'),'taskTitle',t.definition->>'title',
    'state',w.state,'updatedAt',w.updated_at,'revision',w.revision,'taskVersion',t.version_no) entry
   from public.written_work w join public.written_task_versions t on t.id=w.task_version_id join public.profiles p on p.id=w.student_id
   where w.school_id=(ctx->>'schoolId')::uuid and w.academic_year_id=(ctx->>'academicYearId')::uuid and w.class_id=(ctx->>'classId')::uuid
   and w.subject_program_id=(ctx->>'subjectProgramId')::uuid and w.curriculum_release_id=rel and w.unit_id=unt and w.current_submission_id is not null
   and (state_filter='all' or w.state=state_filter)
   order by w.updated_at desc,w.id offset offset_n limit 51
  ) q;
  result:=jsonb_build_object('version','written-work-v1','queue',entries,'readOnly',ctx->'readOnly');
 else
  if p_action='open' then
   if exists(select 1 from jsonb_object_keys(p_payload) k where k<>'taskId') then raise exception 'written_request_invalid';end if;
   select * into task from public.written_task_versions where id=(p_payload->>'taskId')::uuid and curriculum_release_id=rel and unit_id=unt and subject_program_id=e.subject_program_id for share;
   if not found then raise exception 'written_task_unavailable';end if;
   select * into w from public.written_work where task_version_id=task.id and student_id=p_actor_id and school_id=e.school_id and academic_year_id=e.academic_year_id and class_id=e.class_id;
   if w.id is null and task.status<>'approved' then raise exception 'written_task_unavailable';end if;
   -- Opening is read-only. First save or submission creates the work record.
  else
   if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('taskId','workId','expectedRevision','text','decision','scores','feedback','changeReason')) then raise exception 'written_request_invalid';end if;
   if teacher then
    select * into w from public.written_work where id=(p_payload->>'workId')::uuid and school_id=(ctx->>'schoolId')::uuid and academic_year_id=(ctx->>'academicYearId')::uuid and class_id=(ctx->>'classId')::uuid and subject_program_id=(ctx->>'subjectProgramId')::uuid and curriculum_release_id=rel and unit_id=unt for update;
    if not found or w.current_submission_id is null then raise exception 'written_work_unavailable';end if;
    select * into task from public.written_task_versions where id=w.task_version_id for share;
   else
    select * into task from public.written_task_versions where id=(p_payload->>'taskId')::uuid and curriculum_release_id=rel and unit_id=unt and subject_program_id=e.subject_program_id for share;
    if not found or task.status<>'approved' then raise exception 'written_task_unavailable';end if;
    if (task.definition->>'baselineRequired')::boolean and private.scoped_chapter_baseline(p_actor_id,rel,unt,enrollment) is null then raise exception 'chapter_diagnostic_required';end if;
    -- Unique key serializes concurrent first saves; no draft is visible to teachers.
    insert into public.written_work(task_version_id,student_id,enrollment_id,school_id,academic_year_id,class_id,subject_program_id,curriculum_release_id,unit_id)
     values(task.id,p_actor_id,e.id,e.school_id,e.academic_year_id,e.class_id,e.subject_program_id,rel,unt) on conflict do nothing;
    select * into strict w from public.written_work where task_version_id=task.id and student_id=p_actor_id and school_id=e.school_id and academic_year_id=e.academic_year_id and class_id=e.class_id for update;
   end if;
   if mutating then
    if jsonb_typeof(p_payload->'expectedRevision') is distinct from 'number' or coalesce(p_payload->>'expectedRevision','')!~ '^[0-9]+$' or (p_payload->>'expectedRevision')::numeric>2147483646 then raise exception 'written_request_invalid';end if;
    revision_n:=(p_payload->>'expectedRevision')::integer;
    if w.revision<>revision_n then raise exception 'written_conflict';end if;
   end if;
   if p_action in ('save','submit') then
    txt:=p_payload->>'text';
    if jsonb_typeof(p_payload->'text') is distinct from 'string' or length(txt)>20000 or (p_action='submit' and private.written_word_count(txt)=0) then raise exception 'written_text_invalid';end if;
    if w.state not in ('draft','changes_requested') then raise exception 'written_conflict';end if;
    if p_action='submit' then
     insert into public.written_submissions(work_id,version_no,response_text,word_count,assistance_snapshot)
      values(w.id,(select coalesce(max(version_no),0)+1 from public.written_submissions where work_id=w.id),txt,private.written_word_count(txt),task.definition->'assistance') returning * into sub;
    end if;
    update public.written_work set draft_text=txt,enrollment_id=e.id,revision=revision+1,updated_at=clock_timestamp(),
     state=case when p_action='submit' then 'submitted' else state end,current_submission_id=case when p_action='submit' then sub.id else current_submission_id end where id=w.id returning * into w;
   elsif p_action='review' then
    if w.state not in ('submitted','reviewed') then raise exception 'written_conflict';end if;
    decision:=p_payload->>'decision';scores:=p_payload->'scores';
    if decision not in ('assessed','return') or decision is null or jsonb_typeof(p_payload->'feedback') is distinct from 'string' or length(btrim(p_payload->>'feedback')) not between 1 and 4000 then raise exception 'written_review_invalid';end if;
    if decision='assessed' then
     if jsonb_typeof(scores) is distinct from 'object' or (select count(*) from jsonb_object_keys(scores))<>jsonb_array_length(task.definition->'criteria') then raise exception 'written_review_invalid';end if;
     for c in select value from jsonb_array_elements(task.definition->'criteria') loop
      if jsonb_typeof(scores->(c->>'key')) is distinct from 'number' or coalesce(scores->>(c->>'key'),'')!~ '^[0-9]+$' or (scores->>(c->>'key'))::numeric>=jsonb_array_length(c->'descriptors') then raise exception 'written_review_invalid';end if;
     end loop;
    elsif scores is not null and scores<>'null'::jsonb then raise exception 'written_review_invalid';end if;
    select * into old_review from public.written_reviews where submission_id=w.current_submission_id order by version_no desc limit 1;
    if old_review.id is not null and coalesce(length(btrim(p_payload->>'changeReason')),0) not between 3 and 1000 then raise exception 'written_review_invalid';end if;
    insert into public.written_reviews(submission_id,version_no,decision,criterion_scores,feedback,assessor_id,teacher_assignment_id,supersedes_review_id,change_reason)
     values(w.current_submission_id,coalesce(old_review.version_no,0)+1,decision,case when decision='assessed' then scores else null end,btrim(p_payload->>'feedback'),p_actor_id,assignment,old_review.id,case when old_review.id is not null then btrim(p_payload->>'changeReason') end) returning * into cr;
    update public.written_work set state=case when decision='assessed' then 'reviewed' else 'changes_requested' end,revision=revision+1,updated_at=clock_timestamp() where id=w.id returning * into w;
   end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'version',s.version_no,'text',s.response_text,'wordCount',s.word_count,'submittedAt',s.submitted_at,
   'reviews',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'version',r.version_no,'decision',r.decision,'scores',r.criterion_scores,'feedback',r.feedback,'createdAt',r.created_at,'changeReason',r.change_reason,'supersedesReviewId',r.supersedes_review_id) order by r.version_no) from public.written_reviews r where r.submission_id=s.id),'[]')) order by s.version_no),'[]') into histories
   from public.written_submissions s where s.work_id=w.id;
  result:=jsonb_build_object('version','written-work-v1','task',jsonb_build_object('id',task.id,'version',task.version_no,'definition',task.definition,'available',task.status='approved'),
   'work',case when w.id is null then null else jsonb_build_object('id',w.id,'state',w.state,'revision',w.revision,'currentSubmissionId',w.current_submission_id,'updatedAt',w.updated_at) end,
   'submissions',histories,'readOnly',case when teacher then (ctx->>'readOnly')::boolean else task.status<>'approved' end);
  if teacher then result:=result||jsonb_build_object('studentName',(select coalesce(display_name,'Աշակերտ') from public.profiles where id=w.student_id));end if;
  if not teacher then result:=result||jsonb_build_object('draftText',coalesce(w.draft_text,''),'baselineCompleted',private.scoped_chapter_baseline(p_actor_id,rel,unt,enrollment) is not null);end if;
 end if;
 -- Lock waits cannot extend expired authority. Revalidate before returning any evidence.
 if teacher then perform private.lock_written_teacher_context(p_actor_id,p_auth_session_id,assignment,rel,unt,mutating);
 else perform private.lock_student_learning_context(p_actor_id,p_auth_session_id,enrollment,rel,unt);end if;
 return result;
exception when invalid_text_representation or numeric_value_out_of_range then raise exception 'written_request_invalid';
end;
$function$;

CREATE OR REPLACE FUNCTION private.service_teacher_feedback(p_actor uuid, p_auth uuid, p_action text, p_context jsonb DEFAULT '{}'::jsonb, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare ctx jsonb; result jsonb; written jsonb; w public.written_work%rowtype; d private.teacher_feedback_drafts%rowtype;
 sn private.teacher_feedback_snippets%rowtype; receipt private.teacher_feedback_receipts%rowtype;
 assignment uuid:=(p_context->>'assignmentId')::uuid; rel uuid:=(p_context->>'curriculumReleaseId')::uuid; unt uuid:=(p_context->>'unitId')::uuid;
 work uuid:=(p_payload->>'workId')::uuid; req uuid; expected integer; version_n integer; info jsonb; definition jsonb; c jsonb;
 is_archived boolean; skip_n integer; request_data jsonb; review uuid; cw_student uuid;
begin
 if p_actor is null or p_auth is null or jsonb_typeof(p_context) is distinct from 'object' or jsonb_typeof(p_payload) is distinct from 'object'
 or p_action not in ('open','save_draft','publish','snippets','save_snippet') then raise exception 'feedback_request_invalid';end if;
 if p_action in ('snippets','save_snippet') then
  if p_context<>'{}' then raise exception 'feedback_request_invalid';end if;
  perform private.lock_feedback_actor(p_actor,p_auth);
  if p_action='snippets' then
   if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('archived','offset')) then raise exception 'feedback_request_invalid';end if;
   is_archived:=coalesce((p_payload->>'archived')::boolean,false);skip_n:=coalesce((p_payload->>'offset')::integer,0);
   if skip_n not between 0 and 100000 then raise exception 'feedback_request_invalid';end if;
   select jsonb_build_object('snippets',coalesce(jsonb_agg(to_jsonb(q)-'teacher_id' order by updated_at desc,id),'[]'),'hasMore',count(*)>20)
   into result from(select * from private.teacher_feedback_snippets where teacher_id=p_actor and archived=is_archived order by updated_at desc,id offset skip_n limit 21) q;
   result:=jsonb_set(result,'{snippets}',coalesce((select jsonb_agg(v) from(select v from jsonb_array_elements(result->'snippets') v limit 20) z),'[]'));
  else
   if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('id','expectedRevision','title','body','archived'))
   or jsonb_typeof(p_payload->'expectedRevision') is distinct from 'number' or (p_payload->>'expectedRevision')!~'^[0-9]+$'
   or (p_payload->>'expectedRevision')::numeric>2147483646 or jsonb_typeof(p_payload->'title') is distinct from 'string'
   or length(btrim(p_payload->>'title')) not between 1 and 80 or jsonb_typeof(p_payload->'body') is distinct from 'string'
   or length(btrim(p_payload->>'body')) not between 1 and 2000 or jsonb_typeof(p_payload->'archived') is distinct from 'boolean' then raise exception 'feedback_request_invalid';end if;
   req:=(p_payload->>'id')::uuid;expected:=(p_payload->>'expectedRevision')::integer;if req is null then raise exception 'feedback_request_invalid';end if;
   perform pg_advisory_xact_lock(hashtextextended('feedback-snippets:'||p_actor::text,0));
   select * into sn from private.teacher_feedback_snippets where id=req for update;
   if found and sn.teacher_id<>p_actor then raise exception 'feedback_context_unavailable';end if;
   if sn.id is not null and sn.revision=expected+1 and sn.title=btrim(p_payload->>'title') and sn.body=btrim(p_payload->>'body') and sn.archived=(p_payload->>'archived')::boolean then
    result:=jsonb_build_object('snippet',to_jsonb(sn)-'teacher_id');
   else
    if coalesce(sn.revision,0)<>expected then raise exception 'feedback_conflict';end if;
    if not (p_payload->>'archived')::boolean and (sn.id is null or sn.archived)
    and (select count(*) from private.teacher_feedback_snippets where teacher_id=p_actor and not archived)>=50 then raise exception 'feedback_snippet_limit';end if;
    insert into private.teacher_feedback_snippets(id,teacher_id,title,body,archived,revision) values(req,p_actor,btrim(p_payload->>'title'),btrim(p_payload->>'body'),(p_payload->>'archived')::boolean,1)
    on conflict(id) do update set title=excluded.title,body=excluded.body,archived=excluded.archived,revision=private.teacher_feedback_snippets.revision+1,updated_at=clock_timestamp() returning * into sn;
    result:=jsonb_build_object('snippet',to_jsonb(sn)-'teacher_id');
   end if;
  end if;
  perform private.lock_feedback_actor(p_actor,p_auth);
 else
  if assignment is null or rel is null or unt is null or work is null or exists(select 1 from jsonb_object_keys(p_context) k where k not in ('assignmentId','curriculumReleaseId','unitId')) then raise exception 'feedback_request_invalid';end if;
  ctx:=private.lock_written_teacher_context(p_actor,p_auth,assignment,rel,unt,p_action<>'open');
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
  end if;
  select * into w from public.written_work where id=work and school_id=(ctx->>'schoolId')::uuid and academic_year_id=(ctx->>'academicYearId')::uuid
   and class_id=(ctx->>'classId')::uuid and subject_program_id=(ctx->>'subjectProgramId')::uuid and curriculum_release_id=rel and unit_id=unt for update;
  if not found or w.current_submission_id is null then raise exception 'feedback_context_unavailable';end if;
  select * into d from private.teacher_feedback_drafts where teacher_id=p_actor and work_id=w.id for update;
  if p_action='open' then
   if exists(select 1 from jsonb_object_keys(p_payload) k where k<>'workId') then raise exception 'feedback_request_invalid';end if;
   written:=private.service_written_work(p_actor,p_auth,'inspect',p_context,p_payload);
   select coalesce(jsonb_agg(to_jsonb(q)-'teacher_id' order by updated_at desc,id),'[]') into info from(select * from private.teacher_feedback_snippets where teacher_id=p_actor and not archived order by updated_at desc,id limit 20) q;
   result:=jsonb_build_object('writtenWork',written,'draft',case when d.work_id is null then null else to_jsonb(d)-array['teacher_id','work_id'] end,'snippets',info,'snippetsHasMore',(select count(*)>20 from private.teacher_feedback_snippets where teacher_id=p_actor and not archived));
  else
   if jsonb_typeof(p_payload->'expectedRevision') is distinct from 'number' or (p_payload->>'expectedRevision')!~'^[0-9]+$'
   or jsonb_typeof(p_payload->'draftRevision') is distinct from 'number' or (p_payload->>'draftRevision')!~'^[0-9]+$'
   or (p_payload->>'expectedRevision')::numeric>2147483646 or (p_payload->>'draftRevision')::numeric>2147483646 then raise exception 'feedback_request_invalid';end if;
   expected:=(p_payload->>'expectedRevision')::integer;version_n:=(p_payload->>'draftRevision')::integer;
   if p_action='publish' then
    if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('workId','expectedRevision','draftRevision','decision','requestId'))
    or coalesce(p_payload->>'decision','') not in ('assessed','return') then raise exception 'feedback_request_invalid';end if;
    req:=(p_payload->>'requestId')::uuid;if req is null then raise exception 'feedback_request_invalid';end if;
    perform pg_advisory_xact_lock(hashtextextended('feedback-publish:'||p_actor::text||':'||req::text,0));
    request_data:=jsonb_build_object('context',p_context,'payload',p_payload-'requestId');
    select * into receipt from private.teacher_feedback_receipts where teacher_id=p_actor and request_id=req;
    if found then
     if receipt.work_id<>w.id or receipt.request_data<>request_data then raise exception 'feedback_conflict';end if;
     written:=private.service_written_work(p_actor,p_auth,'inspect',p_context,jsonb_build_object('workId',work));
     result:=jsonb_build_object('writtenWork',written,'receipt',jsonb_build_object('requestId',req,'reviewId',receipt.review_id,'replayed',true));
    end if;
   end if;
   if p_action='save_draft' and result is null and w.revision=expected and d.work_revision=w.revision and d.submission_id=w.current_submission_id and d.revision=version_n+1 and d.data=p_payload->'data' and not exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('workId','expectedRevision','draftRevision','data')) then result:=jsonb_build_object('draft',to_jsonb(d)-array['teacher_id','work_id']);end if;
   if result is null then
    if w.revision<>expected or w.state not in ('submitted','reviewed') or coalesce(d.revision,0)<>version_n or (d.work_id is not null and (d.work_revision<>w.revision or d.submission_id<>w.current_submission_id)) then raise exception 'feedback_conflict';end if;
    if p_action='save_draft' then
     if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('workId','expectedRevision','draftRevision','data')) then raise exception 'feedback_request_invalid';end if;
     info:=p_payload->'data';
     if jsonb_typeof(info) is distinct from 'object' or exists(select 1 from jsonb_object_keys(info) k where k not in ('scores','feedback','changeReason'))
     or jsonb_typeof(info->'scores') is distinct from 'object' or jsonb_typeof(info->'feedback') is distinct from 'string' or length(info->>'feedback')>4000
     or jsonb_typeof(info->'changeReason') is distinct from 'string' or length(info->>'changeReason')>1000 then raise exception 'feedback_request_invalid';end if;
     select definition into definition from public.written_task_versions where id=w.task_version_id;
     if exists(select 1 from jsonb_object_keys(info->'scores') k where not exists(select 1 from jsonb_array_elements(definition->'criteria') c where c->>'key'=k)) then raise exception 'feedback_request_invalid';end if;
     for c in select value from jsonb_array_elements(definition->'criteria') loop
      if info->'scores' ? (c->>'key') and info->'scores'->(c->>'key')<>'null'::jsonb and
       (jsonb_typeof(info->'scores'->(c->>'key'))<>'number' or coalesce(info->'scores'->>(c->>'key'),'')!~'^[0-9]+$' or (info->'scores'->>(c->>'key'))::numeric>=jsonb_array_length(c->'descriptors')) then raise exception 'feedback_request_invalid';end if;
     end loop;
     insert into private.teacher_feedback_drafts(teacher_id,work_id,submission_id,work_revision,revision,data) values(p_actor,w.id,w.current_submission_id,w.revision,1,info)
     on conflict(teacher_id,work_id) do update set revision=private.teacher_feedback_drafts.revision+1,data=excluded.data,updated_at=clock_timestamp() returning * into d;
     result:=jsonb_build_object('draft',to_jsonb(d)-array['teacher_id','work_id']);
    else
     if d.work_id is null then raise exception 'feedback_conflict';end if;
     written:=private.service_written_work(p_actor,p_auth,'review',p_context,jsonb_build_object('workId',work,'expectedRevision',expected,'decision',p_payload->>'decision',
      'scores',case when p_payload->>'decision'='assessed' then d.data->'scores' else 'null'::jsonb end,'feedback',d.data->>'feedback','changeReason',d.data->>'changeReason'));
     review:=((written->'submissions'->-1)->'reviews'->-1->>'id')::uuid;
     insert into private.teacher_feedback_receipts(teacher_id,request_id,work_id,review_id,request_data) values(p_actor,req,work,review,request_data);
     result:=jsonb_build_object('writtenWork',written,'receipt',jsonb_build_object('requestId',req,'reviewId',review,'replayed',false));
    end if;
   end if;
  end if;
  perform private.lock_written_teacher_context(p_actor,p_auth,assignment,rel,unt,p_action<>'open');
 end if;
 return result||jsonb_build_object('version','teacher-feedback-v1');
exception when invalid_text_representation or numeric_value_out_of_range then raise exception 'feedback_request_invalid';
end;$function$;

CREATE OR REPLACE FUNCTION public.service_baseline_compatibility(p_actor_id uuid,p_auth_session_id uuid,p_aal text,p_action text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE v private.baseline_compatibility_versions%rowtype; m private.baseline_compatibility_mappings%rowtype;
 s public.learning_sessions%rowtype; e public.institutional_class_enrollments%rowtype;
 source uuid; target uuid; unt uuid; student uuid; enrollment uuid; identifier uuid; reason text; event_name text;
 source_hash text; target_hash text; v_definition jsonb; new_id uuid; source_programme uuid;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('preview','create','qualify','accept','revoke_version','grant','revoke_mapping')
   OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR octet_length(p_payload::text)>16000
 THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
 PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,
   p_action IN ('accept','revoke_version','grant','revoke_mapping'));
 PERFORM private.require_curriculum_governance_transaction();
 IF p_action IN ('preview','create') THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('sourceReleaseId','targetReleaseId','unitId','sourceFingerprint','targetFingerprint','definition','reason'))
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   source:=(p_payload->>'sourceReleaseId')::uuid; target:=(p_payload->>'targetReleaseId')::uuid; unt:=(p_payload->>'unitId')::uuid;
   IF source IS NULL OR target IS NULL OR unt IS NULL OR source=target THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   PERFORM private.require_curriculum_governance_transaction();
   PERFORM 1 FROM public.curriculum_releases WHERE id IN (source,target) ORDER BY id FOR SHARE;
   source_hash:=private.baseline_compatibility_fingerprint(source,unt); target_hash:=private.baseline_compatibility_fingerprint(target,unt);
   IF p_action='preview' THEN
     PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,false);
     RETURN jsonb_build_object('sourceFingerprint',source_hash,'targetFingerprint',target_hash,
     'purpose','baseline_prerequisite_only','carriesMastery',false,'productionPromotionAllowed',false); END IF;
   IF p_payload->>'sourceFingerprint' IS DISTINCT FROM source_hash OR p_payload->>'targetFingerprint' IS DISTINCT FROM target_hash
     THEN RAISE EXCEPTION 'baseline_compatibility_stale'; END IF;
   reason:=p_payload->>'reason';v_definition:=p_payload->'definition';
   IF length(btrim(coalesce(reason,''))) NOT BETWEEN 1 AND 2000 OR jsonb_typeof(v_definition) IS DISTINCT FROM 'object'
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('baseline-compatibility:'||source::text||':'||target::text||':'||unt::text,0));
   INSERT INTO private.baseline_compatibility_versions(source_release_id,target_release_id,unit_id,version_no,
     source_fingerprint,target_fingerprint,definition,fingerprint,created_by)
   SELECT source,target,unt,coalesce(max(version_no),0)+1,source_hash,target_hash,v_definition,
     encode(sha256(convert_to(jsonb_build_array('baseline-compatibility-v1',source,target,unt,source_hash,target_hash,v_definition)::text,'UTF8')),'hex'),p_actor_id
   FROM private.baseline_compatibility_versions WHERE source_release_id=source AND target_release_id=target AND unit_id=unt RETURNING * INTO v;
   PERFORM private.validate_baseline_compatibility(v.id);event_name:='created';
 ELSIF p_action IN ('qualify','accept','revoke_version') THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('versionId','fingerprint','reason','decisionReference'))
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   PERFORM private.require_curriculum_governance_transaction();
   SELECT * INTO v FROM private.baseline_compatibility_versions WHERE id=(p_payload->>'versionId')::uuid FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_unavailable'; END IF;
   IF p_payload->>'fingerprint' IS DISTINCT FROM v.fingerprint THEN RAISE EXCEPTION 'baseline_compatibility_stale'; END IF;
   reason:=p_payload->>'reason'; IF length(btrim(coalesce(reason,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   IF p_action='revoke_version' THEN
     IF v.status='revoked' THEN
       PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
       RETURN jsonb_build_object('version',to_jsonb(v),'idempotent',true); END IF;
     UPDATE private.baseline_compatibility_versions SET status='revoked' WHERE id=v.id RETURNING * INTO v;event_name:='version_revoked';
   ELSE
     IF v.status='revoked' THEN RAISE EXCEPTION 'baseline_compatibility_revoked'; END IF;
     PERFORM private.validate_baseline_compatibility(v.id);
     IF p_action='qualify' THEN
       IF v.status IN ('qualified','accepted') THEN
         PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,false);
         RETURN jsonb_build_object('version',to_jsonb(v),'idempotent',true); END IF;
       UPDATE private.baseline_compatibility_versions SET status='qualified',qualification=jsonb_build_object('passed',true,
         'version','baseline-compatibility-technical-v1','fingerprint',v.fingerprint,'checkedAt',clock_timestamp(),
         'semanticApproval',false,'carriesMastery',false) WHERE id=v.id RETURNING * INTO v;event_name:='qualified';
     ELSE
       IF v.status='accepted' THEN
         PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
         RETURN jsonb_build_object('version',to_jsonb(v),'idempotent',true); END IF;
       IF v.status<>'qualified' OR v.qualification->'passed' IS DISTINCT FROM 'true'::jsonb
         OR v.qualification->>'fingerprint' IS DISTINCT FROM v.fingerprint THEN RAISE EXCEPTION 'baseline_compatibility_qualification_required'; END IF;
       IF length(btrim(coalesce(p_payload->>'decisionReference',''))) NOT BETWEEN 1 AND 2000
         THEN RAISE EXCEPTION 'baseline_compatibility_decision_required'; END IF;
       UPDATE private.baseline_compatibility_versions SET status='accepted',decision_reference=p_payload->>'decisionReference',
         accepted_by=p_actor_id,accepted_at=clock_timestamp() WHERE id=v.id RETURNING * INTO v;event_name:='accepted';
     END IF;
   END IF;
 ELSE
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('versionId','fingerprint','studentId','enrollmentId','sourceSessionId','mappingId','reason'))
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   reason:=p_payload->>'reason';IF length(btrim(coalesce(reason,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   IF p_action='revoke_mapping' THEN
     SELECT * INTO m FROM private.baseline_compatibility_mappings WHERE id=(p_payload->>'mappingId')::uuid;
     IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_unavailable'; END IF;
     student:=m.student_id;enrollment:=m.enrollment_id;identifier:=m.version_id;
   ELSE
     student:=(p_payload->>'studentId')::uuid;enrollment:=(p_payload->>'enrollmentId')::uuid;identifier:=(p_payload->>'versionId')::uuid;
     IF student IS NULL OR enrollment IS NULL OR identifier IS NULL THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||student::text,0));
   SELECT * INTO e FROM public.institutional_class_enrollments WHERE id=enrollment AND student_id=student FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
   SELECT * INTO v FROM private.baseline_compatibility_versions WHERE id=identifier FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_unavailable'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('governed-diagnostic:'||student::text||':'||e.subject_program_id::text||':'||v.unit_id::text,0));
   IF p_action='revoke_mapping' THEN
     SELECT * INTO m FROM private.baseline_compatibility_mappings WHERE id=m.id FOR UPDATE;
     IF m.status='revoked' THEN
       PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
       RETURN jsonb_build_object('mapping',to_jsonb(m),'idempotent',true); END IF;
     UPDATE private.baseline_compatibility_mappings SET status='revoked' WHERE id=m.id RETURNING * INTO m;event_name:='mapping_revoked';
   ELSE
     IF p_payload->>'fingerprint' IS DISTINCT FROM v.fingerprint THEN RAISE EXCEPTION 'baseline_compatibility_stale'; END IF;
     IF v.status<>'accepted' THEN RAISE EXCEPTION 'baseline_compatibility_decision_required'; END IF;
     PERFORM private.validate_baseline_compatibility(v.id);
     SELECT * INTO s FROM public.learning_sessions WHERE id=(p_payload->>'sourceSessionId')::uuid FOR SHARE;
     SELECT subject_program_id INTO source_programme FROM public.curriculum_releases WHERE id=v.source_release_id;
     IF s.id IS NULL OR s.student_id<>student OR s.curriculum_release_id<>v.source_release_id OR s.mode<>'diagnostic'
       OR s.status<>'completed' OR s.assessment_policy_binding_id IS NULL OR s.institutional_class_enrollment_id IS DISTINCT FROM e.id
       OR s.school_id IS DISTINCT FROM e.school_id OR s.governed_unit_id IS DISTINCT FROM v.unit_id
       OR s.subject_program_id IS DISTINCT FROM source_programme OR e.subject_program_id<>source_programme OR e.status<>'active'
       OR NOT (v.definition->'sourceBlueprintIds' ? s.assessment_blueprint_id::text)
       OR EXISTS(SELECT 1 FROM jsonb_array_elements(v.definition->'skillMappings') entry
         WHERE NOT EXISTS(SELECT 1 FROM public.learning_session_items si WHERE si.session_id=s.id AND si.skill_id=(entry->>'sourceSkillId')::uuid)
           OR NOT EXISTS(SELECT 1 FROM public.assessment_policy_bindings b WHERE b.id=s.assessment_policy_binding_id
             AND b.skill_scope_snapshot ? (entry->>'sourceSkillId')))
       OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=student AND role::text='student' AND account_status='active')
       OR NOT EXISTS(SELECT 1 FROM private.active_curriculum_release_units a WHERE a.unit_id=v.unit_id AND a.curriculum_release_id=v.target_release_id)
       OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases WHERE id=v.target_release_id AND status IN ('pilot','production'))
     THEN RAISE EXCEPTION 'baseline_compatibility_source_unavailable'; END IF;
     SELECT * INTO m FROM private.baseline_compatibility_mappings WHERE student_id=student AND enrollment_id=e.id
       AND target_release_id=v.target_release_id AND unit_id=v.unit_id AND status='active' FOR UPDATE;
     IF FOUND THEN
       IF m.version_id=v.id AND m.source_session_id=s.id AND m.source_evidence_fingerprint=private.baseline_source_evidence_fingerprint(s.id) THEN
         PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
         RETURN jsonb_build_object('mapping',to_jsonb(m),'idempotent',true); END IF;
       RAISE EXCEPTION 'baseline_compatibility_already_mapped';
     END IF;
     IF EXISTS(SELECT 1 FROM public.learning_sessions WHERE student_id=student AND subject_program_id=e.subject_program_id
       AND governed_unit_id=v.unit_id AND status='active') THEN RAISE EXCEPTION 'baseline_compatibility_open_work'; END IF;
     -- After the unchanged exact-mapping idempotency path. A hold is only
     -- an observation and never waives this initial-transition barrier.
     IF private.curriculum_work_blocks_transition(student,e.subject_program_id,v.unit_id)
       THEN RAISE EXCEPTION 'baseline_compatibility_open_work'; END IF;
     IF private.scoped_chapter_baseline(student,v.target_release_id,v.unit_id) IS NOT NULL
       THEN RAISE EXCEPTION 'baseline_compatibility_native_baseline_exists'; END IF;
     INSERT INTO private.baseline_compatibility_mappings(version_id,student_id,school_id,enrollment_id,source_session_id,
       source_evidence_fingerprint,target_release_id,unit_id,created_by)
       VALUES(v.id,student,e.school_id,e.id,s.id,private.baseline_source_evidence_fingerprint(s.id),v.target_release_id,v.unit_id,p_actor_id) RETURNING * INTO m;
     event_name:='granted';
   END IF;
 END IF;
 PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,
   p_action IN ('accept','revoke_version','grant','revoke_mapping'));
 INSERT INTO private.baseline_compatibility_events(version_id,mapping_id,event,actor_id,actor_session_id,actor_aal,reason)
   VALUES(v.id,m.id,event_name,p_actor_id,p_auth_session_id,p_aal,reason);
 RETURN jsonb_build_object('version',to_jsonb(v),'mapping',case when m.id IS NULL THEN NULL ELSE to_jsonb(m) END,
   'scope','baseline_prerequisite_only','carriesMastery',false,'productionPromotionAllowed',false);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR no_data_found OR invalid_parameter_value OR datatype_mismatch THEN
 RAISE EXCEPTION 'baseline_compatibility_invalid';
END;$function$;

CREATE OR REPLACE FUNCTION private.erase_student_data_legacy(p_student_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE
 v_request_id uuid; req public.account_deletion_requests%rowtype;
 job public.teacher_task_erasure_jobs%rowtype; person public.profiles%rowtype;
 inv jsonb; fk record; has_rows boolean; key text;
 cycle_pass bigint:=0; cycle_limit bigint; removed bigint; step bigint;
 academic_membership uuid;
 enrollment_ids uuid[]; membership_ids uuid[]; invitation_ids uuid[]; join_code_ids uuid[];
 session_ids uuid[]; item_ids uuid[]; attempt_ids uuid[]; state_ids uuid[];
 candidate_audit_ids bigint[]; audit_event_ids bigint[]; mixed_audit boolean; staff_audit boolean;
 allowed_profile_refs text[]:=ARRAY[
   'private.baseline_compatibility_mappings.student_id',
   'private.curriculum_work_holds.student_id',
   'private.client_failure_events.actor_id',
   'private.learning_answer_receipts.student_id',
   'private.learning_session_item_option_orders.student_id',
   'public.account_deletion_requests.requester_user_id','public.account_deletion_requests.resolved_by','public.account_deletion_requests.user_id',
   'public.attempts.student_id','public.chapter_mastery_states.student_id','public.class_memberships.student_id',
   'public.institutional_class_enrollments.student_id','public.institutional_invitations.recipient_user_id',
   'public.institutional_join_codes.used_by','public.institutional_memberships.person_id',
   'public.learning_assessed_audio.student_id','public.learning_audio_deliveries.student_id',
   'public.learning_response_drafts.student_id','public.learning_sessions.student_id','public.learning_source_family_exposures.student_id',
   'public.pilot_participants.student_id','public.privacy_preferences.user_id','public.recommendation_events.student_id',
   'public.remediation_events.student_id','public.resource_assignment_recipients.student_id',
   'public.security_audit_log.actor_user_id','public.security_audit_log.target_user_id',
   'public.student_account_acceptances.student_id','public.student_item_exposure_events.student_id',
   'public.student_skill_mastery.student_id','public.student_skill_mastery_by_release.student_id',
   'public.supplementary_resource_events.actor_id','public.resource_assignment_events.actor_id',
   'public.writing_assignment_events.actor_id','public.unit_material_events.actor_id',
   'public.writing_assignment_recipients.student_id','public.written_work.student_id'
 ];
BEGIN
 IF p_student_id IS NULL THEN RAISE EXCEPTION 'task_privacy_target'; END IF;
 -- The public wrapper already takes request -> job locks. Match that order
 -- even if this owner-only private function is invoked independently.
 IF (SELECT count(*) FROM public.teacher_task_erasure_jobs WHERE target_id=p_student_id)<>1
 THEN RAISE EXCEPTION 'task_privacy_prepare_required'; END IF;
 SELECT j.request_id INTO v_request_id FROM public.teacher_task_erasure_jobs j WHERE j.target_id=p_student_id;
 SELECT * INTO req FROM public.account_deletion_requests r WHERE r.id=v_request_id FOR UPDATE;
 SELECT * INTO job FROM public.teacher_task_erasure_jobs j WHERE j.request_id=v_request_id AND j.target_id=p_student_id FOR UPDATE;
 IF req.id IS NULL OR job.request_id IS NULL OR req.status<>'processing'
   OR req.auth_user_id IS DISTINCT FROM p_student_id OR req.user_id IS DISTINCT FROM p_student_id
   OR req.execution_started_at IS NULL OR job.phase<>'data_erased'
 THEN RAISE EXCEPTION 'task_privacy_prepare_required'; END IF;
 -- Same learner lock as governed start/recognition. Take it before the profile
 -- lock; ban + prior purge have already fenced new authenticated work.
 PERFORM pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||p_student_id::text,0));
 PERFORM 1 FROM auth.users WHERE id=p_student_id AND banned_until>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'task_privacy_ban_required'; END IF;
 SELECT * INTO person FROM public.profiles WHERE id=p_student_id FOR UPDATE;
 IF NOT FOUND OR person.role::text<>'student' OR person.account_status<>'deletion_pending'
 THEN RAISE EXCEPTION 'task_privacy_target'; END IF;
 IF EXISTS(SELECT 1 FROM auth.sessions WHERE user_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_storage_deletions WHERE request_id=req.id AND deleted_at IS NULL)
   OR EXISTS(SELECT 1 FROM public.teacher_task_storage_deletions WHERE owner_id=p_student_id)
 THEN RAISE EXCEPTION 'task_privacy_files_pending'; END IF;
 -- A supposedly purged job cannot authorize removal of teacher-task records
 -- through a different cascade; the established purge must dispose of them.
 IF EXISTS(SELECT 1 FROM public.teacher_task_student_work WHERE student_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_submissions WHERE student_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_response_files WHERE student_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_delivery_recipients WHERE student_id=p_student_id)
 THEN RAISE EXCEPTION 'task_privacy_prepare_required'; END IF;

 -- Current student role does not authorize erasing earlier staff authorship,
 -- review authority, schools, classes, sources, tasks or other learners' data.
 -- Inspect all profile FKs, including future ones: an unreviewed reference fails
 -- closed. Receipt/audit SET NULL edges below keep their existing FK behavior.
 FOR fk IN
   SELECT n.nspname AS schema_name,c.relname AS table_name,a.attname AS column_name,
          array_length(k.conkey,1) AS key_count
   FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid
   JOIN pg_namespace n ON n.oid=c.relnamespace
   JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=k.conkey[1]
   WHERE k.contype='f' AND k.confrelid='public.profiles'::regclass
   ORDER BY n.nspname,c.relname,a.attname
 LOOP
   IF fk.key_count<>1 THEN RAISE EXCEPTION 'student_erasure_unhandled_reference'; END IF;
   key:=fk.schema_name||'.'||fk.table_name||'.'||fk.column_name;
   IF NOT (key=ANY(allowed_profile_refs)) THEN
     EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.%I WHERE %I=$1)',fk.schema_name,fk.table_name,fk.column_name)
       INTO has_rows USING p_student_id;
     IF has_rows THEN RAISE EXCEPTION 'staff_offboarding_required'; END IF;
   END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.institutional_memberships WHERE person_id=p_student_id AND role<>'student')
   OR EXISTS(SELECT 1 FROM public.institutional_invitations WHERE recipient_user_id=p_student_id AND invited_role<>'student')
   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_versions WHERE created_by=p_student_id OR accepted_by=p_student_id)
   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_events WHERE actor_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.misconception_review_events WHERE actor_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.remediation_guide_authoring_versions WHERE actor_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.remediation_guide_versions WHERE actor_id=p_student_id)
 THEN RAISE EXCEPTION 'staff_offboarding_required'; END IF;

 -- Fence normal academic status/revocation APIs before capturing learner row
 -- identities or their audit events. Match membership offboarding's existing
 -- advisory -> membership -> child enrollment order; a waiting eraser then
 -- captures the committed late audit row instead of leaving a UUID snapshot.
 FOR academic_membership IN SELECT id FROM public.institutional_memberships
   WHERE person_id=p_student_id ORDER BY id
 LOOP
   PERFORM private.lock_teacher_offboarding_14b(academic_membership);
   PERFORM 1 FROM public.institutional_memberships
     WHERE id=academic_membership AND person_id=p_student_id FOR UPDATE;
 END LOOP;
 PERFORM 1 FROM public.institutional_class_enrollments
   WHERE student_id=p_student_id ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.institutional_invitations
   WHERE recipient_user_id=p_student_id ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.institutional_join_codes
   WHERE used_by=p_student_id AND used_at IS NOT NULL ORDER BY id FOR UPDATE;

 SELECT coalesce(array_agg(id),'{}') INTO enrollment_ids FROM public.institutional_class_enrollments WHERE student_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO membership_ids FROM public.institutional_memberships WHERE person_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO invitation_ids FROM public.institutional_invitations WHERE recipient_user_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO join_code_ids FROM public.institutional_join_codes WHERE used_by=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO session_ids FROM public.learning_sessions WHERE student_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO item_ids FROM public.learning_session_items WHERE session_id=ANY(session_ids);
 SELECT coalesce(array_agg(id),'{}') INTO attempt_ids FROM public.attempts WHERE student_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO state_ids FROM public.chapter_mastery_states WHERE student_id=p_student_id;

 -- Reject corrupt cross-learner edges before a parent cascade could erase a
 -- foreign child's data. Null legacy session/item references are permitted.
 IF EXISTS(SELECT 1 FROM public.learning_sessions WHERE institutional_class_enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.institutional_class_enrollments WHERE student_membership_id=ANY(membership_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.institutional_class_enrollments WHERE invitation_id=ANY(invitation_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.written_work WHERE enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.resource_assignment_recipients WHERE enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.writing_assignment_recipients WHERE enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.attempts a WHERE
     (a.student_id=p_student_id AND ((a.learning_session_id IS NOT NULL AND NOT a.learning_session_id=ANY(session_ids))
        OR (a.learning_session_item_id IS NOT NULL AND NOT a.learning_session_item_id=ANY(item_ids))))
     OR (a.student_id<>p_student_id AND (a.learning_session_id=ANY(session_ids) OR a.learning_session_item_id=ANY(item_ids))))
   OR EXISTS(SELECT 1 FROM public.remediation_events r WHERE
     (r.student_id=p_student_id AND ((r.session_id IS NOT NULL AND NOT r.session_id=ANY(session_ids))
       OR (r.session_item_id IS NOT NULL AND NOT r.session_item_id=ANY(item_ids))))
     OR (r.student_id<>p_student_id AND (r.session_id=ANY(session_ids) OR r.session_item_id=ANY(item_ids))))
   OR EXISTS(SELECT 1 FROM public.learning_assessed_audio a WHERE
     (a.student_id=p_student_id OR a.session_id=ANY(session_ids))
     AND (a.student_id<>p_student_id OR NOT a.session_id=ANY(session_ids)))
   OR EXISTS(SELECT 1 FROM public.learning_audio_deliveries a WHERE
     (a.student_id=p_student_id OR a.session_item_id=ANY(item_ids))
     AND (a.student_id<>p_student_id OR NOT a.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM public.learning_response_drafts d WHERE
     (d.student_id=p_student_id OR d.session_item_id=ANY(item_ids))
     AND (d.student_id<>p_student_id OR NOT d.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM public.learning_source_family_exposures e WHERE
     (e.student_id=p_student_id OR e.session_item_id=ANY(item_ids))
     AND (e.student_id<>p_student_id OR NOT e.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM public.student_item_exposure_events e WHERE
     (e.student_id=p_student_id AND ((e.session_id IS NOT NULL AND NOT e.session_id=ANY(session_ids))
       OR (e.session_item_id IS NOT NULL AND NOT e.session_item_id=ANY(item_ids))
       OR (e.attempt_id IS NOT NULL AND NOT e.attempt_id=ANY(attempt_ids))))
     OR (e.student_id<>p_student_id AND (e.session_id=ANY(session_ids) OR e.session_item_id=ANY(item_ids) OR e.attempt_id=ANY(attempt_ids))))
   OR EXISTS(SELECT 1 FROM public.recommendation_events e WHERE
     (e.student_id=p_student_id AND ((e.learning_session_id IS NOT NULL AND NOT e.learning_session_id=ANY(session_ids))
       OR (e.attempt_id IS NOT NULL AND NOT e.attempt_id=ANY(attempt_ids))))
     OR (e.student_id<>p_student_id AND (e.learning_session_id=ANY(session_ids) OR e.attempt_id=ANY(attempt_ids))))
   OR EXISTS(SELECT 1 FROM private.learning_session_item_option_orders o WHERE
     (o.student_id=p_student_id OR o.session_id=ANY(session_ids) OR o.session_item_id=ANY(item_ids))
     AND (o.student_id<>p_student_id OR NOT o.session_id=ANY(session_ids) OR NOT o.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM private.learning_answer_receipts r WHERE
     (r.student_id=p_student_id OR r.session_id=ANY(session_ids) OR r.session_item_id=ANY(item_ids) OR r.attempt_id=ANY(attempt_ids))
     AND (r.student_id<>p_student_id OR NOT r.session_id=ANY(session_ids)
          OR NOT r.session_item_id=ANY(item_ids) OR NOT r.attempt_id=ANY(attempt_ids)))
   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_mappings m WHERE
     (m.student_id=p_student_id OR m.enrollment_id=ANY(enrollment_ids) OR m.source_session_id=ANY(session_ids))
     AND (m.student_id<>p_student_id OR NOT m.enrollment_id=ANY(enrollment_ids) OR NOT m.source_session_id=ANY(session_ids)))
   OR EXISTS(SELECT 1 FROM public.mastery_check_attempts a JOIN public.learning_sessions s ON s.id=a.learning_session_id
     WHERE (a.chapter_mastery_state_id=ANY(state_ids) OR s.student_id=p_student_id)
       AND (NOT a.chapter_mastery_state_id=ANY(state_ids) OR s.student_id<>p_student_id))
   OR EXISTS(SELECT 1 FROM public.chapter_review_sessions r JOIN public.learning_sessions s ON s.id=r.learning_session_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR s.student_id=p_student_id)
       AND (NOT r.chapter_mastery_state_id=ANY(state_ids) OR s.student_id<>p_student_id))
   OR EXISTS(SELECT 1 FROM public.chapter_review_requirements r JOIN public.mastery_check_attempts a ON a.id=r.originating_mastery_attempt_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR a.chapter_mastery_state_id=ANY(state_ids))
       AND r.chapter_mastery_state_id<>a.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.chapter_review_requirements r JOIN public.chapter_review_sessions s ON s.id=r.qualifying_review_session_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR s.chapter_mastery_state_id=ANY(state_ids))
       AND r.chapter_mastery_state_id<>s.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.chapter_review_sessions s JOIN public.chapter_review_requirements r ON r.id=s.review_requirement_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR s.chapter_mastery_state_id=ANY(state_ids))
       AND r.chapter_mastery_state_id<>s.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.mastery_check_attempts a JOIN public.chapter_review_sessions s ON s.id=a.preceding_required_review_id
     WHERE (a.chapter_mastery_state_id=ANY(state_ids) OR s.chapter_mastery_state_id=ANY(state_ids))
       AND a.chapter_mastery_state_id<>s.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.chapter_review_item_exposures e JOIN public.chapter_review_sessions r ON r.id=e.chapter_review_session_id
       JOIN public.chapter_review_cycles c ON c.id=e.review_cycle_id
       JOIN public.learning_session_items i ON i.id=e.learning_session_item_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR c.chapter_mastery_state_id=ANY(state_ids) OR i.session_id=ANY(session_ids))
       AND (r.chapter_mastery_state_id<>c.chapter_mastery_state_id OR NOT r.chapter_mastery_state_id=ANY(state_ids) OR NOT i.session_id=ANY(session_ids)))
 THEN RAISE EXCEPTION 'student_erasure_scope_invalid'; END IF;
 -- Academic audit has no FK and may outlive a deleted institutional row. Use
 -- only its exact table-specific, top-level learner identity, never recursive
 -- JSON/string matching. Lock this bounded candidate set before classifying it.
 SELECT coalesce(array_agg(q.id),'{}'::bigint[]) INTO candidate_audit_ids FROM (
   SELECT e.id FROM public.academic_identity_events e
   WHERE e.actor_id=p_student_id
     OR (e.table_name='profiles' AND e.row_id=p_student_id)
     OR (e.table_name='institutional_class_enrollments' AND e.row_id=ANY(enrollment_ids))
     OR (e.table_name='institutional_memberships' AND e.row_id=ANY(membership_ids))
     OR (e.table_name='institutional_invitations' AND e.row_id=ANY(invitation_ids))
     OR (e.table_name='institutional_join_codes' AND e.row_id=ANY(join_code_ids))
     OR e.old_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END=p_student_id::text
     OR e.new_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END=p_student_id::text
   ORDER BY e.id FOR UPDATE
 ) q;
 WITH identities AS (
   SELECT e.id,e.actor_id,
     CASE e.table_name
       WHEN 'institutional_memberships' THEN
         (e.old_value->>'role' IS NOT NULL AND e.old_value->>'role'<>'student')
         OR (e.new_value->>'role' IS NOT NULL AND e.new_value->>'role'<>'student')
       WHEN 'institutional_invitations' THEN
         (e.old_value->>'invited_role' IS NOT NULL AND e.old_value->>'invited_role'<>'student')
         OR (e.new_value->>'invited_role' IS NOT NULL AND e.new_value->>'invited_role'<>'student')
       ELSE false END AS staff_role,
     CASE e.table_name
       WHEN 'profiles' THEN e.row_id=p_student_id
       WHEN 'institutional_class_enrollments' THEN e.row_id=ANY(enrollment_ids)
       WHEN 'institutional_memberships' THEN e.row_id=ANY(membership_ids)
       WHEN 'institutional_invitations' THEN e.row_id=ANY(invitation_ids)
       WHEN 'institutional_join_codes' THEN e.row_id=ANY(join_code_ids)
       ELSE false END AS captured,
     e.old_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END AS old_learner,
     e.new_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END AS new_learner
   FROM public.academic_identity_events e WHERE e.id=ANY(candidate_audit_ids)
 ), classified AS (
   SELECT *,coalesce(captured OR old_learner=p_student_id::text OR new_learner=p_student_id::text,false) AS targeted
   FROM identities
 )
 SELECT coalesce(array_agg(id ORDER BY id) FILTER(WHERE targeted),'{}'::bigint[]),
   coalesce(bool_or(targeted AND ((old_learner IS NOT NULL AND old_learner<>p_student_id::text)
     OR (new_learner IS NOT NULL AND new_learner<>p_student_id::text))),false),
   coalesce(bool_or((actor_id=p_student_id AND NOT targeted) OR (targeted AND staff_role)),false)
 INTO audit_event_ids,mixed_audit,staff_audit FROM classified;
 -- A reassigned live row or historical transition contains another person's
 -- history. Stop before any destructive statement; do not erase the other side.
 IF mixed_audit THEN RAISE EXCEPTION 'student_erasure_scope_invalid'; END IF;
 IF staff_audit THEN RAISE EXCEPTION 'staff_offboarding_required'; END IF;

 -- Only aggregate counts enter the retained privacy receipt: no UUIDs,
 -- original result snapshots, free text, mapping definitions or student name.
 inv:=jsonb_build_object(
   'attempts',cardinality(attempt_ids),'sessions',cardinality(session_ids),
   'mastery_rows',(SELECT count(*) FROM public.student_skill_mastery WHERE student_id=p_student_id),
   'release_mastery_rows',(SELECT count(*) FROM public.student_skill_mastery_by_release WHERE student_id=p_student_id),
   'class_memberships',(SELECT count(*) FROM public.class_memberships WHERE student_id=p_student_id),
   'remediation_events',(SELECT count(*) FROM public.remediation_events WHERE student_id=p_student_id),
   'institutional_enrollments',cardinality(enrollment_ids),'institutional_memberships',cardinality(membership_ids),
   'institutional_invitations',cardinality(invitation_ids),
   'account_acceptances',(SELECT count(*) FROM public.student_account_acceptances WHERE student_id=p_student_id),
   'consumed_join_codes',(SELECT count(*) FROM public.institutional_join_codes WHERE used_by=p_student_id),
   'written_work',(SELECT count(*) FROM public.written_work WHERE student_id=p_student_id),
   'mastery_states',cardinality(state_ids),
   'pilot_participants',(SELECT count(*) FROM public.pilot_participants WHERE student_id=p_student_id),
   'recommendation_events',(SELECT count(*) FROM public.recommendation_events WHERE student_id=p_student_id),
   'academic_identity_events',cardinality(audit_event_ids),
   'curriculum_work_holds',(SELECT count(*) FROM private.curriculum_work_holds WHERE student_id=p_student_id),
   'compatibility_mappings',(SELECT count(*) FROM private.baseline_compatibility_mappings WHERE student_id=p_student_id),
   'compatibility_linked_events',(SELECT count(*) FROM private.baseline_compatibility_events e
      JOIN private.baseline_compatibility_mappings m ON m.id=e.mapping_id WHERE m.student_id=p_student_id));

 INSERT INTO private.student_erasure_scopes(transaction_id,backend_pid,student_id,request_id)
   VALUES(txid_current(),pg_backend_pid(),p_student_id,req.id);
 -- Requirements' CHECK needs a cancelled state when its qualifying pointer is
 -- cleared. This transient, target-only cancellation is never committed: all
 -- these rows are deleted below or the complete erasure statement rolls back.
 -- Required review sessions retain their original context/requirement pointer;
 -- each terminal review -> requirement -> mastery attempt is removed in order.
 -- Bound progress from this learner's actual locked graph, not a curriculum,
 -- model, attempt-count or unit-size assumption. Every productive pass deletes
 -- at least one node; one additional pass detects a fixed point. The learner
 -- advisory/profile locks already fence new work; row locks bind this bound to
 -- the node set used by this transaction.
 PERFORM 1 FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.chapter_review_requirements WHERE chapter_mastery_state_id=ANY(state_ids) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.mastery_check_attempts WHERE chapter_mastery_state_id=ANY(state_ids) ORDER BY id FOR UPDATE;
 SELECT (SELECT count(*) FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids))
      + (SELECT count(*) FROM public.chapter_review_requirements WHERE chapter_mastery_state_id=ANY(state_ids))
      + (SELECT count(*) FROM public.mastery_check_attempts WHERE chapter_mastery_state_id=ANY(state_ids)) + 1
   INTO cycle_limit;
 DELETE FROM public.chapter_review_item_exposures WHERE chapter_review_session_id IN
   (SELECT id FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids));
 UPDATE public.chapter_review_requirements SET qualifying_review_session_id=NULL,
   status='cancelled',cancelled_at=coalesce(cancelled_at,clock_timestamp()) WHERE chapter_mastery_state_id=ANY(state_ids);
 LOOP
   cycle_pass:=cycle_pass+1;
   EXIT WHEN cycle_pass>cycle_limit;
   removed:=0;
   DELETE FROM public.chapter_review_sessions r WHERE r.chapter_mastery_state_id=ANY(state_ids)
     AND NOT EXISTS(SELECT 1 FROM public.mastery_check_attempts a WHERE a.preceding_required_review_id=r.id);
   GET DIAGNOSTICS step=ROW_COUNT; removed:=removed+step;
   DELETE FROM public.chapter_review_requirements r WHERE r.chapter_mastery_state_id=ANY(state_ids)
     AND NOT EXISTS(SELECT 1 FROM public.chapter_review_sessions s WHERE s.review_requirement_id=r.id);
   GET DIAGNOSTICS step=ROW_COUNT; removed:=removed+step;
   DELETE FROM public.mastery_check_attempts a WHERE a.chapter_mastery_state_id=ANY(state_ids)
     AND NOT EXISTS(SELECT 1 FROM public.chapter_review_requirements r WHERE r.originating_mastery_attempt_id=a.id);
   GET DIAGNOSTICS step=ROW_COUNT; removed:=removed+step;
   EXIT WHEN removed=0;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids))
   OR EXISTS(SELECT 1 FROM public.chapter_review_requirements WHERE chapter_mastery_state_id=ANY(state_ids))
   OR EXISTS(SELECT 1 FROM public.mastery_check_attempts WHERE chapter_mastery_state_id=ANY(state_ids))
 THEN RAISE EXCEPTION 'student_erasure_unhandled_cycle'; END IF;
 DELETE FROM public.chapter_review_cycles WHERE chapter_mastery_state_id=ANY(state_ids);
 DELETE FROM public.chapter_mastery_states WHERE student_id=p_student_id;
 DELETE FROM public.recommendation_events WHERE student_id=p_student_id;
 DELETE FROM public.pilot_participant_events WHERE pilot_participant_id IN
   (SELECT id FROM public.pilot_participants WHERE student_id=p_student_id);
 DELETE FROM public.pilot_participants WHERE student_id=p_student_id;
 -- Sessions precede enrollment removal. Their private receipts/options,
 -- presentations and compatibility mappings/linked events cascade normally.
 DELETE FROM public.learning_sessions WHERE student_id=p_student_id;
 DELETE FROM public.attempts WHERE student_id=p_student_id;
 DELETE FROM public.student_account_acceptances WHERE student_id=p_student_id;
 DELETE FROM public.institutional_class_enrollments WHERE student_id=p_student_id;
 DELETE FROM public.institutional_join_codes WHERE used_by=p_student_id AND used_at IS NOT NULL;
 DELETE FROM public.institutional_invitations WHERE recipient_user_id=p_student_id AND invited_role='student';
 DELETE FROM public.institutional_memberships WHERE person_id=p_student_id AND role='student';
 DELETE FROM private.mastery_form_serialization_fences WHERE fence_kind='learner' AND entity_id=p_student_id;
 -- Exact locked event IDs include exclusively-target historical snapshots;
 -- mixed/reassigned events already failed closed, and staff/shared audit stays.
 DELETE FROM public.academic_identity_events WHERE id=ANY(audit_event_ids);
 DELETE FROM public.profiles WHERE id=p_student_id;
 DELETE FROM private.student_erasure_scopes WHERE transaction_id=txid_current()
   AND backend_pid=pg_backend_pid() AND student_id=p_student_id;
 RETURN inv;
END;$function$;
