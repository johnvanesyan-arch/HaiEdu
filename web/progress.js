import {uiText} from './interface-locale.mjs';
import {learningPagesTextHy} from './learning-pages-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml} from './text-safety.mjs';
import { signOutAccount, isTerminalAuthError, showSessionReadFailure } from './account-signout.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { recordRecommendationTelemetry } from "./recommendation-telemetry.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);

let dashboard = null;
let masteryStatus = null;
let loading = false;
let visibleRecommendation = null;

const layerLabels = {
  knowledge: uiText("learn.pages.app._top_.001",undefined,learningPagesTextHy),
  application: uiText("learn.pages.app._top_.002",undefined,learningPagesTextHy),
  reasoning: uiText("learn.pages.app._top_.003",undefined,learningPagesTextHy),
  transfer: uiText("learn.pages.app._top_.004",undefined,learningPagesTextHy),
};

const stateLabels = {
  not_started: uiText("learn.pages.progress._top_.001",undefined,learningPagesTextHy),
  needs_support: uiText("learn.pages.app._top_.006",undefined,learningPagesTextHy),
  developing: uiText("learn.pages.app._top_.007",undefined,learningPagesTextHy),
  recovered: uiText("learn.pages.progress._top_.002",undefined,learningPagesTextHy),
  secure: uiText("learn.pages.practice._top_.005",undefined,learningPagesTextHy),
  verified: uiText("learn.pages.progress._top_.003",undefined,learningPagesTextHy),
};

const stateTones = {
  not_started: "neutral",
  needs_support: "danger",
  developing: "warning",
  recovered: "info",
  secure: "success",
  verified: "success",
};

const diagnosticLabels = {
  strong: uiText("learn.pages.app._top_.009",undefined,learningPagesTextHy),
  developing: uiText("learn.pages.app._top_.007",undefined,learningPagesTextHy),
  needs_support: uiText("learn.pages.app._top_.006",undefined,learningPagesTextHy),
  not_assessed: uiText("learn.pages.progress._top_.004",undefined,learningPagesTextHy),
};


function skillState(skill) {
  // A passed check confirms the skills it was decided by; a saved result record names them.
  const deciding = masteryStatus?.latestCheck?.assessmentResult?.scoredSkillIds;
  if (masteryStatus?.unitComplete && (!deciding || deciding.includes(skill.id))) return "verified";
  if (skill.complete && skill.completionSource === "mastery") return "secure";
  if (skill.complete && skill.completionSource === "recent_recovery") return "recovered";
  if (skill.mastery?.status === "needs_support") return "needs_support";
  if (skill.mastery?.status === "developing") return "developing";
  if (skill.mastery?.status === "insufficient_evidence") {
    return Number(skill.mastery?.evidenceCount ?? 0) > 0 ? "developing" : "not_started";
  }
  if (skill.complete) return "secure";
  if (skill.diagnostic?.band === "needs_support") return "needs_support";
  if (skill.diagnostic?.band === "developing") return "developing";
  if (Number(skill.diagnostic?.total ?? 0) > 0 || Number(skill.mastery?.evidenceCount ?? 0) > 0) return "developing";
  return "not_started";
}

function activeRoute(session) {
  if (!session) return null;
  if (session.mode === "practice") return { href: "./practice.html", label: uiText("learn.pages.app.renderDashboard.028",undefined,learningPagesTextHy) };
  if (session.mode === "diagnostic") return { href: "./diagnostic.html", label: uiText("learn.pages.app.renderDashboard.027",undefined,learningPagesTextHy) };
  if (session.mode === "mastery_check") return { href: "./mastery.html", label: uiText("learn.pages.progress.activeRoute.005",undefined,learningPagesTextHy) };
  return null;
}

