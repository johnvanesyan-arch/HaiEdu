-- Local candidate after Sprint 24. These are internal helpers, never client RPCs.
begin;

-- Accepted signs, grouped digits and decimal marks follow the learner decimal
-- input contract. Only finite, dimensionless numbers are eligible here.
create or replace function private.intervention_number_245(p_value text)
returns double precision language plpgsql immutable strict security invoker
set search_path=pg_catalog,pg_temp as $$
declare n text;
begin
  if length(p_value)>120 then return null; end if;
  n:=btrim(translate(p_value,'−–—٫,'||chr(160)||chr(8239),'---..  '),E' \n\t\r');
  if n !~ '^[+-]?(([0-9]{1,3}( [0-9]{3})+|[0-9]+)([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$'
    then return null; end if;
  return replace(n,' ','')::double precision;
exception when numeric_value_out_of_range or invalid_text_representation then return null;
end $$;

-- Check that this exact immutable release version is presentable and gradable
-- before offering it. Neither key, explanation, mapping nor config is returned.
create or replace function private.intervention_options_245(p_snapshot jsonb)
returns jsonb language plpgsql immutable strict security invoker
set search_path=pg_catalog,pg_temp as $$
declare
  k jsonb:=p_snapshot->'answerKey'; opts jsonb:=p_snapshot->'options'; mapped jsonb;
begin
  if jsonb_typeof(opts) is distinct from 'array' or k->>'canonical_unit' is not null
     or coalesce(k->'accepted_units','[]')<>'[]'::jsonb then return null; end if;
  if p_snapshot#>>'{item,item_type}'='numeric' and opts='[]'::jsonb
    and private.intervention_number_245(k->>'answer') is not null
    and (k->>'tolerance' is null or private.intervention_number_245(k->>'tolerance')>=0)
    then return '[]'::jsonb; end if;
  if p_snapshot#>>'{item,item_type}'='single_choice' and jsonb_array_length(opts) between 2 and 26 then
    select jsonb_agg(jsonb_build_object('id',o->>'option_key','text',o->>'content_hy') order by n)
    into mapped from jsonb_array_elements(opts) with ordinality x(o,n)
    having bool_and(((o->>'option_key') collate "C" ~ '^[A-Z]$'
      and jsonb_typeof(o->'content_hy')='string' and btrim(o->>'content_hy')<>'') is true)
      and count(distinct o->>'option_key')=count(*) and count(distinct btrim(o->>'content_hy'))=count(*)
      and bool_or(o->>'option_key'=k->>'answer');
  end if;
  return mapped;
end $$;

-- Preserve the ordinary course presentation policy, including fixed-order
-- questions and the learner's last presentation. The first open pins this
-- order until submission, when the session item inherits the exact same order.
-- The work table in 02-work is private and has one row per served choice item.
create or replace function private.intervention_present_245(p_items jsonb,p_actor uuid,p_plan uuid)
returns jsonb language plpgsql volatile strict security invoker set search_path=pg_catalog,pg_temp as $$
declare
  entry jsonb; iid uuid; keys text[]; presented jsonb; result jsonb:='[]';
begin
  for entry in select value from jsonb_array_elements(p_items) loop
    if entry->>'type'='choice' then
      iid:=(entry->>'id')::uuid;
      select canonical_option_order into keys from private.intervention_orders_245
        where plan_id=p_plan and learner_id=p_actor and item_id=iid;
      if not found then
        -- Learner operations for this plan are serialized by the caller.
        insert into private.intervention_orders_245(plan_id,learner_id,item_id,canonical_option_order,algorithm_version)
          select p_plan,p_actor,iid,g.option_order,g.algorithm_version
          from private.generate_mcq_option_order(p_actor,iid) g
          returning canonical_option_order into strict keys;
      end if;
      select jsonb_agg(jsonb_build_object('id',chr(64+n::integer),'text',o->>'text') order by n)
      into presented from unnest(keys) with ordinality k(label,n)
      join jsonb_array_elements(entry->'options') o on o->>'id'=label;
      if cardinality(keys)<>jsonb_array_length(entry->'options')
        or jsonb_array_length(presented) is distinct from cardinality(keys) then
        raise exception 'intervention_unavailable' using errcode='42501';
      end if;
      entry:=jsonb_set(entry,'{options}',presented);
    end if;
    result:=result||entry;
  end loop;
  return result;
end $$;

