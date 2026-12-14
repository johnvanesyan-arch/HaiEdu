// Deterministic, fictional school data for the offline 26.5 rehearsal.
// Each school has four classes of 25. Two subjects and three pilot releases
// let us check that a second completion does not count as a second learner.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installBetaOnboarding} from './beta-onboarding-db.mjs';

const read=path=>readFileSync(path,'utf8');
const sqlFile=(sprint,name)=>read('supabase/releases/sprint-'+sprint+'/'+name+'.sql');
const helpers=`
  set timezone='UTC';
  create function pg_temp.fid(i integer) returns uuid language sql immutable as $$
    select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid
  $$;
`;

// Reuse the existing publication fixture with a distinct subject, programme,
// authority, source documents, unit, blueprint and release. All original
// database checks remain in force, including the Auth and provenance triggers.
function programme(){
  const fixture=read('tests/fixtures/year-full-schema-seed.sql');
  const body=fixture.match(/do \$seed\$[\s\S]+?end \$seed\$;/)?.[0];
  assert.ok(body);
  return `
    insert into subjects(id,code,name_hy,status) values (pg_temp.fid(52),'ALT','Other','published');
    insert into subject_programs(id,curriculum_framework_id,subject_id,grade_id,version_label,status)
      values (pg_temp.fid(84),pg_temp.fid(50),pg_temp.fid(52),pg_temp.fid(42),'Other','published');
  `+body.replaceAll('pg_temp.fid(51)','pg_temp.fid(52)').replaceAll('pg_temp.fid(83)','pg_temp.fid(84)')
    .replaceAll('SYN_','ALT_').replaceAll("'syn","'alt").replaceAll('doc,kind,authority',"doc,'alt_'||kind,authority")
    .replace("repeat('a',64)","repeat('c',64)")+`
    insert into runtime_builds(id,build_key,source_commit,implementation_manifest,notes)
      values(pg_temp.fid(205),'local',repeat('b',40),'{"synthetic":true}','Synthetic local runtime');
    insert into learning_model_configurations(model_key,version_label,configuration_kind,reference_curriculum_release_id,
      source_commit,configuration,deployment_manifest,notes)
      select release_key,'Fixture','baseline',id,repeat('b',40),'{"synthetic":true}','{"synthetic":true}',
        'Synthetic local binding' from curriculum_releases where release_key in ('syn','syn2','alt');
    insert into learning_model_runtime_bindings(binding_key,curriculum_release_id,unit_code,learning_model_configuration_id,
      runtime_build_id,status,notes)
      select m.model_key,u.curriculum_release_id,u.unit_code_snapshot,m.id,pg_temp.fid(205),'active','Synthetic local binding'
      from learning_model_configurations m join curriculum_release_units u on u.curriculum_release_id=m.reference_curriculum_release_id
      where m.model_key in ('syn','syn2','alt');
  `;
}

export function installScaleBase(sql){
  // Load both subjects together as part of the historic baseline, prior
  // to the Sprint 18 transition service, just like the two existing units.
  installBetaOnboarding(sql,programme());
  sql([
    ...['00-assignment-window','01-configuration','02-support','03-inbox','04-late-admission'].map(n=>sqlFile('19',n)),
    ...['00-profile','01-links'].map(n=>sqlFile('23',n)),
    ...['00-evidence','01-portability'].map(n=>sqlFile('24',n)),
    ...['00-bank','01-plans','02-work'].map(n=>sqlFile('24-5',n)),
    ...['00-context','01-ledger'].map(n=>sqlFile('25',n)),
  ].join('\n'));
  assert.equal(sql('select count(*) from learning_model_runtime_bindings where status=\'active\''),'3');
}

