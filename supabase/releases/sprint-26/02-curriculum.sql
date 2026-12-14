-- Local policy rehearsal only. No release activation, entitlement, classroom,
-- answer, assessment or history table is written here. Baselines are inferred
-- per programme from the immutable decisions, never copied into each school.
begin;

create table if not exists private.curriculum_events_26 (
  programme_id uuid not null references public.subject_programs(id),
  seq bigint not null check (seq > 0),
  release_id uuid not null references public.curriculum_releases(id),
  version integer not null check (version >= 0),
  school_id uuid not null references public.schools(id),
  decision text not null check (decision in ('observe','stage','pause','resume','promote','rollback','allow','remove')),
  source_digest text not null check (source_digest ~ '^[a-f0-9]{64}$'),
  unit_ids uuid[] not null check (cardinality(unit_ids)>0),
  schools integer not null check (schools>=0),
  classes integer not null check (classes>=schools),
  revision text not null check (revision ~ '^[a-f0-9]{64}$'),
  actor_id uuid not null references public.profiles(id),
  request_id uuid not null,
  at_time timestamptz not null default clock_timestamp(),
  primary key(programme_id,seq),
  unique(actor_id,request_id)
);
create index if not exists curriculum_release_26 on private.curriculum_events_26(release_id,seq desc);
create index if not exists curriculum_school_26 on private.curriculum_events_26(school_id,programme_id,release_id,seq desc);
create index if not exists curriculum_policy_26 on private.curriculum_events_26(programme_id,release_id,seq desc)
  where decision not in ('allow','remove');
create index if not exists curriculum_impact_26 on private.subject_classrooms(subject_program_id,school_id,academic_year_id,class_id);
alter table private.curriculum_events_26 enable row level security;
revoke all on private.curriculum_events_26 from public,anon,authenticated,service_role;
create or replace function private.freeze_curriculum_26() returns trigger
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
begin
  raise exception 'national_immutable' using errcode='55000';
end $$;
create or replace trigger freeze_curriculum_26
  before update or delete or truncate on private.curriculum_events_26
  for each statement execute function private.freeze_curriculum_26();
revoke all on function private.freeze_curriculum_26() from public,anon,authenticated,service_role;

