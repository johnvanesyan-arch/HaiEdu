-- Isolated simulation only, after 00-context. Costs are fictional units.
-- Never call a provider, grade, publish, or change a learner record in this package.
begin;
create table if not exists private.ai_policy_25 (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default true,
  actor_calls integer not null default 24 check (actor_calls between 0 and 100000),
  school_calls integer not null default 200 check (school_calls between 0 and 100000),
  unit_cost integer not null default 2 check (unit_cost between 1 and 10000),
  school_cost integer not null default 300 check (school_cost between 0 and 1000000000)
);
insert into private.ai_policy_25(singleton) values(true) on conflict do nothing;

-- There are two counters per admission. The first follows an actor across
-- classes and schools. The second caps the school across all roles and tasks.
create table if not exists private.ai_counters_25 (
  day date not null, kind text not null check (kind in ('actor','school')),
  owner_id uuid not null, calls integer not null check (calls>0),
  cost integer not null check (cost>0), primary key (day,kind,owner_id)
);
-- Retain the validated reply for retries, never the prompt, names, raw
-- answers, assessment keys, evidence payload, session or provider failure.
create table if not exists private.ai_requests_25 (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null, actor_id uuid not null, request_id uuid not null,
  task text not null check (task in ('explanation','hint','summary','feedback','remediation','author')),
  fingerprint bytea not null check (octet_length(fingerprint)=32),
  unit_cost integer not null check (unit_cost>0), remaining integer not null check (remaining>=0),
  started_at timestamptz not null, finished_at timestamptz,
  state text not null check (state in ('reserved','done','failed')),
  response text check (length(response) between 1 and 1400),
  -- Only private teaching drafts need lookup outside their request receipt.
  assignment_id uuid, year_id uuid, release_id uuid, skill_id uuid, author_key text,
  unique(school_id,actor_id,request_id),
  check ((state='done')=(response is not null)),
  check ((state='reserved')=(finished_at is null)),
  check (num_nonnulls(assignment_id,year_id,release_id,skill_id,author_key)=case when task='author' then 5 else 0 end)
);
create index if not exists ai_author_scope_25 on private.ai_requests_25
  (school_id,actor_id,assignment_id,year_id,release_id,finished_at desc,id)
  where task='author' and state='done';

-- Append-only teacher decisions. A kept idea is still outside every official
-- authoring, publishing, assignment and assessment table.
create table if not exists private.ai_reviews_25 (
  draft_id uuid not null references private.ai_requests_25(id),
  revision integer not null check (revision>0),
  school_id uuid not null, actor_id uuid not null, request_id uuid not null,
  decision text not null check (decision in ('create','edit','keep','reject')),
  body text not null check (length(body) between 1 and 1400),
  reason text not null check (length(reason)<=300),
  fingerprint bytea not null check (octet_length(fingerprint)=32),
  reviewed_at timestamptz not null default clock_timestamp(),
  primary key (draft_id,revision), unique(school_id,actor_id,request_id),
  check ((revision=1)=(decision='create')),
  check ((revision=1)=(reason=''))
);
alter table private.ai_policy_25 enable row level security;
alter table private.ai_counters_25 enable row level security;
alter table private.ai_requests_25 enable row level security;
alter table private.ai_reviews_25 enable row level security;
create or replace function private.ai_review_immutable_25() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  raise exception 'ai_review_immutable' using errcode='55000';
end $$;
create or replace trigger ai_review_immutable_25 before update or delete or truncate
  on private.ai_reviews_25 for each statement execute function private.ai_review_immutable_25();

-- Restricted operational totals only. A crashed request expires in place
-- after two minutes. Both failures and expired leases still consume budget.
create or replace view private.ai_usage_25 with (security_invoker=true) as
  select (started_at at time zone 'UTC')::date as day, task,
    case when state='reserved' and started_at<=statement_timestamp()-interval '120 seconds'
      then 'expired' else state end as state,
    count(*) as calls,sum(unit_cost) as cost
  from private.ai_requests_25 group by 1,2,3;
