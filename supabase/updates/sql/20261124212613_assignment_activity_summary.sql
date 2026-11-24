-- Read-only assignment activity. Reuse the existing live-session and exact
-- context readers; neither a browser-supplied actor nor notification state
-- grants access. No message/read receipts or learner-content copies are stored.
create function private.teacher_assignment_activity(p_actor uuid,p_session uuid)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
 declare course jsonb; ctx jsonb; r record; item jsonb; items jsonb:='[]';
 custom_count integer:=0; course_count integer:=0; contexts jsonb:='[]';
begin
 course:=private.service_teacher_workspace(p_actor,p_session,null,null,null,'[]');
 if course->>'coverage'<>'active_writable_school_contexts' or not exists(select 1 from public.institutional_memberships m where m.person_id=p_actor and m.role='teacher') then
  return jsonb_build_object('version','assignment-activity-v1','role','teacher','supported',false,'snapshotAt',clock_timestamp(),'items','[]'::jsonb,'counts',null,'complete',false);
 end if;
 -- Validate each distinct pending-task context once, not once per learner.
 for r in select distinct d.teacher_assignment_id,d.curriculum_release_id,d.unit_id
  from public.teacher_task_deliveries d join public.teacher_task_student_work w on w.delivery_id=d.id and w.state='submitted'
  where d.created_by=p_actor and not exists(select 1 from public.teacher_task_delivery_cancellations x where x.delivery_id=d.id)
  union
  select distinct a.id,w.curriculum_release_id,w.unit_id
  from public.teacher_assignments a join public.institutional_memberships m on m.id=a.teacher_membership_id and m.person_id=p_actor
  join public.written_work w on w.class_id=a.class_id and w.school_id=a.school_id and w.academic_year_id=a.academic_year_id and w.subject_program_id=a.subject_program_id
  where w.state='submitted'
 loop
  begin
   ctx:=private.lock_written_teacher_context(p_actor,p_session,r.teacher_assignment_id,r.curriculum_release_id,r.unit_id,false);
  exception when raise_exception then
   if sqlerrm<>'written_context_unavailable' then raise;end if;continue;
  end;
  if (ctx->>'readOnly')::boolean then continue;end if;
  contexts:=contexts||jsonb_build_array(jsonb_build_object('assignmentId',r.teacher_assignment_id,'curriculumReleaseId',r.curriculum_release_id,'unitId',r.unit_id));
 end loop;
 -- Read the newest current submissions directly after the same authoritative
 -- context gate. Reusing Today's oldest-first page would hide new work once
 -- more than twelve submissions were already pending.
 for r in select * from (
  select distinct on(w.id) w.id work_id,su.submitted_at,a.id assignment_id,a.class_id,c.name class_name,sub.name_hy subject_name,
   w.curriculum_release_id,w.unit_id,ru.title_hy_snapshot unit_title,t.definition->>'title' title,
   coalesce(nullif(btrim(p.display_name),''),'Աշակերտ') student_name
  from jsonb_array_elements(contexts) x join public.teacher_assignments a on a.id=(x->>'assignmentId')::uuid
  join public.written_work w on w.class_id=a.class_id and w.school_id=a.school_id and w.academic_year_id=a.academic_year_id and w.subject_program_id=a.subject_program_id
   and w.curriculum_release_id=(x->>'curriculumReleaseId')::uuid and w.unit_id=(x->>'unitId')::uuid and w.state='submitted'
  join public.written_submissions su on su.id=w.current_submission_id and su.work_id=w.id
  join public.written_task_versions t on t.id=w.task_version_id and t.curriculum_release_id=w.curriculum_release_id and t.unit_id=w.unit_id and t.subject_program_id=w.subject_program_id
  join public.classes c on c.id=a.class_id join public.subject_programs sp on sp.id=a.subject_program_id join public.subjects sub on sub.id=sp.subject_id
  join public.curriculum_release_units ru on ru.curriculum_release_id=w.curriculum_release_id and ru.unit_id=w.unit_id
  join public.profiles p on p.id=w.student_id order by w.id,a.id
 ) q order by submitted_at desc,work_id
 loop
  course_count:=course_count+1;
  if course_count<=20 then
   items:=items||jsonb_build_array(jsonb_build_object('source','course','kind','submission','id',r.work_id,'eventId','course:'||r.work_id||':'||r.submitted_at,
    'title',r.title,'at',r.submitted_at,'studentName',r.student_name,'className',r.class_name,'subjectName',r.subject_name,'unitTitle',r.unit_title,
    'context',jsonb_build_object('classId',r.class_id,'assignmentId',r.assignment_id,'curriculumReleaseId',r.curriculum_release_id,'unitId',r.unit_id)));
  end if;
 end loop;
 for r in select s.id submission_id,s.submitted_at,d.id delivery_id,d.teacher_assignment_id,d.curriculum_release_id,d.unit_id,
  a.class_id,c.name class_name,sub.name_hy subject_name,ru.title_hy_snapshot unit_title,
  v.definition->>'title' title,coalesce(nullif(btrim(p.display_name),''),'Աշակերտ') student_name
  from jsonb_array_elements(contexts) x
  join public.teacher_task_deliveries d on d.teacher_assignment_id=(x->>'assignmentId')::uuid and d.curriculum_release_id=(x->>'curriculumReleaseId')::uuid and d.unit_id=(x->>'unitId')::uuid and d.created_by=p_actor
  join public.teacher_assignments a on a.id=d.teacher_assignment_id
  join public.classes c on c.id=a.class_id
  join public.subject_programs sp on sp.id=a.subject_program_id join public.subjects sub on sub.id=sp.subject_id
  join public.curriculum_release_units ru on ru.curriculum_release_id=d.curriculum_release_id and ru.unit_id=d.unit_id
  join public.teacher_task_versions v on v.id=d.task_version_id
  join public.teacher_task_student_work w on w.delivery_id=d.id and w.state='submitted'
  join public.profiles p on p.id=w.student_id
  join lateral(select ss.id,ss.submitted_at from public.teacher_task_submissions ss where ss.delivery_id=w.delivery_id and ss.enrollment_id=w.enrollment_id order by ss.submitted_at desc,ss.id desc limit 1) s on true
  where not exists(select 1 from public.teacher_task_delivery_cancellations z where z.delivery_id=d.id)
  order by s.submitted_at desc,s.id
 loop
  custom_count:=custom_count+1;
  if custom_count<=20 then
   items:=items||jsonb_build_array(jsonb_build_object('source','custom','kind','submission','id',r.submission_id,'eventId','custom:'||r.submission_id,
    'title',r.title,'at',r.submitted_at,'studentName',r.student_name,'className',r.class_name,'subjectName',r.subject_name,'unitTitle',r.unit_title,
    'context',jsonb_build_object('classId',r.class_id,'assignmentId',r.teacher_assignment_id,'curriculumReleaseId',r.curriculum_release_id,'unitId',r.unit_id)));
  end if;
 end loop;
 -- Recheck clocks and authority after the projection, including empty results.
 for item in select value from jsonb_array_elements(contexts) loop
  ctx:=private.lock_written_teacher_context(p_actor,p_session,(item->>'assignmentId')::uuid,(item->>'curriculumReleaseId')::uuid,(item->>'unitId')::uuid,false);
  if (ctx->>'readOnly')::boolean then raise exception 'workspace_context_unavailable' using errcode='42501';end if;
 end loop;
 if private.supplementary_session(p_actor,p_session)<>'teacher' then raise exception 'workspace_context_unavailable' using errcode='42501';end if;
 return jsonb_build_object('version','assignment-activity-v1','role','teacher','supported',true,'snapshotAt',clock_timestamp(),
  'counts',jsonb_build_object('course',course_count,'custom',custom_count),'countsComplete',true,
  'complete',course_count<=20 and custom_count<=20 and jsonb_array_length(items)<=20,
  'items',coalesce((select jsonb_agg(value order by value->>'at' desc,value->>'eventId') from(select value from jsonb_array_elements(items) order by value->>'at' desc,value->>'eventId' limit 20) q),'[]'::jsonb));
