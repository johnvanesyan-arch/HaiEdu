-- Local candidate after 00-profile. Links express curriculum dependencies,
-- never grade equivalence, entitlement, learner achievement or remediation.
begin;

-- One immutable decision per version of a directional pair of snapshots.
-- Only the offline database owner may import a reviewed decision.
create table private.prerequisite_links_23 (
  source_release uuid not null,
  source_skill uuid not null,
  target_release uuid not null,
  target_skill uuid not null,
  version integer not null check (version>0),
  decision text not null check (decision in ('approve','withdraw')),
  decision_id uuid not null unique,
  review_sha256 text collate "C" not null check (review_sha256 ~ '^[0-9a-f]{64}$'),
  imported_by name not null,
  imported_at timestamptz not null,
  primary key(source_release,source_skill,target_release,target_skill,version),
  check ((source_release,source_skill)<>(target_release,target_skill)),
  foreign key(source_release,source_skill)
    references public.curriculum_release_skills(curriculum_release_id,skill_id) on delete restrict,
  foreign key(target_release,target_skill)
    references public.curriculum_release_skills(curriculum_release_id,skill_id) on delete restrict
);
create index prerequisite_target_23 on private.prerequisite_links_23(target_release,target_skill);
alter table private.prerequisite_links_23 enable row level security;
revoke all on private.prerequisite_links_23 from public,anon,authenticated,service_role;

-- The row with highest version wins even when withdrawn. The caller can
-- narrow to an exact source or target before testing the version index.
create view private.active_prerequisites_23 with (security_invoker=true) as
  select d.source_release,d.source_skill,d.target_release,d.target_skill,d.version
  from private.prerequisite_links_23 d
  where d.decision='approve' and not exists(
    select from private.prerequisite_links_23 newer
    where (newer.source_release,newer.source_skill,newer.target_release,newer.target_skill)=
          (d.source_release,d.source_skill,d.target_release,d.target_skill)
      and newer.version>d.version);
revoke all on private.active_prerequisites_23 from public,anon,authenticated,service_role;

create function private.protect_prerequisites_23() returns trigger
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare prior private.prerequisite_links_23;
begin
  if tg_op<>'INSERT' then
    raise exception 'prerequisite_immutable' using errcode='55000';
  end if;
  -- Even two distinct edges can introduce a cycle together. Serialize
  -- graph imports only. A volatile trigger must be able to see the latest
  -- committed decisions after waiting. Learner reads never take this lock.
  if current_setting('transaction_isolation')<>'read committed' then
    raise exception 'prerequisite_requires_read_committed' using errcode='25000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('curriculum-prerequisites-23',0));
  select * into prior from private.prerequisite_links_23 d
    where (d.source_release,d.source_skill,d.target_release,d.target_skill)=
          (new.source_release,new.source_skill,new.target_release,new.target_skill)
    order by d.version desc limit 1;
  if new.version<>coalesce(prior.version,0)+1 or new.decision=coalesce(prior.decision,'withdraw') then
    raise exception 'prerequisite_changed' using errcode='23514';
  end if;
  if new.decision='approve' then
    if exists(select from public.curriculum_releases r
        where r.id in (new.source_release,new.target_release)
          and (r.status not in ('pilot','production','retired','superseded') or r.activated_at is null
            or r.provenance_quality is distinct from 'exact')) then
      raise exception 'prerequisite_unreleased' using errcode='23514';
    end if;
    -- If the target can already reach the source, the new edge closes
    -- a cycle. UNION visits each release/skill at most once.
    if exists(
      with recursive reached(release_id,skill_id) as (
        select new.target_release,new.target_skill
        union
        select d.target_release,d.target_skill
          from reached x join private.active_prerequisites_23 d
            on (d.source_release,d.source_skill)=(x.release_id,x.skill_id)
      ) select from reached where (release_id,skill_id)=(new.source_release,new.source_skill)
    ) then
      raise exception 'prerequisite_cycle' using errcode='23514';
    end if;
  end if;
  new.imported_by:=session_user;
  new.imported_at:=clock_timestamp();
  return new;
end $$;
create trigger check_prerequisite_link_23 before insert on private.prerequisite_links_23
  for each row execute function private.protect_prerequisites_23();
create trigger protect_prerequisite_history_23 before update or delete or truncate on private.prerequisite_links_23
  for each statement execute function private.protect_prerequisites_23();

-- Filter BEFORE paging, against the same eligible evidence set as the
-- timeline, across all pages. No global link counts or hidden endpoints.
create function private.learner_links_23(p_actor uuid,p_session uuid,p_offset integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare result jsonb;
begin
  perform private.assert_learner_23(p_actor,p_session);
  if p_offset is null or p_offset not between 0 and 100000 then
    raise exception 'profile_invalid' using errcode='22023';
  end if;
  with evidence as materialized (
    select release_id,skill_id from private.learner_evidence_pairs_23(p_actor,p_session)
  ), endpoints as not materialized (
    select e.release_id,e.skill_id,jsonb_build_object('releaseId',e.release_id,'skillId',e.skill_id,
      'name',s.name_hy_snapshot,'grade',g.grade_number,'subject',sub.name_hy,'releaseNumber',r.release_number) item
    from evidence e
    join public.curriculum_release_skills s
      on (s.curriculum_release_id,s.skill_id)=(e.release_id,e.skill_id)
    join public.curriculum_releases r on r.id=e.release_id and r.provenance_quality='exact'
      and r.status in ('pilot','production','retired','superseded') and r.activated_at is not null
    join public.subject_programs sp on sp.id=r.subject_program_id
    join public.grades g on g.id=sp.grade_id
    join public.subjects sub on sub.id=sp.subject_id
  ), visible as (
    select d.*,a.item source_info,b.item target_info
    from private.active_prerequisites_23 d
    join endpoints a on (a.release_id,a.skill_id)=(d.source_release,d.source_skill)
    join endpoints b on (b.release_id,b.skill_id)=(d.target_release,d.target_skill)
    order by d.source_release,d.source_skill,d.target_release,d.target_skill
    limit 21 offset p_offset
  ), page as (
    select *,row_number() over(order by source_release,source_skill,target_release,target_skill) n
    from visible
  )
  select jsonb_build_object('role','student','readOnly',true,'offset',p_offset,'hasMore',count(*)>20,
    'links',coalesce(jsonb_agg(jsonb_build_object(
      'source',source_info,'target',target_info,'version',version) order by n) filter(where n<=20),'[]'::jsonb))
  into result from page;
  perform private.assert_learner_23(p_actor,p_session);
  return result;
end $$;

create function public.service_learner_links_23(p_actor uuid,p_session uuid,p_offset integer)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.learner_links_23(p_actor,p_session,p_offset)
$$;
revoke all on function private.protect_prerequisites_23(),
  private.learner_links_23(uuid,uuid,integer),public.service_learner_links_23(uuid,uuid,integer)
  from public,anon,authenticated,service_role;
grant execute on function private.learner_links_23(uuid,uuid,integer),
  public.service_learner_links_23(uuid,uuid,integer) to service_role;
commit;