function renderSummary() {
  const allSkills = dashboard?.progress ?? { completedSkills: 0, totalSkills: 10, percent: 0 };
  // Counts follow the skills the active check rule requires (all of them when the server names none).
  const progress = allSkills.requiredTotal
    ? { completedSkills: allSkills.requiredCompleted, totalSkills: allSkills.requiredTotal, percent: Math.round((allSkills.requiredCompleted / allSkills.requiredTotal) * 100) }
    : allSkills;
  const bar = $("chapterProgressBar");
  bar.style.width = `${progress.percent ?? 0}%`;
  bar.parentElement?.setAttribute("aria-valuenow", String(progress.percent ?? 0));

  if (masteryStatus?.unitComplete) {
    $("chapterState").textContent = uiText("learn.pages.progress.renderSummary.006",undefined,learningPagesTextHy);
    $("chapterProgressMeta").textContent = uiText("learn.pages.progress.renderSummary.007",undefined,learningPagesTextHy);
  } else {
    $("chapterState").textContent = uiText("learn.pages.progress.renderSummary.008",{completedSkills:`${progress.completedSkills}`,totalSkills:`${progress.totalSkills}`},learningPagesTextHy);
    $("chapterProgressMeta").textContent = uiText("learn.pages.progress.renderSummary.009",{percent:`${progress.percent}`},learningPagesTextHy);
  }

  const diagnostic = dashboard?.latestDiagnostic;
  if (diagnostic) {
    $("diagnosticSummary").textContent = `${diagnostic.correct}/${diagnostic.answered} · ${diagnostic.percent}%`;
    $("diagnosticSummaryMeta").textContent = uiText("learn.pages.progress.renderSummary.010",undefined,learningPagesTextHy);
  } else {
    $("diagnosticSummary").textContent = uiText("learn.pages.app.renderDashboard.016",undefined,learningPagesTextHy);
    $("diagnosticSummaryMeta").textContent = uiText("learn.pages.progress.renderSummary.011",undefined,learningPagesTextHy);
  }

  const latestCheck = masteryStatus?.latestCheck;
  // The saved result record holds the score that decided the pass; otherwise the whole-check figures.
  const latestScore = latestCheck?.assessmentResult?.score ?? latestCheck;
  if (!masteryStatus) {
    $("masterySummary").textContent = uiText("learn.pages.progress.renderSummary.012",undefined,learningPagesTextHy);
    $("masterySummaryMeta").textContent = uiText("learn.pages.progress.renderSummary.013",undefined,learningPagesTextHy);
  } else if (masteryStatus?.unitComplete) {
    $("masterySummary").textContent = uiText("learn.pages.progress.renderSummary.006",undefined,learningPagesTextHy);
    $("masterySummaryMeta").textContent = latestCheck?.percent != null
      ? uiText("learn.pages.progress.renderSummary.014",{correct:`${latestScore.correct}`,answered:`${latestScore.answered}`,percent:`${latestScore.percent}`},learningPagesTextHy)
      : uiText("learn.pages.progress.renderSummary.015",undefined,learningPagesTextHy);
  } else if (masteryStatus?.activeSession?.mode === "mastery_check") {
    $("masterySummary").textContent = uiText("learn.pages.mastery.prepare.001",undefined,learningPagesTextHy);
    $("masterySummaryMeta").textContent = uiText("learn.pages.progress.renderSummary.016",{value1:`${masteryStatus.activeSession.answered_count ?? 0}`,value2:`${masteryStatus.activeSession.planned_item_count ?? 20}`},learningPagesTextHy);
  } else if (latestCheck?.result === "failed") {
    $("masterySummary").textContent = uiText("learn.pages.progress.renderSummary.017",undefined,learningPagesTextHy);
    $("masterySummaryMeta").textContent = uiText("learn.pages.progress.renderSummary.018",{correct:`${latestScore.correct}`,answered:`${latestScore.answered}`,value3:`${latestScore.percent ?? 0}`},learningPagesTextHy);
  } else if (masteryStatus?.eligible) {
    $("masterySummary").textContent = uiText("learn.pages.mastery.prepare.012",undefined,learningPagesTextHy);
    $("masterySummaryMeta").textContent = masteryStatus.rule?.textsHy?.ready ?? uiText("learn.pages.progress.renderSummary.019",undefined,learningPagesTextHy);
  } else {
    $("masterySummary").textContent = uiText("learn.pages.mastery.prepare.009",undefined,learningPagesTextHy);
    $("masterySummaryMeta").textContent = masteryStatus?.messageHy ?? uiText("learn.pages.progress.renderSummary.020",undefined,learningPagesTextHy);
  }
}

