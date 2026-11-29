import { enforceRateBudget } from "../_shared/rate-budget.mjs";
import { routeGovernedLearning, verifiedSessionClaim } from "../_shared/governed-learning-runtime.mjs";
import { legacyAnswerReceipt, finishLegacyAnswer } from "../_shared/answer-response-recovery.mjs";
import { getPracticeDiagnosticBlock } from "../_shared/practice-diagnostic-gate.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { hasActiveLiveSession } from "../_shared/auth.ts";
import { hasPhysics7Access } from "../_shared/course-access.ts";
import { resolveActiveCurriculumRelease } from "../_shared/curriculum-release.ts";
import { resolveRuntimeLearningModel } from "../_shared/learning-model.ts";
import { issueRecommendationEvent } from "../_shared/recommendation-telemetry.ts";
import { gradeAnswer } from "../_shared/grading.ts";
import { recommendNext } from "../_shared/recommendation.ts";
import type { AnswerKey, ItemType, MasteryState, StudentResponse } from "../_shared/types.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function presentationIndex(value: unknown) {
  if (typeof value !== "string") return -1;
  const key = value.trim().toUpperCase();
  if (!/^[A-Z]+$/.test(key)) return -1;
  let n = 0;
  for (const ch of key) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authHeader = req.headers.get("Authorization");
  if (!supabaseUrl || !serviceRoleKey) return json({ error: "server_not_configured" }, 500);
  if (!authHeader) return json({ error: "unauthorized" }, 401);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = authHeader.replace(/^Bearer\s+/i, "");
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) return json({ error: "unauthorized" }, 401);
  if (!(await hasActiveLiveSession(admin, token, userData.user.id))) return json({ error: "account_or_session_inactive" }, 403);
    const rateDenied = await enforceRateBudget(req, admin, userData.user.id, token, "submit-answer");
    if (rateDenied) return rateDenied;

  const studentId = userData.user.id;

  const governed = await routeGovernedLearning({ admin, studentId: studentId, token, request: req, operation: "answer" });
  if (governed) return json(governed.body, governed.status);
  // Registered legacy-physics7-u01-v1 adapter; governed requests never enter it.
  if (!(await hasPhysics7Access(admin, studentId))) {
    return json({ error: "course_access_required", courseKey: "physics:7" }, 403);
  }

  let payload: {
    itemId?: string;
    sessionId?: string;
    sessionItemId?: string;
    response?: StudentResponse;
    responseTimeMs?: number;
    hintUsed?: boolean;
  };
  try {
    payload = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  if (!payload.itemId || !payload.response) {
    return json({ error: "itemId_and_response_required" }, 400);
  }

  let recovery: any = null;

  let session: any = null;
  let sessionItem: any = null;
  if (payload.sessionId || payload.sessionItemId) {
    if (!payload.sessionId || !payload.sessionItemId) {
      return json({ error: "sessionId_and_sessionItemId_required" }, 400);
    }
    const { data: sessionData, error: sessionError } = await admin
      .from("learning_sessions")
      .select("id, unit_code, mode, status, planned_item_count, answered_count, correct_count, curriculum_release_id, assessment_blueprint_id, provenance_status, learning_model_configuration_id, model_provenance_status")
      .eq("id", payload.sessionId)
      .eq("student_id", studentId)
      .single();
    if (sessionError || !sessionData || !["active","completed"].includes(sessionData.status)) {
      return json({ error: "session_not_active" }, 409);
    }

    const { data: sessionItemData, error: sessionItemError } = await admin
      .from("learning_session_items")
      .select("id, item_id, answered_at, hint_level_used")
      .eq("id", payload.sessionItemId)
      .eq("session_id", payload.sessionId)
      .single();
    if (sessionItemError || !sessionItemData || sessionItemData.item_id !== payload.itemId) {
      return json({ error: "session_item_mismatch" }, 409);
    }
    session = sessionData;
    sessionItem = sessionItemData;
  }

  const practiceBlock = await getPracticeDiagnosticBlock(admin, studentId, session?.unit_code ?? "PHY7-U01", session?.mode ?? "practice");
  if (practiceBlock) return json(practiceBlock.body, practiceBlock.status);

  const authSessionId = verifiedSessionClaim(token);
  if (session) {
    recovery = await legacyAnswerReceipt(admin,studentId,authSessionId,"legacy-answer",payload);
    if (recovery.error) return json({error:recovery.error},recovery.status);
    if (recovery.response) return json({...recovery.response,replayed:true});
    if (!recovery.coreResult && (session.status !== "active" || sessionItem.answered_at)) {
      return json({error:sessionItem.answered_at?"session_item_already_answered":"session_not_active"},409);
    }
  }

  let curriculumReleaseId: string;
  try {
    curriculumReleaseId = session?.curriculum_release_id
      ? String(session.curriculum_release_id)
      : await resolveActiveCurriculumRelease(admin, "PHY7-U01");
  } catch (err) {
    console.error("curriculum release unavailable", err);
    return json({ error: "curriculum_release_unavailable" }, 503);
  }

  let item = recovery?.coreResult?.item;
  let grade = recovery?.coreResult?.grading;
  let answerRow: any = grade ? {feedback_code:grade.feedbackCode} : null;
  let normalizedPresentationResponse: Record<string, unknown> | null = null;
  if (!recovery?.coreResult) {
    const { data: loadedItem, error: itemError } = await admin
      .from("items")
      .select("id, skill_id, item_type, difficulty, status")
      .eq("id", payload.itemId)
      .single();
    item = loadedItem;
    if (itemError || !item || item.status !== "published") {
      return json({ error: "item_not_found" }, 404);
    }
    if (item.item_type === "exact_number") return json({error:"response_capability_requires_governed_policy"},409);

    let gradingResponse: StudentResponse = payload.response;
    if (item.item_type === "single_choice" && sessionItem) {
      const { data: presentation, error: presentationError } = await admin.rpc(
        "service_ensure_session_item_option_order",
        { p_session_item_id: sessionItem.id },
      );
      if (presentationError || !presentation?.canonicalOptionOrder) {
        return json({ error: "option_presentation_unavailable" }, 500);
      }

      const order = presentation.canonicalOptionOrder.map((key: unknown) => String(key));
      const index = presentationIndex(payload.response.value);
      if (index < 0 || index >= order.length) {
        return json({ error: "invalid_option_presentation_key" }, 400);
      }

      const canonicalOptionKey = order[index];
      gradingResponse = { ...payload.response, value: canonicalOptionKey };
      normalizedPresentationResponse = {
        value: canonicalOptionKey,
        presentationValue: String(payload.response.value).trim().toUpperCase(),
        optionPresentationVersion: String(presentation.algorithmVersion ?? "unknown"),
      };
    }

    const { data: loadedAnswerRow, error: answerError } = await admin
      .from("item_answer_keys")
      .select("answer, tolerance, canonical_unit, accepted_units, feedback_code")
      .eq("item_id", item.id)
      .single();
    answerRow = loadedAnswerRow;
    if (answerError || !answerRow) return json({ error: "answer_key_missing" }, 500);

    const storedAnswer = answerRow.answer as { value?: unknown } | unknown;
    const answerValue = typeof storedAnswer === "object" && storedAnswer !== null && "value" in storedAnswer
      ? (storedAnswer as { value?: unknown }).value
      : storedAnswer;
    const key: AnswerKey = {
      type: item.item_type as ItemType,
      answer: answerValue,
      tolerance: answerRow.tolerance ?? undefined,
      canonicalUnit: answerRow.canonical_unit ?? undefined,
      acceptedUnits: answerRow.accepted_units ?? undefined,
    };

    try {
      grade = gradeAnswer(key, gradingResponse);
    } catch (err) {
      console.error("grade_error", err);
      return json({ error: "grading_failed" }, 500);
    }
    if (grade.errorCode === "invalid_number") {
      return json({ error: "invalid_numeric_format", inputFormatVersion: "haiedu-decimal-input-v1" }, 422);
    }
  }

  let serverHintUsed = sessionItem
    ? Number(sessionItem.hint_level_used ?? 0) > 0
    : Boolean(payload.hintUsed);

  const now = new Date().toISOString();
  let prior: MasteryState;
  let updated: MasteryState;
  let attemptId: string | null = null;
  let committedSession = recovery?.coreResult?.sessionAfter;
  if (session) {
    if (recovery?.coreResult) {
      attemptId = recovery.coreResult.attemptId;
      prior = recovery.coreResult.masteryBefore;
      updated = recovery.coreResult.masteryAfter;
      serverHintUsed = Boolean(recovery.coreResult.hintUsed);
    } else {
      const { data, error } = await admin.rpc("service_record_session_answer_atomic", {
        p_student_id: studentId,
        p_session_id: payload.sessionId,
        p_session_item_id: payload.sessionItemId,
        p_item_id: item.id,
        p_skill_id: item.skill_id,
        p_response: payload.response,
        p_normalized_response: normalizedPresentationResponse ?? grade.normalizedResponse ?? null,
        p_score: grade.score,
        p_correct: grade.correct,
        p_error_code: grade.errorCode,
        p_hint_used: Boolean(payload.hintUsed),
        p_response_time_ms: payload.responseTimeMs ?? null,
        p_attempted_at: now,
      });
      if (error) {
        console.error("session attempt record failed", error);
        return json({ error: "attempt_record_failed" }, 500);
      }
      if (!data?.attemptId || !data?.masteryBefore || !data?.masteryAfter) {
        return json({ error: "attempt_record_failed" }, 500);
      }
      attemptId = data.attemptId;
      prior = data.masteryBefore;
      updated = data.masteryAfter;
      serverHintUsed = Boolean(data.hintUsed);
      committedSession = data.sessionAfter;
      // Another identical request may have committed while this caller was grading.
      if (data.replayed) {
        const receipt = await legacyAnswerReceipt(admin,studentId,authSessionId,"legacy-answer",payload);
        if (receipt.error) return json({error:receipt.error},receipt.status);
        if (receipt.response) return json({...receipt.response,replayed:true});
        grade = data.grading;
        answerRow = {feedback_code:grade.feedbackCode};
      }
    }
  } else {
    const { data, error } = await admin.rpc("service_record_answer_atomic", {
      p_student_id: studentId,
      p_item_id: item.id,
      p_skill_id: item.skill_id,
      p_response: payload.response,
      p_normalized_response: normalizedPresentationResponse ?? grade.normalizedResponse ?? null,
      p_score: grade.score,
      p_correct: grade.correct,
      p_error_code: grade.errorCode,
      p_hint_used: serverHintUsed,
      p_response_time_ms: payload.responseTimeMs ?? null,
      p_attempted_at: now,
    });
    if (error) return json({ error: "attempt_record_failed" }, 500);
    if (!data?.attemptId || !data?.masteryBefore || !data?.masteryAfter) {
      return json({ error: "attempt_record_failed" }, 500);
    }
    attemptId = data.attemptId;
    prior = data.masteryBefore;
    updated = data.masteryAfter;
    serverHintUsed = Boolean(data.hintUsed);
  }

  if (session && ["diagnostic","mastery_check"].includes(session.mode)) {
    const response = {
      accepted: true,
      revealCorrect: false,
      attemptId,
      curriculumReleaseId,
      assessmentBlueprintId: session.assessment_blueprint_id,
      provenanceStatus: session.provenance_status,
      session: {...committedSession,...(committedSession?.status==='active'?{correct_count:null}:{})},
    };
    const saved = await finishLegacyAnswer(admin,studentId,authSessionId,"legacy-answer",payload,response);
    return json(saved.body??{error:saved.error},saved.status);
  }

  const { data: prereqRows } = await admin
    .from("skill_prerequisites")
    .select("prerequisite_skill_id, required_mastery")
    .eq("skill_id", item.skill_id);
  const unmet: string[] = [];
  for (const prereq of prereqRows ?? []) {
    const { data: prereqMastery } = await admin
      .from("student_skill_mastery_by_release")
      .select("mastery_score")
      .eq("curriculum_release_id", curriculumReleaseId)
      .eq("student_id", studentId)
      .eq("skill_id", prereq.prerequisite_skill_id)
      .maybeSingle();
    const score = prereqMastery ? Number(prereqMastery.mastery_score) : 0;
    if (!prereqMastery || score < Number(prereq.required_mastery)) {
      unmet.push(prereq.prerequisite_skill_id);
    }
  }
  const recommendation = recommendNext({
    mastery: updated,
    unmetPrerequisiteIds: unmet,
    hasNextSkill: false,
  });

  let recommendationModelConfigurationId: string | null = session?.learning_model_configuration_id
    ? String(session.learning_model_configuration_id)
    : null;
  let recommendationModelProvenanceStatus: "exact" | "unbound_legacy" =
    session?.model_provenance_status === "exact" ? "exact" : "unbound_legacy";

  if (!session) {
    try {
      const runtimeModel = await resolveRuntimeLearningModel(admin, curriculumReleaseId, "PHY7-U01");
      recommendationModelConfigurationId = runtimeModel.id;
      recommendationModelProvenanceStatus = runtimeModel.provenanceStatus;
    } catch (err) {
      console.error("learning-model binding unavailable for recommendation telemetry", err);
    }
  }

  const telemetry = {
    admin,
    studentId,
    policyScope: "core_after_attempt" as const,
    surface: "submit_answer_api",
    action: recommendation.action,
    targetSkillId: recommendation.targetSkillId ?? null,
    curriculumReleaseId,
    assessmentBlueprintId: session?.assessment_blueprint_id ?? null,
    learningModelConfigurationId: recommendationModelConfigurationId,
    modelProvenanceStatus: recommendationModelProvenanceStatus,
    learningSessionId: session?.id ?? null,
    attemptId,
    stateSnapshot: {
      skillId: item.skill_id,
      masteryBefore: {
        score: prior.masteryScore,
        evidenceCount: prior.evidenceCount,
        status: prior.status,
      },
      masteryAfter: {
        score: updated.masteryScore,
        evidenceCount: updated.evidenceCount,
        status: updated.status,
      },
      unmetPrerequisiteIds: unmet,
      answerCorrect: grade.correct,
      hintUsed: serverHintUsed,
    },
    recommendationSnapshot: {
      ...recommendation,
    },
  };
  const recommendationInstanceId = session ? null : await issueRecommendationEvent(telemetry);

  const response: Record<string, unknown> = {
    attemptId,
    curriculumReleaseId,
    assessmentBlueprintId: session?.assessment_blueprint_id ?? null,
    provenanceStatus: session?.provenance_status ?? "exact",
    itemId: item.id,
    skillId: item.skill_id,
    grading: {
      correct: grade.correct,
      score: grade.score,
      errorCode: grade.errorCode,
      feedbackCode: answerRow.feedback_code ?? null,
      usedHelp: serverHintUsed,
    },
    mastery: {
      score: updated.masteryScore,
      evidenceCount: updated.evidenceCount,
      status: updated.status,
    },
    recommendation: {
      ...recommendation,
      instanceId: recommendationInstanceId,
      policyScope: "core_after_attempt",
      modelConfigurationId: recommendationModelConfigurationId,
      modelProvenanceStatus: recommendationModelProvenanceStatus,
    },
    remediation: session?.mode === "practice" || session?.mode === "chapter_review"
      ? {
          helpWasUsed: serverHintUsed,
          independentCheckNeeded: grade.correct && serverHintUsed,
          helpAvailableAfterMistake: !grade.correct,
          messageHy: !grade.correct
            ? "Սխալը գրանցվեց։ Օգտագործեք օգնությունը կամ անցեք հաջորդ՝ հարմարեցված հարցին։"
            : serverHintUsed
              ? "Պատասխանը ճիշտ է օգնությամբ։ Հմտությունը հետագայում կստուգվի նաև առանց օգնության։"
              : "Պատասխանը ճիշտ է ինքնուրույն։",
        }
      : null,
  };

  if (session) {
    const refreshed = committedSession;
    if (!refreshed) return json({ error: "session_refresh_failed" }, 500);
    response.session = refreshed;

    if (session.mode === "chapter_review" && refreshed.status === "completed") {
      const { data: reviewLifecycle, error: reviewLifecycleError } = await admin.rpc("finalize_chapter_review_atomic", {
        p_student_id: studentId,
        p_session_id: session.id,
      });
      if (reviewLifecycleError) {
        console.error("chapter review finalization failed", reviewLifecycleError);
        return json({ error: "chapter_review_finalize_failed" }, 500);
      }
      response.chapterReview = reviewLifecycle;
      const { data: reviewCoverage, error: reviewCoverageError } = await admin
        .from("chapter_review_coverage_v")
        .select("current_cycle_number,current_cycle_unique_items_seen,current_cycle_eligible_pool_size,current_cycle_coverage_percent,lifetime_unique_items_seen,exact_repeat_count,pool_exhaustion_event_count")
        .eq("student_id", studentId)
        .eq("curriculum_release_id", curriculumReleaseId)
        .eq("unit_code", "PHY7-U01")
        .maybeSingle();
      if (reviewCoverageError) {
        console.error("chapter review coverage unavailable", reviewCoverageError);
        return json({ error: "chapter_review_coverage_unavailable" }, 500);
      }
      response.reviewCoverage = reviewCoverage;
    }
  }

  if (session) {
    const {admin: _client, ...receiptTelemetry} = telemetry;
    const saved = await finishLegacyAnswer(admin,studentId,authSessionId,"legacy-answer",payload,response,receiptTelemetry);
    return json(saved.body??{error:saved.error},saved.status);
  }
  return json(response);
});