// Use separate bounded batches for registration, roster and diagnostic work.
// Seed the legacy school, then the equivalent reviewed mapping, then add work
// in the enabled year. This measures reporting, not the throughput of signup.
export function seedSchools(sql,first,last,regions){
  for(const n of [first,last,regions])assert.ok(Number.isSafeInteger(n)&&n>=1&&n<=1000);
  const current=`
    ${helpers}
    create temp table campus as
      select n,pg_temp.fid(10000+n) school,pg_temp.fid(20000+n) manager,pg_temp.fid(30000+n) academic_year,
        (n-1)%${regions} district
      from generate_series(${first},${last}) n;
    create temp table rooms as
      select *,pg_temp.fid(40000+k) teacher,pg_temp.fid(50000+k) teacher_membership,
        pg_temp.fid(60000+k) school_class,pg_temp.fid(70000+k) room,pg_temp.fid(80000+k) assignment,
        pg_temp.fid(51+section%2) subject,pg_temp.fid(83+section%2) program
      from (select *,n*4+section k from campus cross join generate_series(0,3) section) src;
    create temp table roster as
      select *,pg_temp.fid(1000000+j) learner,pg_temp.fid(2000000+j) student_membership,
        pg_temp.fid(3000000+j) invitation,pg_temp.fid(4000000+j) enrollment,pg_temp.fid(5000000+j) placement
      from (select *,k*25+seat j, seat*4+section slot from rooms cross join generate_series(0,24) seat) src;
  `;
  sql(current+`
    insert into auth.users(id,created_at,email_confirmed_at)
      select manager,now(),now() from campus union all select teacher,now(),now() from rooms
      union all select learner,now(),now() from roster;
    insert into schools(id,name,school_code,created_by)
      select school,'Synthetic school '||n,'SYN-'||n,manager from campus;
    insert into staff_account_provisioning(recipient_id,issued_by,kind,school_name,expires_at)
      select manager,pg_temp.fid(10),'school_admin','Synthetic school '||n,now()+interval '1 day' from campus;
    insert into staff_account_provisioning(recipient_id,issued_by,kind,school_id,subject_id,expires_at)
      select teacher,manager,'teacher',school,subject,now()+interval '1 day' from rooms;
    update profiles p set role=a.kind::user_role from staff_account_provisioning a
      where a.recipient_id=p.id and a.accepted_at is null;
    update staff_account_provisioning set accepted_at=now() where accepted_at is null;
    insert into institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by)
      select pg_temp.fid(90000+n),school,manager,'school_admin',now()-interval '1 year','active',manager from campus
      union all select teacher_membership,school,teacher,'teacher',now()-interval '1 year','active',manager from rooms
      union all select student_membership,school,learner,'student',now()-interval '1 year','active',manager from roster;
    insert into teacher_subject_authorizations(school_id,teacher_membership_id,subject_id,valid_from,status,created_by)
      select school,teacher_membership,subject,now()-interval '180 days','active',manager from rooms;
    insert into academic_years(id,school_id,label,starts_on,ends_on,status,created_by)
      select academic_year,school,'Current',current_date-30,current_date+300,'active',manager from campus;
    insert into classes(id,school_id,teacher_id,subject_id,grade_id,name,academic_year_id)
      select room,school,teacher,subject,pg_temp.fid(42),'Class '||k,academic_year from rooms;
    insert into teacher_assignments(id,school_id,academic_year_id,class_id,teacher_membership_id,subject_program_id,
        valid_from,valid_to,status,created_by)
      select assignment,school,academic_year,room,teacher_membership,program,
        now()-interval '1 day',now()+interval '180 days','active',manager from rooms;
    insert into institutional_invitations(id,school_id,academic_year_id,class_id,teacher_assignment_id,subject_program_id,
        recipient_user_id,invited_role,token_digest,issued_by,expires_at,used_at)
      select invitation,school,academic_year,room,assignment,program,learner,'student',
        encode(sha256(convert_to(j::text,'UTF8')),'hex'),manager,now()+interval '1 day',now() from roster;
    insert into institutional_class_enrollments(id,school_id,academic_year_id,class_id,student_membership_id,
        student_id,invitation_id,teacher_assignment_id,subject_program_id,created_by)
      select enrollment,school,academic_year,room,student_membership,learner,invitation,assignment,program,manager from roster;
    insert into private.school_classes(id,school_id,academic_year_id,grade_id,designation,created_by)
      select school_class,school,academic_year,pg_temp.fid(42),chr(65+section),manager from rooms;
    insert into private.subject_classrooms(class_id,school_id,academic_year_id,school_class_id,grade_id,subject_id,
        subject_program_id,creator_id,current_teacher_id,current_assignment_id,generated_title)
      select room,school,academic_year,school_class,pg_temp.fid(42),subject,program,teacher,teacher,assignment,'Class '||k from rooms;
    insert into private.school_placements(id,school_id,academic_year_id,school_class_id,student_id,student_membership_id,created_by)
      select placement,school,academic_year,school_class,learner,student_membership,manager from roster;
    insert into private.placement_subject_intents(school_id,academic_year_id,placement_id,subject_id,approved_by,
        legacy_enrollment_id,status,reason)
      select school,academic_year,placement,subject,manager,enrollment,'fulfilled',null from roster;
    insert into private.school_year_context(school_id,current_year_id,enabled)
      select school,academic_year,true from campus;
  `);
  sql(current+`
    insert into learning_sessions(student_id,unit_code,mode,status,planned_item_count,
        curriculum_release_id,assessment_blueprint_id,provenance_status)
      select r.learner,u.unit_code_snapshot,'diagnostic','active',2,b.curriculum_release_id,b.id,'exact'
      from roster r join assessment_blueprints b on
        ((r.slot < 30+10*(r.district%5) or r.slot>=90) and b.blueprint_key=case when r.section%2=0
          then 'syn_diagnostic' else 'alt_diagnostic' end) or (r.slot<10 and r.section%2=0 and b.blueprint_key='syn2_diagnostic')
      join curriculum_release_units u on u.unit_id=b.unit_id and u.curriculum_release_id=b.curriculum_release_id;
    update learning_sessions l set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
      from roster r where l.student_id=r.learner and r.slot<90;
  `);
}
