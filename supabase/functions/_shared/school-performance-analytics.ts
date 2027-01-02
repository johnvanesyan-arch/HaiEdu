import { evidenceContract, evidenceContractKey } from "./analytics-evidence.mjs";
export type SchoolAnalyticsEnrollment = {
  id: string;
  student_id: string;
  school_id?: string; academic_year_id?: string; class_id?: string; teacher_assignment_id?: string; subject_program_id?: string;
  status?: string; valid_from?: string | null; valid_to?: string | null;
};

export type SchoolAnalyticsSession = {
  id: string;
  institutional_class_enrollment_id: string | null;
  student_id: string;
  curriculum_release_id: string | null;
  unit_code: string | null;
  mode: string;
  status: string;
  answered_count: number | null;
  correct_count: number | null;
  assessment_result: string | null;
  academic_context_status: string | null;
  started_at: string | null;
  completed_at: string | null;
  metadata?: any; governed_unit_id?: string; assessment_blueprint_id?: string; assessment_policy_binding_id?: string; learning_model_configuration_id?: string; academic_mastery_policy_id?: string; runtime_build_id?: string; provenance_status?: string; model_provenance_status?: string; runtime_provenance_status?: string;
  school_id?: string; academic_year_id?: string; class_id?: string; teacher_assignment_id?: string; subject_program_id?: string;
};

export type SchoolAnalyticsReviewSession = {
  id: string;
  learning_session_id: string;
  status: string;
  qualifying: boolean | null;
};

