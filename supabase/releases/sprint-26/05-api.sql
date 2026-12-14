-- Local rehearsal. The same verified AAL2 session as institutional-beta is
-- required for every read, decision and replay. No browser table permissions.
begin;
create table if not exists private.national_receipts_26 (
  actor_id uuid not null,
  request_id uuid not null,
  authority text not null,
  operation text not null,
  fingerprint bytea not null check(octet_length(fingerprint)=32),
  receipt jsonb not null check(jsonb_typeof(receipt)='object'),
  occurred_at timestamptz not null default clock_timestamp(),
  primary key(actor_id,request_id)
);
alter table private.national_receipts_26 enable row level security;
revoke all on private.national_receipts_26 from public,anon,authenticated,service_role;
create or replace function private.protect_national_receipts_26() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  raise exception 'national_audit_immutable' using errcode='55000';
end $$;
drop trigger if exists protect_national_receipts_26 on private.national_receipts_26;
create trigger protect_national_receipts_26 before update or delete or truncate
  on private.national_receipts_26 for each statement execute function private.protect_national_receipts_26();

-- Exact field contract, independent of the HTTP layer. No caller-supplied
-- user, role, evidence, attendance, publication result or approval flag.
create or replace function private.national_rule_26(c jsonb) returns jsonb
language plpgsql immutable set search_path=pg_catalog,pg_temp as $$
declare
  contracts constant jsonb := $rules${
  "directory": ["hierarchy","directory",{}],
  "schools": ["hierarchy","scope",{"regionId":"scope","offset":"int"}],
  "delegates": ["hierarchy","master",{"offset":"int"}],
  "createRegion": ["hierarchy","master",{"name":"name","requestId":"uuid"}],
  "linkSchool": ["hierarchy","master",{"schoolId":"uuid","regionId":"uuid","requestId":"uuid"}],
  "delegate": ["hierarchy","master",{"membershipId":"uuid","regionId":"scope","days":"int","requestId":"uuid"}],
  "revoke": ["hierarchy","master",{"delegationId":"uuid","requestId":"uuid"}],
  "publishSnapshot": ["analytics","master",{"year":"year","requestId":"uuid"}],
  "analytics": ["analytics","scope",{"year":"year","regionId":"scope"}],
  "curriculum": ["curriculum","master",{"schoolId":"uuid","releaseId":"uuid"}],
  "control": ["curriculum","master",{"schoolId":"uuid","releaseId":"uuid","revision":"digest","decision":["observe","stage","pause","resume","promote","rollback","allow","remove"],"requestId":"uuid"}],
  "releases": ["curriculum","master",{"offset":"int"}],
  "operations": ["operations","scope",{"regionId":"scope"}],
  "incident": ["operations","scope",{"regionId":"scope","kind":["support","recovery"],"decision":["acknowledge","escalate","resolve"],"revision":"int","requestId":"uuid"}],
  "recordDrill": ["operations","master",{"regionId":"null","passed":"bool","seconds":"int","tables":"int","requestId":"uuid"}]
}$rules$;
  rule jsonb:=contracts->(c->>'op');
  k text; spec jsonb; v text; t text; ok boolean;
begin
  if jsonb_typeof(c) is distinct from 'object' or rule is null or octet_length(c::text)>4096
    or exists (select 1 from jsonb_object_keys(c-'op') f where not ((rule->2)?f))
    then raise exception 'national_invalid' using errcode='22023'; end if;
  for k,spec in select * from jsonb_each(rule->2) loop
    v:=c->>k;
    t:=jsonb_typeof(c->k);
    ok:=case
      when jsonb_typeof(spec)='array' then t='string' and spec ? v
      when spec='"scope"' and t='null' then true
      when spec in ('"uuid"','"scope"') then t='string' and v~'^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      when spec='"int"' then t='number' and v~'^[0-9]{1,9}$'
      when spec='"year"' then t='number' and v~'^(19|20|21)[0-9]{2}$'
      when spec='"bool"' then t='boolean'
      when spec='"null"' then t='null'
      when spec='"name"' then t='string' and length(v) between 1 and 80 and v !~ '[[:cntrl:]]' and length(btrim(v))>0
      when spec='"digest"' then t='string' and v~'^[a-f0-9]{64}$'
      else false end;
    if ok is not true then raise exception 'national_invalid' using errcode='22023'; end if;
  end loop;
  return rule;
