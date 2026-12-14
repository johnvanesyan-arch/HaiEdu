// Test-only reduced schema. Use with a disposable profileSchool() database.
// All additional learners, names, timings and programme decisions are fictional.
import {readFileSync} from 'node:fs';
import {id} from './year-lifecycle-db.mjs';
import {profileSchool} from './profile-events.mjs';
import {installProfileLinks} from './profile-links.mjs';

export const analyticsAssignmentId=id(2402);
const q=n=>"'"+id(n)+"'";
const names=[
  'Լիլիթ Ավետիսյան','Սամվել Գևորգյան','Անուշ Աբրահամյան','Արամ Ասատրյան','Անի Հարությունյան',
  'Արմեն Մինասյան','Մանե Մարտիրոսյան','Գոռ Մելիքյան','Լուսինե Ադամյան','Արսեն Առաքելյան',
];

// Build a second mathematics classroom in school one, with a stable assignment
// and a date range for observing progress. Keep the first classroom, different
// subject, historical and second-school scopes available for negative tests.
const classroom=`
insert into private.school_classes(id,school_id,academic_year_id,grade_id,designation,created_by,created_at)
  values (${q(2400)},${q(1)},${q(31)},${q(41)},'B',${q(11)},current_date-95);
insert into private.subject_classrooms(class_id,school_id,academic_year_id,school_class_id,grade_id,subject_id,
  subject_program_id,creator_id,current_teacher_id,current_assignment_id,generated_title)
  values (${q(2401)},${q(1)},${q(31)},${q(2400)},${q(41)},${q(51)},${q(81)},
    ${q(13)},${q(13)},${q(2402)},'Մաթեմատիկա · 7B');
insert into public.classes(id,school_id,academic_year_id,teacher_id,subject_id,grade_id,name,academic_year,
  is_active,created_at)
  select ${q(2401)},${q(1)},id,${q(13)},${q(51)},${q(41)},'Մաթեմատիկա · 7B',label,true,current_date-90
  from public.academic_years where id=${q(31)};
insert into public.teacher_assignments(id,school_id,academic_year_id,class_id,teacher_membership_id,subject_program_id,
  valid_from,valid_to,status,created_by,created_at)
  values (${q(2402)},${q(1)},${q(31)},${q(2401)},${q(23)},${q(81)},
    current_date-89,current_date+260,'active',${q(13)},current_date-89);
create temporary table cohort_24(n integer,student uuid,name text,member uuid,place uuid,intent uuid,enrollment uuid,state uuid)
  on commit drop;
insert into cohort_24 values
  ${names.map((name,i)=>`(${i+1},${q(2501+i)},'${name}',${q(2601+i)},${q(2701+i)},${q(2801+i)},${q(2901+i)},${q(3001+i)})`).join(',\n  ')};
insert into auth.users(id) select student from cohort_24;
insert into public.profiles(id,role,display_name) select student,'student',name from cohort_24;
insert into public.institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by,created_at)
  select member,${q(1)},student,'student',current_date-90,'active',${q(11)},current_date-90 from cohort_24;
insert into private.school_placements(id,school_id,academic_year_id,school_class_id,student_id,student_membership_id,
  created_by,created_at)
  select place,${q(1)},${q(31)},${q(2400)},student,member,${q(11)},current_date-85 from cohort_24;
insert into private.placement_subject_intents(id,school_id,academic_year_id,placement_id,subject_id,status,reason,
  approved_by,created_at)
  select intent,${q(1)},${q(31)},place,${q(51)},'fulfilled',null,${q(11)},current_date-83 from cohort_24;
insert into public.institutional_class_enrollments(id,school_id,academic_year_id,class_id,student_membership_id,
  student_id,teacher_assignment_id,subject_program_id,placement_intent_id,status,valid_from,valid_to,created_at,created_by)
  select enrollment,${q(1)},${q(31)},${q(2401)},member,student,${q(2402)},${q(81)},intent,
    'active',current_date-80,current_date+260,current_date-80,${q(11)} from cohort_24;
`;