function recommendedAction() {
  if (masteryStatus?.unitComplete) {
    return {
      title: uiText("learn.pages.progress.recommendedAction.021",undefined,learningPagesTextHy),
      telemetryRecommendation: dashboard?.recommendation?.action === "unit_complete" ? dashboard.recommendation : null,
      reason: uiText("learn.pages.progress.recommendedAction.022",undefined,learningPagesTextHy),
      href: "./mastery.html",
      label: uiText("learn.pages.progress.recommendedAction.023",undefined,learningPagesTextHy),
    };
  }

  const masteryActive = masteryStatus?.activeSession?.mode === "mastery_check" ? masteryStatus.activeSession : null;
  const active = masteryActive ?? dashboard?.activeSession;
  const activeDestination = activeRoute(active);
  if (activeDestination) {
    return {
      title: active.mode === "practice" ? uiText("learn.pages.progress.recommendedAction.024",undefined,learningPagesTextHy) : active.mode === "diagnostic" ? uiText("learn.pages.progress.recommendedAction.025",undefined,learningPagesTextHy) : uiText("learn.pages.progress.recommendedAction.026",undefined,learningPagesTextHy),
      telemetryRecommendation: dashboard?.recommendation?.action === "resume_session" ? dashboard.recommendation : null,
      reason: uiText("learn.pages.progress.recommendedAction.027",undefined,learningPagesTextHy),
      ...activeDestination,
    };
  }

  if (!dashboard?.latestDiagnostic) {
    return {
      title: uiText("learn.pages.progress.recommendedAction.028",undefined,learningPagesTextHy),
      telemetryRecommendation: dashboard?.recommendation?.action === "take_diagnostic" ? dashboard.recommendation : null,
      reason: uiText("learn.pages.progress.recommendedAction.029",undefined,learningPagesTextHy),
      href: "./diagnostic.html",
      label: uiText("learn.pages.app.renderDashboard.035",undefined,learningPagesTextHy),
    };
  }

  if (masteryStatus?.retryBlocked && masteryStatus.requiredSkills?.length) {
    const skill = masteryStatus.requiredSkills[0];
    return {
      title: `${skill.code} — ${skill.nameHy}`,
      reason: uiText("learn.pages.progress.recommendedAction.030",undefined,learningPagesTextHy),
      href: `./practice.html?skill=${encodeURIComponent(skill.id)}`,
      label: uiText("learn.pages.progress.recommendedAction.031",undefined,learningPagesTextHy),
    };
  }

  if (masteryStatus?.eligible) {
    return {
      title: uiText("learn.pages.progress.recommendedAction.032",undefined,learningPagesTextHy),
      reason: masteryStatus.rule?.textsHy?.ready ?? uiText("learn.pages.progress.recommendedAction.033",undefined,learningPagesTextHy),
      href: "./mastery.html",
      label: uiText("learn.pages.progress.recommendedAction.034",undefined,learningPagesTextHy),
    };
  }

  const skill = dashboard?.recommendation?.skill;
  if (dashboard?.recommendation?.action === "practice_skill" && skill?.id) {
    return {
      title: `${skill.code} — ${skill.nameHy}`,
      telemetryRecommendation: dashboard.recommendation,
      reason: dashboard.recommendation.reasonHy ?? uiText("learn.pages.progress.recommendedAction.035",undefined,learningPagesTextHy),
      href: `./practice.html?skill=${encodeURIComponent(skill.id)}`,
      label: uiText("learn.pages.app.renderDashboard.032",undefined,learningPagesTextHy),
    };
  }

  return {
    title: uiText("learn.pages.progress.recommendedAction.036",undefined,learningPagesTextHy),
    telemetryRecommendation: dashboard?.recommendation ?? null,
    reason: dashboard?.recommendation?.reasonHy ?? uiText("learn.pages.progress.recommendedAction.037",undefined,learningPagesTextHy),
    href: "./physics-7.html",
    label: uiText("learn.pages.progress.recommendedAction.038",undefined,learningPagesTextHy),
  };
}

function renderRecommendedAction() {
  const action = recommendedAction();
  visibleRecommendation = action.telemetryRecommendation ?? null;
  $("progressNextTitle").textContent = action.title;
  $("progressNextReason").textContent = action.reason;
  $("progressNextAction").href = action.href;
  $("progressNextAction").textContent = action.label;
}

