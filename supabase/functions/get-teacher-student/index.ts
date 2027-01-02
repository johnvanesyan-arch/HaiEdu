import { enforceRateBudget } from "../_shared/rate-budget.mjs";
import { verifyReadIdentity } from "../_shared/teacher-read-identity.mjs";
import { loadInitialDiagnostics } from "../_shared/initial-diagnostic.ts";
import { createClient } from "npm:@supabase/supabase-js@2.118.0";
import { hasActiveLiveSession } from "../_shared/auth.ts";
import { resolveActiveCurriculumRelease } from "../_shared/curriculum-release.ts";
import { AcademicContextDenied, resolveAuthorizedTeacherAcademicContext, type TeacherAcademicSelection } from "../_shared/academic-context.ts";
import { loadExactInstitutionalClassAnalytics } from "../_shared/institutional-teacher-analytics.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const UNIT_CODE = "PHY7-U01";
const MASTERY_THRESHOLD = 0.72;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  try {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const authHeader = req.headers.get("Authorization");
    if (!supabaseUrl || !serviceRoleKey) return json({ error: "server_not_configured" }, 500);
    if (!authHeader) return json({ error: "unauthorized" }, 401);

    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const token = authHeader.replace(/^Bearer\s+/i, "");
    const identity = await verifyReadIdentity(admin, token, supabaseUrl);
    if (!identity) return json({ error: "unauthorized" }, 401);
    const userData = { user: identity };
    if (!(await hasActiveLiveSession(admin, token, userData.user.id))) return json({ error: "account_or_session_inactive" }, 403);
    const rateDenied = await enforceRateBudget(req, admin, userData.user.id, token, "get-teacher-student");
    if (rateDenied) return rateDenied;

    const teacherId = userData.user.id;

    const { data: teacherProfile } = await admin.from("profiles").select("role").eq("id", teacherId).maybeSingle();
    if (!teacherProfile || teacherProfile.role !== "teacher") return json({ error: "teacher_role_required" }, 403);

    let body: {
      studentId?: string;
      classId?: string;
      assignmentId?: string;
      curriculumReleaseId?: string;
      unitId?: string;
    } = {};
    try { body = await req.json(); } catch { /* handled below */ }
    if (!body.studentId) return json({ error: "student_id_required" }, 400);

    const hasInstitutionalSelection = Boolean(
      body.assignmentId || body.curriculumReleaseId || body.unitId,
    );
    if (hasInstitutionalSelection) {
      if (!body.assignmentId || !body.curriculumReleaseId || !body.unitId || !body.classId) {
        return json({ error: "academic_selection_incomplete" }, 400);
      }
      const selection: TeacherAcademicSelection = {
        assignmentId: body.assignmentId,
        curriculumReleaseId: body.curriculumReleaseId,
        unitId: body.unitId,
      };
      try {
        const context = await resolveAuthorizedTeacherAcademicContext(admin, teacherId, selection);
        if (context.classId !== body.classId) throw new AcademicContextDenied();
        const { data: enrollmentRows, error: enrollmentError } = await admin
          .from("institutional_class_enrollments")
          .select("id,student_id,student_membership_id,status,valid_from,valid_to,school_id,academic_year_id,class_id,teacher_assignment_id,subject_program_id")
          .eq("student_id", body.studentId).eq("school_id", context.schoolId)
          .eq("academic_year_id", context.academicYearId).eq("class_id", context.classId)
          .eq("teacher_assignment_id", context.assignmentId)
          .eq("subject_program_id", context.subjectProgramId).in("status",context.readOnlyHistory ? ["active","ended"] : ["active"]);
        if (enrollmentError) return json({ error: "membership_query_failed" }, 500);
        const now = Date.now();
        const activeEnrollments = (enrollmentRows ?? []).filter((row: any) => {
          const start = Date.parse(String(row.valid_from));
          const end = row.valid_to == null ? Infinity : Date.parse(String(row.valid_to));
          return Number.isFinite(start) && start <= now && (context.readOnlyHistory || now < end);
        });
        if (activeEnrollments.length !== 1) return json({ error: "student_not_in_teacher_class" }, 403);
        const [{ data: profile }, { data: klass }] = await Promise.all([
          admin.from("profiles").select("id,display_name,account_status")
            .eq("id", body.studentId).maybeSingle(),
          admin.from("classes").select("id,name").eq("id", context.classId).maybeSingle(),
        ]);
        if (!profile || profile.account_status !== "active" || !klass) {
          return json({ error: "student_not_found" }, 404);
        }
        const analytics = await loadExactInstitutionalClassAnalytics(admin, context, [{
          id: profile.id, displayName: profile.display_name,
          enrollmentId: activeEnrollments[0].id,
        }]);
        await resolveAuthorizedTeacherAcademicContext(admin, teacherId, selection);
        if (!(await hasActiveLiveSession(admin, token, teacherId))) throw new AcademicContextDenied();
        const {data: studentMemberships,error: membershipFailure} = await admin.from("institutional_memberships").select("person_id,school_id,status,valid_from,valid_to").eq("id",activeEnrollments[0].student_membership_id).eq("person_id",body.studentId).eq("school_id",context.schoolId).eq("role","student");
        if (membershipFailure || !studentMemberships?.some((row:any)=>["active",...(context.readOnlyHistory?["ended"]:[])].includes(row.status) && Date.parse(row.valid_from)<=Date.now() && (context.readOnlyHistory || !row.valid_to || Date.parse(row.valid_to)>Date.now()))) throw new AcademicContextDenied();
        const detail = analytics.students[0];
        if (!detail) throw new AcademicContextDenied();
        return json({
          ...detail,
          student: {
            id: profile.id,
            displayName: detail.displayName,
            memberOf: [{ id: klass.id, name: klass.name }],
          },
          unitCode: context.unitCode,
          curriculumReleaseId: context.curriculumReleaseId,
          selectedUnit: {
            unitId: context.unitId, unitCode: context.unitCode,
            unitTitleHy: context.unitTitleHy, unitSequence: context.unitSequence,
          },
        });
      } catch (error) {
        if (error instanceof AcademicContextDenied) return json({ error: "academic_context_unavailable" }, 403);
        console.error("get-institutional-teacher-student", error);
        return json({ error: "institutional_student_analytics_unavailable" }, 503);
      }
    }

    let classQuery = admin
      .from("class_memberships")
      .select("class_id, classes!inner(id, name, teacher_id, school_id)")
      .eq("student_id", body.studentId);
    if (body.classId) classQuery = classQuery.eq("class_id", body.classId);
    const { data: memberships, error: membershipError } = await classQuery;
    if (membershipError) return json({ error: "membership_query_failed" }, 500);
    const allowed = (memberships ?? []).some((m: any) =>
      m.classes?.teacher_id === teacherId && m.classes?.school_id === null);
    if (!allowed) return json({ error: "student_not_in_teacher_class" }, 403);

    const { data: profile } = await admin.from("profiles").select("id, display_name, created_at").eq("id", body.studentId).single();
    if (!profile) return json({ error: "student_not_found" }, 404);

    const { data: skills } = await admin
      .from("skills")
      .select("id, code, name_hy, layer, sequence_order")
      .like("code", "PHY7-U01-S%")
      .order("sequence_order", { ascending: true });
    const skillRows = skills ?? [];
    const skillIds = skillRows.map((s) => s.id);
    let curriculumReleaseId: string;
    try {
      curriculumReleaseId = await resolveActiveCurriculumRelease(admin, UNIT_CODE);
    } catch {
      return json({ error: "curriculum_release_unavailable" }, 503);
    }

    const [{ data: masteryRows }, { data: attempts }, { data: sessions }, reviewSummaryResult, reviewSkillsResult, reviewCoverageResult] = await Promise.all([
      admin.from("student_skill_mastery").select("skill_id, mastery_score, evidence_count, status, last_attempt_at").eq("student_id", body.studentId).in("skill_id", skillIds),
      admin.from("current_attempts_v").select("id, skill_id, item_id, correct, score, hint_used, response_time_ms, error_code, created_at, items(code, prompt_hy)").eq("student_id", body.studentId).in("skill_id", skillIds).order("created_at", { ascending: false }).limit(50),
      admin.from("current_learning_sessions_v").select("id, mode, status, target_skill_id, planned_item_count, answered_count, correct_count, assessment_result, score_percent, started_at, completed_at, metadata").eq("student_id", body.studentId).eq("unit_code", UNIT_CODE).order("started_at", { ascending: false }).limit(30),
      admin.from("chapter_review_summary_v").select("*").eq("student_id", body.studentId).eq("curriculum_release_id", curriculumReleaseId).eq("unit_code", UNIT_CODE).maybeSingle(),
      admin.from("chapter_review_skill_attention_inputs_v").select("*").eq("student_id", body.studentId).eq("curriculum_release_id", curriculumReleaseId).eq("unit_code", UNIT_CODE).order("skill_code", { ascending: true }),
      admin.from("chapter_review_coverage_v").select("*").eq("student_id", body.studentId).eq("curriculum_release_id", curriculumReleaseId).eq("unit_code", UNIT_CODE).maybeSingle(),
    ]);
    if (reviewSummaryResult.error || reviewSkillsResult.error || reviewCoverageResult.error) return json({ error: "chapter_review_analytics_unavailable" }, 503);
    const review: any = reviewSummaryResult.data ?? null;
    const coverage: any = reviewCoverageResult.data ?? null;
    const { data: reviewHistory, error: reviewHistoryError } = review
      ? await admin.from("chapter_review_sessions")
        .select("id, review_context, qualifying, status, review_cycle_number, review_session_number, target_question_count, completed_at, created_at")
        .eq("chapter_mastery_state_id", review.chapter_mastery_state_id)
        .order("created_at", { ascending: true })
      : { data: [] as any[], error: null };
    if (reviewHistoryError) return json({ error: "chapter_review_history_unavailable" }, 503);

    const masteryMap = new Map((masteryRows ?? []).map((m: any) => [m.skill_id, m]));
    const skillMap = skillRows.map((skill) => {
      const row: any = masteryMap.get(skill.id);
      const score = row ? Number(row.mastery_score) : null;
      const band = score === null ? "not_assessed" : score >= MASTERY_THRESHOLD ? "secure" : score < 0.45 ? "needs_support" : "developing";
      return {
        id: skill.id,
        code: skill.code,
        nameHy: skill.name_hy,
        layer: skill.layer,
        percent: score === null ? null : Math.round(score * 100),
        evidenceCount: row ? Number(row.evidence_count) : 0,
        status: row?.status ?? "not_assessed",
        band,
        lastAttemptAt: row?.last_attempt_at ?? null,
      };
    });

    const weakSkills = skillMap
      .filter((s) => s.band !== "secure")
      .sort((a, b) => {
        const rank = (v: string) => v === "needs_support" ? 0 : v === "not_assessed" ? 1 : 2;
        return rank(a.band) - rank(b.band) || (a.percent ?? -1) - (b.percent ?? -1) || a.code.localeCompare(b.code);
      });

    const sessionRows = sessions ?? [];
    const active = sessionRows.find((s: any) => s.status === "active") ?? null;
    const latestDiagnostic = (await loadInitialDiagnostics(admin, [body.studentId], UNIT_CODE)).get(body.studentId) ?? null;
    const latestMastery = sessionRows.find((s: any) => s.mode === "mastery_check" && s.status === "completed") ?? null;

    let intervention = { action: "monitor", code: null as string | null, messageHy: "Շարունակել վերահսկել առաջընթացը։" };
    if (active) intervention = { action: "finish_active_session", code: null, messageHy: "Ավարտել ընթացիկ ուսումնական սեսիան։" };
    else if (review?.lifecycle_state === "review_required_attempt_2" || review?.lifecycle_state === "review_required_attempt_3") intervention = { action: "required_chapter_review", code: null, messageHy: "Առաջնահերթ ավարտել պահանջվող Գլխի կրկնությունը։" };
    else if (review?.lifecycle_state === "mastery_retry_2_ready" || review?.lifecycle_state === "mastery_retry_3_ready") intervention = { action: "mastery_check_retry", code: null, messageHy: "Յուրացման ստուգման հաջորդ փորձը հասանելի է։" };
    else if (review?.lifecycle_state === "mastery_failed_final") intervention = { action: "review_chapter", code: null, messageHy: "Երեք փորձերն ավարտված են. շարունակել Գլխի կրկնությունը։" };
    else if (review?.lifecycle_state === "mastery_passed" || latestMastery?.assessment_result === "passed") intervention = { action: "unit_complete", code: null, messageHy: "Բաժին I-ը ավարտված է։" };
    else if (!(attempts ?? []).length) intervention = { action: "take_diagnostic", code: null, messageHy: "Անցկացնել Բաժին I-ի ախտորոշիչը։" };
    else if (weakSkills.length) intervention = { action: "practice_skill", code: weakSkills[0].code, messageHy: `Առաջնահերթ աշխատել ${weakSkills[0].code} հմտության վրա։` };
    else intervention = { action: "mastery_check", code: null, messageHy: "Անցկացնել Բաժին I-ի յուրացման ստուգումը։" };

    return json({
      student: {
        id: profile.id,
        displayName: profile.display_name?.trim() || `Աշակերտ ${profile.id.slice(0, 6).toUpperCase()}`,
        memberOf: (memberships ?? []).filter((m: any) =>
          m.classes?.teacher_id === teacherId && m.classes?.school_id === null)
          .map((m: any) => ({ id: m.class_id, name: m.classes?.name })),
      },
      unitCode: UNIT_CODE,
      curriculumReleaseId,
      skills: skillMap,
      weakSkills: weakSkills.slice(0, 5),
      recommendation: intervention,
      chapterReview: review ? {
        masteryStatus: review.lifecycle_state === "mastery_passed" ? "confirmed" : review.lifecycle_state === "mastery_failed_final" ? "not_demonstrated" : "in_progress",
        lifecycleState: review.lifecycle_state,
        attemptsUsed: Number(review.attempts_used), maximumAttempts: Number(review.maximum_mastery_attempts),
        passedOnAttempt: review.passed_on_attempt == null ? null : Number(review.passed_on_attempt),
        requiredReviewsCompleted: Number(review.required_reviews_completed),
        optionalReviewsCompleted: Number(review.optional_reviews_completed),
        totalReviewsCompleted: Number(review.total_reviews_completed), lastReviewAt: review.last_review_at,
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
        history: (reviewHistory ?? []).map((row: any) => ({
          id: row.id, context: row.review_context, qualifying: Boolean(row.qualifying), status: row.status,
          cycleNumber: row.review_cycle_number == null ? null : Number(row.review_cycle_number),
          sessionNumber: row.review_session_number == null ? null : Number(row.review_session_number),
          targetQuestions: Number(row.target_question_count), completedAt: row.completed_at, createdAt: row.created_at,
        })),
        skills: (reviewSkillsResult.data ?? []).map((row: any) => ({
          skillId: row.skill_id, code: row.skill_code, nameHy: row.skill_name_hy,
          reviewObservations: Number(row.review_observations), independentObservations: Number(row.independent_observations),
          independentCorrect: Number(row.independent_correct), hintAssistedResponses: Number(row.hint_assisted_responses),
          repeatErrors: Number(row.repeat_errors), recentIndependentObservations: Number(row.recent_independent_observations),
          recentIndependentCorrect: Number(row.recent_independent_correct), failedLatestMastery: Boolean(row.failed_latest_mastery),
          lastSeenAt: row.last_seen_at, attentionState: row.attention_state,
        })),
      } : null,
      latestDiagnostic: latestDiagnostic ? {
        correct: Number(latestDiagnostic.correct_count), answered: Number(latestDiagnostic.answered_count),
        percent: latestDiagnostic.answered_count ? Math.round(Number(latestDiagnostic.correct_count) / Number(latestDiagnostic.answered_count) * 100) : 0,
        completedAt: latestDiagnostic.completed_at,
      } : null,
      latestMasteryCheck: latestMastery ? {
        result: latestMastery.assessment_result,
        percent: latestMastery.score_percent === null ? null : Number(latestMastery.score_percent),
        completedAt: latestMastery.completed_at,
        // The saved result record and rule version, when the check saved them (layout unchanged).
        assessmentResult: latestMastery.metadata?.assessmentResultReporting ?? null,
        scoringRuleVersion: latestMastery.metadata?.scoringRuleVersion ?? null,
      } : null,
      // Same fields as before metadata was read for the saved result records.
      activeSession: active ? (({ metadata: _metadata, ...rest }: any) => rest)(active) : null,
      recentAttempts: (attempts ?? []).slice(0, 20).map((a: any) => ({
        id: a.id,
        skillId: a.skill_id,
        itemCode: a.items?.code ?? null,
        promptHy: a.items?.prompt_hy ?? null,
        correct: a.correct,
        score: Number(a.score),
        hintUsed: Boolean(a.hint_used),
        responseTimeMs: a.response_time_ms,
        errorCode: a.error_code,
        createdAt: a.created_at,
      })),
      sessions: sessionRows.slice(0, 12).map((s: any) => ({
        id: s.id, mode: s.mode, status: s.status, targetSkillId: s.target_skill_id ?? null, answered: Number(s.answered_count), planned: Number(s.planned_item_count),
        correct: Number(s.correct_count), assessmentResult: s.assessment_result, scorePercent: s.score_percent === null ? null : Number(s.score_percent),
        startedAt: s.started_at, completedAt: s.completed_at,
        reporting: s.status === "completed" ? s.metadata?.assessmentResultReporting ?? null : null,
        scoringRuleVersion: s.metadata?.scoringRuleVersion ?? null,
      })),
    });
  } catch (err) {
    if (err?.code === "auth_verification_unavailable") return json({ error: "auth_verification_unavailable" }, 503);
    console.error("get-teacher-student", err);
    return json({ error: "teacher_student_failed", detail: err instanceof Error ? err.message : String(err) }, 500);
  }
});

