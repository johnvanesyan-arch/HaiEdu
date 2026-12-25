-- Narrow admin-list projection. The existing catalog remains the detail API.
-- Keep guide content/reference JSON out of list joins, sorting and responses.
create or replace view public.remediation_guide_authoring_list_v
with (security_invoker = true)
as
with skill_context as (
  select
    s.id as skill_id,
    s.code as skill_code,
    s.name_hy as skill_name_hy,
    sub.id as subject_id,
    sub.code as subject_code,
    sub.name_hy as subject_name_hy,
    gr.id as grade_id,
    gr.grade_number,
    gr.label_hy as grade_label_hy,
    coalesce(
      jsonb_agg(distinct jsonb_build_object(
        'id', u.id, 'code', u.code, 'titleHy', u.title_hy
      )) filter (where u.id is not null),
      '[]'::jsonb
    ) as units,
    coalesce(
      jsonb_agg(distinct jsonb_build_object(
        'id', sp.id, 'versionLabel', sp.version_label
      )) filter (where sp.id is not null),
      '[]'::jsonb
    ) as programmes
  from public.skills s
  join public.subjects sub on sub.id = s.subject_id
  join public.grades gr on gr.id = s.grade_id
  left join public.skill_outcomes so on so.skill_id = s.id
  left join public.learning_outcomes lo on lo.id = so.learning_outcome_id
  left join public.topics t on t.id = lo.topic_id
  left join public.units u on u.id = t.unit_id
  left join public.subject_programs sp on sp.id = u.subject_program_id
  group by s.id, s.code, s.name_hy, sub.id, sub.code, sub.name_hy,
    gr.id, gr.grade_number, gr.label_hy
), latest_authoring as (
  select distinct on (v.guide_scope, v.guide_source_id)
    v.guide_scope,
    v.guide_source_id,
    v.authoring_version,
    v.lifecycle_status,
    v.content_snapshot is not null as has_content_snapshot,
    v.content_snapshot->>'titleHy' as title_hy,
    v.created_at
  from public.remediation_guide_authoring_versions v
  order by v.guide_scope, v.guide_source_id, v.authoring_version desc
), runtime_rows as (
  select
    'skill'::text as guide_scope,
    g.id as guide_source_id,
    g.skill_id,
    null::uuid as item_template_id,
    null::text as item_template_code,
    g.misconception_code as specialization_code,
    g.guide_version as runtime_version,
    g.status as runtime_status,
    g.title_hy as runtime_title_hy
  from public.skill_remediation_guides g
  union all
  select
    'template'::text,
    g.id,
    f.skill_id,
    it.id,
    it.code,
    g.trigger_error_code,
    g.guide_version,
    g.status,
    g.title_hy
  from public.item_template_remediation_guides g
  join public.item_templates it on it.id = g.item_template_id
  join public.item_families f on f.id = it.item_family_id
)
select
  r.guide_scope,
  r.guide_source_id,
  sc.subject_id, sc.subject_code, sc.subject_name_hy,
  sc.grade_id, sc.grade_number, sc.grade_label_hy,
  sc.programmes, sc.units,
  sc.skill_id, sc.skill_code, sc.skill_name_hy,
  r.item_template_id, r.item_template_code,
  r.specialization_code,
  r.runtime_version,
  r.runtime_status,
  coalesce(a.authoring_version, 0) as authoring_version,
  coalesce(a.lifecycle_status, r.runtime_status) as lifecycle_status,
  a.created_at as authoring_updated_at,
  -- Missing history uses runtime content. An existing snapshot with an absent,
  -- JSON-null or empty title must retain its own value rather than fall back.
  case when a.has_content_snapshot then a.title_hy
    else r.runtime_title_hy end as title_hy
from runtime_rows r
join skill_context sc on sc.skill_id = r.skill_id
left join latest_authoring a
  on a.guide_scope = r.guide_scope and a.guide_source_id = r.guide_source_id;

comment on view public.remediation_guide_authoring_list_v is
  'Service-only admin list metadata and title. Full guide content and authoring history remain available through the existing detail catalog.';

revoke all on table public.remediation_guide_authoring_list_v from public, anon, authenticated, service_role;
grant select on table public.remediation_guide_authoring_list_v to service_role;
