// A disposable school per test or local demo. Requests go through the actual
// year command adapter and one service-role transaction per call.
import { readFileSync } from 'node:fs';
import { yearCommand } from '../../supabase/releases/sprint-18-5/year-commands.mjs';
import { database, id } from './year-lifecycle-db.mjs';
import { classroomSQL } from './year-classrooms-db.mjs';

const sql = name => readFileSync('supabase/releases/sprint-18-5/' + name + '.sql', 'utf8');
const uuid = n => "'" + id(n) + "'";
const people = [
  'Լուսինե Սարգսյան', 'Սուրեն Հովսեփյան', 'Անահիտ Մկրտչյան',
  'Հայկ Գրիգորյան', 'Մերի Մանուկյան', 'Անի Կարապետյան',
  'Դավիթ Հարությունյան', 'Նարե Պետրոսյան', 'Արամ Վարդանյան',
];

// Model the prior school year before installing the current-year write guards.
export const historySQL = `
insert into public.grades values (${uuid(40)},6,'6-րդ դասարան');
insert into public.subject_programs(id,subject_id,grade_id,status)
  values (${uuid(80)},${uuid(51)},${uuid(40)},'archived');
insert into public.academic_years(id,school_id,label,starts_on,ends_on,status,created_by,created_at)
  values (${uuid(30)},${uuid(1)},'Նախորդ',current_date-465,current_date-101,'closed',${uuid(11)},current_date-465);
insert into private.school_classes(id,school_id,academic_year_id,grade_id,designation,created_by,created_at)
  values (${uuid(60)},${uuid(1)},${uuid(30)},${uuid(40)},'A',${uuid(11)},current_date-465);
insert into private.school_placements(id,school_id,academic_year_id,school_class_id,student_id,
    student_membership_id,created_by,created_at,ended_at)
  values (${uuid(70)},${uuid(1)},${uuid(30)},${uuid(60)},${uuid(16)},${uuid(26)},${uuid(11)},current_date-465,current_date-100);
insert into private.placement_subject_intents(school_id,academic_year_id,placement_id,subject_id,status,reason,created_at)
  values (${uuid(1)},${uuid(30)},${uuid(70)},${uuid(51)},'ended',null,current_date-465);
insert into public.classes(id,school_id,academic_year_id,teacher_id,subject_id,grade_id,name,is_active,created_at)
  values (${uuid(1001)},${uuid(1)},${uuid(30)},${uuid(13)},${uuid(51)},${uuid(40)},'Մաթեմատիկա · 6A',false,current_date-465);
insert into public.teacher_assignments(id,school_id,academic_year_id,class_id,teacher_membership_id,subject_program_id,
    valid_from,valid_to,status,created_by,created_at,ended_by,end_reason)
  values (${uuid(1002)},${uuid(1)},${uuid(30)},${uuid(1001)},${uuid(23)},${uuid(80)},
    current_date-465,current_date-100,'ended',${uuid(13)},current_date-465,${uuid(11)},'year_end');
`;

export const labelsSQL = `
update public.schools set name=case when id=${uuid(1)} then '«Արև» դպրոց' else '«Լույս» դպրոց' end;
update public.subjects set name_hy=case when id=${uuid(51)} then 'Մաթեմատիկա' else 'Բնագիտություն' end;
update public.grades set label_hy=grade_number||'-րդ դասարան';
update public.academic_years set label=extract(year from starts_on)::int||'–'||(extract(year from starts_on)::int+1);
update public.classes c set academic_year=y.label from public.academic_years y where y.id=c.academic_year_id;
`;

// The subject-classroom link is introduced by 03-classrooms.
export const historyLinkSQL = `
insert into private.subject_classrooms(class_id,school_id,academic_year_id,school_class_id,grade_id,subject_id,
    subject_program_id,creator_id,current_teacher_id,current_assignment_id,generated_title)
  select c.id,c.school_id,c.academic_year_id,${uuid(60)},c.grade_id,c.subject_id,a.subject_program_id,
    c.teacher_id,c.teacher_id,a.id,c.name
  from public.classes c join public.teacher_assignments a on a.class_id=c.id where c.id=${uuid(1001)};
`;

function identity(n) {
  if (!Number.isInteger(n) || n < 11 || n > 19) return null;
  return { actorId: id(n), sessionId: id(n + 100), role: n < 13 ? 'school_admin' : n < 16 ? 'teacher' : 'student' };
}