-- Accept presentation letters only. A choice submission must follow an open,
-- so the attempt can record the reviewed canonical key and misconception.
create or replace function private.intervention_value_245(p_item jsonb,p_actor uuid,p_plan uuid,p_value text)
returns text language plpgsql stable security invoker set search_path=pg_catalog,pg_temp as $$
declare k text;
begin
  if p_item->>'type'='numeric' and private.intervention_number_245(p_value) is not null then return p_value; end if;
  if p_item->>'type'='choice' and p_value collate "C" ~ '^[A-Z]$' then
    select canonical_option_order[ascii(p_value)-64] into k from private.intervention_orders_245
      where plan_id=p_plan and learner_id=p_actor and item_id=(p_item->>'id')::uuid;
    if k is not null then return k; end if;
  end if;
  raise exception 'intervention_input_invalid' using errcode='22023';
end $$;

-- The caller rechecks the current bank and pinned version before scoring.
-- Numeric tolerance matches gradeAnswer. Invalid input never becomes a miss.
create or replace function private.intervention_score_245(p_item uuid,p_value text)
returns boolean language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare
  v jsonb; opts jsonb; k jsonb; n double precision;
begin
  select ver.snapshot into v from public.items i
  join public.item_versions ver on ver.item_id=i.id and ver.version_no=i.version_no
  where i.id=p_item and i.status='published' and i.review_status='approved' and i.retired_at is null;
  opts:=private.intervention_options_245(v); k:=v->'answerKey';
  if opts is not null and v#>>'{item,item_type}'='numeric' then
    n:=private.intervention_number_245(p_value);
    if n is not null then
      return abs(n-private.intervention_number_245(k->>'answer'))<=
        coalesce(private.intervention_number_245(k->>'tolerance'),1e-9::double precision);
    end if;
  elsif exists(select from jsonb_array_elements(opts) o where o->>'id'=p_value) then
    return p_value=k->>'answer';
  end if;
  raise exception 'intervention_input_invalid' using errcode='22023';
end $$;

-- Only the exact, still live release unit and ordinary practice pool. A
-- candidate also used for diagnostic or mastery work is withheld, including
-- historical membership. The established chapter review contract permits
-- reuse of an unprotected practice pool. It never adds items to this bank.
create or replace function private.intervention_bank_245(p_release uuid,p_program uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp set join_collapse_limit=4 as $$
  with eligible as materialized (
    select i.id,i.code,i.prompt_hy,i.version_no,u.unit_id,u.title_hy_snapshot,u.sequence_order_snapshot unit_order,
      s.skill_id,s.name_hy_snapshot,s.sequence_order_snapshot skill_order,b.id blueprint_id,i.item_type,
      private.intervention_options_245(v.snapshot) options
    from public.curriculum_release_units u
    join private.active_curriculum_release_units live on live.unit_id=u.unit_id and live.curriculum_release_id=p_release
    join public.units unit on unit.id=u.unit_id and unit.subject_program_id=p_program and unit.status='published'
      and unit.code=u.unit_code_snapshot
    join public.assessment_blueprints b on b.curriculum_release_id=p_release and b.unit_id=u.unit_id
      and b.purpose='practice' and b.status in ('pilot','production')
    join public.assessment_pools pool on pool.id=b.assessment_pool_id and pool.unit_code=u.unit_code_snapshot
      and pool.purpose='practice' and pool.status='active' and pool.is_protected is false
    join public.assessment_blueprint_items bi on bi.assessment_blueprint_id=b.id
    join public.assessment_pool_items pi on pi.pool_id=pool.id and pi.item_id=bi.item_id and pi.enabled
    join public.curriculum_release_item_families f on f.curriculum_release_id=p_release and f.item_family_id=bi.item_family_id
    join public.curriculum_release_skills s on s.curriculum_release_id=p_release and s.skill_id=f.skill_id
    join public.items i on i.id=bi.item_id and i.code=bi.item_code_snapshot and i.skill_id=s.skill_id
      and i.status='published' and i.review_status='approved' and i.retired_at is null
      and i.version_no=bi.item_version_snapshot and i.stimulus='{}'::jsonb
      and i.item_type in ('numeric','single_choice') and btrim(i.prompt_hy)<>''
      and (i.item_type<>'single_choice' or coalesce(i.config->>'shuffleOptions','true')='true'
        or (i.config->>'shuffleOptions'='false' and btrim(i.config->>'optionOrderRationale')<>''))
    join public.item_versions v on v.item_id=i.id and v.version_no=bi.item_version_snapshot
      and v.snapshot#>>'{item,id}'=i.id::text and v.snapshot#>>'{item,skill_id}'=i.skill_id::text
      and v.snapshot#>>'{item,version_no}'=i.version_no::text and v.snapshot#>>'{item,code}'=i.code
      and v.snapshot#>>'{item,prompt_hy}'=i.prompt_hy and v.snapshot#>>'{item,item_type}'=i.item_type::text
      and v.snapshot#>'{item,stimulus}'=i.stimulus
      and (i.item_type<>'single_choice' or (select jsonb_agg(jsonb_build_object(
        'id',o.option_key,'text',o.content_hy) order by o.display_order,o.option_key)
        from public.item_options o where o.item_id=i.id)=private.intervention_options_245(v.snapshot))
    where u.curriculum_release_id=p_release and btrim(u.title_hy_snapshot)<>'' and btrim(s.name_hy_snapshot)<>''
      and not exists(select from public.assessment_pool_items px join public.assessment_pools p on p.id=px.pool_id
        where px.item_id=i.id and (p.purpose<>'practice' or p.is_protected))
      and not exists(select from public.assessment_blueprint_items bx join public.assessment_blueprints bp
        on bp.id=bx.assessment_blueprint_id
        left join public.assessment_pools other_pool on other_pool.id=bp.assessment_pool_id
        where bx.item_id=i.id and (bp.purpose not in ('practice','chapter_review')
          or other_pool.purpose is distinct from 'practice' or other_pool.is_protected is not false))
  ), distinct_items as (
    select *,count(*) over(partition by id) occurrences from eligible
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'code',code,'version',version_no,'prompt',prompt_hy,
    'unitId',unit_id,'unitTitle',title_hy_snapshot,'skillId',skill_id,'skill',name_hy_snapshot,
    'blueprintId',blueprint_id,'type',case when item_type='numeric' then 'numeric' else 'choice' end,'options',options)
    order by unit_order,unit_id,skill_order,skill_id,code,id),'[]'::jsonb)
  from distinct_items where occurrences=1 and options is not null
