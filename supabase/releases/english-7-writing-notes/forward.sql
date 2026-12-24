-- Adds version 2 of four English 7 writing tasks as drafts. Only the help note changes.
-- It approves nothing: each draft still needs the quality check and an administrator's approval.
-- It stops without writing if any task, version or text differs from what was reviewed.
begin;
do $install$
declare
 item record; old public.unit_material_versions%rowtype; made public.unit_material_versions%rowtype;
 total integer:=0;
begin
 for item in select * from (values
  ('86355072-adf3-52d3-a85d-df48e6af2b4e'::uuid,'ENG7-U01-W01','550de8af3524919dd52106f64d19db1f5330369f86f0c9fc6f57caf1e08db62d',
   $note$Write the note yourself. Do not use a model answer or a translation. If you had help, tell your teacher.$note$),
  ('b4c4f2c2-df58-5222-a95e-d1f90bf69516'::uuid,'ENG7-U02-W01','f5d7e8bde2c49f4275321fa7511ed109eabaae2b28bf314163d463cedc3fdded',
   $note$Use the facts on the card you choose. Write the entry yourself. Do not use a model answer, a translation or AI-written text. If you had help, tell your teacher.$note$),
  ('f0547d95-bb56-5112-a65e-fe11a0d8781d'::uuid,'ENG7-U03-W01','d1158d351d7ec49ebdf6a89145f77a72e679dd91629cee906056a043ac67d64a',
   $note$Use the facts on the card you choose. Write the entry yourself. Do not use a model answer, a translation or AI-written text. If you had help, tell your teacher.$note$),
  ('899226f4-8ae7-5a44-b193-44beafaf02ca'::uuid,'ENG7-U04-W01','0ade040c867b166843bb22727bba84765ef2016af1ab32b85e887678dd511005',
   $note$You can use the fact cards, the guides and a dictionary while you prepare. Write the diary yourself. Do not copy a model or ask another person or AI to write it. If you had a lot of help, tell your teacher.$note$)
 ) as v(id,material_key,fingerprint,note) order by material_key loop
  select * into old from public.unit_material_versions where id=item.id;
  if not found then raise exception 'writing_notes_missing: %',item.material_key;end if;
  -- The same lock the approval service takes, so the two cannot interleave.
  perform pg_advisory_xact_lock(hashtextextended('unit-material:'||old.curriculum_release_id::text||':'||old.unit_id::text||':'||old.material_key,0));
  select * into old from public.unit_material_versions where id=item.id for update;
  if old.material_key<>item.material_key or old.kind<>'writing' or old.status<>'approved' or old.version_no<>1 or old.fingerprint<>item.fingerprint
   or not exists(select 1 from public.written_task_versions t where t.id=old.id and t.status='approved' and t.definition=old.definition)
   or exists(select 1 from public.unit_material_versions v where v.curriculum_release_id=old.curriculum_release_id and v.unit_id=old.unit_id and v.material_key=old.material_key and v.id<>old.id)
   or exists(select 1 from public.written_task_versions t where t.curriculum_release_id=old.curriculum_release_id and t.unit_id=old.unit_id and t.task_key=old.material_key and t.id<>old.id)
  then raise exception 'writing_notes_changed: %',item.material_key;end if;
  insert into public.unit_material_versions(subject_program_id,curriculum_release_id,unit_id,material_key,kind,version_no,sequence_order,definition,review_package,fingerprint)
   values(old.subject_program_id,old.curriculum_release_id,old.unit_id,old.material_key,old.kind,2,old.sequence_order,
    jsonb_set(old.definition,'{assistance,policy}',to_jsonb(item.note)),
    old.review_package||jsonb_build_object('revision',jsonb_build_object('fromVersion',old.id,'change','Help note only','wordingApproved','John, 24 December 2026','record','docs/writing-task-notes-draft-20261224.md')),'')
   returning * into made;
  if made.status<>'draft' or made.definition#-'{assistance,policy}' is distinct from old.definition#-'{assistance,policy}'
   or private.unit_material_issues(made)<>'[]'::jsonb then raise exception 'writing_notes_invalid: %',item.material_key;end if;
  insert into public.unit_material_events(material_version_id,event,actor_id,aal,detail)
   values(made.id,'staged',null,null,jsonb_build_object('fromVersion',old.id,'reason','Help note rewritten for students; wording approved by John on 24 December 2026'));
  total:=total+1;
 end loop;
 if total<>4 then raise exception 'writing_notes_incomplete';end if;
end;
$install$;
commit;