end $$;

create or replace function private.national_26(p_actor uuid,p_session uuid,p_command jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp set lock_timeout='3s' as $$
declare
  rule jsonb:=private.national_rule_26(p_command);
  area text:=rule->>0; access_mode text:=rule->>1; op text:=p_command->>'op';
  req uuid:=(p_command->>'requestId')::uuid;
  target uuid:=case when access_mode='scope' then (p_command->>'regionId')::uuid end;
  authz text; fp bytea; cached private.national_receipts_26; result jsonb;
  hierarchy_key bigint:=hashtextextended('national26:directory',0);
begin
  perform private.assert_year_actor_185(p_actor,p_session);
  if not exists(select from public.profiles p where p.id=p_actor and p.role::text in ('admin','school_admin'))
    then raise exception 'national_unavailable' using errcode='42501'; end if;

  -- The hierarchy lock covers only this package. Readers share it. Writes
  -- to different regions' incident queues do not block one another. None of
  -- these locks are used for application sign-in, learning or assessment.
  if req is not null then
    perform pg_advisory_xact_lock(hashtextextended('national26:receipt:'||p_actor||':'||req,0));
  end if;
  if area='hierarchy' and req is not null then
    perform pg_advisory_xact_lock(hierarchy_key);
  else
    perform pg_advisory_xact_lock_shared(hierarchy_key);
  end if;
  if req is not null and area<>'hierarchy' then
    perform pg_advisory_xact_lock(hashtextextended('national26:'||area||':'||coalesce(target::text,'national'),0));
  end if;

  if access_mode<>'directory' then
    authz:=private.assert_scope_26(p_actor,target,access_mode='master');
    if authz is null then raise exception 'national_unavailable' using errcode='42501'; end if;
  end if;
  if req is not null then
    fp:=sha256(convert_to(p_command::text,'UTF8'));
    select * into cached from private.national_receipts_26 where actor_id=p_actor and request_id=req;
    if found then
      if cached.fingerprint<>fp or cached.authority is distinct from authz then
        raise exception 'national_conflict' using errcode='PT409';
      end if;
      result:=cached.receipt;
    end if;
  end if;
  if result is null then
    case area
      when 'hierarchy' then result:=private.hierarchy_26(p_actor,p_command);
      when 'analytics' then result:=private.analytics_26(p_actor,p_command);
      when 'curriculum' then result:=private.curriculum_26(p_actor,p_command);
      when 'operations' then result:=private.operations_26(p_actor,p_command);
      else raise exception 'national_invalid' using errcode='22023';
    end case;
    if jsonb_typeof(result) is distinct from 'object' or octet_length(result::text)>131072 then
      raise exception 'national_limit' using errcode='54000';
    end if;
    if req is not null then
      insert into private.national_receipts_26(actor_id,request_id,authority,operation,fingerprint,receipt)
        values(p_actor,req,authz,op,fp,result);
    end if;
  end if;
  -- A wait, expired grant, or session withdrawal must roll back the write.
  perform private.assert_year_actor_185(p_actor,p_session);
  if access_mode<>'directory' and authz is distinct from private.assert_scope_26(p_actor,target,access_mode='master')
    then raise exception 'national_unavailable' using errcode='42501'; end if;
  return result;
end $$;

create or replace function public.service_national_26(p_actor uuid,p_session uuid,p_command jsonb) returns jsonb
language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.national_26(p_actor,p_session,p_command)
$$;
revoke all on function private.protect_national_receipts_26(),private.national_rule_26(jsonb),
  private.national_26(uuid,uuid,jsonb),public.service_national_26(uuid,uuid,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function private.national_26(uuid,uuid,jsonb),public.service_national_26(uuid,uuid,jsonb)
  to service_role;
commit;
