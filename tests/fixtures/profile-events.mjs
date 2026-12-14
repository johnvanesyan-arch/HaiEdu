// Disposable year backend with a minimal model of the released learning tables.
import {readFileSync} from 'node:fs';
import {id} from './year-lifecycle-db.mjs';
import {yearBrowserBackend} from './year-browser-backend.mjs';
import {installYearBackend} from './year-edge.mjs';

const q=n=>"'"+id(n)+"'";
const learningSQL=`
alter table public.curriculum_releases add column provenance_quality text default 'exact';
alter table public.assessment_blueprints add column status text default 'production';
alter table public.learning_sessions
  add column learning_model_configuration_id uuid,
  add column model_provenance_status text,
  add column academic_mastery_policy_id uuid,
  add column mastery_attempt_number smallint;
alter table public.mastery_check_attempts
  add column chapter_mastery_state_id uuid,
  add column academic_mastery_policy_id uuid,
  add column attempt_number smallint;
create table public.chapter_mastery_states(
  id uuid primary key, student_id uuid, curriculum_release_id uuid, unit_code text, academic_mastery_policy_id uuid
);
create table public.learning_model_configurations(
  id uuid primary key, version_label text, reference_curriculum_release_id uuid
);
create table public.curriculum_release_skills(
  curriculum_release_id uuid, skill_id uuid, skill_code_snapshot text, name_hy_snapshot text,
  sequence_order_snapshot integer default 1, primary key(curriculum_release_id,skill_id)
);
create table public.curriculum_release_item_families(
  curriculum_release_id uuid, item_family_id uuid, skill_id uuid, primary key(curriculum_release_id,item_family_id)
);
create table public.assessment_blueprint_items(
  assessment_blueprint_id uuid, item_id uuid, item_family_id uuid, primary key(assessment_blueprint_id,item_id)
);
create table public.learning_session_items(
  id uuid primary key, session_id uuid, item_id uuid, skill_id uuid, attempt_id uuid, answered_at timestamptz
);
create table public.attempts(
  id uuid primary key, student_id uuid, learning_session_id uuid, learning_session_item_id uuid,
  item_id uuid, skill_id uuid, assessment_blueprint_id uuid, curriculum_release_id uuid, provenance_status text
);
`;

const lessons=[
  [80,'Բնական թվեր','Բաժանում'],
  [81,'Հանրահաշիվ','Կոտորակներ'],
  [82,'Բնություն','Չափումներ'],
];
const seedSQL=`
select public.service_create_subject_classroom_185(${q(13)},${q(113)},${q(1)},${q(31)},${q(82)},'A');
select public.service_reconcile_placement_subjects_185(${q(1)},${q(31)},${q(61)},${q(52)},50);
insert into public.institutional_class_enrollments(id,school_id,academic_year_id,class_id,student_membership_id,
  student_id,teacher_assignment_id,subject_program_id,placement_intent_id,status,valid_from,valid_to,created_at,
  created_by,ended_by,end_reason)
select ${q(1003)},school_id,academic_year_id,${q(1001)},${q(26)},${q(16)},${q(1002)},${q(80)},id,'ended',
  current_date-465,current_date-100,current_date-465,${q(11)},${q(11)},'year_end'
from private.placement_subject_intents where placement_id=${q(70)};
insert into public.units values (${q(280)},${q(80)},'sample','Old title',1,'archived');
insert into public.curriculum_releases(id,subject_program_id,status,activated_at)
  values (${q(380)},${q(80)},'retired',current_date-465);
insert into public.curriculum_release_units values (${q(380)},${q(280)},'sample','Old title',1);
${lessons.map(([n,title,skill])=>`
update public.curriculum_release_units set title_hy_snapshot='${title}' where curriculum_release_id=${q(300+n)};
insert into public.learning_model_configurations values (${q(400+n)},'v${n-79}',${q(300+n)});
insert into public.curriculum_release_skills values (${q(300+n)},${q(700+n)},'skill-${n}','${skill}',1);
insert into public.curriculum_release_item_families values (${q(300+n)},${q(800+n)},${q(700+n)});`).join('\n')}
insert into public.assessment_blueprints values
  (${q(601)},${q(380)},${q(280)},'diagnostic','retired'),
  (${q(602)},${q(381)},${q(281)},'mastery_check','production'),
  (${q(603)},${q(381)},${q(281)},'chapter_review','production'),
  (${q(604)},${q(382)},${q(282)},'practice','pilot');
insert into public.assessment_blueprint_items
  select b.id,case b.purpose when 'diagnostic' then ${q(901)}::uuid when 'mastery_check' then ${q(902)}::uuid
      when 'chapter_review' then ${q(903)}::uuid else ${q(904)}::uuid end,f.item_family_id
  from public.assessment_blueprints b join public.curriculum_release_item_families f using(curriculum_release_id);
`;

