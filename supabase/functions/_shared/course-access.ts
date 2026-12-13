export type StudentCourseEntitlement = {
  classId: string;
  className: string;
  academicYear: string | null;
  joinedAt: string;
  subjectId: string;
  subjectCode: string;
  subjectNameHy: string;
  gradeId: string;
  gradeNumber: number;
  gradeLabelHy: string;
};

export const PHYSICS_7_SCOPE = {
  subjectCode: "physics",
  gradeNumber: 7,
} as const;

// Read class metadata in each membership snapshot. The same to-one joins
// apply to both enrollment models, including the legacy class fallback.
const classFields = `
  id,name,academic_year,is_active,subject_id,grade_id,
  subject:subjects!subject_id(id,code,name_hy),
  grade:grades!grade_id(id,grade_number,label_hy)`;

export async function getStudentCourseEntitlements(
  admin: any,
  studentId: string,
): Promise<StudentCourseEntitlement[]> {
  const now = new Date().toISOString();
  const [institutionalResult, legacyResult] = await Promise.all([
    admin
      .from("institutional_class_enrollments")
      .select(`class_id,valid_from,klass:classes!institutional_enrollment_class(${classFields})`)
      .eq("student_id", studentId)
      .eq("status", "active")
      .lte("valid_from", now)
      .or(`valid_to.is.null,valid_to.gt.${now}`)
      .order("valid_from", { ascending: false }),
    admin
      .from("class_memberships")
      .select(`class_id,joined_at,klass:classes!class_id(${classFields})`)
      .eq("student_id", studentId)
      .order("joined_at", { ascending: false }),
  ]);

  if (institutionalResult.error) {
    throw new Error(`institutional_enrollments_unavailable:${institutionalResult.error.message}`);
  }
  if (legacyResult.error) {
    throw new Error(`class_memberships_unavailable:${legacyResult.error.message}`);
  }

  // Institutional membership wins. Rows are newest first within each source.
  const courses = new Map<string, StudentCourseEntitlement>();
  for (const membership of [...(institutionalResult.data ?? []), ...(legacyResult.data ?? [])]) {
    const klass = membership.klass;
    if (!klass || klass.is_active !== true || klass.id !== membership.class_id || courses.has(klass.id)) continue;
    const { subject, grade } = klass;
    if (!subject || !grade || subject.id !== klass.subject_id || grade.id !== klass.grade_id) continue;

    courses.set(klass.id, {
      classId: String(klass.id),
      className: String(klass.name),
      academicYear: klass.academic_year ? String(klass.academic_year) : null,
      joinedAt: String(membership.valid_from ?? membership.joined_at),
      subjectId: String(subject.id),
      subjectCode: String(subject.code),
      subjectNameHy: String(subject.name_hy),
      gradeId: String(grade.id),
      gradeNumber: Number(grade.grade_number),
      gradeLabelHy: String(grade.label_hy),
    });
  }
  return [...courses.values()];
}

export async function hasCourseAccess(
  admin: any,
  studentId: string,
  subjectCode: string,
  gradeNumber: number,
): Promise<boolean> {
  const entitlements = await getStudentCourseEntitlements(admin, studentId);
  return entitlements.some((course) =>
    course.subjectCode === subjectCode && course.gradeNumber === gradeNumber
  );
}

export async function hasPhysics7Access(admin: any, studentId: string): Promise<boolean> {
  return hasCourseAccess(admin, studentId, PHYSICS_7_SCOPE.subjectCode, PHYSICS_7_SCOPE.gradeNumber);
}
