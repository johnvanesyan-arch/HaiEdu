import {uiText} from './interface-locale.mjs';
import {dashboardTextHy} from './dashboard-copy.hy.mjs';
import {errorTextHy} from './interface-errors.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
let busy = false;
let resumeHandled = false;

function setAssessment(title, text, tone = "neutral", href = "./assessment.html", cta = uiText('dashboard.home-dashboard.setAssessment.001', undefined, dashboardTextHy)) {
  const titleEl = $("homeAssessmentTitle");
  const textEl = $("homeAssessmentText");
  const badge = $("homeAssessmentBadge");
  const link = $("homeAssessmentLink");
  if (titleEl) titleEl.textContent = title;
  if (textEl) textEl.textContent = text;
  if (badge) {
    badge.textContent = title;
    badge.className = `status-badge ${tone}`;
  }
  if (link) {
    link.href = href;
    link.textContent = cta;
  }
}

function patchPrimaryForMastery(data) {
  const resume = $("resumeLearningBtn");
  if (!resume) return;
  resume.dataset.masteryRoute = "false";
  delete resume.dataset.masteryRemediationSkill;

  if (data.lifecycleState === "review_required_attempt_2" || data.lifecycleState === "review_required_attempt_3") {
    $("nextStepLabel").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.002', undefined, dashboardTextHy);
    $("nextStepSkill").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.003', undefined, dashboardTextHy);
    $("recommendationTitle").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.004', undefined, dashboardTextHy);
    $("recommendationText").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.005', undefined, dashboardTextHy);
    resume.disabled = false;
    resume.textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.006', undefined, dashboardTextHy);
    resume.dataset.masteryRoute = "review";
    return;
  }

  if (data.lifecycleState === "mastery_retry_2_ready" || data.lifecycleState === "mastery_retry_3_ready") {
    const attempt = data.nextAttemptNumber ?? "—";
    $("nextStepLabel").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.007', undefined, dashboardTextHy);
    $("nextStepSkill").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.008', {attempt: String(attempt)}, dashboardTextHy);
    $("recommendationTitle").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.009', undefined, dashboardTextHy);
    $("recommendationText").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.010', undefined, dashboardTextHy);
    resume.disabled = false;
    resume.textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.011', {attempt: String(attempt)}, dashboardTextHy);
    resume.dataset.masteryRoute = "mastery";
    return;
  }

  if (data.lifecycleState === "mastery_failed_final") {
    $("nextStepLabel").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.012', undefined, dashboardTextHy);
    $("nextStepSkill").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.013', undefined, dashboardTextHy);
    $("recommendationTitle").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.014', undefined, dashboardTextHy);
    $("recommendationText").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.015', undefined, dashboardTextHy);
    resume.disabled = false;
    resume.textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.016', undefined, dashboardTextHy);
    resume.dataset.masteryRoute = "review";
    return;
  }

  if (data.unitComplete) {
    $("nextStepLabel").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.017', undefined, dashboardTextHy);
    $("nextStepSkill").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.018', undefined, dashboardTextHy);
    $("recommendationTitle").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.019', undefined, dashboardTextHy);
    $("recommendationText").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.020', undefined, dashboardTextHy);
    resume.disabled = false;
    resume.textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.021', undefined, dashboardTextHy);
    resume.dataset.masteryRoute = "true";
    return;
  }

  if (data.activeSession?.mode === "mastery_check") {
    $("nextStepLabel").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.022', undefined, dashboardTextHy);
    $("nextStepSkill").textContent = uiText('dashboard.mastery.progress', {answered: String(data.activeSession.answered_count ?? 0), planned: String(data.activeSession.planned_item_count ?? 20)}, dashboardTextHy);
    $("recommendationTitle").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.022', undefined, dashboardTextHy);
    $("recommendationText").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.023', undefined, dashboardTextHy);
    resume.disabled = false;
    resume.textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.024', undefined, dashboardTextHy);
    resume.dataset.masteryRoute = "true";
    return;
  }

  // An active diagnostic/practice session remains the highest-priority Home action.
  if (data.activeSession) return;

  if (data.eligible) {
    $("nextStepLabel").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.025', undefined, dashboardTextHy);
    $("nextStepSkill").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.026', undefined, dashboardTextHy);
    $("recommendationTitle").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.027', undefined, dashboardTextHy);
    $("recommendationText").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.028', undefined, dashboardTextHy);
    resume.disabled = false;
    resume.textContent = data.latestCheck?.result === "failed" ? uiText('dashboard.home-dashboard.patchPrimaryForMastery.029', undefined, dashboardTextHy) : uiText('dashboard.home-dashboard.patchPrimaryForMastery.030', undefined, dashboardTextHy);
    resume.dataset.masteryRoute = "true";
    return;
  }

  if (data.retryBlocked && data.requiredSkills?.length) {
    const first = data.requiredSkills[0];
    $("nextStepLabel").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.031', {code: String(first.code)}, dashboardTextHy);
    $("nextStepSkill").textContent = first.nameHy;
    $("recommendationTitle").textContent = `${first.code} — ${first.nameHy}`;
    $("recommendationText").textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.032', undefined, dashboardTextHy);
    resume.disabled = false;
    resume.textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.033', {code: String(first.code)}, dashboardTextHy);
    resume.dataset.masteryRemediationSkill = first.id;
  }
}