// The historical session predates the current-year write fence. Load it in
// isolation, restoring the fence before loading any current schoolwork.
function session(n,blueprint,result=null,attempt=null) {
  const started=n===1?'current_date-241':'e.valid_from';
  const completed=n===1?'current_date-240':"now() - interval '"+(5-n)+" microseconds'";
  return `
insert into public.learning_sessions(id,student_id,school_id,academic_year_id,class_id,teacher_assignment_id,
  subject_program_id,institutional_class_enrollment_id,academic_context_status,curriculum_release_id,
  assessment_blueprint_id,provenance_status,unit_code,governed_unit_id,mode,status,assessment_result,
  started_at,completed_at,learning_model_configuration_id,model_provenance_status,
  academic_mastery_policy_id,mastery_attempt_number)
select ${q(500+n)},e.student_id,e.school_id,e.academic_year_id,e.class_id,e.teacher_assignment_id,
  e.subject_program_id,e.id,'exact',r.id,b.id,'exact',u.unit_code_snapshot,${n===1?'null':'b.unit_id'},
  b.purpose,'completed',${result?"'"+result+"'":'null'},${started},${completed},m.id,'exact',
  ${attempt?q(710):'null'},${attempt??'null'}
from public.institutional_class_enrollments e
join public.curriculum_releases r on r.subject_program_id=e.subject_program_id
join public.assessment_blueprints b on b.id=${q(blueprint)} and b.curriculum_release_id=r.id
join public.curriculum_release_units u on u.curriculum_release_id=r.id and u.unit_id=b.unit_id
join public.learning_model_configurations m on m.reference_curriculum_release_id=r.id
where e.student_id=${q(16)};
insert into public.learning_session_items
  select ${q(1100+n)},l.id,i.item_id,f.skill_id,${q(1200+n)},l.completed_at
  from public.learning_sessions l join public.assessment_blueprint_items i using(assessment_blueprint_id)
  join public.curriculum_release_item_families f using(curriculum_release_id,item_family_id) where l.id=${q(500+n)};
`;
}

export async function seedProfile(db){
  await db.exec(learningSQL+seedSQL);
  await db.exec(`begin;
      alter table public.learning_sessions disable trigger year_session_185, disable trigger transition_session_185;
      ${session(1,601)}
      alter table public.learning_sessions enable trigger year_session_185, enable trigger transition_session_185;
    commit;`);
  await db.exec(`
    ${session(2,602,'failed',1)}
    ${session(3,603)}
    ${session(4,602,'passed',2)}
    ${session(5,604)}
    insert into public.attempts
      select i.attempt_id,l.student_id,l.id,i.id,i.item_id,i.skill_id,l.assessment_blueprint_id,
        l.curriculum_release_id,'exact'
      from public.learning_session_items i join public.learning_sessions l on l.id=i.session_id;
    insert into public.chapter_mastery_states values (${q(711)},${q(16)},${q(381)},'sample',${q(710)});
    insert into public.mastery_check_attempts
      select id,assessment_result,'completed','exact',completed_at,${q(711)},academic_mastery_policy_id,mastery_attempt_number
      from public.learning_sessions where mode='mastery_check';`);
  await db.exec(readFileSync('supabase/releases/sprint-23/00-profile.sql','utf8'));
}

export async function profileSchool(){
  const backend=await yearBrowserBackend();
  try{
    await installYearBackend(backend.db);
    await seedProfile(backend.db);
    return backend;
  }catch(error){await backend.close();throw error;}
}