$$;

-- Teacher eligibility is also rechecked on the learner path. A learner need
-- not wait for the teacher to log in, but the teacher must still hold the room.
-- No school-wide reader, historical room, disputed handover or expired grant.
create or replace function private.intervention_scope_245(
  p_actor uuid,p_school uuid,p_year uuid,p_assignment uuid,p_release uuid
) returns jsonb language plpgsql security invoker
set search_path=pg_catalog,pg_temp set timezone='UTC' set join_collapse_limit=4 as $$
declare t timestamptz:=clock_timestamp(); ctx record; roster jsonb; bank jsonb;
begin
  select a.class_id,sp.id programme,y.ends_on into ctx
  from private.school_year_context c
  join public.academic_years y on y.school_id=c.school_id and y.id=c.current_year_id and y.id=p_year
    and y.status='active' and t::date between y.starts_on and y.ends_on
  join public.teacher_assignments a on a.school_id=y.school_id and a.academic_year_id=p_year
    and a.id=p_assignment and a.status='active' and a.valid_from<=t and (a.valid_to is null or a.valid_to>t)
  join public.institutional_memberships m on m.id=a.teacher_membership_id and m.school_id=p_school
    and m.person_id=p_actor and m.role='teacher' and m.status='active'
    and m.valid_from<=t and (m.valid_to is null or m.valid_to>t)
  join public.profiles p on p.id=m.person_id and p.role='teacher' and p.account_status='active'
  join auth.users au on au.id=p.id and au.deleted_at is null and au.is_anonymous is false
    and (au.banned_until is null or au.banned_until<=t)
  join private.subject_classrooms sc on sc.class_id=a.class_id and sc.school_id=p_school and sc.academic_year_id=p_year
    and sc.subject_program_id=a.subject_program_id and sc.current_teacher_id=p_actor and sc.current_assignment_id=a.id
  join public.classes cl on cl.id=a.class_id and cl.school_id=p_school and cl.academic_year_id=p_year
    and cl.teacher_id=p_actor and cl.grade_id=sc.grade_id and cl.subject_id=sc.subject_id and cl.is_active
  join public.subject_programs sp on sp.id=a.subject_program_id and sp.subject_id=sc.subject_id and sp.grade_id=sc.grade_id
    and sp.status='published' and (sp.effective_from is null or sp.effective_from<=t::date)
    and (sp.effective_to is null or sp.effective_to>=t::date)
  join public.subjects sub on sub.id=sp.subject_id and sub.status='published'
  join public.curriculum_releases r on r.id=p_release and r.subject_program_id=sp.id
    and r.status in ('pilot','production') and r.activated_at<=t and r.provenance_quality='exact'
    and (r.effective_from is null or r.effective_from<=t::date) and (r.effective_to is null or r.effective_to>=t::date)
  where c.school_id=p_school and c.enabled
    and not exists(select from private.teaching_claims v where v.class_id=a.class_id and v.status='open')
    and (select count(*) from public.teacher_subject_authorizations g
      where g.school_id=p_school and g.subject_id=sp.subject_id and g.teacher_membership_id=m.id
        and g.status='active' and g.valid_from<=t and (g.valid_to is null or g.valid_to>t))=1;
  if not found then return null; end if;

  select coalesce(jsonb_agg(jsonb_build_object('id',e.student_id,'name',btrim(p.display_name),
    'enrollmentId',e.id) order by p.display_name,e.student_id),'[]'::jsonb) into roster
  from public.institutional_class_enrollments e
  join public.institutional_memberships m on m.id=e.student_membership_id and m.person_id=e.student_id
    and m.school_id=e.school_id and m.role='student' and m.status='active'
    and m.valid_from<=t and (m.valid_to is null or m.valid_to>t)
  join public.profiles p on p.id=e.student_id and p.role='student' and p.account_status='active'
    and btrim(p.display_name)<>''
  join auth.users au on au.id=p.id and au.deleted_at is null and au.is_anonymous is false
    and (au.banned_until is null or au.banned_until<=t)
  where e.school_id=p_school and e.academic_year_id=p_year and e.class_id=ctx.class_id
    and e.teacher_assignment_id=p_assignment and e.subject_program_id=ctx.programme and e.status='active'
    and e.valid_from<=t and (e.valid_to is null or e.valid_to>t);
  bank:=private.intervention_bank_245(p_release,ctx.programme);
  return jsonb_build_object('role','teacher','today',t::date,'endsOn',ctx.ends_on,'assignmentId',p_assignment,
    'yearId',p_year,'releaseId',p_release,'roster',roster,'bank',bank);