-- Compare registered official-source metadata, not remote website contents.
-- Each unit needs its own complete reconciliation with all three applicable,
-- current and verified normative documents. Digest changes require fresh
-- observation. A missing source or publication gate is never a valid digest.
create or replace function private.curriculum_digest_26(p_release uuid)
returns text language sql stable security invoker set search_path=pg_catalog,pg_temp
set timezone='UTC' set join_collapse_limit=4 as $$
  with material as (
    select r.id,r.subject_program_id,r.release_number,r.content_fingerprint,r.status,
      r.effective_from,r.effective_to,f.id framework,f.version_label,
      sp.subject_id,sp.grade_id,ru.unit_id,ru.unit_code_snapshot,ru.title_hy_snapshot,
      ru.sequence_order_snapshot,re.id reconciliation,re.completed_at,
      re.framework_document_id,re.subject_standard_document_id,re.programme_document_id,
      (u.status='published' and live.unit_id is not null and re.status='complete'
        and re.completed_at<=statement_timestamp() and btrim(ru.unit_code_snapshot)<>''
        and btrim(ru.title_hy_snapshot)<>'' and ru.sequence_order_snapshot>0) is true valid
    from public.curriculum_releases r
    join public.subject_programs sp on sp.id=r.subject_program_id and sp.status='published'
    join public.curriculum_frameworks f on f.id=sp.curriculum_framework_id and f.status='published'
    join public.subjects s on s.id=sp.subject_id and s.status='published'
    join public.curriculum_release_units ru on ru.curriculum_release_id=r.id
    left join public.units u on u.id=ru.unit_id and u.subject_program_id=sp.id
    left join private.active_curriculum_release_units live on live.unit_id=ru.unit_id and live.curriculum_release_id=r.id
    left join public.curriculum_release_reconciliations rr on rr.curriculum_release_id=r.id and rr.unit_id=ru.unit_id
    left join public.curriculum_reconciliation_runs re on re.id=rr.reconciliation_id and re.unit_id=ru.unit_id
      and re.subject_program_id=sp.id
    where r.id=p_release and r.status in ('pilot','production') and r.provenance_quality='exact'
      and r.release_number>0 and r.activated_at<=statement_timestamp()
      and r.content_fingerprint ~ '^[0-9a-f]{64}$'
      and greatest(f.effective_from,sp.effective_from,r.effective_from,current_date)=current_date
      and least(f.effective_to,sp.effective_to,r.effective_to,current_date)=current_date
      and not exists (
        select from unnest(array['official_programme_identified','normative_sources_registered',
          'outcomes_reconciled','skills_mapped','assessment_scope_bound','content_qa_passed',
          'external_sme_approved']) required(code)
        where (code<>'external_sme_approved' or r.status='production')
          and not exists(select from public.curriculum_release_gate_checks g
            where g.curriculum_release_id=r.id and g.gate_code=code and g.status='passed'
              and g.checked_at<=statement_timestamp())
      )
  ), records as (
    select m.unit_id,x.kind,
      m.valid and (a.lifecycle_status='active' and d.document_type=x.kind
        and d.source_class='normative' and d.revision_status='current' and d.verification_status='verified'
        and d.subject_id is not distinct from x.subject_id and d.grade_id is not distinct from x.grade_id
        and btrim(d.official_url)<>'' and coalesce(d.effective_from,current_date)<=current_date
        and coalesce(d.effective_to,current_date)>=current_date) is true valid,
      jsonb_build_array(m, to_jsonb(d)-array['notes','verified_by','updated_at']) evidence
    from material m
    cross join lateral (values
      (m.framework_document_id,'national_framework',null::uuid,null::uuid),
      (m.subject_standard_document_id,'subject_standard',m.subject_id,null::uuid),
      (m.programme_document_id,'grade_programme',m.subject_id,m.grade_id)
    ) x(doc,kind,subject_id,grade_id)
    left join public.curriculum_source_documents d on d.id=x.doc
    left join public.curriculum_authorities a on a.id=d.authority_id
  )
  select encode(sha256(convert_to(jsonb_agg(evidence order by unit_id,kind)::text,'UTF8')),'hex')
  from records having count(*)>0 and count(*)=3*count(distinct unit_id) and bool_and(valid)
$$;
revoke all on function private.curriculum_digest_26(uuid) from public,anon,authenticated,service_role;

-- The report and the optimistic-concurrency token share a statement snapshot.
-- A new school inherits the defaults without a fan-out job. Changed releases
-- retain their baseline entries for audit, but leave the effective projection.
create or replace function private.curriculum_report_26(p_release uuid,p_school uuid)
returns jsonb language plpgsql stable security invoker set search_path=pg_catalog,pg_temp
set timezone='UTC' as $$
declare
  programme uuid; selected_units uuid[]; policy private.curriculum_events_26;
  item record; digest text; state text; phase text; current_seq bigint;
  national uuid[]:='{}'; effective uuid[]:='{}'; extra uuid[]:='{}';
  addition boolean:=false; overlap boolean:=false; closed boolean:=false;
  schools integer; classes integer; impact text; revision text; actions text[]:='{}';
