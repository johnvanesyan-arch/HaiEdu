import {teacherClassLabels} from "../_shared/classroom-reference.mjs";
import { schoolYearAccess } from "../_shared/year-access.mjs";
import { dashboardTextHy } from "../_shared/dashboard-copy.hy.mjs";
import { enforceRateBudget } from "../_shared/rate-budget.mjs";
import {verifyTeacherReadIdentity} from '../_shared/teacher-read-identity.mjs';
import {isTeacherWorkspaceRequest} from '../_shared/teacher-workspace-request.mjs';
import {readBatchedTeacherDashboard,TeacherDashboardReadError} from '../_shared/teacher-dashboard-batch.ts';
import { loadInitialDiagnostics } from "../_shared/initial-diagnostic.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.118.0";
import { hasActiveLiveSession } from "../_shared/auth.ts";
import { resolveActiveCurriculumRelease } from "../_shared/curriculum-release.ts";
import { getInstitutionalTeacherDashboard } from "../_shared/institutional-teacher-dashboard.ts";
import { AcademicContextDenied, resolveAuthorizedTeacherAcademicContext, type TeacherAcademicSelection } from "../_shared/academic-context.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "600",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Expose-Headers": "Server-Timing",
};
const UNIT_CODE = "PHY7-U01";
const MASTERY_THRESHOLD = 0.72;

function json(body: unknown, status = 200, timings = "") {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control":"no-store", ...(timings ? {"Server-Timing":timings} : {}) } });
}

function fallbackName(id: string) {
  return dashboardTextHy.unnamedStudent(id.slice(0, 6).toUpperCase());
}