end;$$;

create function private.student_assignment_activity(p_actor uuid,p_session uuid)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
 declare source text; page integer; batch jsonb; row jsonb; item jsonb; meta record; items jsonb:='[]';
 state text; kind text; title text; stamp timestamptz; event_key text; review_key uuid; review_at timestamptz;
 todo integer:=0; feedback integer:=0; complete boolean:=true;
begin
 if private.supplementary_session(p_actor,p_session)<>'student' then raise exception 'student_work_forbidden';end if;
 foreach source in array array['task','writing','material'] loop
  for page in 0..19 loop
   if source='task' then batch:=private.service_teacher_task_student_work(p_actor,p_session,'inbox','{}',jsonb_build_object('offset',page*50));
   elsif source='writing' then batch:=private.service_writing_assignments(p_actor,p_session,'inbox','{}',jsonb_build_object('offset',page*50,'state','current'));
   else batch:=private.service_resource_assignments(p_actor,p_session,'inbox','{}',jsonb_build_object('offset',page*50,'state','current'));end if;
   for row in select value from jsonb_array_elements(batch->'assignments') loop
    if row->'cancelled'='true'::jsonb or row->>'status'='canceled' or row->'available'='false'::jsonb then continue;end if;
    state:=coalesce(row->>'state',row->>'workState','not_started');
    if state='submitted' then continue;end if;
    kind:=case when state in ('returned','changes_requested') then 'returned' when state='reviewed' then 'reviewed' else 'assigned' end;
    stamp:=coalesce((row->>'sentAt')::timestamptz,(row->>'assignedAt')::timestamptz);
    review_key:=null;review_at:=null;
    if kind in ('returned','reviewed') then
     if source='task' then
      select r.id,r.published_at into review_key,review_at from public.teacher_task_reviews r
       join public.teacher_task_submissions s on s.id=r.submission_id
       where s.delivery_id=(row->>'id')::uuid and s.enrollment_id=(row#>>'{context,enrollmentId}')::uuid and s.student_id=p_actor
       order by s.submitted_at desc,s.id desc,r.version desc limit 1;
     elsif source='writing' then
      select r.id,r.created_at into review_key,review_at from public.written_work w join public.written_reviews r on r.submission_id=w.current_submission_id
       where w.student_id=p_actor and w.enrollment_id=(row#>>'{context,enrollmentId}')::uuid and w.task_version_id=(row#>>'{task,id}')::uuid
       order by r.version_no desc limit 1;
     end if;
     if review_key is null then continue;end if; -- private drafts never create feedback alerts
     feedback:=feedback+1;
    else todo:=todo+1;end if;
    title:=case when source='task' then row->>'title' when source='writing' then row#>>'{task,definition,title}' else row#>>'{material,definition,title}' end;
    select c.name class_name,s.name school_name,sub.name_hy subject_name,ru.title_hy_snapshot unit_title into meta
     from public.institutional_class_enrollments e join public.classes c on c.id=e.class_id join public.schools s on s.id=e.school_id
     join public.subject_programs sp on sp.id=e.subject_program_id join public.subjects sub on sub.id=sp.subject_id
     join public.curriculum_release_units ru on ru.curriculum_release_id=(row#>>'{context,curriculumReleaseId}')::uuid and ru.unit_id=(row#>>'{context,unitId}')::uuid
     where e.id=(row#>>'{context,enrollmentId}')::uuid and e.student_id=p_actor;
    event_key:=source||':'||(row->>'id')||':'||(row#>>'{context,enrollmentId}')||':'||coalesce(review_key::text,'assigned');
    item:=jsonb_build_object('source',source,'kind',kind,'id',row->>'id','eventId',event_key,'title',title,'at',coalesce(review_at,stamp),
     'className',coalesce(row->>'className',meta.class_name),'schoolName',coalesce(row->>'schoolName',meta.school_name),'teacherName',row->>'teacherName','subjectName',coalesce(row->>'subjectNameHy',row->>'subjectName',meta.subject_name),
     'unitTitle',coalesce(row->>'unitTitleHy',row->>'unitTitle',meta.unit_title),'context',row->'context');
    items:=items||jsonb_build_array(item);
   end loop;
   if not (batch->>'hasMore')::boolean then exit;end if;
   if page=19 then complete:=false;end if;
  end loop;
 end loop;
 for item in select value from jsonb_array_elements(items) order by value->>'at' desc,value->>'eventId' limit 20 loop
  perform private.lock_student_learning_context(p_actor,p_session,(item#>>'{context,enrollmentId}')::uuid,(item#>>'{context,curriculumReleaseId}')::uuid,(item#>>'{context,unitId}')::uuid);
 end loop;
 if private.supplementary_session(p_actor,p_session)<>'student' then raise exception 'student_work_forbidden';end if;
 return jsonb_build_object('version','assignment-activity-v1','role','student','supported',true,'snapshotAt',clock_timestamp(),
  'counts',jsonb_build_object('todo',todo,'feedback',feedback),'countsComplete',complete,'complete',complete and jsonb_array_length(items)<=20,
  'items',coalesce((select jsonb_agg(value order by value->>'at' desc,value->>'eventId') from(select value from jsonb_array_elements(items) order by value->>'at' desc,value->>'eventId' limit 20) q),'[]'::jsonb));
end;$$;

create function public.service_teacher_assignment_activity(p_actor uuid,p_session uuid) returns jsonb
 language sql security invoker set search_path='' as $$select private.teacher_assignment_activity(p_actor,p_session);$$;
create function public.service_student_assignment_activity(p_actor uuid,p_session uuid) returns jsonb
 language sql security invoker set search_path='' as $$select private.student_assignment_activity(p_actor,p_session);$$;
revoke all on function private.teacher_assignment_activity(uuid,uuid),private.student_assignment_activity(uuid,uuid),public.service_teacher_assignment_activity(uuid,uuid),public.service_student_assignment_activity(uuid,uuid) from public,anon,authenticated;
grant execute on function private.teacher_assignment_activity(uuid,uuid),private.student_assignment_activity(uuid,uuid),public.service_teacher_assignment_activity(uuid,uuid),public.service_student_assignment_activity(uuid,uuid) to service_role;