function uniqueById<T extends { id: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (!row?.id || seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

function percent(numerator: number, denominator: number): number | null {
  return denominator > 0 ? Math.round((numerator / denominator) * 1000) / 10 : null;
}

function latestIso(values: Array<string | null | undefined>): string | null {
  let latest: string | null = null;
  for (const value of values) {
    if (!value || Number.isNaN(Date.parse(value))) continue;
    if (!latest || Date.parse(value) > Date.parse(latest)) latest = value;
  }
  return latest;
}

function masteryContextKey(session: SchoolAnalyticsSession): string | null {
  if (!session.institutional_class_enrollment_id || !session.curriculum_release_id || !session.unit_code) return null;
  return [session.institutional_class_enrollment_id, session.curriculum_release_id, session.unit_code].join(":");
}

const DAY = 86_400_000;
const ACTIVITY_WEEKS = 8;
const RECENT_DAYS = 14;

// Counts of different pupils, never of attempts, and never a name or an id of a pupil.
// A week is a rolling window of seven days that ends now, so a Monday does not look empty.
function pupilActivity(enrollments: SchoolAnalyticsEnrollment[], sessions: SchoolAnalyticsSession[], now: number) {
  const isCurrent = (row: SchoolAnalyticsEnrollment) => (!row.status || row.status === "active")
    && (!row.valid_from || Date.parse(row.valid_from) <= now) && (!row.valid_to || Date.parse(row.valid_to) > now);
  const emptyWeeks = () => Array.from({ length: ACTIVITY_WEEKS }, () => new Set<string>());
  const times = (row: SchoolAnalyticsSession) => [row.started_at, row.completed_at]
    .map((value) => Date.parse(value ?? "")).filter((time) => Number.isFinite(time) && time <= now);
  // Weeks count the pupils of today, so a week is never larger than the class it is compared with.
  const addWeeks = (weeks: Set<string>[], students: Set<string>, row: SchoolAnalyticsSession) => {
    if (!students.has(row.student_id)) return;
    for (const time of times(row)) weeks[ACTIVITY_WEEKS - 1 - Math.floor((now - time) / (7 * DAY))]?.add(row.student_id);
  };
  const sizes = (weeks: Set<string>[]) => weeks.map((week) => week.size);

  const schoolStudents = new Set(enrollments.filter(isCurrent).map((row) => row.student_id));
  const schoolWeeks = emptyWeeks();
  const classes = new Map<string, any>();
  const classKey = (row: SchoolAnalyticsEnrollment) => row.class_id ? JSON.stringify([row.class_id, row.subject_program_id ?? null]) : null;
  const enrollmentClass = new Map<string, any>();
  for (const row of enrollments) {
    const key = classKey(row);
    if (!key) continue;
    const found = classes.get(key) ?? { classId: row.class_id, subjectProgramId: row.subject_program_id ?? null,
      students: new Set<string>(), participating: new Set<string>(), current: new Set<string>(), weeks: emptyWeeks(), units: new Map<string, any>() };
    found.students.add(row.student_id);
    if (isCurrent(row)) found.current.add(row.student_id);
    classes.set(key, found);
    enrollmentClass.set(row.id, found);
  }
  for (const row of sessions) {
    addWeeks(schoolWeeks, schoolStudents, row);
    const found = enrollmentClass.get(String(row.institutional_class_enrollment_id));
    if (!found) continue;
    found.participating.add(row.student_id);
    addWeeks(found.weeks, found.current, row);
    if (!row.unit_code) continue;
    const unit = found.units.get(row.unit_code) ?? { started: new Set<string>(), diagnostic: new Set<string>(),
      practice: new Set<string>(), attempted: new Set<string>(), passed: new Set<string>(), recent: new Set<string>(), latest: null };
    found.units.set(row.unit_code, unit);
    unit.started.add(row.student_id);
    unit.latest = latestIso([unit.latest, row.completed_at || row.started_at]);
    if (times(row).some((time) => now - time < RECENT_DAYS * DAY)) unit.recent.add(row.student_id);
    if (row.status !== "completed") continue;
    if (row.mode === "diagnostic" || row.mode === "practice") unit[row.mode].add(row.student_id);
    if (row.mode === "mastery_check") {
      unit.attempted.add(row.student_id);
      // A later attempt never adds a second pupil and never takes an earlier pass away.
      if (row.assessment_result === "passed") unit.passed.add(row.student_id);
    }
  }
  return {
    activity: {
      windowDays: 7,
      currentStudents: schoolStudents.size,
      weeks: sizes(schoolWeeks).map((students, index) => ({
        from: new Date(now - (ACTIVITY_WEEKS - index) * 7 * DAY).toISOString(),
        to: new Date(now - (ACTIVITY_WEEKS - 1 - index) * 7 * DAY).toISOString(), students,
      })),
    },
    classes: [...classes.values()].map((found) => ({
      classId: found.classId, subjectProgramId: found.subjectProgramId,
      students: found.students.size, participating: found.participating.size, currentStudents: found.current.size, weeks: sizes(found.weeks),
      units: [...found.units].map(([unitCode, unit]: [string, any]) => ({
        unitCode, started: unit.started.size, diagnosticCompleted: unit.diagnostic.size, practiceCompleted: unit.practice.size,
        checkAttempted: unit.attempted.size, checkPassed: unit.passed.size, recent: unit.recent.size, lastActivityAt: unit.latest,
      })),
    })),
  };
}

export function aggregateSchoolPerformanceAnalytics(args: {
  enrollments: SchoolAnalyticsEnrollment[];
  sessions: SchoolAnalyticsSession[];
  reviewSessions: SchoolAnalyticsReviewSession[];
  now?: number;
}) {
  const enrollments = uniqueById(args.enrollments ?? []);
  const enrollmentById = new Map(enrollments.map((row) => [row.id,row]));
  const enrolledStudentIds = new Set(enrollments.map((row) => row.student_id));
  const sessions = uniqueById(args.sessions ?? []).filter((row) =>
    row.academic_context_status === "exact"
    && Boolean(row.institutional_class_enrollment_id)
    && enrollmentById.get(String(row.institutional_class_enrollment_id))?.student_id === row.student_id
    && ["school_id","academic_year_id","class_id","teacher_assignment_id","subject_program_id"].every(key => {
      const enrollment = enrollmentById.get(String(row.institutional_class_enrollment_id)) as any;
      return enrollment?.[key] == null || enrollment[key] === (row as any)[key];
    }));
  const sessionById = new Map(sessions.map((row) => [row.id, row]));
  const completed = sessions.filter((row) => row.status === "completed");
  const participatingStudents = new Set(sessions.map((row) => row.student_id));

  const completedDiagnostics = completed.filter((row) => row.mode === "diagnostic");
  const diagnosedEnrollmentIds = new Set(completedDiagnostics
    .map((row) => row.institutional_class_enrollment_id)
    .filter((value): value is string => Boolean(value)));
  const contractGroups = new Map<string, any>();
  for (const session of completed) {
    const context = { schoolId: session.school_id ?? null, academicYearId: session.academic_year_id ?? null,
      classId: session.class_id ?? null, subjectProgramId: session.subject_program_id ?? null, unitCode: session.unit_code ?? null };
    // A saved result record that names its scoring-rule version keeps results of different
    // pass rules apart even when blueprint, binding and model are unchanged. Records without
    // one (every governed policy result and older legacy results) keep their existing grouping.
    const ruleVersion = typeof session.metadata?.assessmentResultReporting?.scoringRuleVersion === "string"
      ? session.metadata.assessmentResultReporting.scoringRuleVersion : null;
    const key = JSON.stringify([context, evidenceContractKey(session), ...(ruleVersion ? [ruleVersion] : [])]);
    const group = contractGroups.get(key) ?? { contract: evidenceContract(session), context, mode: session.mode, ruleVersion, sessions: 0, answered: 0, correct: 0, masteryPassed: 0, reportingGroups: [] as any[], passScore: null as any, lastActivityAt: null as string | null };
    group.sessions++; group.answered += Number(session.answered_count ?? 0); group.correct += Number(session.correct_count ?? 0);
    group.lastActivityAt = latestIso([group.lastActivityAt, session.completed_at || session.started_at]);
    if (session.assessment_result === "passed") group.masteryPassed++;
    const report=session.metadata?.assessmentResultReporting;
    if (['haiedu-assessment-result-v2','haiedu-assessment-result-v3'].includes(report?.schemaVersion)) {
      for (const row of report.groups) {
        let aggregate=group.reportingGroups.find((g:any)=>g.key===row.key);
        if (!aggregate) { aggregate={key:row.key,label:row.label,skillIds:row.skillIds,determinesPass:row.determinesPass,correct:0,answered:0}; group.reportingGroups.push(aggregate); }
        aggregate.correct+=row.correct; aggregate.answered+=row.answered;
        if(report.schemaVersion==='haiedu-assessment-result-v3') { aggregate.earned=(aggregate.earned??0)+row.earned;aggregate.possible=(aggregate.possible??0)+row.possible; }
      }
      if(report.score) { group.passScore ??= {correct:0,answered:0};group.passScore.correct+=report.score.correct;group.passScore.answered+=report.score.answered; }
      if(report.score && report.schemaVersion==='haiedu-assessment-result-v3') { group.passScore.earned=(group.passScore.earned??0)+report.score.earned;group.passScore.possible=(group.passScore.possible??0)+report.score.possible; }
    }
    contractGroups.set(key,group);
  }
  const comparableDiagnostics = new Set(completedDiagnostics.map(row => evidenceContractKey(row))).size === 1
    && completedDiagnostics.every(row => row.assessment_blueprint_id && row.learning_model_configuration_id);
  const diagnosticAnswered = completedDiagnostics.reduce((sum, row) => sum + Number(row.answered_count ?? 0), 0);
  const diagnosticCorrect = completedDiagnostics.reduce((sum, row) => sum + Number(row.correct_count ?? 0), 0);

  const completedMastery = completed.filter((row) => row.mode === "mastery_check");
  const attemptedMasteryContexts = new Set<string>();
  const passedMasteryContexts = new Set<string>();
  for (const session of completedMastery) {
    const key = masteryContextKey(session);
    if (!key) continue;
    attemptedMasteryContexts.add(key);
    if (session.assessment_result === "passed") passedMasteryContexts.add(key);
  }

  const reviews = uniqueById(args.reviewSessions ?? []).filter((row) =>
    row.status === "completed" && sessionById.get(row.learning_session_id)?.mode === "chapter_review");
  const reviewStudentIds = new Set(reviews
    .map((row) => sessionById.get(row.learning_session_id)?.student_id)
    .filter((value): value is string => Boolean(value)));
  const qualifyingReviews = reviews.filter((row) => row.qualifying === true);

  return {
    enrollment: {
      students: enrolledStudentIds.size,
      contexts: enrollments.length,
    },
    participation: {
      students: participatingStudents.size,
      rate: percent(participatingStudents.size, enrolledStudentIds.size),
    },
    diagnostic: {
      completedContexts: diagnosedEnrollmentIds.size,
      eligibleContexts: enrollments.length,
      completionRate: percent(diagnosedEnrollmentIds.size, enrollments.length),
      averageAccuracy: comparableDiagnostics ? percent(diagnosticCorrect, diagnosticAnswered) : null,
      comparability: comparableDiagnostics ? "same_original_contract" : "separate_original_contracts",
      answeredQuestions: diagnosticAnswered,
    },
    mastery: {
      attemptedContexts: attemptedMasteryContexts.size,
      passedContexts: passedMasteryContexts.size,
      passRate: percent(passedMasteryContexts.size, attemptedMasteryContexts.size),
    },
    chapterReview: {
      completedSessions: reviews.length,
      qualifyingSessions: qualifyingReviews.length,
      students: reviewStudentIds.size,
    },
    evidenceGroups: [...contractGroups.values()].map(group => ({...group, accuracy: group.contract.blueprintId && group.contract.modelId ? percent(group.correct,group.answered) : null})),
    comparability: "separate_original_contracts",
    ...pupilActivity(enrollments, sessions, args.now ?? Date.now()),
    evidence: {
      exactSessions: sessions.length,
      completedSessions: completed.length,
      lastActivityAt: latestIso(sessions.map((row) => row.completed_at || row.started_at)),
    },
  };
}