function renderAssessment(data) {
  if (data.lifecycleState === "mastery_failed_final") {
    setAssessment(uiText('dashboard.home-dashboard.renderAssessment.034', undefined, dashboardTextHy), uiText('dashboard.home-dashboard.renderAssessment.035', undefined, dashboardTextHy), "warning", "./practice.html?mode=chapter_review", uiText('dashboard.home-dashboard.patchPrimaryForMastery.016', undefined, dashboardTextHy));
  } else if (data.lifecycleState === "review_required_attempt_2" || data.lifecycleState === "review_required_attempt_3") {
    setAssessment(uiText('dashboard.home-dashboard.renderAssessment.036', undefined, dashboardTextHy), uiText('dashboard.home-dashboard.renderAssessment.037', undefined, dashboardTextHy), "warning", "./practice.html?mode=chapter_review", uiText('dashboard.home-dashboard.renderAssessment.038', undefined, dashboardTextHy));
  } else if (data.lifecycleState === "mastery_retry_2_ready" || data.lifecycleState === "mastery_retry_3_ready") {
    setAssessment(uiText('dashboard.home-dashboard.renderAssessment.039', undefined, dashboardTextHy), `${uiText('dashboard.home-dashboard.renderAssessment.040', undefined, dashboardTextHy)} ${data.nextAttemptNumber ?? "—"} / 3`, "info", "./mastery.html", uiText('dashboard.home-dashboard.renderAssessment.041', undefined, dashboardTextHy));
  } else if (data.unitComplete || data.lifecycleState === "mastery_passed") {
    setAssessment(
      uiText('dashboard.home-dashboard.renderAssessment.042', undefined, dashboardTextHy),
      `${uiText('dashboard.home-dashboard.renderAssessment.043', undefined, dashboardTextHy)}${data.latestCheck?.percent != null ? ` · ${data.latestCheck.percent}%` : ""}։`,
      "success",
      "./assessment.html",
      uiText('dashboard.home-dashboard.setAssessment.001', undefined, dashboardTextHy),
    );
  } else if (data.activeSession?.mode === "mastery_check") {
    setAssessment(
      uiText('dashboard.home-dashboard.renderAssessment.044', undefined, dashboardTextHy),
      `${uiText('dashboard.home-dashboard.renderAssessment.045', undefined, dashboardTextHy)} ${data.activeSession.answered_count ?? 0}/${data.activeSession.planned_item_count ?? 20} ${uiText('dashboard.home-dashboard.renderAssessment.046', undefined, dashboardTextHy)}`,
      "info",
      "./assessment.html",
      uiText('dashboard.home-dashboard.renderAssessment.047', undefined, dashboardTextHy),
    );
  } else if (data.eligible) {
    setAssessment(
      uiText('dashboard.home-dashboard.renderAssessment.048', undefined, dashboardTextHy),
      uiText('dashboard.home-dashboard.renderAssessment.049', undefined, dashboardTextHy),
      "info",
      "./assessment.html",
      uiText('dashboard.home-dashboard.renderAssessment.047', undefined, dashboardTextHy),
    );
  } else if (data.retryBlocked) {
    setAssessment(
      uiText('dashboard.home-dashboard.renderAssessment.050', undefined, dashboardTextHy),
      data.messageHy ?? uiText('dashboard.home-dashboard.renderAssessment.051', undefined, dashboardTextHy),
      "warning",
      "./assessment.html",
      uiText('dashboard.home-dashboard.renderAssessment.052', undefined, dashboardTextHy),
    );
  } else {
    setAssessment(
      uiText('dashboard.home-dashboard.renderAssessment.053', undefined, dashboardTextHy),
      data.messageHy ?? uiText('dashboard.home-dashboard.renderAssessment.054', undefined, dashboardTextHy),
      "neutral",
      "./assessment.html",
      uiText('dashboard.home-dashboard.setAssessment.001', undefined, dashboardTextHy),
    );
  }
  patchPrimaryForMastery(data);
}