revoke all on private.ai_policy_25,private.ai_counters_25,private.ai_requests_25,
  private.ai_reviews_25,private.ai_usage_25 from public,anon,authenticated,service_role;

create or replace function private.ai_charge_25(actor uuid,school uuid,stamp timestamptz,pol private.ai_policy_25)
returns integer language plpgsql set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare used integer; pooled integer; spent integer;
begin
  if pol.actor_calls<1 or pol.school_calls<1 or pol.unit_cost>pol.school_cost
    then raise exception 'ai_quota' using errcode='PT429'; end if;
  -- Strict lock order. If either counter is exhausted the entire transaction
  -- rolls back, including the first increment. No cross-request lease locks.
  insert into private.ai_counters_25 as c values(stamp::date,'actor',actor,1,pol.unit_cost)
    on conflict (day,kind,owner_id) do update set calls=c.calls+1,cost=c.cost+excluded.cost
    where c.calls<pol.actor_calls returning calls into used;
  if not found then raise exception 'ai_quota' using errcode='PT429'; end if;
  insert into private.ai_counters_25 as c values(stamp::date,'school',school,1,pol.unit_cost)
    on conflict (day,kind,owner_id) do update set calls=c.calls+1,cost=c.cost+excluded.cost
    where c.calls<pol.school_calls and c.cost+excluded.cost<=pol.school_cost returning calls,cost into pooled,spent;
  if not found then raise exception 'ai_quota' using errcode='PT429'; end if;
  return least(pol.actor_calls-used,pol.school_calls-pooled,(pol.school_cost-spent)/pol.unit_cost);
end $$;

create or replace function private.ai_draft_25(g private.ai_requests_25,r private.ai_reviews_25)
returns jsonb language sql stable set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
  select jsonb_build_object('id',g.id,'skillId',g.skill_id,'revision',r.revision,'createdAt',g.finished_at,
    'status',case r.decision when 'keep' then 'kept' when 'reject' then 'rejected' else 'pending' end,
    'original',g.response,'text',r.body,'reason',r.reason)
$$;

create or replace function private.ai_check_draft_25(g private.ai_requests_25,sess uuid)
returns boolean language plpgsql set search_path=pg_catalog,pg_temp as $$
declare ctx jsonb;
begin
  ctx:=private.ai_context_25(g.actor_id,sess,g.school_id,jsonb_build_object('task','author',
    'yearId',g.year_id,'assignmentId',g.assignment_id,'releaseId',g.release_id,'skillId',g.skill_id));
  return (ctx->>'scopeKey'=g.author_key and ctx->>'role'='teacher') is true;
exception when insufficient_privilege then return false;
end $$;

create or replace function private.ai_reviews_command_25(
  actor uuid,sess uuid,school uuid,cmd jsonb,req uuid,sel jsonb
) returns jsonb language plpgsql set search_path=pg_catalog,pg_temp as $$
declare g private.ai_requests_25; r private.ai_reviews_25; rows_seen integer:=0;
  checked jsonb:='{}'; page jsonb:='[]'; skip integer:=0; op text:=cmd->>'op'; choice text:=cmd->>'decision';
  message text:=cmd->>'text'; note text:=cmd->>'reason'; digest bytea; matching boolean;
  year_ref uuid:=(sel->>'yearId')::uuid; assignment_ref uuid:=(sel->>'assignmentId')::uuid;
  release_ref uuid:=(sel->>'releaseId')::uuid;
