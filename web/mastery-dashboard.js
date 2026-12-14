import {uiText} from './interface-locale.mjs';
import {dashboardTextHy} from './dashboard-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
let busy = false;
let lastStatus = null;

function ensureCard() {
  const grid = document.querySelector(".actions-grid");
  if (!grid) return null;
  let card = document.getElementById("masteryCheckCard");
  if (card) return card;
  card = document.createElement("article");
  card.id = "masteryCheckCard";
  card.className = "card mode-card";
  card.innerHTML = `
    <span class="mode-kicker">${escapeCopy(uiText('dashboard.mastery.label', undefined, dashboardTextHy))}</span>
    <h3 id="masteryCheckTitle">${escapeCopy(uiText('dashboard.mastery-dashboard.ensureCard.001', undefined, dashboardTextHy))}</h3>
    <p id="masteryCheckText">${escapeCopy(uiText('dashboard.mastery-dashboard.ensureCard.002', undefined, dashboardTextHy))}</p>
    <button id="masteryCheckBtn" disabled>${escapeCopy(uiText('dashboard.mastery-dashboard.ensureCard.003', undefined, dashboardTextHy))}</button>`;
  grid.appendChild(card);
  document.getElementById("masteryCheckBtn").addEventListener("click", () => {
    window.location.href = "./mastery.html";
  });
  return card;
}

async function startRequiredRemediation(skillId) {
  const { data, error } = await invokeRateAware(supabase,"start-learning-session", {
    body: { mode: "practice", targetSkillId: skillId },
  });
  if (error) {
    alert((rateLimitMessage(error) ?? (uiText('dashboard.mastery-dashboard.startRequiredRemediation.004', {message: String(error.message)}, dashboardTextHy))));
    return;
  }
  if (!data?.session) {
    alert(data?.messageHy ?? uiText('dashboard.mastery-dashboard.startRequiredRemediation.005', undefined, dashboardTextHy));
    return;
  }
  window.location.reload();
}

function render(data) {
  lastStatus = data;
  ensureCard();
  const title = $("masteryCheckTitle");
  const text = $("masteryCheckText");
  const btn = $("masteryCheckBtn");
  if (!title || !text || !btn) return;

  const resume = $("resumeLearningBtn");
  if (resume) {
    resume.dataset.masteryRoute = "false";
    delete resume.dataset.masteryRemediationSkill;
  }

  if (data.unitComplete) {
    title.textContent = `${uiText('dashboard.mastery-dashboard.render.006', undefined, dashboardTextHy)} ${data.latestCheck?.percent ?? 0}%`;
    text.textContent = uiText('dashboard.mastery-dashboard.render.007', undefined, dashboardTextHy);
    btn.disabled = false;
    btn.textContent = uiText('dashboard.home-dashboard.patchPrimaryForMastery.021', undefined, dashboardTextHy);
    patchRecommendation(uiText('dashboard.mastery-dashboard.render.008', undefined, dashboardTextHy), uiText('dashboard.mastery-dashboard.render.009', undefined, dashboardTextHy), false);
    return;
  }

  if (data.activeSession?.mode === "mastery_check") {
    title.textContent = `${uiText('dashboard.mastery-dashboard.render.010', undefined, dashboardTextHy)} ${data.activeSession.answered_count ?? 0}/${data.activeSession.planned_item_count ?? 20}`;
    text.textContent = uiText('dashboard.mastery-dashboard.render.011', undefined, dashboardTextHy);
    btn.disabled = false;
    btn.textContent = uiText('dashboard.mastery-dashboard.render.012', undefined, dashboardTextHy);
    patchRecommendation(uiText('dashboard.mastery-dashboard.render.012', undefined, dashboardTextHy), uiText('dashboard.home-dashboard.patchPrimaryForMastery.023', undefined, dashboardTextHy), true);
    return;
  }

  if (data.eligible) {
    title.textContent = uiText('dashboard.mastery-dashboard.render.013', undefined, dashboardTextHy);
    text.textContent = uiText('dashboard.mastery-dashboard.render.014', undefined, dashboardTextHy);
    btn.disabled = false;
    btn.textContent = data.latestCheck?.result === "failed" ? uiText('dashboard.home-dashboard.patchPrimaryForMastery.029', undefined, dashboardTextHy) : uiText('dashboard.mastery-dashboard.render.015', undefined, dashboardTextHy);
    patchRecommendation(uiText('dashboard.mastery-dashboard.render.015', undefined, dashboardTextHy), uiText('dashboard.mastery-dashboard.render.016', undefined, dashboardTextHy), true);
    return;
  }

  const required = (data.requiredSkills ?? []).map((s) => s.code).join(", ");
  title.textContent = data.retryBlocked ? uiText('dashboard.mastery-dashboard.render.017', undefined, dashboardTextHy) : uiText('dashboard.home-dashboard.renderAssessment.053', undefined, dashboardTextHy);
  text.textContent = `${data.messageHy ?? uiText('dashboard.mastery-dashboard.render.018', undefined, dashboardTextHy)}${required ? uiText('dashboard.mastery-dashboard.render.019', {required: String(required)}, dashboardTextHy) : ""}`;
  btn.disabled = true;
  btn.textContent = uiText('dashboard.mastery-dashboard.render.020', undefined, dashboardTextHy);

  if (data.retryBlocked && data.requiredSkills?.length) {
    const first = data.requiredSkills[0];
    patchRecommendation(
      uiText('dashboard.home-dashboard.patchPrimaryForMastery.031', {code: String(first.code)}, dashboardTextHy),
      uiText('dashboard.mastery-dashboard.render.021', undefined, dashboardTextHy),
      false,
    );
    if (resume) {
      resume.disabled = false;
      resume.textContent = uiText('dashboard.mastery-dashboard.render.022', {code: String(first.code)}, dashboardTextHy);
      resume.dataset.masteryRemediationSkill = first.id;
    }
  }
}

