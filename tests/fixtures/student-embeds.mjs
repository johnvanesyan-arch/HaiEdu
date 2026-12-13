// Minimal to-one embeddings for the in-memory student service tests.
// Match the compound keys too. Missing related rows must remain null.
export function studentEmbeds(tables, table, row, columns) {
  const byId = (name, id) => tables[name]?.find(item => item.id === id) ?? null;
  const schoolRow = (name, id) => {
    const item = byId(name, id);
    return item && item.school_id === row.school_id ? item : null;
  };
  const withLabels = record => record && ({
    ...record, subject: byId('subjects', record.subject_id), grade: byId('grades', record.grade_id),
  });
  if (table === 'curriculum_release_units' && columns.includes('release:')) {
    return { ...row, release: byId('curriculum_releases', row.curriculum_release_id), unit: byId('units', row.unit_id) };
  }
  if (!columns.includes('klass:')) return row;
  const legacy = table === 'class_memberships';
  const klass = byId('classes', row.class_id);
  const matches = legacy || (klass?.school_id === row.school_id && klass?.academic_year_id === row.academic_year_id);
  if (!columns.includes('assignment:')) return { ...row, klass: matches ? withLabels(klass) : null };
  const assignment = byId('teacher_assignments', row.teacher_assignment_id);
  const teacherMembership = schoolRow('institutional_memberships', assignment?.teacher_membership_id);
  return {
    ...row,
    student: byId('profiles', row.student_id),
    membership: schoolRow('institutional_memberships', row.student_membership_id),
    klass: klass && matches ? { ...klass, year: schoolRow('academic_years', klass.academic_year_id) } : null,
    assignment: assignment && { ...assignment, teacherMembership: teacherMembership && {
      ...teacherMembership, teacher: byId('profiles', teacherMembership.person_id),
    } },
    programme: withLabels(byId('subject_programs', row.subject_program_id)),
  };
}

// The SQL bridge normally accepts flat column lists. Compile just the to-one
// projections used by student reads, without accepting arbitrary SQL fragments.
const relationships = {
  'institutional_class_enrollments:profiles!student_id': ['student_id'],
  'institutional_class_enrollments:institutional_memberships!institutional_enrollment_membership': ['student_membership_id','school_id'],
  'institutional_class_enrollments:classes!institutional_enrollment_class': ['class_id','school_id','academic_year_id'],
  'institutional_class_enrollments:teacher_assignments!teacher_assignment_id': ['teacher_assignment_id'],
  'institutional_class_enrollments:subject_programs!subject_program_id': ['subject_program_id'],
  'teacher_assignments:institutional_memberships!teacher_assignment_membership': ['teacher_membership_id','school_id'],
  'institutional_memberships:profiles!person_id': ['person_id'],
  'classes:academic_years!classes_academic_year_school_fkey': ['academic_year_id','school_id'],
  'subject_programs:subjects!subject_id': ['subject_id'],
  'subject_programs:grades!grade_id': ['grade_id'],
  'curriculum_release_units:curriculum_releases!curriculum_release_id': ['curriculum_release_id'],
  'curriculum_release_units:units!unit_id': ['unit_id'],
  'class_memberships:classes!class_id': ['class_id'],
  'classes:subjects!subject_id': ['subject_id'],
  'classes:grades!grade_id': ['grade_id'],
};
export function studentSqlProjection(table, columns) {
  let remaining=columns.replace(/\s/g,'');
  function fields(parent, alias) {
    const sql=[];
    do {
      const part=remaining.match(/^([a-zA-Z_][a-zA-Z_0-9]*)(?::([a-z_]+)!([a-z_]+)\()?/);
      if (!part) throw Error('Invalid fixture projection');
      const [prefix,key,child,hint]=part;
      remaining=remaining.slice(prefix.length);
      if (!child) sql.push(`${alias}."${key}"`);
      else {
        const keys=relationships[`${parent}:${child}!${hint}`];
        if (!keys) throw Error('Unknown fixture relationship');
        const nested=fields(child,`"${key}"`);
        if (!remaining.startsWith(')')) throw Error('Unclosed fixture projection');
        remaining=remaining.slice(1);
        const where=keys.map((k,i)=>`"${key}".${i?k:'id'}=${alias}.${k}`).join(' and ');
        sql.push(`(select to_jsonb(embedded) from (select ${nested} from ${child} as "${key}" where ${where}) embedded) as "${key}"`);
      }
      if (!remaining.startsWith(',')) break;
      remaining=remaining.slice(1);
    } while(true);
    return sql.join(',');
  }
  const sql=fields(table,table);
  if (remaining) throw Error('Unexpected fixture projection suffix');
  return sql;
}