begin
  select r.subject_program_id,array_agg(u.unit_id order by u.unit_id)
    into programme,selected_units
  from public.curriculum_releases r join public.curriculum_release_units u on u.curriculum_release_id=r.id
  where r.id=p_release and (r.status in ('pilot','production') or
    exists(select from private.curriculum_events_26 e where e.release_id=r.id))
  group by r.subject_program_id;
  if programme is null or not exists(select from public.schools where id=p_school)
    then raise exception 'national_unavailable' using errcode='42501'; end if;

  select coalesce(max(e.seq),0) into current_seq from private.curriculum_events_26 e where e.programme_id=programme;
  select count(distinct room.school_id),count(*),
    encode(sha256(convert_to(string_agg(room.school_id::text||room.class_id::text,'' order by room.class_id),'UTF8')),'hex')
    into schools,classes,impact
  from private.subject_classrooms room
  join private.school_year_context y on y.school_id=room.school_id and y.enabled and y.current_year_id=room.academic_year_id
  join public.classes c on c.id=room.class_id and c.is_active and c.school_id=room.school_id and c.academic_year_id=room.academic_year_id
  where room.subject_program_id=programme;

  -- One current rollout per release. An explicit new stage supersedes older
  -- school supplements for that release. A removed supplement stays removed.
  for item in
    with rollout as (
      select distinct on (e.release_id) e.*
      from private.curriculum_events_26 e where e.programme_id=programme and e.decision not in ('allow','remove')
      order by e.release_id,e.seq desc
    ), supplement as (
      select distinct on (e.release_id) e.*
      from private.curriculum_events_26 e where e.programme_id=programme and e.school_id=p_school
        and e.decision in ('allow','remove') order by e.release_id,e.seq desc
    )
    select row(r.*)::private.curriculum_events_26 as policy,s.decision='allow' and s.seq>r.seq as approved,s.source_digest as approved_digest
    from rollout r left join supplement s using(release_id)
    where r.release_id=p_release or r.decision in ('stage','pause','resume','promote')
      or (s.decision='allow' and s.seq>r.seq)
    order by r.release_id
  loop
    if (item.policy).release_id=p_release then
      policy:=item.policy;
      addition:=coalesce(item.approved,false);
    elsif (item.policy).decision in ('stage','pause','resume','promote') and (item.policy).unit_ids && selected_units then
      overlap:=true;
    end if;
    if (item.policy).decision='promote' then
      national:=array_append(national,(item.policy).release_id);
      if private.curriculum_digest_26((item.policy).release_id)=(item.policy).source_digest then
        effective:=array_append(effective,(item.policy).release_id);
      else closed:=true;
      end if;
    elsif (item.policy).decision in ('stage','resume') and (item.policy).school_id=p_school
      and private.curriculum_digest_26((item.policy).release_id)=(item.policy).source_digest then
      effective:=array_append(effective,(item.policy).release_id);
    elsif item.approved and private.curriculum_digest_26((item.policy).release_id)=item.approved_digest then
      extra:=array_append(extra,(item.policy).release_id);
    end if;
  end loop;
  if not closed and cardinality(national)>0 then effective:=effective||extra; end if;
  if cardinality(national)>256 or cardinality(effective)>256 then
    raise exception 'national_limit' using errcode='54000';
  end if;

  digest:=private.curriculum_digest_26(p_release);
  state:=case when digest is null then 'unavailable' when policy.seq is null then 'unseen'
    when digest=policy.source_digest then 'current' else 'changed' end;
  phase:=case policy.decision when 'stage' then 'pilot' when 'resume' then 'pilot'
    when 'pause' then 'paused' when 'promote' then 'national' when 'rollback' then 'rolledBack' else 'none' end;
  if phase in ('none','rolledBack') then
    if state in ('unseen','changed') and not addition then actions:=array_append(actions,'observe'); end if;
    if state='current' and not overlap then
      actions:=array_append(actions,'stage');
      if not addition and not closed and cardinality(national)>0 then actions:=array_append(actions,'allow'); end if;
    end if;
    if addition then actions:=array_append(actions,'remove'); end if;
  elsif phase='national' then actions:=array['rollback'];
  elsif policy.school_id=p_school then
    if phase='pilot' then actions:=array_append(actions,'pause'); end if;
    if state='current' and not overlap then
      actions:=array_append(actions,case when phase='pilot' then 'promote' else 'resume' end);
    end if;
    actions:=array_append(actions,'rollback');
  end if;

  revision:=encode(sha256(convert_to(jsonb_build_array(
    programme,current_seq,p_release,p_school,selected_units,impact,digest,national,effective,actions
  )::text,'UTF8')),'hex');
  -- Keys starting with _ are private transition data, stripped by the caller.
  return jsonb_build_object('releaseId',p_release,'schoolId',p_school,'revision',revision,
    'version',coalesce(policy.version,0),'source',state,'stage',phase,'schools',schools,'classes',classes,
    'units',cardinality(selected_units),'baseline',national,'effective',effective,'addition',addition,'actions',actions,
    '_programme',programme,'_seq',current_seq,'_units',selected_units,'_digest',coalesce(policy.source_digest,digest),
    '_current',digest);