// Reuse only the stateless service client/public JWKS cache; no user/session or authorization cache.
let readAdmin: SupabaseClient | null = null;
Deno.serve(async (req) => {
  const started=Date.now();
  try {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const authHeader = req.headers.get("Authorization");
    if (!supabaseUrl || !serviceRoleKey) return json({ error: "server_not_configured" }, 500);
    if (!authHeader) return json({ error: "unauthorized" }, 401);

    let requestBody: { selection?: Partial<TeacherAcademicSelection>; readMode?: string; classId?: string; assignmentId?: string; archive?: boolean; offset?: number; search?: string; workspace?: unknown } = {};
    try { requestBody = await req.json(); } catch { /* an empty body uses the default authorized unit */ }
    const admin = readAdmin ??= createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const token = authHeader.replace(/^Bearer\s+/i, "");
    const authStarted=Date.now();
    const identity=await verifyTeacherReadIdentity(admin,token,supabaseUrl);
    const userData={user:identity};
    const authDuration=Date.now()-authStarted;
    if(!userData?.user)return json({error:'unauthorized'},401);
    const rateDenied = await enforceRateBudget(req, admin, userData.user.id, token, "get-teacher-dashboard");
    if (rateDenied) return rateDenied;

    if(!requestBody||typeof requestBody!=='object'||Array.isArray(requestBody))return json({error:'invalid_dashboard_request'},400);
    const readMode=requestBody.readMode ?? "full";
    if(requestBody.workspace!==undefined&&(readMode!=='directory'||requestBody.archive===true||(requestBody.offset!==undefined&&requestBody.offset!==0)||(typeof requestBody.search==='string'&&requestBody.search.trim()!=='')||!isTeacherWorkspaceRequest(requestBody.workspace)))return json({error:'invalid_dashboard_request'},400);
    if (!["full","directory","class"].includes(readMode) ||
      (requestBody.classId !== undefined && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestBody.classId)) ||
      (requestBody.assignmentId !== undefined && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestBody.assignmentId)) ||
      (readMode==="class" && !requestBody.classId && !requestBody.selection?.assignmentId) ||
      (requestBody.offset !== undefined && (!Number.isInteger(requestBody.offset) || requestBody.offset<0 || requestBody.offset>100000)) ||
      (requestBody.archive !== undefined && typeof requestBody.archive!=="boolean") ||
      (requestBody.search !== undefined && (typeof requestBody.search!=="string" || requestBody.search.length>120))) return json({error:"invalid_dashboard_request"},400);
    const rawSelection = requestBody.selection;
    const hasSelection = Boolean(rawSelection?.assignmentId || rawSelection?.curriculumReleaseId || rawSelection?.unitId);
    if (hasSelection && (!rawSelection?.assignmentId || !rawSelection.curriculumReleaseId || !rawSelection.unitId)) {
      return json({ error: "academic_selection_incomplete" }, 400);
    }
    const selection = hasSelection ? rawSelection as TeacherAcademicSelection : null;

    const teacherId = userData.user.id;
    // Opening a class or archive directly also bootstraps the dashboard.
    // Later search and pagination requests do not replace that bootstrap.
    const dashboardResponse = async (body: any, status: number, timings: string) => {
      if (body.institutionalTeacher && body.classes?.length) {
        body = {...body, classes:await teacherClassLabels(body.classes)};
      }
      if (body.institutionalTeacher && !requestBody.offset && !requestBody.search?.trim() && Deno.env.get("HAIEDU_SCHOOL_YEAR_MODE") === "v1") {
        const access = await schoolYearAccess(admin,token,teacherId);
        if (!access) return json({error:"teacher_dashboard_unavailable"},503);
        return json({...body,...access},status,timings);
      }
      return json(body,status,timings);
    };
    if(readMode==='directory'||readMode==='class'){
      try{
        const dataStarted=Date.now();
        const result=await readBatchedTeacherDashboard(admin,teacherId,token,{...requestBody,selection,readMode});
        if(result)return dashboardResponse(result,200,`auth;dur=${authDuration},data;dur=${Date.now()-dataStarted},total;dur=${Date.now()-started}`);
      }catch(error){
        if(error instanceof TeacherDashboardReadError)return json({error:error.message},error.status);
        if(error instanceof AcademicContextDenied || (error as {message?: unknown} | null)?.message==='academic_context_unavailable')return json({error:'academic_context_unavailable'},403);
        console.error('batched-teacher-dashboard',error);return json({error:'teacher_dashboard_unavailable'},503);
      }
    }
    if (!(await hasActiveLiveSession(admin, token, userData.user.id))) return json({ error: "account_or_session_inactive" }, 403);

    const { data: teacherProfile } = await admin.from("profiles").select("id, role, display_name").eq("id", teacherId).maybeSingle();
    if (!teacherProfile || teacherProfile.role !== "teacher") {
      return json({ error: "teacher_role_required" }, 403);
    }


    // Keep a school teacher out of the legacy, schoolless class and evidence
    // path until institutional classes have an authorized academic context.
    const { data: schoolMemberships, error: membershipError } = await admin
      .from("institutional_memberships").select("id")
      .eq("person_id", teacherId).eq("role", "teacher").limit(1);
    if (membershipError) return json({ error: "teacher_membership_check_failed" }, 503);
    if(readMode==="directory") {
      const dataStarted=Date.now();
      const result=await admin.rpc("service_teacher_class_directory",{p_actor:teacherId,p_archive:requestBody.archive??false,p_offset:requestBody.offset??0,p_search:requestBody.search?.trim()??""});
      if(result.error)return json({error:"teacher_directory_unavailable"},503);
      const dataDuration=Date.now()-dataStarted;
      if(!(await hasActiveLiveSession(admin,token,teacherId)))return json({error:"account_or_session_inactive"},403);
      const current=await admin.from("profiles").select("role,account_status").eq("id",teacherId).maybeSingle();
      if(current.error||current.data?.role!=="teacher"||current.data?.account_status!=="active")return json({error:"teacher_role_required"},403);
      return dashboardResponse({...result.data,teacher:{id:teacherId,displayName:teacherProfile.display_name?.trim()||dashboardTextHy.teacher},institutionalTeacher:Boolean(schoolMemberships?.length),progressive:true,
        totals:{classes:result.data.directory.activeCount,students:null,studentsNeedingSupport:null}},200,`data;dur=${dataDuration},total;dur=${Date.now()-started}`);
    }
    if (schoolMemberships?.length) {
      try {
        const dataStarted=Date.now();
        let dashboard;
        const selectedContext=selection ? await resolveAuthorizedTeacherAcademicContext(admin, teacherId, selection) : null;
        dashboard = await getInstitutionalTeacherDashboard(
          admin, teacherId, teacherProfile.display_name?.trim() || dashboardTextHy.teacher,
          selection,readMode==="class"?requestBody.classId??selectedContext?.classId??null:null,
          readMode==="class"?requestBody.assignmentId??selection?.assignmentId??null:null,
        );
        const dataDuration=Date.now()-dataStarted;
        if (!(await hasActiveLiveSession(admin,token,teacherId))) return json({error:"account_or_session_inactive"},403);
        const finalProfile=await admin.from("profiles").select("role,account_status").eq("id",teacherId).maybeSingle();
        if (finalProfile.error || finalProfile.data?.role!=="teacher" || finalProfile.data?.account_status!=="active") throw new AcademicContextDenied();
        return dashboardResponse(dashboard,200,`data;dur=${dataDuration.toFixed(1)},total;dur=${(Date.now()-started).toFixed(1)}`);
      } catch (error) {
        if (error instanceof AcademicContextDenied) return json({ error: "academic_context_unavailable" }, 403);
        console.error("get-institutional-teacher-dashboard", error);
        return json({ error: "institutional_dashboard_unavailable" }, 503);
      }
    }

    let legacyQuery = admin
      .from("classes")
      .select("id, name, academic_year, join_code, is_active, subject_id, grade_id, created_at")
      .eq("teacher_id", teacherId)
      .is("school_id", null)
      .order("created_at", { ascending: true });
    if(readMode==="class")legacyQuery=legacyQuery.eq("id",requestBody.classId);
    const {data:classes,error:classesError}=await legacyQuery;
    if(readMode==="class"&&!classes?.length)return json({error:"teacher_class_unavailable"},403);
    if (classesError) return json({ error: "classes_query_failed" }, 500);

    const { data: skills, error: skillsError } = await admin
      .from("skills")
      .select("id, code, name_hy, sequence_order")
      .like("code", "PHY7-U01-S%")
      .order("sequence_order", { ascending: true });
    if (skillsError) return json({ error: "skills_query_failed" }, 500);
    const skillRows = skills ?? [];
    const skillIds = skillRows.map((s) => s.id);
    let curriculumReleaseId: string;
    try {
      curriculumReleaseId = await resolveActiveCurriculumRelease(admin, UNIT_CODE);
    } catch {
      return json({ error: "curriculum_release_unavailable" }, 503);
    }

    const classIds = (classes ?? []).map((c) => c.id);
    const { data: memberships } = classIds.length
      ? await admin.from("class_memberships").select("class_id, student_id, joined_at").in("class_id", classIds)
      : { data: [] as any[] };
    const memberRows = memberships ?? [];
    const studentIds = [...new Set(memberRows.map((m) => m.student_id))];

    const [profilesResult, masteryResult, attemptsResult, sessionsResult, reviewSummaryResult, reviewSkillsResult, reviewCoverageResult] = await Promise.all([
      studentIds.length
        ? admin.from("profiles").select("id, display_name, created_at").in("id", studentIds)
        : Promise.resolve({ data: [] as any[] }),
      studentIds.length && skillIds.length
        ? admin.from("student_skill_mastery").select("student_id, skill_id, mastery_score, evidence_count, status, last_attempt_at").in("student_id", studentIds).in("skill_id", skillIds)
        : Promise.resolve({ data: [] as any[] }),
      studentIds.length
        ? admin.from("attempts").select("student_id, skill_id, item_id, correct, hint_used, created_at").in("student_id", studentIds).order("created_at", { ascending: false }).limit(2000)
        : Promise.resolve({ data: [] as any[] }),
      studentIds.length
        ? admin.from("learning_sessions").select("id, student_id, mode, status, target_skill_id, answered_count, planned_item_count, correct_count, assessment_result, score_percent, started_at, completed_at").in("student_id", studentIds).eq("unit_code", UNIT_CODE).order("started_at", { ascending: false }).limit(1000)
        : Promise.resolve({ data: [] as any[] }),
      studentIds.length
        ? admin.from("chapter_review_summary_v").select("*").eq("curriculum_release_id", curriculumReleaseId).eq("unit_code", UNIT_CODE).in("student_id", studentIds)
        : Promise.resolve({ data: [] as any[] }),
      studentIds.length
        ? admin.from("chapter_review_skill_attention_inputs_v").select("*").eq("curriculum_release_id", curriculumReleaseId).eq("unit_code", UNIT_CODE).in("student_id", studentIds)
        : Promise.resolve({ data: [] as any[] }),
      studentIds.length
        ? admin.from("chapter_review_coverage_v").select("*").eq("curriculum_release_id", curriculumReleaseId).eq("unit_code", UNIT_CODE).in("student_id", studentIds)
        : Promise.resolve({ data: [] as any[] }),
    ]);
    if ((reviewSummaryResult as any).error || (reviewSkillsResult as any).error || (reviewCoverageResult as any).error) {
      return json({ error: "chapter_review_analytics_unavailable" }, 503);
    }

    const profileMap = new Map((profilesResult.data ?? []).map((p: any) => [p.id, p]));
    const masteryRows = masteryResult.data ?? [];
    const attemptRows = attemptsResult.data ?? [];
    const sessionRows = sessionsResult.data ?? [];
    const reviewSummaryByStudent = new Map((reviewSummaryResult.data ?? []).map((row: any) => [row.student_id, row]));
    const reviewCoverageByStudent = new Map((reviewCoverageResult.data ?? []).map((row: any) => [row.student_id, row]));
    const reviewSkillsByStudent = new Map<string, any[]>();
    for (const row of reviewSkillsResult.data ?? []) {
      const rows = reviewSkillsByStudent.get(row.student_id) ?? [];
      rows.push(row);
      reviewSkillsByStudent.set(row.student_id, rows);
    }

    const initialDiagnostics = await loadInitialDiagnostics(admin, studentIds, UNIT_CODE);
    const studentSummaries = studentIds.map((studentId) => {
      const profile: any = profileMap.get(studentId);
      const studentMastery = masteryRows.filter((m: any) => m.student_id === studentId);
      const masteryMap = new Map(studentMastery.map((m: any) => [m.skill_id, m]));
      const studentAttempts = attemptRows.filter((a: any) => a.student_id === studentId);
      const studentSessions = sessionRows.filter((s: any) => s.student_id === studentId);
      const recentAttempts = studentAttempts.slice(0, 20);
      const recentCorrect = recentAttempts.filter((a: any) => a.correct === true).length;
      const activeSession = studentSessions.find((s: any) => s.status === "active") ?? null;
      const passedMastery = studentSessions.find((s: any) => s.mode === "mastery_check" && s.status === "completed" && s.assessment_result === "passed") ?? null;
      const latestDiagnostic = initialDiagnostics.get(studentId) ?? null;
      const review: any = reviewSummaryByStudent.get(studentId) ?? null;
      const coverage: any = reviewCoverageByStudent.get(studentId) ?? null;
      const reviewSkills = (reviewSkillsByStudent.get(studentId) ?? []).sort((a, b) => a.skill_code.localeCompare(b.skill_code));

      const matrix = skillRows.map((skill) => {
        const row: any = masteryMap.get(skill.id);
        const score = row ? Number(row.mastery_score) : null;
        let band = "not_assessed";
        if (score !== null) band = score >= MASTERY_THRESHOLD ? "secure" : score < 0.45 ? "needs_support" : "developing";
        return {
          skillId: skill.id,
          code: skill.code,
          nameHy: skill.name_hy,
          score,
          percent: score === null ? null : Math.round(score * 100),
          evidenceCount: row ? Number(row.evidence_count) : 0,
          status: row?.status ?? "not_assessed",
          band,
          lastAttemptAt: row?.last_attempt_at ?? null,
        };
      });

      const weak = matrix
        .filter((m) => m.band === "needs_support" || m.band === "developing" || m.band === "not_assessed")
        .sort((a, b) => {
          const rank = (v: string) => v === "needs_support" ? 0 : v === "not_assessed" ? 1 : 2;
          return rank(a.band) - rank(b.band) || (a.percent ?? -1) - (b.percent ?? -1) || a.code.localeCompare(b.code);
        });

      let intervention: { action: string; skillId: string | null; code: string | null; messageHy: string } =
        { action: "monitor", skillId: null, code: null, messageHy: dashboardTextHy.monitor };
      if (activeSession) {
        const target = skillRows.find((s) => s.id === activeSession.target_skill_id);
        intervention = { action: "finish_active_session", skillId: target?.id ?? null, code: target?.code ?? null, messageHy: dashboardTextHy.finishWork };
      } else if (review?.lifecycle_state === "review_required_attempt_2" || review?.lifecycle_state === "review_required_attempt_3") {
        intervention = { action: "required_chapter_review", skillId: null, code: null, messageHy: dashboardTextHy.reviewFirst };
      } else if (review?.lifecycle_state === "mastery_retry_2_ready" || review?.lifecycle_state === "mastery_retry_3_ready") {
        intervention = { action: "mastery_check_retry", skillId: null, code: null, messageHy: dashboardTextHy.reviewDone };
      } else if (review?.lifecycle_state === "mastery_failed_final") {
        intervention = { action: "review_chapter", skillId: null, code: null, messageHy: dashboardTextHy.legacyReview };
      } else if (review?.lifecycle_state === "mastery_passed" || passedMastery) {
        intervention = { action: "unit_complete", skillId: null, code: null, messageHy: dashboardTextHy.legacyComplete };
      } else if (!studentAttempts.length) {
        intervention = { action: "take_diagnostic", skillId: null, code: null, messageHy: dashboardTextHy.legacyStart };
      } else if (weak.length) {
        const first = weak[0];
        intervention = { action: "practice_skill", skillId: first.skillId, code: first.code, messageHy: dashboardTextHy.practiceSkill(first.code) };
      } else {
        intervention = { action: "mastery_check", skillId: null, code: null, messageHy: dashboardTextHy.legacyReady };
      }

      return {
        id: studentId,
        displayName: profile?.display_name?.trim() || fallbackName(studentId),
        latestActivityAt: studentAttempts[0]?.created_at ?? null,
        attempts: studentAttempts.length,
        recentAccuracy: recentAttempts.length ? Math.round((recentCorrect / recentAttempts.length) * 100) : null,
        latestDiagnostic: latestDiagnostic ? {
          correct: Number(latestDiagnostic.correct_count),
          answered: Number(latestDiagnostic.answered_count),
          percent: latestDiagnostic.answered_count ? Math.round(Number(latestDiagnostic.correct_count) / Number(latestDiagnostic.answered_count) * 100) : 0,
        } : null,
        masteryCheck: passedMastery ? { passed: true, percent: Number(passedMastery.score_percent ?? 0) } : null,
        chapterReview: review ? {
          masteryStatus: review.lifecycle_state === "mastery_passed" ? "confirmed" : review.lifecycle_state === "mastery_failed_final" ? "not_demonstrated" : "in_progress",
          lifecycleState: review.lifecycle_state,
          attemptsUsed: Number(review.attempts_used),
          maximumAttempts: Number(review.maximum_mastery_attempts),
          passedOnAttempt: review.passed_on_attempt == null ? null : Number(review.passed_on_attempt),
          requiredReviewsCompleted: Number(review.required_reviews_completed),
          optionalReviewsCompleted: Number(review.optional_reviews_completed),
          totalReviewsCompleted: Number(review.total_reviews_completed),
          lastReviewAt: review.last_review_at,
          currentCycle: review.current_review_cycle == null ? null : Number(review.current_review_cycle),
          currentCycleUniqueSeen: review.current_cycle_unique_seen == null ? null : Number(review.current_cycle_unique_seen),
          currentCycleEligiblePoolSize: review.current_cycle_eligible_pool_size == null ? null : Number(review.current_cycle_eligible_pool_size),
          currentCycleCoveragePercent: coverage?.current_cycle_coverage_percent == null ? null : Number(coverage.current_cycle_coverage_percent),
          lifetimeUniqueItemsSeen: Number(coverage?.lifetime_unique_items_seen ?? 0),
          totalItemExposures: Number(coverage?.total_item_exposures ?? 0),
          exactRepeatCount: Number(coverage?.exact_repeat_count ?? 0),
          poolExhaustionEventCount: Number(coverage?.pool_exhaustion_event_count ?? 0),
          independentAccuracyPercent: review.review_independent_accuracy_percent == null ? null : Number(review.review_independent_accuracy_percent),
          hintAssistedResponses: Number(review.hint_assisted_responses),
          attentionPolicyStatus: "thresholds_not_governed",
          skills: reviewSkills.map((row) => ({
            skillId: row.skill_id, code: row.skill_code, nameHy: row.skill_name_hy,
            reviewObservations: Number(row.review_observations),
            independentObservations: Number(row.independent_observations),
            independentCorrect: Number(row.independent_correct),
            hintAssistedResponses: Number(row.hint_assisted_responses),
            repeatErrors: Number(row.repeat_errors),
            recentIndependentObservations: Number(row.recent_independent_observations),
            recentIndependentCorrect: Number(row.recent_independent_correct),
            failedLatestMastery: Boolean(row.failed_latest_mastery),
            lastSeenAt: row.last_seen_at,
            attentionState: row.attention_state,
          })),
        } : null,
        weakSkills: weak.slice(0, 3).map((w) => ({ skillId: w.skillId, code: w.code, nameHy: w.nameHy, percent: w.percent, band: w.band })),
        intervention,
        matrix,
      };
    });

    const studentsById = new Map(studentSummaries.map((s) => [s.id, s]));
    const classPayload = (classes ?? []).map((klass) => {
      const ids = memberRows.filter((m: any) => m.class_id === klass.id).map((m: any) => m.student_id);
      const students = ids.map((id: string) => studentsById.get(id)).filter(Boolean);
      const needingSupport = students.filter((s: any) => s.weakSkills.some((w: any) => w.band === "needs_support")).length;
      const activeStudents = students.filter((s: any) => s.latestActivityAt).length;
      return {
        id: klass.id,
        name: klass.name,
        academicYear: klass.academic_year,
        joinCode: klass.join_code,
        isActive: klass.is_active,
        studentCount: students.length,
        activeStudents,
        needingSupport,
        students,
      };
    });

    if(!(await hasActiveLiveSession(admin,token,teacherId)))return json({error:"account_or_session_inactive"},403);
    const legacyProfile=await admin.from("profiles").select("role,account_status").eq("id",teacherId).maybeSingle();
    if(legacyProfile.error||legacyProfile.data?.role!=="teacher"||legacyProfile.data?.account_status!=="active")return json({error:"teacher_role_required"},403);
    return json({
      progressive:readMode==="class",
      teacher: { id: teacherId, displayName: teacherProfile.display_name?.trim() || dashboardTextHy.teacher },
      unitCode: UNIT_CODE,
      curriculumReleaseId,
      skills: skillRows.map((s) => ({ id: s.id, code: s.code, nameHy: s.name_hy })),
      classes: classPayload,
      totals: {
        classes: classPayload.length,
        students: studentSummaries.length,
        studentsNeedingSupport: studentSummaries.filter((s) => s.weakSkills.some((w) => w.band === "needs_support")).length,
      },
    });
  } catch (err) {
    if ((err as {code?: unknown} | null)?.code === "auth_verification_unavailable") return json({error:"auth_verification_unavailable"},503);
    console.error("get-teacher-dashboard", err);
    return json({ error: "teacher_dashboard_failed", detail: err instanceof Error ? err.message : String(err) }, 500);
  }
});

