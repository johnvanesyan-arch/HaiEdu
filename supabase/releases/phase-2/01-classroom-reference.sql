-- Local forward repair W3. The teacher's reference is a display aid scoped to
-- one teaching assignment. Never use it for authorization or recipient lookup.
-- Match the browser-independent class labels in _shared/classroom-reference.mjs.
create or replace function private.classroom_label_w3(assignment uuid, learner uuid, label text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(nullif(btrim(label),''),'Աշակերտ') || ' · № ' ||
    substr(ref,1,4) || '-' || substr(ref,5,4) || '-' || substr(ref,9,4)
  from (select upper(encode(sha256(convert_to(
    'classroom-v1/' || assignment::text || '/' || learner::text,'UTF8')),'hex')) as ref) t;
$$;
revoke all on function private.classroom_label_w3(uuid,uuid,text) from public, anon, authenticated, service_role;

-- Change only the teacher projections of existing, authorized records.
-- Require exactly one matching site per edit, keeping the original function
-- privileges, arguments, locks, request checks and ordering. The preview stamp
-- still hashes the unmodified, complete roster before search or pagination.
do $patch$
declare
  entry record;
  source text;
begin
  for entry in select * from (values
    ('private.service_teacher_task_delivery(uuid,uuid,text,jsonb,jsonb)'::regprocedure,
     $old$if p_action='preview' then$old$,
     $new$if p_action='preview' then
   select coalesce(jsonb_agg((x-'studentId') || jsonb_build_object('studentName',
     private.classroom_label_w3(ta,(x->>'studentId')::uuid,x->>'studentName')) order by n),'[]'::jsonb)
     into roster from jsonb_array_elements(roster) with ordinality items(x,n);
   if exists(select from jsonb_array_elements(roster) r group by r->>'studentName' having count(*)>1)
     then raise exception 'assignment_unavailable'; end if;$new$),
    ('private.teacher_task_delivery_public(public.teacher_task_deliveries)'::regprocedure,
     $old$'studentName',coalesce(nullif(btrim(p.display_name),''),'Աշակերտ')$old$,
     $new$'studentName',private.classroom_label_w3(a.teacher_assignment_id,rp.student_id,p.display_name)$new$),
    ('private.service_teacher_task_review(uuid,uuid,text,jsonb,jsonb)'::regprocedure,
     $old$'studentName',coalesce(nullif(btrim(p.display_name),''),'Աշակերտ')$old$,
     $new$'studentName',private.classroom_label_w3(ta,s.student_id,p.display_name)$new$),
    ('private.service_teacher_task_review(uuid,uuid,text,jsonb,jsonb)'::regprocedure,
     $old$'studentName',(select coalesce(nullif(btrim(display_name),''),'Աշակերտ') from public.profiles where id=s.student_id)$old$,
     $new$'studentName',private.classroom_label_w3(ta,s.student_id,(select display_name from public.profiles where id=s.student_id))$new$)
  ) as edits(proc,anchor,updated) loop
    source:=pg_get_functiondef(entry.proc);
    if strpos(source,entry.updated)>0 then continue; end if;
    if length(source)-length(replace(source,entry.anchor,''))<>length(entry.anchor) then
      raise exception 'Unexpected classroom reference projection in %',entry.proc;
    end if;
    execute replace(source,entry.anchor,entry.updated);
  end loop;
end $patch$;
