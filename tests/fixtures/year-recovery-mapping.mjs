// School 3 predates the rollout. Two students have the same display name.
// Only one has an existing invitation-backed seat. Its scope must not change.
import {id} from './year-lifecycle-db.mjs';

const uuid = n => "'"+id(n)+"'";
const ids = (...numbers) => numbers.map(uuid).join(',');
export const legacySchool = `
  insert into schools values (${uuid(3)},'School three','THREE');
  ${['school_admin','student','teacher','student'].map((role,index)=>{
    const actor=301+index;
    return `
      insert into auth.users(id) values (${uuid(actor)});
      insert into auth.sessions(id,user_id,aal) values (${ids(actor+100,actor)},'aal2');
      insert into profiles(id,role,display_name) values (${uuid(actor)},'${role}','Synthetic');
      insert into institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by)
        values (${ids(actor+200,3,actor)},'${role}',current_date-70,'active',${uuid(301)});`;
  }).join('')}
  insert into academic_years(id,school_id,label,starts_on,ends_on,status,created_by)
    values (${ids(35,3)},'Current',current_date-100,current_date+264,'active',${uuid(301)});
  insert into teacher_subject_authorizations(id,school_id,teacher_membership_id,subject_id,status,valid_from,created_by)
    values (${ids(306,3,503,51)},'active',current_date-50,${uuid(301)});
  insert into classes(id,school_id,academic_year_id,teacher_id,subject_id,grade_id,name,academic_year,created_at)
    values (${ids(305,3,35,303,51,41)},'Legacy title','Current',current_date-20);
  insert into teacher_assignments(id,school_id,academic_year_id,class_id,teacher_membership_id,subject_program_id,
    valid_from,valid_to,status,created_by)
    values (${ids(307,3,35,305,503,81)},current_date-20,current_date+264,'active',${uuid(303)});
  insert into institutional_invitations(id,school_id,academic_year_id,class_id,teacher_assignment_id,
    subject_program_id,recipient_user_id,invited_role,token_digest,issued_by,expires_at,used_at)
    values (${ids(308,3,35,305,307,81,302)},'student',repeat('a',64),${uuid(301)},now()+interval '1 day',now());
  insert into institutional_class_enrollments(id,school_id,academic_year_id,class_id,student_membership_id,
    student_id,invitation_id,created_by,teacher_assignment_id,subject_program_id)
    values (${ids(309,3,35,305,502,302,308,301,307,81)});
`;

export const manifest = {
  evidenceId:id(310),
  groups:[{id:id(311),gradeId:id(41),designation:'B'}],
  rooms:[{classId:id(305),groupId:id(311),assignmentId:id(307),creatorId:id(303)}],
  placements:[302,304].map(n=>({id:id(n+10),studentId:id(n),membershipId:id(n+200),groupId:id(311)})),
};