end $$;

create or replace function private.intervention_board_245(
  p_actor uuid,p_session uuid,p_school uuid,p_year uuid,p_assignment uuid,p_release uuid
) returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare result jsonb;
begin
  perform private.assert_year_actor_185(p_actor,p_session);
  result:=private.intervention_scope_245(p_actor,p_school,p_year,p_assignment,p_release);
  if result is null then raise exception 'intervention_unavailable' using errcode='42501'; end if;
  return result;
end $$;

-- Manual entry for a current class, including one with no learning history.
-- Resolve every release through the same eligibility check as the board.
-- An authorized teacher with no eligible practice bank receives an empty list.
create or replace function private.intervention_directory_245(
  p_actor uuid,p_session uuid,p_school uuid,p_year uuid,p_class uuid
) returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare choices jsonb;
begin
  perform private.assert_year_actor_185(p_actor,p_session);
  with candidates as materialized (
    select sc.current_assignment_id assignment_id,r.id,r.release_number,
      private.intervention_scope_245(p_actor,p_school,p_year,sc.current_assignment_id,r.id) scope
    from private.subject_classrooms sc
    join public.curriculum_releases r on r.subject_program_id=sc.subject_program_id
      and r.status in ('pilot','production') and r.release_number>0
    where sc.school_id=p_school and sc.academic_year_id=p_year
      and sc.class_id=p_class and sc.current_teacher_id=p_actor
  )
  select coalesce(jsonb_agg(jsonb_build_object('assignmentId',assignment_id,'releaseId',id,
    'releaseNumber',release_number) order by release_number desc,id)
    filter(where jsonb_array_length(scope->'bank')>0),'[]'::jsonb)
    into choices from candidates where scope is not null having count(*)>0;
  if choices is null then raise exception 'intervention_unavailable' using errcode='42501'; end if;
  perform private.assert_year_actor_185(p_actor,p_session);
  return jsonb_build_object('role','teacher','yearId',p_year,'classId',p_class,'choices',choices);
end $$;

revoke all on function private.intervention_number_245(text),
  private.intervention_directory_245(uuid,uuid,uuid,uuid,uuid),
  private.intervention_options_245(jsonb),
  private.intervention_present_245(jsonb,uuid,uuid),private.intervention_value_245(jsonb,uuid,uuid,text),
  private.intervention_score_245(uuid,text),private.intervention_bank_245(uuid,uuid),
  private.intervention_scope_245(uuid,uuid,uuid,uuid,uuid),private.intervention_board_245(uuid,uuid,uuid,uuid,uuid,uuid)
  from public,anon,authenticated,service_role;
commit;