async function startRequiredRemediation(skillId) {
  const { data, error } = await invokeRateAware(supabase,"start-learning-session", {
    body: { mode: "practice", targetSkillId: skillId },
  });
  if (error || !data?.session) {
    const messageEl = $("modeMessage");
    if (messageEl) {
      messageEl.textContent = rateLimitMessage(error) ?? errorTextHy.remediationStartFailed;
      messageEl.style.color = "#8a3342";
    }
    return;
  }
  window.location.href = "./practice.html";
}

function handleRequestedResume() {
  if (resumeHandled || new URLSearchParams(window.location.search).get("resume") !== "1") return;
  resumeHandled = true;
  history.replaceState({}, "", window.location.pathname);
  queueMicrotask(() => $("resumeLearningBtn")?.click());
}

async function refreshAssessment() {
  if (busy) return;
  const content = $("dashboardContent");
  if (!content || content.classList.contains("hidden")) return;
  busy = true;
  const [{ data: statusData, error: statusError }, { data: lifecycleData, error: lifecycleError }] = await Promise.all([
    invokeRateAware(supabase,"get-mastery-check-status", { body: {} }),
    invokeRateAware(supabase,"get-chapter-mastery-lifecycle", { body: {} }),
  ]);
  busy = false;
  if (statusError || lifecycleError) {
    setAssessment(uiText('dashboard.home-dashboard.refreshAssessment.055', undefined, dashboardTextHy), (rateLimitMessage(statusError) ?? (uiText('dashboard.home-dashboard.refreshAssessment.056', undefined, dashboardTextHy))), "danger", "./assessment.html", uiText('dashboard.home-dashboard.refreshAssessment.057', undefined, dashboardTextHy));
    handleRequestedResume();
    return;
  }
  renderAssessment({ ...(statusData ?? {}), ...(lifecycleData ?? {}) });
  handleRequestedResume();
}

const resume = $("resumeLearningBtn");
resume?.addEventListener("click", (event) => {
  if (resume.dataset.masteryRoute === "review") {
    event.preventDefault();
    event.stopImmediatePropagation();
    window.location.href = "./practice.html?mode=chapter_review";
    return;
  }
  if (resume.dataset.masteryRoute === "mastery" || resume.dataset.masteryRoute === "true") {
    event.preventDefault();
    event.stopImmediatePropagation();
    window.location.href = "./mastery.html";
    return;
  }
  if (resume.dataset.masteryRemediationSkill) {
    event.preventDefault();
    event.stopImmediatePropagation();
    startRequiredRemediation(resume.dataset.masteryRemediationSkill);
  }
}, true);

const dashboard = $("dashboardContent");
if (dashboard) {
  const observer = new MutationObserver(() => {
    if (!dashboard.classList.contains("hidden")) queueMicrotask(refreshAssessment);
  });
  observer.observe(dashboard, { attributes: true, attributeFilter: ["class"] });
}

supabase.auth.onAuthStateChange((_event, session) => {
  if (session) setTimeout(refreshAssessment, 250);
});
setTimeout(refreshAssessment, 500);

import("./home-practice-router.js");
import("./home-assessment-router.js");
import("./home-class.js");