function patchRecommendation(title, text, routeToMastery) {
  const nextStepLabel = $("nextStepLabel");
  const nextStepSkill = $("nextStepSkill");
  const recommendationTitle = $("recommendationTitle");
  const recommendationText = $("recommendationText");
  const resume = $("resumeLearningBtn");
  if (nextStepLabel) nextStepLabel.textContent = title;
  if (nextStepSkill && routeToMastery) nextStepSkill.textContent = uiText('dashboard.mastery.unit', {code: 'PHY7-U01'}, dashboardTextHy);
  if (recommendationTitle) recommendationTitle.textContent = title;
  if (recommendationText) recommendationText.textContent = text;
  if (resume) {
    resume.dataset.masteryRoute = routeToMastery ? "true" : "false";
    if (routeToMastery) {
      resume.disabled = false;
      resume.textContent = title;
    }
  }
}

async function refresh() {
  if (busy) return;
  const panel = $("dashboardContent");
  if (!panel || panel.classList.contains("hidden")) return;
  busy = true;
  ensureCard();
  const { data, error } = await invokeRateAware(supabase,"get-mastery-check-status", { body: {} });
  busy = false;
  if (error || !data) {
    lastStatus = null;
    const title = $("masteryCheckTitle");
    const text = $("masteryCheckText");
    if (title) title.textContent = uiText('dashboard.mastery-dashboard.refresh.023', undefined, dashboardTextHy);
    if (text) text.textContent = (rateLimitMessage(error) ?? (uiText('dashboard.mastery-dashboard.refresh.024', undefined, dashboardTextHy)));
    const btn = $("masteryCheckBtn");
    if (btn) {
      btn.disabled = false;
      btn.textContent = uiText('dashboard.mastery-dashboard.refresh.025', undefined, dashboardTextHy);
    }
    const resume = $("resumeLearningBtn");
    if (resume) {
      resume.dataset.masteryRoute = "false";
      delete resume.dataset.masteryRemediationSkill;
    }
    return;
  }
  render(data);
}

const resume = $("resumeLearningBtn");
resume?.addEventListener("click", (event) => {
  if (resume.dataset.masteryRoute === "true") {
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
    if (!dashboard.classList.contains("hidden")) queueMicrotask(refresh);
  });
  observer.observe(dashboard, { attributes: true, attributeFilter: ["class"] });
}

supabase.auth.onAuthStateChange((_event, session) => {
  if (session) setTimeout(refresh, 300);
});
setTimeout(refresh, 600);

