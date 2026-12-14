// Disposable pre-rollout school, independent class roster, one accepted invite,
// two same-name rooms, a separate school and an unbound historical record.
import {readFileSync} from 'node:fs';
import {fixtureSQL,id} from './year-lifecycle-db.mjs';
import {classroomSQL} from './year-classrooms-db.mjs';
const q=n=>"'"+id(n)+"'";
const candidate=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
export const inventory=candidate('00-legacy-inventory');
export const mappingFixture=fixtureSQL+`
  delete from private.school_class_continuations where school_id=${q(1)};
  delete from private.school_placements where school_id=${q(1)};
  delete from private.school_classes where school_id=${q(1)};
  delete from private.school_year_context where school_id=${q(1)};
  alter table learning_sessions add column institutional_class_enrollment_id uuid,
    add column teacher_assignment_id uuid,add column subject_program_id uuid,
    add column academic_context_status text default 'unbound_legacy';
  insert into classes(id,school_id,academic_year_id,teacher_id,grade_id,subject_id,name)
    values (${q(404)},null,null,${q(13)},${q(41)},${q(51)},'Legacy name');
  ${[401,402].map(n=>`
  insert into classes(id,school_id,academic_year_id,teacher_id,grade_id,subject_id,name)
    values (${q(n)},${q(1)},${q(31)},${q(13)},${q(41)},${q(51)},'Legacy name');
  insert into teacher_assignments(id,school_id,academic_year_id,class_id,teacher_membership_id,
      subject_program_id,status,valid_from,valid_to,created_by)
    values (${q(n+10)},${q(1)},${q(31)},${q(n)},${q(23)},${q(81)},'active',
      now()-interval '1 day',current_date+265,${q(11)});`).join('')}
  insert into institutional_invitations(id,school_id,academic_year_id,class_id,teacher_assignment_id,
      subject_program_id,recipient_user_id,invited_role,token_digest,issued_by,expires_at,used_at)
    values(${q(420)},${q(1)},${q(31)},${q(401)},${q(411)},${q(81)},${q(16)},'student',
      repeat('1',64),${q(11)},now()+interval '1 day',now());
  insert into institutional_class_enrollments(id,school_id,academic_year_id,class_id,student_membership_id,
      student_id,invitation_id,created_by,teacher_assignment_id,subject_program_id)
    values(${q(421)},${q(1)},${q(31)},${q(401)},${q(26)},${q(16)},${q(420)},${q(11)},${q(411)},${q(81)});
  insert into learning_sessions(id,student_id,mode,status) values (${q(431)},${q(17)},'practice','completed');
  insert into learning_sessions(id,student_id,mode,status,school_id,academic_year_id,class_id,teacher_assignment_id,
    subject_program_id,institutional_class_enrollment_id,academic_context_status)
    values(${q(432)},${q(16)},'practice','completed',${q(1)},${q(31)},${q(401)},${q(411)},${q(81)},${q(421)},'bound');
`+candidate('02-progression')+candidate('02-setup')+classroomSQL+candidate('04-enrollment')+
  candidate('05-year-context')+candidate('06-workspace')+candidate('08-legacy-mapping');
export const manifest={
  evidenceId:id(600),
  groups:['A','B'].map((designation,i)=>({id:id(61+i),gradeId:id(41),designation})),
  rooms:[401,402].map((n,i)=>({classId:id(n),groupId:id(61+i),assignmentId:id(n+10),creatorId:id(13)})),
  placements:[16,17,18].map(n=>({id:id(n+55),studentId:id(n),membershipId:id(n+10),groupId:id(n===17?62:61)})),
};
