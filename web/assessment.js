import {uiText} from './interface-locale.mjs';
import {learningPagesTextHy} from './learning-pages-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);

function fmtDate(value) {
  if (!value) return uiText("learn.pages.app.renderDashboard.016",undefined,learningPagesTextHy);
  try { return new Intl.DateTimeFormat("hy-AM", { dateStyle: "medium" }).format(new Date(value)); }
  catch { return "—"; }
}

function setBadge(id, text, tone = "neutral") {
  const el = $(id);
  el.textContent = text;
  el.className = `status-badge ${tone}`;
}

function activeRoute(active) {
  if (!active) return null;
  if (active.mode === "practice") return "./practice.html";
  if (active.mode === "diagnostic") return "./diagnostic.html";
  if (active.mode === "mastery_check") return "./mastery.html";
  return "./index.html";
}

function renderActive(dashboard, mastery) {
  const active = mastery?.activeSession ?? dashboard?.activeSession ?? null;
  const banner = $("assessmentActiveBanner");
  if (!active) {
    banner.classList.add("hidden");
    return;
  }

  const answered = Number(active.answered ?? active.answered_count ?? 0);
  const planned = Number(active.planned ?? active.planned_item_count ?? 0);
  const title = active.mode === "diagnostic"
    ? uiText("learn.pages.assessment.renderActive.001",undefined,learningPagesTextHy)
    : active.mode === "mastery_check"
      ? uiText("learn.pages.progress.activeRoute.005",undefined,learningPagesTextHy)
      : uiText("learn.pages.app.renderDashboard.028",undefined,learningPagesTextHy);

  $("assessmentActiveTitle").textContent = title;
  $("assessmentActiveText").textContent = uiText("learn.pages.assessment.renderActive.002",{answered:`${answered}`,planned:`${planned}`},learningPagesTextHy);
  $("assessmentActiveLink").href = activeRoute(active);
  banner.classList.remove("hidden");
}

function renderDiagnostic(dashboard, mastery) {
  const latest = dashboard?.latestDiagnostic;
  const active = dashboard?.activeSession;
  const masteryActive = mastery?.activeSession?.mode === "mastery_check" ? mastery.activeSession : null;
  const action = $("diagnosticAction");

  if (latest) {
    setBadge("diagnosticStatus", uiText("learn.pages.app.renderSessionCompletion.067",undefined,learningPagesTextHy), "success");
    $("diagnosticSummary").textContent = uiText("learn.pages.assessment.renderDiagnostic.003",{correct:`${latest.correct}`,answered:`${latest.answered}`,percent:`${latest.percent}`},learningPagesTextHy);
    action.textContent = uiText("learn.pages.app.renderDashboard.034",undefined,learningPagesTextHy);
    action.href = "./diagnostic.html";
  } else if (active?.mode === "diagnostic") {
    setBadge("diagnosticStatus", uiText("learn.pages.mastery.prepare.001",undefined,learningPagesTextHy), "info");
    $("diagnosticSummary").textContent = uiText("learn.pages.assessment.renderDiagnostic.004",{answered:`${active.answered}`,planned:`${active.planned}`},learningPagesTextHy);
    action.textContent = uiText("learn.pages.app.renderDashboard.027",undefined,learningPagesTextHy);
    action.href = "./diagnostic.html";
  } else if (active || masteryActive) {
    setBadge("diagnosticStatus", uiText("learn.pages.mastery.prepare.002",undefined,learningPagesTextHy), "warning");
    $("diagnosticSummary").textContent = uiText("learn.pages.assessment.renderDiagnostic.005",undefined,learningPagesTextHy);
    action.textContent = uiText("learn.pages.assessment.renderDiagnostic.006",undefined,learningPagesTextHy);
    action.href = activeRoute(masteryActive ?? active);
  } else {
    setBadge("diagnosticStatus", uiText("learn.pages.assessment.renderDiagnostic.007",undefined,learningPagesTextHy), "info");
    $("diagnosticSummary").textContent = uiText("learn.pages.assessment.renderDiagnostic.008",undefined,learningPagesTextHy);
    action.textContent = uiText("learn.pages.app.renderDashboard.035",undefined,learningPagesTextHy);
    action.href = "./diagnostic.html";
  }

  $("diagnosticMeta").textContent = latest ? uiText("learn.pages.assessment.renderDiagnostic.009",{value1:`${fmtDate(latest.completedAt)}`},learningPagesTextHy) : uiText("learn.pages.assessment.renderDiagnostic.010",undefined,learningPagesTextHy);
  $("latestDiagnosticScore").textContent = latest ? `${latest.correct}/${latest.answered} · ${latest.percent}%` : uiText("learn.pages.app.renderDashboard.016",undefined,learningPagesTextHy);
  $("latestDiagnosticDate").textContent = latest ? fmtDate(latest.completedAt) : uiText("learn.pages.assessment.renderDiagnostic.011",undefined,learningPagesTextHy);
}

