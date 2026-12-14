-- Offline rehearsal query only. Run on a disposable copy inside a read-only
-- transaction. Bind $1 = school UUID and $2 = year UUID. An invalid pair
-- returns no rows. Two explicit NULLs select the unbound legacy partition.
-- No grants or endpoint. No person IDs, names, classroom titles, work or
-- answers in the output. Each digest covers the sorted identity tuples.
with scope as (
  select y.school_id,y.id year_id from public.academic_years y
    where y.school_id=$1::uuid and y.id=$2::uuid
  union all select null::uuid,null::uuid where $1 is null and $2 is null
), rooms as (
  select c.* from public.classes c join scope s
    on c.school_id is not distinct from s.school_id
   and c.academic_year_id is not distinct from s.year_id
), assignments as (
  select a.* from public.teacher_assignments a join scope s
    on a.school_id=s.school_id and a.academic_year_id=s.year_id
), facts(kind,identity) as (
  select 'years',jsonb_build_array(y.id,y.school_id,y.starts_on,y.ends_on,y.status)
    from public.academic_years y join scope s on y.id=s.year_id
  union all
  select 'memberships',jsonb_build_array(m.id,m.school_id,m.person_id,m.role,m.status,
     extract(epoch from m.valid_from),extract(epoch from m.valid_to))
    from public.institutional_memberships m join scope s on s.school_id=m.school_id
  union all
  select 'accounts',jsonb_build_array(p.id,p.role,p.account_status)
    from public.profiles p where exists (select from public.institutional_memberships m
      join scope s on m.school_id=s.school_id where m.person_id=p.id)
  union all
  select 'classrooms',jsonb_build_array(c.id,c.school_id,c.academic_year_id,c.grade_id,c.subject_id,
     c.teacher_id,c.is_active,encode(sha256(convert_to(c.name,'UTF8')),'hex')) from rooms c
  union all
  select 'assignments',jsonb_build_array(a.id,a.school_id,a.academic_year_id,a.class_id,
    a.teacher_membership_id,a.subject_program_id,a.status,extract(epoch from a.valid_from),
    extract(epoch from a.valid_to)) from assignments a
  union all
  select 'programmes',jsonb_build_array(p.id,p.grade_id,p.subject_id,p.status,p.effective_from,p.effective_to)
    from public.subject_programs p where exists(select from assignments a where a.subject_program_id=p.id)
  union all
  select 'enrollments',jsonb_build_array(e.id,e.school_id,e.academic_year_id,e.class_id,e.student_id,
    e.student_membership_id,e.teacher_assignment_id,e.subject_program_id,e.status,
    extract(epoch from e.valid_from),extract(epoch from e.valid_to))
    from public.institutional_class_enrollments e join scope s
      on e.school_id=s.school_id and e.academic_year_id=s.year_id
  union all
  select 'learning_sessions',jsonb_build_array(l.id,l.student_id,l.school_id,l.academic_year_id,
    l.class_id,l.teacher_assignment_id,l.subject_program_id,l.institutional_class_enrollment_id,
    l.academic_context_status,l.mode,l.status,extract(epoch from l.started_at),extract(epoch from l.completed_at))
    from public.learning_sessions l join scope s
      on l.school_id is not distinct from s.school_id and l.academic_year_id is not distinct from s.year_id
  union all
  -- These are review queues, never mappings. Even one matching assignment
  -- cannot establish a learner's permanent placement or school class.
  select case when c.school_id is null then 'unbound'
      when count(a.id)=0 then 'missing_assignment'
      when count(a.id)>1 then 'competing_assignments'
      when not bool_and(m.person_id=c.teacher_id and m.role='teacher' and m.status='active'
          and p.grade_id=c.grade_id and p.subject_id=c.subject_id) is true then 'identity_conflict'
      else 'requires_review' end,jsonb_build_array(c.id)
    from rooms c left join assignments a on a.class_id=c.id and a.status='active'
      and a.valid_from<=current_timestamp and (a.valid_to is null or a.valid_to>current_timestamp)
    left join public.institutional_memberships m on m.id=a.teacher_membership_id and m.school_id=c.school_id
    left join public.subject_programs p on p.id=a.subject_program_id
    group by c.id,c.school_id,c.teacher_id,c.grade_id,c.subject_id
)
select k.kind,count(f.identity)::int as total,
  encode(sha256(convert_to(coalesce(string_agg(f.identity::text, E'\n' order by f.identity::text collate "C"),''),'UTF8')),'hex') revision
from scope cross join (values ('years'),('accounts'),('memberships'),('classrooms'),('assignments'),
   ('programmes'),('enrollments'),('learning_sessions'),('unbound'),('missing_assignment'),
   ('competing_assignments'),('identity_conflict'),('requires_review')) k(kind)
left join facts f on f.kind=k.kind
group by k.kind order by k.kind collate "C";
