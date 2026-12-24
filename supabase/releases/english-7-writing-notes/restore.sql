-- Withdraws the four drafts added by forward.sql while none has been approved.
-- An approved version cannot be withdrawn here: a retired task version cannot be made current again,
-- so going back to the old wording would need a new version 3.
begin;
do $restore$
declare item public.unit_material_versions%rowtype; total integer:=0;
begin
 for item in select * from public.unit_material_versions v where v.version_no=2 and v.review_package#>>'{revision,fromVersion}' in
  ('86355072-adf3-52d3-a85d-df48e6af2b4e','b4c4f2c2-df58-5222-a95e-d1f90bf69516','f0547d95-bb56-5112-a65e-fe11a0d8781d','899226f4-8ae7-5a44-b193-44beafaf02ca')
  order by v.material_key for update loop
  if item.status<>'draft' then raise exception 'writing_notes_not_draft: %',item.material_key;end if;
  update public.unit_material_versions set status='retired' where id=item.id;
  insert into public.unit_material_events(material_version_id,event,actor_id,aal,detail)
   values(item.id,'retired',null,null,jsonb_build_object('reason','Draft help note withdrawn before approval'));
  total:=total+1;
 end loop;
 if total<>4 then raise exception 'writing_notes_incomplete';end if;
end;
$restore$;
commit;