export function serviceRpc(db) {
  return async (name, args) => {
    const names = Object.keys(args);
    if ((!/^service_(?:[a-z_]+_185|learner_(?:profile|links)_23|staff_evidence_24|intervention_245|ai_(?:context|ledger)_25|learner_export_24|national_26|beta_(?:configuration|support|inbox)_19)$/.test(name) && !['service_validate_active_session','service_reserve_session_rate_budgets'].includes(name)) || !names.every(key => /^p_[a-z_]+$/.test(key))) {
      throw new Error('Unexpected year service signature');
    }
    const params = names.map((key, i) => key + ' => $' + (i + 1)).join(',');
    const values = names.map(key => ['p_choices','p_command','p_selector','p_costs','p_fields'].includes(key) ? JSON.stringify(args[key]) : args[key]);
    try {
      const data = await db.transaction(async tx => {
        await tx.exec('set local role service_role');
        const { rows } = await tx.query('select public.' + name + '(' + params + ') v', values);
        return rows[0].v;
      });
      return { data };
    } catch (error) {
      return { error };
    }
  };
}

async function seedConflict(command, rpc) {
  async function run(n, action, params) {
    const result = await command(n, { action, schoolId: id(1), ...params });
    if (result.status !== 200) throw new Error('Cannot seed ' + action + ' with ' + result.error);
    return result.data;
  }
  const target = { yearId: id(31), programmeId: id(81), designation: 'A' };
  const room = await run(13, 'createClassroom', target);
  if (room.status !== 'created') throw new Error('Expected a new classroom');
  // Run the worker explicitly. Only maths has a classroom at this point.
  for (const subject of [51, 52]) {
    await run(11, 'approveSubject', { placementId: id(71), subjectId: id(subject) });
    const { data, error } = await rpc('service_reconcile_placement_subjects_185', {
      p_school: id(1), p_year: id(31), p_school_class: id(61), p_subject: id(subject), p_limit: 50,
    });
    if (error) throw error;
    if (data.checked !== 1 || data.enrolled !== Number(subject === 51) || data.pending !== (subject === 52)) {
      throw new Error('Unexpected enrollment fixture state');
    }
  }
  const claim = await run(14, 'createClassroom', target);
  if (claim.status !== 'conflict') throw new Error('Expected a competing teacher claim');
}

export async function yearBrowserBackend({ history = true, conflict = true } = {}) {
  const db = await database();
  try {
    await db.exec((history ? historySQL : '') + labelsSQL);
    for (const [index, name] of people.entries()) {
      await db.query('update public.profiles set display_name=$1 where id=$2', [name, id(index + 11)]);
    }
    await db.exec(sql('02-progression') + sql('02-setup') + classroomSQL +
      sql('04-enrollment') + sql('05-year-context') + sql('06-workspace'));
    await db.exec(`
      update public.units set title_hy='Առաջին բաժին';
      update public.curriculum_release_units set title_hy_snapshot='Առաջին բաժին';`);
    if (history) await db.exec(historyLinkSQL);
    const rpc = serviceRpc(db);
    const command = (actorNumber, body) => yearCommand(identity(actorNumber), body, rpc);
    if (conflict) await seedConflict(command, rpc);
    return { db, command, close: () => db.close() };
  } catch (error) {
    await db.close();
    throw error;
  }
}

// One completed diagnostic for the original assignment. The same evidence
// must remain attached to that assignment through handover and rollover.
export async function seedYearDiagnostic(db) {
  await db.exec(`
    insert into assessment_blueprints values ('${id(601)}','${id(381)}','${id(281)}','diagnostic');
    insert into learning_sessions(id,student_id,school_id,academic_year_id,class_id,teacher_assignment_id,
      subject_program_id,institutional_class_enrollment_id,academic_context_status,curriculum_release_id,
      assessment_blueprint_id,provenance_status,unit_code,governed_unit_id,mode,status,started_at,completed_at)
    select '${id(602)}',e.student_id,e.school_id,e.academic_year_id,e.class_id,e.teacher_assignment_id,
      e.subject_program_id,e.id,'exact','${id(381)}','${id(601)}','exact','sample','${id(281)}','diagnostic',
      'completed',clock_timestamp(),clock_timestamp() from institutional_class_enrollments e where e.status='active' and e.student_id='${id(16)}' and e.subject_program_id='${id(81)}';`);
}
