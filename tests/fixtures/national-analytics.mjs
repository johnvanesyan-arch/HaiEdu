// Synthetic schools for the disposable two-school rehearsal only. Each
// added school has ten primary placements. Five finish two practice sessions,
// one starts without finishing, and the others have no submitted work.
import {randomUUID} from 'node:crypto';
import {id} from './year-lifecycle-db.mjs';
import assert from 'node:assert/strict';

export async function seedMetrics(db,call,regionId,first=1){
  assert.ok(Number.isSafeInteger(first)&&first>=1&&first<=90);
  const schools=[first,first+1,first+2];
  const q=n=>"'"+id(n)+"'";
  const fields=(i,n)=>[i,n,70000+i,71000+i,72000+i,73000+i,74000+i,75000+i,76000+i,
    80000+10*i+n,81000+10*i+n,82000+10*i+n,83000+10*i+n];
  const roster=schools.flatMap(i=>Array.from({length:10},(_,n)=>{
    const [campus,seat,...ids]=fields(i,n);
    return '('+[campus,seat,...ids.map(q)].join(',')+')';
  }));
  await db.exec(`begin;
    create temporary table metrics_cohort(
      campus integer,seat integer,school uuid,yr uuid,group_id uuid,room uuid,assignment uuid,
      teacher uuid,staff uuid,student uuid,member_id uuid,place uuid,intent uuid) on commit drop;
    insert into metrics_cohort values ${roster.join(',')};
    create temporary table metrics_school on commit drop as select * from metrics_cohort where seat=0;
    insert into public.schools(id,name,school_code)
      select school,'Փորձնական դպրոց '||campus,'TEST26-'||campus from metrics_school;
    insert into public.academic_years(id,school_id,label,starts_on,ends_on,status,created_by)
      select yr,school,'Current',current_date-100,current_date+264,'active',${q(10)} from metrics_school;
    -- Register existing years before turning on the year context.
    set constraints year_cutover_185 immediate;
    insert into private.school_year_context(school_id,current_year_id,enabled)
      select school,yr,true from metrics_school;
    insert into auth.users(id)
      select teacher from metrics_school union all select student from metrics_cohort;
    insert into public.profiles(id,role) select teacher,'teacher' from metrics_school;
    insert into public.profiles(id,role) select student,'student' from metrics_cohort;
    insert into public.institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by)
      select staff,school,teacher,'teacher',current_date-99,'active',${q(10)} from metrics_school;
    insert into public.teacher_subject_authorizations(school_id,teacher_membership_id,subject_id,valid_from,created_by)
      select school,staff,${q(51)},current_date-98,${q(10)} from metrics_school;
    insert into private.school_classes(id,school_id,academic_year_id,grade_id,designation,created_by)
      select group_id,school,yr,${q(41)},'A',${q(10)} from metrics_school;
    insert into private.subject_classrooms(class_id,school_id,academic_year_id,school_class_id,grade_id,subject_id,
      subject_program_id,creator_id,current_teacher_id,current_assignment_id,generated_title)
      select room,school,yr,group_id,${q(41)},${q(51)},${q(81)},teacher,teacher,assignment,'Փորձնական դասարան'
      from metrics_school;
    insert into public.classes(id,school_id,academic_year_id,teacher_id,subject_id,grade_id,name,academic_year,is_active)
      select room,school,yr,teacher,${q(51)},${q(41)},'Փորձնական դասարան','Current',true from metrics_school;
    insert into public.teacher_assignments(id,school_id,academic_year_id,class_id,teacher_membership_id,
      subject_program_id,valid_from,valid_to,status,created_by)
      select assignment,school,yr,room,staff,${q(81)},current_date-97,current_date+260,'active',teacher
      from metrics_school;
    insert into public.institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by)
      select member_id,school,student,'student',current_date-90,'active',${q(10)} from metrics_cohort;
    insert into private.school_placements(id,school_id,academic_year_id,school_class_id,student_id,
      student_membership_id,created_by,created_at)
      select place,school,yr,group_id,student,member_id,${q(10)},current_date-88 from metrics_cohort;
    insert into private.placement_subject_intents(id,school_id,academic_year_id,placement_id,subject_id,
      status,reason,approved_by,created_at)
      select intent,school,yr,place,${q(51)},'fulfilled',null,${q(10)},current_date-86 from metrics_cohort;
    insert into public.institutional_class_enrollments(school_id,academic_year_id,class_id,student_membership_id,
      student_id,teacher_assignment_id,subject_program_id,placement_intent_id,status,valid_from,valid_to,created_by)
      select school,yr,room,member_id,student,assignment,${q(81)},intent,'active',current_date-85,
        current_date+250,${q(10)} from metrics_cohort;
    insert into public.learning_sessions(student_id,unit_code,mode,status,curriculum_release_id,
      assessment_blueprint_id,provenance_status,started_at,completed_at)
      select student,'sample','practice',case when seat<5 then 'completed' else 'active' end,
        ${q(381)},${q(606)},'exact',current_date-days_ago,
        case when seat<5 then current_date-days_ago+time '00:05' end
      from metrics_cohort cross join generate_series(1,2) days_ago
      where seat<5 or (seat=5 and days_ago=1);
    commit;`);
  for(const school of schools)await call(10,{op:'linkSchool',schoolId:id(70000+school),regionId,requestId:randomUUID()});
}