begin
  if op='drafts' then
    if cmd ? 'offset' then
      if jsonb_typeof(cmd->'offset')<>'number' or cmd->>'offset' !~ '^[0-9]{1,5}$'
        then raise exception 'ai_invalid' using errcode='22023'; end if;
      skip:=(cmd->>'offset')::integer;
      if skip>10000 then raise exception 'ai_invalid' using errcode='22023'; end if;
    end if;
    -- The cursor advances over private records. Never return drafts whose
    -- skill or source version ceased to be eligible, even on an old page.
    for g in select * from private.ai_requests_25 a where a.actor_id=actor and a.school_id=school
      and a.assignment_id=assignment_ref and a.year_id=year_ref and a.release_id=release_ref
      and a.task='author' and a.state='done' order by a.finished_at desc,a.id limit 21 offset skip
    loop
      rows_seen:=rows_seen+1;
      exit when rows_seen=21;
      -- A page may contain several ideas pinned to the same versioned skill.
      -- Cache just this call's verdict by the full author scope digest.
      if not (checked ? g.author_key) then
        checked:=checked||jsonb_build_object(g.author_key,private.ai_check_draft_25(g,sess));
      end if;
      if (checked->>g.author_key)::boolean then
        select * into strict r from private.ai_reviews_25 where draft_id=g.id order by revision desc limit 1;
        page:=page||jsonb_build_array(private.ai_draft_25(g,r));
      end if;
    end loop;
    return jsonb_build_object('drafts',page,'hasMore',rows_seen=21);
  end if;
  if (cmd->>'draftId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$') is not true
    or jsonb_typeof(cmd->'revision')<>'number' or cmd->>'revision' !~ '^[1-9][0-9]{0,8}$'
    or jsonb_typeof(cmd->'decision')<>'string' or choice not in ('keep','reject','edit')
    or jsonb_typeof(cmd->'reason')<>'string' or length(note)>300 or note !~ '[^[:space:]]' or note ~ U&'[[:cntrl:]\202A-\202E\2066-\2069]'
    or jsonb_typeof(cmd->'text')<>'string'
    or (choice='edit' and (length(message)>1400 or message !~ '[^[:space:]]'
      or replace(message,E'\n','') ~ U&'[[:cntrl:]\202A-\202E\2066-\2069]'))
    or (choice<>'edit' and message<>'')
    then raise exception 'ai_invalid' using errcode='22023'; end if;
  select * into g from private.ai_requests_25 a where a.id=(cmd->>'draftId')::uuid
    and a.actor_id=actor and a.school_id=school and a.assignment_id=assignment_ref
    and a.year_id=year_ref and a.release_id=release_ref and a.task='author' and a.state='done' for update;
  if not found or not private.ai_check_draft_25(g,sess)
    then raise exception 'ai_unavailable' using errcode='42501'; end if;
  digest:=sha256(convert_to(cmd::text,'UTF8'));
  select * into r from private.ai_reviews_25 where school_id=school and actor_id=actor and request_id=req;
  matching:=found;
  if matching then
    if r.fingerprint<>digest or r.decision='create'
      then raise exception 'ai_conflict' using errcode='PT409'; end if;
  else
    if exists(select from private.ai_requests_25 where school_id=school and actor_id=actor and request_id=req)
      then raise exception 'ai_conflict' using errcode='PT409'; end if;
    select * into strict r from private.ai_reviews_25 where draft_id=g.id order by revision desc limit 1;
    if (cmd->>'revision')::integer<>r.revision or r.decision not in ('create','edit')
      then raise exception 'ai_conflict' using errcode='PT409'; end if;
    if choice='edit' and btrim(message)=btrim(r.body) then raise exception 'ai_invalid' using errcode='22023'; end if;
    insert into private.ai_reviews_25(draft_id,revision,school_id,actor_id,request_id,decision,body,reason,fingerprint)
      values(g.id,r.revision+1,school,actor,req,choice,case when choice='edit' then message else r.body end,
        btrim(note),digest) returning * into r;
  end if;
  return jsonb_build_object('draft',private.ai_draft_25(g,r));
end $$;

create or replace function private.ai_generation_25(
  actor uuid,school uuid,cmd jsonb,req uuid,sel jsonb,pol private.ai_policy_25
) returns jsonb language plpgsql set search_path=pg_catalog,pg_temp as $$
declare g private.ai_requests_25; r private.ai_reviews_25; stamp timestamptz:=clock_timestamp();
  op text:=cmd->>'op'; message text:=cmd->>'text'; work text:=sel->>'task'; credits integer;
  digest bytea:=sha256(convert_to((cmd-array['op','text'])::text,'UTF8')); reply jsonb;
