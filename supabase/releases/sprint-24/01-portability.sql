-- Local only. One authorized, consistent snapshot of the learner's own
-- completed work. Consumption of the 23 projection stays inside one SQL
-- statement, including its 21st lookahead row. Never send a partial file.
begin;
create function private.learner_export_24(p_actor uuid,p_session uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  cutoff timestamptz;
  records jsonb;
begin
  perform private.assert_learner_23(p_actor,p_session);
  cutoff:=clock_timestamp();
  with recursive pages(n,batch) as (
    select 0,jsonb_agg(e.header||jsonb_build_object('skills',e.skills) order by e.completed_at desc,e.session_id desc)
    from private.learner_evidence_23(p_actor,cutoff,0) e
    union all
    select p.n+1,next_page.batch
    from pages p cross join lateral (
      select jsonb_agg(e.header||jsonb_build_object('skills',e.skills) order by e.completed_at desc,e.session_id desc) batch
      from private.learner_evidence_23(p_actor,cutoff,(p.n+1)*21) e
    ) next_page
    where jsonb_array_length(p.batch)=21 and p.n<47
  )
  select coalesce(jsonb_agg(row_data order by p.n,pos),'[]'::jsonb) into records
  from pages p cross join lateral jsonb_array_elements(p.batch) with ordinality e(row_data,pos);
  if jsonb_array_length(records)>1000 or octet_length(records::text)>3000000 then
    raise exception 'history_export_too_large' using errcode='54000';
  end if;
  perform private.assert_learner_23(p_actor,p_session);
  return jsonb_build_object('role','student','readOnly',true,'events',records);
end $$;
create function public.service_learner_export_24(p_actor uuid,p_session uuid)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.learner_export_24(p_actor,p_session)
$$;
revoke all on function private.learner_export_24(uuid,uuid),public.service_learner_export_24(uuid,uuid)
  from public,anon,authenticated,service_role;
grant execute on function private.learner_export_24(uuid,uuid),public.service_learner_export_24(uuid,uuid)
  to service_role;
commit;