function renderMastery(mastery) {
  const action = $("masteryAction");
  if (!mastery) {
    setBadge("masteryStatus", uiText("learn.pages.progress.renderSummary.012",undefined,learningPagesTextHy), "warning");
    $("masterySummary").textContent = uiText("learn.pages.assessment.renderMastery.012",undefined,learningPagesTextHy);
    action.textContent = uiText("learn.pages.practice.loadSessionItem.038",undefined,learningPagesTextHy);
    action.href = "./assessment.html";
    $("masteryMeta").textContent = uiText("learn.pages.assessment.renderMastery.013",undefined,learningPagesTextHy);
    $("latestMasteryScore").textContent = "—";
    $("latestMasteryDate").textContent = uiText("learn.pages.assessment.renderMastery.014",undefined,learningPagesTextHy);
    return;
  }
  const latest = mastery.latestCheck;
  // A versioned rule brings its own wording and a saved pass score; otherwise the page's text stays.
  const rule = mastery.rule?.textsHy ?? null;
  if (rule) $("masteryRuleItem").textContent = rule.rule;
  const latestScore = latest?.assessmentResult?.score ?? (latest ? { correct: latest.correct, answered: latest.answered, percent: latest.percent ?? 0 } : null);

  if (mastery?.unitComplete) {
    setBadge("masteryStatus", uiText("learn.pages.progress.renderSummary.006",undefined,learningPagesTextHy), "success");
    $("masterySummary").textContent = uiText("learn.pages.progress.renderSummary.007",undefined,learningPagesTextHy);
    action.textContent = uiText("learn.pages.progress.recommendedAction.023",undefined,learningPagesTextHy);
  } else if (mastery?.activeSession?.mode === "mastery_check") {
    setBadge("masteryStatus", uiText("learn.pages.mastery.prepare.001",undefined,learningPagesTextHy), "info");
    $("masterySummary").textContent = uiText("learn.pages.progress.renderSummary.016",{value1:`${mastery.activeSession.answered_count ?? 0}`,value2:`${mastery.activeSession.planned_item_count ?? 20}`},learningPagesTextHy);
    action.textContent = uiText("learn.pages.practice.blockForActiveNonPractice.024",undefined,learningPagesTextHy);
  } else if (mastery?.retryBlocked) {
    setBadge("masteryStatus", uiText("learn.pages.mastery.prepare.005",undefined,learningPagesTextHy), "warning");
    $("masterySummary").textContent = mastery.messageHy ?? uiText("learn.pages.assessment.renderMastery.015",undefined,learningPagesTextHy);
    action.textContent = uiText("learn.pages.assessment.renderMastery.016",undefined,learningPagesTextHy);
  } else if (mastery?.eligible) {
    setBadge("masteryStatus", uiText("learn.pages.mastery.prepare.012",undefined,learningPagesTextHy), "info");
    $("masterySummary").textContent = rule?.ready ?? uiText("learn.pages.progress.renderSummary.019",undefined,learningPagesTextHy);
    action.textContent = latest?.result === "failed" ? uiText("learn.pages.practice.loadSessionItem.038",undefined,learningPagesTextHy) : uiText("learn.pages.assessment.renderMastery.017",undefined,learningPagesTextHy);
  } else {
    setBadge("masteryStatus", uiText("learn.pages.mastery.prepare.009",undefined,learningPagesTextHy), "neutral");
    $("masterySummary").textContent = mastery?.messageHy ?? uiText("learn.pages.assessment.renderMastery.018",undefined,learningPagesTextHy);
    action.textContent = uiText("learn.pages.assessment.renderMastery.019",undefined,learningPagesTextHy);
  }

  action.href = "./mastery.html";
  $("masteryMeta").textContent = latest ? uiText("learn.pages.assessment.renderMastery.020",{value1:`${fmtDate(latest.completedAt)}`},learningPagesTextHy) : uiText("learn.pages.assessment.renderDiagnostic.010",undefined,learningPagesTextHy);
  $("latestMasteryScore").textContent = latestScore ? `${latestScore.correct}/${latestScore.answered} · ${latestScore.percent}%` : uiText("learn.pages.app.renderDashboard.016",undefined,learningPagesTextHy);
  $("latestMasteryDate").textContent = latest ? `${fmtDate(latest.completedAt)} · ${latest.result === "passed" ? uiText("learn.pages.assessment.renderMastery.021",undefined,learningPagesTextHy) : uiText("learn.pages.assessment.renderMastery.022",undefined,learningPagesTextHy)}` : uiText("learn.pages.assessment.renderMastery.023",undefined,learningPagesTextHy);
}

async function initialize() {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) return window.location.replace("./index.html");

  const [{ data: dashboard, error: dashError }, { data: mastery, error: masteryError }] = await Promise.all([
    invokeRateAware(supabase,"get-student-dashboard", { body: {} }),
    invokeRateAware(supabase,"get-mastery-check-status", { body: {} }),
  ]);

  if (dashError) {
    $("assessmentLoading").textContent = uiText("learn.pages.assessment.initialize.024",undefined,learningPagesTextHy);
    $("assessmentMessage").textContent = rateLimitMessage(dashError) ?? uiText("learn.pages.assessment.initialize.024",undefined,learningPagesTextHy);
    return;
  }

  renderActive(dashboard, masteryError ? null : mastery);
  renderDiagnostic(dashboard, masteryError ? null : mastery);
  renderMastery(masteryError ? null : mastery);
  if (masteryError) $("assessmentMessage").textContent = uiText("learn.pages.assessment.initialize.025",undefined,learningPagesTextHy);

  $("assessmentLoading").classList.add("hidden");
  $("assessmentContent").classList.remove("hidden");
}

initialize();