begin
  select * into g from private.ai_requests_25 where school_id=school and actor_id=actor and request_id=req;
  if not found then
    if op<>'reserve' or exists(select from private.ai_reviews_25 where school_id=school and actor_id=actor and request_id=req)
      then raise exception 'ai_conflict' using errcode='PT409'; end if;
    credits:=private.ai_charge_25(actor,school,stamp,pol);
    insert into private.ai_requests_25(school_id,actor_id,request_id,task,fingerprint,unit_cost,remaining,started_at,
      state,assignment_id,year_id,release_id,skill_id,author_key)
    values(school,actor,req,work,digest,pol.unit_cost,credits,stamp,'reserved',
      case when work='author' then (sel->>'assignmentId')::uuid end,
      case when work='author' then (sel->>'yearId')::uuid end,
      case when work='author' then (sel->>'releaseId')::uuid end,
      case when work='author' then (sel->>'skillId')::uuid end,
      case when work='author' then cmd->>'scopeKey' end);
    return jsonb_build_object('state','reserved','remaining',credits);
  end if;
  if g.fingerprint<>digest then raise exception 'ai_conflict' using errcode='PT409'; end if;
  if g.state='reserved' then
    if op='reserve' or stamp>=g.started_at+interval '120 seconds'
      then raise exception 'ai_conflict' using errcode='PT409'; end if;
    update private.ai_requests_25 set state=case when op='finish' then 'done' else 'failed' end,
      response=message, finished_at=stamp where id=g.id returning * into g;
    if g.state='done' and work='author' then
      insert into private.ai_reviews_25(draft_id,revision,school_id,actor_id,request_id,decision,body,reason,fingerprint)
        values(g.id,1,school,actor,req,'create',message,'',digest);
    end if;
  end if;
  if op='fail' and g.state='failed' then return jsonb_build_object('state','failed','remaining',g.remaining); end if;
  if g.state<>'done' or op='fail' or (op='finish' and message is distinct from g.response)
    then raise exception 'ai_conflict' using errcode='PT409'; end if;
  reply:=jsonb_build_object('state','done','remaining',g.remaining,'text',g.response);
  if work='author' then
    select * into strict r from private.ai_reviews_25 where draft_id=g.id order by revision desc limit 1;
    reply:=reply||jsonb_build_object('draft',private.ai_draft_25(g,r));
  end if;
  return reply;
end $$;

create or replace function private.ai_ledger_25(p_actor uuid,p_session uuid,p_school uuid,p_command jsonb)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,pg_temp set timezone='UTC' set lock_timeout='1500ms' as $$
declare
  op text:=p_command->>'op'; fields text[]; sel jsonb; req uuid; ctx jsonb; reply jsonb;
  pol private.ai_policy_25; teacher_scope text[]:=array['op','yearId','assignmentId','releaseId'];