const programme=`
alter table public.curriculum_release_item_families add column primary_learning_outcome_id uuid;
alter table public.assessment_blueprint_items add column item_code_snapshot text, add column item_version_snapshot integer default 1;
alter table public.learning_session_items add column correct boolean default true;
alter table public.attempts add column correct boolean default true, add column hint_used boolean default false,
  add column response_time_ms integer, add column response jsonb;
create table public.curriculum_release_outcomes(
  curriculum_release_id uuid,learning_outcome_id uuid,official_code_snapshot text,statement_hy_snapshot text,
  primary key(curriculum_release_id,learning_outcome_id)
);
create table public.item_versions(item_id uuid,version_no integer,snapshot jsonb,primary key(item_id,version_no));
create table public.misconceptions(id uuid primary key,skill_id uuid,code text,title_hy text,status text);
update public.curriculum_releases set activated_at=current_date-91 where id=${q(381)};
update public.assessment_blueprint_items set item_code_snapshot='TEST-'||right(item_id::text,3);
insert into public.curriculum_release_outcomes values
  (${q(381)},${q(2001)},'ՄԱԹ-7.1','Համեմատել կոտորակները'),
  (${q(381)},${q(2002)},'ՄԱԹ-7.2','Գումարել կոտորակները'),
  (${q(381)},${q(2003)},'ՄԱԹ-7.3','Լուծել հավասարումները');
insert into public.curriculum_release_skills values
  (${q(381)},${q(783)},'skill-783','Կոտորակների գումարում',2);
insert into public.curriculum_release_item_families values
  (${q(381)},${q(883)},${q(783)},${q(2002)});
update public.curriculum_release_item_families set primary_learning_outcome_id=${q(2001)}
  where curriculum_release_id=${q(381)} and skill_id=${q(781)};
insert into private.prerequisite_links_23(source_release,source_skill,target_release,target_skill,
  version,decision,decision_id,review_sha256)
  values (${q(381)},${q(781)},${q(381)},${q(783)},1,'approve',${q(237803)},repeat('c',64));
insert into public.misconceptions values
  (${q(2010)},${q(783)},'denominators','Հայտարարների գումարում','active');
insert into public.assessment_blueprints values
  (${q(605)},${q(381)},${q(281)},'diagnostic','production'),
  (${q(606)},${q(381)},${q(281)},'practice','production');
create temporary table items_24(blueprint uuid,item uuid,ordinal integer,family uuid) on commit drop;
insert into items_24 values
  ${[605,606,602].flatMap((b,index)=>Array.from({length:8},(_,i)=>
    `(${q(b)},${q(index===2&&!i?902:4001+10*index+i)},${i+1},${q(i<4?881:883)})`)).join(',\n  ')};
insert into public.assessment_blueprint_items(assessment_blueprint_id,item_id,item_family_id,item_code_snapshot)
  select blueprint,item,family,'TEST-'||right(item::text,4) from items_24 where item<>${q(902)};
insert into public.item_versions
  select item,1,case when family=${q(883)} then
    '{"misconceptions":[{"code":"denominators","responseKey":"B"}]}'::jsonb else '{}'::jsonb end from items_24;
`;

// Paired evidence for ten students. Both mastery checks use the same item
// pool. A failed attempt remains visible after a later successful check.
const evidence=`
create temporary table timeline_24(n integer,slot integer,blueprint uuid,session uuid,days_ago integer) on commit drop;
insert into timeline_24 values
  ${names.flatMap((_,i)=>[605,606,602,602].map((b,j)=>
    `(${i+1},${j+1},${q(b)},${q(5001+10*i+j)},${[36,26,14,1][j]})`)).join(',\n  ')};
insert into public.learning_sessions(id,student_id,school_id,academic_year_id,class_id,teacher_assignment_id,
  subject_program_id,institutional_class_enrollment_id,academic_context_status,curriculum_release_id,
  assessment_blueprint_id,provenance_status,unit_code,governed_unit_id,mode,status,assessment_result,
  started_at,completed_at,learning_model_configuration_id,model_provenance_status,
  academic_mastery_policy_id,mastery_attempt_number)
select t.session,c.student,${q(1)},${q(31)},${q(2401)},${q(2402)},${q(81)},c.enrollment,'exact',
  ${q(381)},t.blueprint,'exact','sample',${q(281)},b.purpose,'completed',
  case when slot>=3 then case when n>5 and slot=4 then 'passed' else 'failed' end end,
  current_date-days_ago+time '10:00',current_date-days_ago+time '10:03',${q(481)},'exact',
  case when slot>=3 then ${q(710)}::uuid end,case when slot>=3 then slot-2 end
from timeline_24 t join cohort_24 c using(n) join public.assessment_blueprints b on b.id=t.blueprint;
insert into public.chapter_mastery_states
  select state,student,${q(381)},'sample',${q(710)} from cohort_24;
insert into public.mastery_check_attempts
  select l.id,l.assessment_result,'completed','exact',l.completed_at,c.state,l.academic_mastery_policy_id,l.mastery_attempt_number
  from cohort_24 c join public.learning_sessions l on l.student_id=c.student where l.mode='mastery_check';
insert into public.learning_session_items(id,session_id,item_id,skill_id,attempt_id,answered_at,correct)
  select ('00000000-0000-4000-8000-'||lpad((10000+t.n*100+t.slot*10+i.ordinal)::text,12,'0'))::uuid,
    t.session,i.item,f.skill_id,
    ('00000000-0000-4000-8000-'||lpad((20000+t.n*100+t.slot*10+i.ordinal)::text,12,'0'))::uuid,
    l.started_at+interval '20 seconds'*i.ordinal,
    t.n>5 and i.ordinal<=t.slot*2
  from timeline_24 t join public.learning_sessions l on l.id=t.session join items_24 i using(blueprint)
  join public.curriculum_release_item_families f on f.curriculum_release_id=l.curriculum_release_id and f.item_family_id=i.family;
insert into public.attempts(id,student_id,learning_session_id,learning_session_item_id,item_id,skill_id,
    assessment_blueprint_id,curriculum_release_id,provenance_status,correct,hint_used,response_time_ms,response)
  select i.attempt_id,l.student_id,l.id,i.id,i.item_id,i.skill_id,l.assessment_blueprint_id,
    l.curriculum_release_id,'exact',i.correct,false,12000,
    case when i.correct then '{"value":"A"}'::jsonb else '{"value":"B"}'::jsonb end
  from timeline_24 t join public.learning_sessions l on l.id=t.session join public.learning_session_items i on i.session_id=l.id;
`;

export async function seedAnalytics(db){
  await installProfileLinks(db);
  await db.exec('begin;'+classroom+programme+evidence+'commit;');
  for(const file of ['00-evidence','01-portability']){
    await db.exec(readFileSync('supabase/releases/sprint-24/'+file+'.sql','utf8'));
  }
}

export async function analyticsSchool(){
  const school=await profileSchool();
  try{
    await seedAnalytics(school.db);
    return school;
  }catch(error){await school.close();throw error;}
}