function renderSkills() {
  const list = $("progressSkillList");
  const recommendedId = dashboard?.recommendation?.skill?.id ?? null;
  list.innerHTML = "";

  for (const skill of dashboard?.skills ?? []) {
    const state = skillState(skill);
    const masteryPercent = Number(skill.mastery?.percent ?? 0);
    const diagnostic = skill.diagnostic ?? { correct: 0, total: 0, band: "not_assessed" };
    const historyCount = Number(skill.mastery?.evidenceCount ?? 0);
    const row = document.createElement("article");
    row.className = `progress-skill-row${skill.id === recommendedId && !masteryStatus?.unitComplete ? " recommended" : ""}`;
    row.innerHTML = `
      <div class="progress-skill-copy">
        <div class="progress-skill-meta">
          <span class="skill-code">${escapeHtml(skill.code)}</span>
          <span class="status-badge neutral">${escapeHtml(layerLabels[skill.layer] ?? skill.layer)}</span>
          <span class="status-badge ${stateTones[state]}">${escapeHtml(stateLabels[state])}</span>
          ${skill.id === recommendedId && !masteryStatus?.unitComplete ? `<span class="status-badge info">${escapeHtml(uiText("learn.pages.progress.renderSkills.043",undefined,learningPagesTextHy))}</span>` : ""}
        </div>
        <h3>${escapeHtml(skill.nameHy)}</h3>
        ${skill.needsUnaidedAnswer === true ? `<small class="student-skill-note" data-testid="needs-unaided-answer">${escapeHtml(uiText("learn.pages.skill.unaidedNote",undefined,learningPagesTextHy))}</small>` : ""}
        <span class="subtle small">${escapeHtml(uiText("learn.pages.progress.renderSkills.039",undefined,learningPagesTextHy))} ${historyCount}</span>
        <a class="text-link progress-skill-detail" href="./physics-7.html#skill-${encodeURIComponent(skill.code)}">${escapeHtml(uiText("learn.pages.progress.renderSkills.040",undefined,learningPagesTextHy))}</a>
      </div>
      <div class="progress-skill-evidence">
        <span class="progress-skill-label">${escapeHtml(uiText("learn.pages.app.renderQuestion.049",undefined,learningPagesTextHy))}</span>
        <strong>${diagnostic.total ? `${diagnostic.correct}/${diagnostic.total}` : uiText("learn.pages.progress.renderSkills.044",undefined,learningPagesTextHy)}</strong>
        <span class="subtle small">${escapeHtml(diagnosticLabels[diagnostic.band] ?? uiText("learn.pages.progress._top_.004",undefined,learningPagesTextHy))}</span>
      </div>
      <div class="progress-skill-mastery">
        <span class="progress-skill-label">${escapeHtml(uiText("learn.pages.progress.renderSkills.041",undefined,learningPagesTextHy))}</span>
        <strong>${skill.mastery ? `${masteryPercent}/100` : uiText("learn.pages.app.renderDashboard.016",undefined,learningPagesTextHy)}</strong>
        <div class="mini-progress" role="progressbar" aria-label="${escapeHtml(skill.code)} ${escapeHtml(uiText("learn.pages.progress.renderSkills.042",undefined,learningPagesTextHy))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${masteryPercent}">
          <div class="mini-progress-bar" style="width:${masteryPercent}%"></div>
        </div>
      </div>`;
    list.appendChild(row);
  }
}

async function loadProgress() {
  if (loading) return;
  loading = true;
  $("progressError").classList.add("hidden");
  $("progressLoading").classList.remove("hidden");
  $("progressContent").classList.add("hidden");

  const [{ data: dash, error: dashError }, { data: status, error: statusError }] = await Promise.all([
    invokeRateAware(supabase,"get-student-dashboard", { body: {} }),
    invokeRateAware(supabase,"get-mastery-check-status", { body: {} }),
  ]);
  loading = false;

  if (dashError || !dash) {
    $("progressLoading").classList.add("hidden");
    $("progressError").textContent = rateLimitMessage(dashError) ?? uiText("learn.pages.app.showDashboard.015",undefined,learningPagesTextHy);
    $("progressError").classList.remove("hidden");
    return;
  }

  dashboard = dash;
  masteryStatus = statusError ? null : status;
  renderSummary();
  renderRecommendedAction();
  if (visibleRecommendation?.instanceId) {
    await recordRecommendationTelemetry(
      supabase,
      visibleRecommendation,
      "shown",
      "progress",
    );
  }
  renderSkills();
  $("progressLoading").classList.add("hidden");
  $("progressContent").classList.remove("hidden");
}

async function initialize() {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) {
    window.location.replace("./index.html");
    return;
  }
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData?.user) {
    if (isTerminalAuthError(userError)) await signOutAccount(supabase, { scope: "local", expectedSession: sessionData.session, redirect: "./index.html" });
    else showSessionReadFailure(retryInitialize);
    return;
  }
  await loadProgress();
}

$("refreshProgressBtn")?.addEventListener("click", loadProgress);
$("progressNextAction")?.addEventListener("click", async (event) => {
  if (!visibleRecommendation?.instanceId) return;
  event.preventDefault();
  const href = event.currentTarget.href;
  await recordRecommendationTelemetry(
    supabase,
    visibleRecommendation,
    "clicked",
    "progress",
  );
  sessionStorage.setItem("pendingRecommendationInstanceId", visibleRecommendation.instanceId);
  window.location.assign(href);
});


function retryInitialize() { void initialize().catch(() => showSessionReadFailure(retryInitialize)); }
retryInitialize();