end $$;
revoke all on function private.curriculum_report_26(uuid,uuid) from public,anon,authenticated,service_role;

-- Called only by the service dispatcher after live session, role, command,
-- request receipt and area serialization checks. One row per decision.
create or replace function private.curriculum_26(p_actor uuid,p_command jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp
set timezone='UTC' as $$
declare
  op text:=p_command->>'op'; decision text:=p_command->>'decision';
  release_id uuid:=(p_command->>'releaseId')::uuid; school_id uuid:=(p_command->>'schoolId')::uuid;
  info jsonb; result jsonb;
begin
  if not exists(select from public.profiles p where p.id=p_actor and p.role='admin' and p.account_status='active')
    then raise exception 'national_unavailable' using errcode='42501'; end if;
  if op='releases' then
    with page as (
      select r.id,s.name_hy subject,g.grade_number grade,r.release_number,
        (select count(*) from public.curriculum_release_units u where u.curriculum_release_id=r.id) units
      from public.curriculum_releases r join public.subject_programs sp on sp.id=r.subject_program_id
      join public.grades g on g.id=sp.grade_id join public.subjects s on s.id=sp.subject_id
      where r.status in ('pilot','production')
        or exists(select from private.curriculum_events_26 e where e.release_id=r.id)
      order by r.id limit 21 offset (p_command->>'offset')::int
    )
    select jsonb_build_object('hasMore',count(*)>20,
      'releases',coalesce(jsonb_agg(jsonb_build_object('releaseId',id,'subject',subject,'grade',grade,
        'number',release_number,'units',units) order by id) filter(where n<=20),'[]'::jsonb))
      into result
    from (select page.*,row_number() over(order by id) n from page) numbered;
    return result;
  end if;
  if op not in ('control','curriculum') then raise exception 'national_invalid' using errcode='22023'; end if;
  info:=private.curriculum_report_26(release_id,school_id);
  if op='control' then
    if info->>'revision' is distinct from p_command->>'revision' or (info->'actions' ? decision) is not true
      then raise exception 'national_changed' using errcode='PT409'; end if;
    insert into private.curriculum_events_26(programme_id,seq,release_id,version,school_id,decision,source_digest,
      unit_ids,schools,classes,revision,actor_id,request_id)
    values ((info->>'_programme')::uuid,(info->>'_seq')::bigint+1,release_id,
      (info->>'version')::integer+case when decision='stage' then 1 else 0 end,school_id,decision,
      case when decision='observe' then info->>'_current' else info->>'_digest' end,
      array(select jsonb_array_elements_text(info->'_units')::uuid),(info->>'schools')::int,(info->>'classes')::int,
      info->>'revision',p_actor,(p_command->>'requestId')::uuid);
    info:=private.curriculum_report_26(release_id,school_id);
    if decision in ('observe','stage','resume','promote','allow') and info->>'source'<>'current' then
      raise exception 'national_changed' using errcode='PT409';
    end if;
  end if;
  return info-array['_programme','_seq','_units','_digest','_current'];
end $$;
revoke all on function private.curriculum_26(uuid,jsonb) from public,anon,authenticated,service_role;

commit;