begin
  if p_actor is null or p_school is null or p_session is null
    then raise exception 'ai_unavailable' using errcode='42501'; end if;
  if jsonb_typeof(p_command) is distinct from 'object' or octet_length(p_command::text)>16384
    or op is null then raise exception 'ai_invalid' using errcode='22023'; end if;
  if op in ('reserve','finish','fail') then
    fields:=array['op','requestId','selector','scopeKey','revision'];
    if op='finish' then
      fields:=fields||array['text'];
      if jsonb_typeof(p_command->'text') is distinct from 'string' or length(p_command->>'text')>1400
        or p_command->>'text' !~ '[^[:space:]]' or replace(p_command->>'text',E'\n','') ~ U&'[[:cntrl:]\202A-\202E\2066-\2069]'
        then raise exception 'ai_invalid' using errcode='22023'; end if;
    end if;
    sel:=p_command->'selector';
    if jsonb_typeof(sel) is distinct from 'object' or sel->>'task' is null
      or sel->>'task' not in ('summary','feedback','author','remediation','explanation','hint')
      or jsonb_typeof(p_command->'scopeKey') is distinct from 'string' or p_command->>'scopeKey' !~ '^[0-9a-f]{64}$'
      or jsonb_typeof(p_command->'revision') is distinct from 'string' or p_command->>'revision' !~ '^[0-9a-f]{64}$'
      then raise exception 'ai_invalid' using errcode='22023'; end if;
  elsif op in ('review','drafts') then
    fields:=teacher_scope;
    if op='review' then
      fields:=fields||array['draftId','revision','requestId','decision','text','reason'];
    elsif p_command ? 'offset' then fields:=fields||array['offset']; end if;
    sel:=jsonb_build_object('task','drafts','yearId',p_command->'yearId','assignmentId',p_command->'assignmentId',
      'releaseId',p_command->'releaseId');
  else raise exception 'ai_invalid' using errcode='22023';
  end if;
  if not (p_command ?& fields) or (p_command-fields)<>'{}'::jsonb
    then raise exception 'ai_invalid' using errcode='22023'; end if;
  if op<>'drafts' then
    if (p_command->>'requestId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$') is not true
      then raise exception 'ai_invalid' using errcode='22023'; end if;
    req:=(p_command->>'requestId')::uuid;
    perform pg_advisory_xact_lock(hashtextextended('ai25:'||p_school||':'||p_actor||':'||req,0));
  end if;
  select * into pol from private.ai_policy_25 where singleton and enabled;
  if not found then raise exception 'ai_unavailable' using errcode='42501'; end if;
  ctx:=private.ai_context_25(p_actor,p_session,p_school,sel);
  if ctx->>'task' is distinct from sel->>'task' or ctx->>'scopeKey' is null
    then raise exception 'ai_unavailable' using errcode='42501'; end if;
  if op in ('drafts','review') then
    if ctx->>'role' is distinct from 'teacher' then raise exception 'ai_unavailable' using errcode='42501'; end if;
    reply:=private.ai_reviews_command_25(p_actor,p_session,p_school,p_command,req,sel);
  else
    if p_command->>'scopeKey' is distinct from ctx->>'scopeKey'
      then raise exception 'ai_conflict' using errcode='PT409'; end if;
    reply:=private.ai_generation_25(p_actor,p_school,p_command,req,sel,pol);
  end if;
  -- Recheck access after any lock wait and abort the transaction if the
  -- context or price/ceiling changed. No shared policy row lock is needed.
  -- A finish always reauthorizes in its own transaction.
  if ctx is distinct from private.ai_context_25(p_actor,p_session,p_school,sel)
    or pol is distinct from (select p from private.ai_policy_25 p where p.singleton and p.enabled)
    then raise exception 'ai_unavailable' using errcode='42501'; end if;
  return reply;
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'ai_invalid' using errcode='22023';
end $$;

create or replace function public.service_ai_ledger_25(p_actor uuid,p_session uuid,p_school uuid,p_command jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.ai_ledger_25(p_actor,p_session,p_school,p_command)
$$;
revoke all on function private.ai_review_immutable_25(),
  private.ai_charge_25(uuid,uuid,timestamptz,private.ai_policy_25),
  private.ai_draft_25(private.ai_requests_25,private.ai_reviews_25),
  private.ai_check_draft_25(private.ai_requests_25,uuid),
  private.ai_reviews_command_25(uuid,uuid,uuid,jsonb,uuid,jsonb),
  private.ai_generation_25(uuid,uuid,jsonb,uuid,jsonb,private.ai_policy_25),
  private.ai_ledger_25(uuid,uuid,uuid,jsonb),public.service_ai_ledger_25(uuid,uuid,uuid,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function private.ai_ledger_25(uuid,uuid,uuid,jsonb),
  public.service_ai_ledger_25(uuid,uuid,uuid,jsonb) to service_role;
commit;
