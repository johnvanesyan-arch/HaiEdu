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
let busySkillId = null;

const topics = [
  { code: "PHY7-U01-T01", title: "Ֆիզիկայի ուսումնասիրման առարկան և ֆիզիկական երևույթները", sections: "§1", skillCodes: ["PHY7-U01-S01", "PHY7-U01-S02"] },
  { code: "PHY7-U01-T02", title: "Ֆիզիկոսներ և հայ անվանի ֆիզիկոսներ", sections: "§2", skillCodes: ["PHY7-U01-S03"] },
  { code: "PHY7-U01-T03", title: "Դիտումներ, փորձեր և գիտական հետազոտություն", sections: "§3", skillCodes: ["PHY7-U01-S04", "PHY7-U01-S05"] },
  { code: "PHY7-U01-T04", title: "Ֆիզիկական մեծություններ և չափումներ", sections: "§4", skillCodes: ["PHY7-U01-S06", "PHY7-U01-S07", "PHY7-U01-S08", "PHY7-U01-S09"] },
  { code: "PHY7-U01-T05", title: "Չափման փորձ և խնդիրների լուծում", sections: "§5–§6", skillCodes: ["PHY7-U01-S10"] },
];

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


function setMessage(message, isError = false) {
  const el = $("subjectMessage");
  if (!el) return;
  el.textContent = message;
  el.style.color = isError ? "#8a3342" : "#356246";
}

function skillState(skill) {
  // A passed check confirms the skills it was decided by; a saved result record names them.
  const deciding = masteryStatus?.latestCheck?.assessmentResult?.scoredSkillIds;
  if (masteryStatus?.unitComplete && (!deciding || deciding.includes(skill.id))) return "verified";
  if (skill.complete && skill.completionSource === "mastery") return "secure";
  if (skill.complete && skill.completionSource === "recent_recovery") return "recovered";
  if (skill.mastery?.status === "needs_support") return "needs_support";
  if (skill.mastery?.status === "developing") return "developing";
  if (skill.mastery?.status === "insufficient_evidence") return skill.mastery.evidenceCount > 0 ? "developing" : "not_started";
  if (skill.complete) return "secure";
  if (skill.diagnostic?.band === "needs_support") return "needs_support";
  if (skill.diagnostic?.band === "developing") return "developing";
  if (skill.diagnostic?.total > 0 || skill.mastery?.evidenceCount > 0) return "developing";
  return "not_started";
}

function renderSummary() {
  const allSkills = dashboard?.progress ?? { completedSkills: 0, totalSkills: 10, percent: 0 };
  // Counts follow the skills the active check rule requires (all of them when the server names none).
  const progress = allSkills.requiredTotal
    ? { completedSkills: allSkills.requiredCompleted, totalSkills: allSkills.requiredTotal, percent: Math.round((allSkills.requiredCompleted / allSkills.requiredTotal) * 100) }
    : allSkills;
  $("chapterProgressText").textContent = `${progress.completedSkills} / ${progress.totalSkills}`;
  $("chapterProgressMeta").textContent = masteryStatus?.unitComplete
    ? uiText("learn.pages.progress.renderSummary.007",undefined,learningPagesTextHy)
    : uiText("learn.pages.physics-7.renderSummary.006",undefined,learningPagesTextHy);
  $("chapterProgressBar").style.width = `${progress.percent}%`;
  $("chapterProgressBar")?.parentElement?.setAttribute("aria-valuenow", String(progress.percent));

  const diagnostic = dashboard?.latestDiagnostic;
  $("subjectDiagnostic").textContent = diagnostic ? `${diagnostic.correct}/${diagnostic.answered} · ${diagnostic.percent}%` : uiText("learn.pages.app.renderDashboard.016",undefined,learningPagesTextHy);
  $("subjectDiagnosticMeta").textContent = diagnostic ? uiText("learn.pages.physics-7.renderSummary.007",undefined,learningPagesTextHy) : uiText("learn.pages.physics-7.renderSummary.008",undefined,learningPagesTextHy);

  let assessmentTitle = uiText("learn.pages.mastery.prepare.009",undefined,learningPagesTextHy);
  let assessmentMeta = masteryStatus?.messageHy ?? uiText("learn.pages.physics-7.renderSummary.009",undefined,learningPagesTextHy);
  if (!masteryStatus) {
    assessmentTitle = uiText("learn.pages.progress.renderSummary.012",undefined,learningPagesTextHy);
    assessmentMeta = uiText("learn.pages.physics-7.renderSummary.010",undefined,learningPagesTextHy);
  } else if (masteryStatus?.unitComplete || masteryStatus?.lifecycleState === "mastery_passed") {
    assessmentTitle = uiText("learn.pages.mastery.renderFinalResult.021",undefined,learningPagesTextHy);
    const passPercent = masteryStatus.latestCheck?.assessmentResult?.score?.percent ?? masteryStatus.latestCheck?.percent;
    assessmentMeta = uiText("learn.pages.physics-7.renderSummary.012",{value1:`${masteryStatus.passedOnAttempt ? uiText("learn.pages.physics-7.renderSummary.011",{passedOnAttempt:`${masteryStatus.passedOnAttempt}`},learningPagesTextHy) : ""}`,value2:`${passPercent != null ? ` · ${passPercent}%` : ""}`},learningPagesTextHy);
  } else if (masteryStatus?.finalFailure || masteryStatus?.lifecycleState === "mastery_failed_final") {
    assessmentTitle = uiText("learn.pages.physics-7.renderSummary.013",undefined,learningPagesTextHy);
    assessmentMeta = uiText("learn.pages.physics-7.renderSummary.014",undefined,learningPagesTextHy);
  } else if (masteryStatus?.activeSession?.mode === "mastery_check") {
    assessmentTitle = uiText("learn.pages.mastery.prepare.001",undefined,learningPagesTextHy);
    assessmentMeta = uiText("learn.pages.physics-7.renderSummary.015",{value1:`${masteryStatus.activeSession.answered_count ?? 0}`,value2:`${masteryStatus.activeSession.planned_item_count ?? 20}`},learningPagesTextHy);
  } else if (masteryStatus?.eligible) {
    const nextAttempt = Number(masteryStatus.nextAttemptNumber ?? 1);
    assessmentTitle = nextAttempt > 1 ? uiText("learn.pages.physics-7.renderSummary.016",{nextAttempt:`${nextAttempt}`},learningPagesTextHy) : uiText("learn.pages.mastery.prepare.012",undefined,learningPagesTextHy);
    assessmentMeta = nextAttempt > 1 ? uiText("learn.pages.physics-7.renderSummary.017",undefined,learningPagesTextHy) : masteryStatus.rule?.textsHy?.ready ?? uiText("learn.pages.physics-7.renderSummary.018",undefined,learningPagesTextHy);
  } else if (masteryStatus?.retryBlocked) {
    assessmentTitle = uiText("learn.pages.physics-7.renderSummary.019",undefined,learningPagesTextHy);
  }
  $("subjectAssessment").textContent = assessmentTitle;
  $("subjectAssessmentMeta").textContent = assessmentMeta;
  const reviewLink = $("chapterReviewLink");
  const reviewAvailable = Boolean(masteryStatus?.reviewAvailable || masteryStatus?.retryBlocked);
  reviewLink.classList.toggle("hidden", !reviewAvailable);
  reviewLink.textContent = masteryStatus?.retryBlocked ? uiText("learn.pages.mastery.prepare.008",undefined,learningPagesTextHy) : uiText("learn.pages.app.renderDashboard.024",undefined,learningPagesTextHy);

  const chapterBadge = $("chapterStateBadge");
  if (!masteryStatus) {
    chapterBadge.textContent = uiText("learn.pages.progress.renderSummary.012",undefined,learningPagesTextHy);
    chapterBadge.className = "status-badge warning";
  } else if (masteryStatus?.unitComplete || masteryStatus?.lifecycleState === "mastery_passed") {
    chapterBadge.textContent = uiText("learn.pages.progress.renderSummary.006",undefined,learningPagesTextHy);
    chapterBadge.className = "status-badge success";
  } else if (masteryStatus?.finalFailure || masteryStatus?.lifecycleState === "mastery_failed_final") {
    chapterBadge.textContent = uiText("learn.pages.physics-7.renderSummary.013",undefined,learningPagesTextHy);
    chapterBadge.className = "status-badge warning";
  } else if (progress.completedSkills === progress.totalSkills && progress.totalSkills > 0) {
    chapterBadge.textContent = uiText("learn.pages.physics-7.renderSummary.020",undefined,learningPagesTextHy);
    chapterBadge.className = "status-badge info";
  } else if (progress.completedSkills > 0) {
    chapterBadge.textContent = uiText("learn.pages.physics-7.renderSummary.021",{completedSkills:`${progress.completedSkills}`,totalSkills:`${progress.totalSkills}`},learningPagesTextHy);
    chapterBadge.className = "status-badge warning";
  } else {
    chapterBadge.textContent = uiText("learn.pages.practice.renderInitialMastery.016",undefined,learningPagesTextHy);
    chapterBadge.className = "status-badge neutral";
  }
}

function renderActiveSession() {
  const learningSession = dashboard?.latestDiagnostic || dashboard?.activeSession?.mode === "diagnostic" ? dashboard?.activeSession : null;
  const masterySession = masteryStatus?.activeSession?.mode === "mastery_check" ? masteryStatus.activeSession : null;
  const session = masterySession ?? learningSession;
  const banner = $("activeSessionBanner");
  if (!session) {
    banner.classList.add("hidden");
    return;
  }

  banner.classList.remove("hidden");
  const link = $("activeSessionLink");
  if (session.mode === "mastery_check") {
    $("activeSessionTitle").textContent = uiText("learn.pages.progress.activeRoute.005",undefined,learningPagesTextHy);
    $("activeSessionText").textContent = uiText("learn.pages.physics-7.renderActiveSession.022",{value1:`${session.answered_count ?? 0}`,value2:`${session.planned_item_count ?? 20}`},learningPagesTextHy);
    link.href = "./mastery.html";
    link.textContent = uiText("learn.pages.practice.blockForActiveNonPractice.024",undefined,learningPagesTextHy);
    return;
  }

  if (session.mode === "chapter_review") {
    const answered = Number(session.answered ?? session.answered_count ?? 0);
    const planned = Number(session.planned ?? session.planned_item_count ?? 12);
    $("activeSessionTitle").textContent = uiText("learn.pages.mastery.prepare.004",undefined,learningPagesTextHy);
    $("activeSessionText").textContent = uiText("learn.pages.diagnostic.prepare.002",{answered:`${answered}`,planned:`${planned}`},learningPagesTextHy);
    link.href = "./practice.html?mode=chapter_review";
    link.textContent = uiText("learn.pages.physics-7.renderActiveSession.023",undefined,learningPagesTextHy);
    return;
  }

  const answered = Number(session.answered ?? session.answered_count ?? 0);
  const planned = Number(session.planned ?? session.planned_item_count ?? 0);
  $("activeSessionTitle").textContent = session.mode === "diagnostic" ? uiText("learn.pages.app.renderDashboard.027",undefined,learningPagesTextHy) : uiText("learn.pages.app.renderDashboard.028",undefined,learningPagesTextHy);
  $("activeSessionText").textContent = uiText("learn.pages.physics-7.renderActiveSession.024",{answered:`${answered}`,planned:`${planned}`},learningPagesTextHy);
  link.href = session.mode === "practice" ? "./practice.html" : "./index.html?resume=1";
  link.textContent = uiText("learn.pages.practice.renderCompletion.059",undefined,learningPagesTextHy);
}

function activeBlocksNewPractice(skill) {
  const masterySession = masteryStatus?.activeSession?.mode === "mastery_check" ? masteryStatus.activeSession : null;
  if (masterySession) {
    return {
      blocked: true,
      same: false,
      reason: uiText("learn.pages.physics-7.activeBlocksNewPractice.025",undefined,learningPagesTextHy),
      label: uiText("learn.pages.physics-7.activeBlocksNewPractice.026",undefined,learningPagesTextHy),
    };
  }
  const active = dashboard?.activeSession;
  if (!active) return { blocked: false, same: false, reason: "", label: "" };
  const same = active.mode === "practice" && active.targetSkill?.id === skill.id;
  if (same) return { blocked: false, same: true, reason: "", label: "" };
  if (active.mode === "diagnostic") {
    return {
      blocked: true,
      same: false,
      reason: uiText("learn.pages.physics-7.activeBlocksNewPractice.027",undefined,learningPagesTextHy),
      label: uiText("learn.pages.physics-7.activeBlocksNewPractice.028",undefined,learningPagesTextHy),
    };
  }
  if (active.mode === "chapter_review") {
    return {
      blocked: true,
      same: false,
      reason: uiText("learn.pages.physics-7.activeBlocksNewPractice.029",undefined,learningPagesTextHy),
      label: uiText("learn.pages.physics-7.activeBlocksNewPractice.030",undefined,learningPagesTextHy),
    };
  }
  return {
    blocked: true,
    same: false,
    reason: uiText("learn.pages.physics-7.activeBlocksNewPractice.031",undefined,learningPagesTextHy),
    label: uiText("learn.pages.physics-7.activeBlocksNewPractice.032",undefined,learningPagesTextHy),
  };
}

function renderSkillAction(skill, state) {
  if (!dashboard?.latestDiagnostic) return `<a class="button-link secondary skill-browser-action" href="./diagnostic.html">${escapeHtml(uiText("learn.pages.app.renderDashboard.033",undefined,learningPagesTextHy))}</a>`;
  const active = activeBlocksNewPractice(skill);
  if (active.same) return `<a class="button-link skill-browser-action" href="./practice.html">${escapeHtml(uiText("learn.pages.practice.renderCompletion.059",undefined,learningPagesTextHy))}</a>`;
  if (active.blocked) return `<button class="secondary skill-browser-action" disabled title="${escapeHtml(active.reason)}">${escapeHtml(active.label)}</button>`;
  if (state === "verified") return `<button class="secondary skill-browser-action" disabled>${escapeHtml(uiText("learn.pages.progress._top_.003",undefined,learningPagesTextHy))}</button>`;
  if ((state === "secure" || state === "recovered") && masteryStatus?.eligible) return `<a class="button-link skill-browser-action" href="./mastery.html">${escapeHtml(uiText("learn.pages.physics-7.renderSummary.020",undefined,learningPagesTextHy))}</a>`;
  if (state === "secure") return `<button class="secondary skill-browser-action" disabled>${escapeHtml(uiText("learn.pages.practice._top_.005",undefined,learningPagesTextHy))}</button>`;
  if (state === "recovered") return `<button class="secondary skill-browser-action" disabled>${escapeHtml(uiText("learn.pages.progress._top_.002",undefined,learningPagesTextHy))}</button>`;
  const label = state === "not_started" ? uiText("learn.pages.physics-7.renderSkillAction.033",undefined,learningPagesTextHy) : uiText("learn.pages.physics-7.renderSkillAction.034",undefined,learningPagesTextHy);
  return `<button class="skill-browser-action" data-practice-skill="${escapeHtml(skill.id)}">${label}</button>`;
}

function renderTopics() {
  const byCode = new Map((dashboard?.skills ?? []).map((skill) => [skill.code, skill]));
  const recommendedId = dashboard?.recommendation?.skill?.id ?? null;
  const list = $("topicList");
  list.innerHTML = "";

  for (const topic of topics) {
    const section = document.createElement("section");
    section.className = "topic-block";
    const skills = topic.skillCodes.map((code) => byCode.get(code)).filter(Boolean);
    section.innerHTML = `
      <div class="topic-head">
        <div>
          <div class="topic-code">${escapeHtml(topic.code)} · ${escapeHtml(topic.sections)}</div>
          <h3>${escapeHtml(topic.title)}</h3>
        </div>
        <span class="subtle small">${skills.length} ${escapeHtml(uiText("learn.pages.physics-7.renderTopics.035",undefined,learningPagesTextHy))}</span>
      </div>
      <div class="skill-browser-list"></div>`;

    const skillList = section.querySelector(".skill-browser-list");
    for (const skill of skills) {
      const state = skillState(skill);
      const masteryPercent = skill.mastery?.percent ?? 0;
      const diagnosticText = skill.diagnostic?.total ? uiText("learn.pages.physics-7.renderTopics.036",{correct:`${skill.diagnostic.correct}`,total:`${skill.diagnostic.total}`},learningPagesTextHy) : uiText("learn.pages.physics-7.renderTopics.037",undefined,learningPagesTextHy);
      const row = document.createElement("article");
      row.id = `skill-${skill.code}`;
      row.tabIndex = -1;
      row.className = `skill-browser-row${skill.id === recommendedId ? " recommended" : ""}`;
      row.innerHTML = `
        <div class="skill-browser-copy">
          <div class="skill-browser-meta">
            <span class="skill-code">${escapeHtml(skill.code)}</span>
            <span class="status-badge neutral">${escapeHtml(layerLabels[skill.layer] ?? skill.layer)}</span>
            ${skill.id === recommendedId ? `<span class="status-badge info">${escapeHtml(uiText("learn.pages.physics-7.renderTopics.040",undefined,learningPagesTextHy))}</span>` : ""}
          </div>
          <h4>${escapeHtml(skill.nameHy)}</h4>
          ${skill.requiredForReadiness === false ? `<small class="student-skill-note">${escapeHtml(uiText("learn.pages.physics-7.renderTopics.042",undefined,learningPagesTextHy))}</small>` : ""}
          ${skill.needsUnaidedAnswer === true ? `<small class="student-skill-note" data-testid="needs-unaided-answer">${escapeHtml(uiText("learn.pages.skill.unaidedNote",undefined,learningPagesTextHy))}</small>` : ""}
          <span class="subtle small">${escapeHtml(diagnosticText)}</span>
        </div>
        <div class="skill-browser-state">
          <div class="skill-browser-meta">
            <span class="status-badge ${stateTones[state]}">${stateLabels[state]}</span>
            <span class="skill-browser-score">${escapeHtml(uiText("learn.pages.physics-7.renderTopics.038",undefined,learningPagesTextHy))} ${skill.mastery ? `${masteryPercent}/100` : uiText("learn.pages.physics-7.renderTopics.041",undefined,learningPagesTextHy)}</span>
          </div>
          <div class="mini-progress" role="progressbar" aria-label="${escapeHtml(skill.code)} ${escapeHtml(uiText("learn.pages.physics-7.renderTopics.039",undefined,learningPagesTextHy))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${masteryPercent}">
            <div class="mini-progress-bar" style="width:${masteryPercent}%"></div>
          </div>
        </div>
        ${renderSkillAction(skill, state)}`;
      skillList.appendChild(row);
    }
    list.appendChild(section);
  }

  list.querySelectorAll("[data-practice-skill]").forEach((button) => {
    button.addEventListener("click", async () => {
      const skillId = button.dataset.practiceSkill;
      if (skillId && skillId === dashboard?.recommendation?.skill?.id) {
        await recordRecommendationTelemetry(
          supabase,
          dashboard.recommendation,
          "clicked",
          "physics_course",
        );
        sessionStorage.setItem("pendingRecommendationInstanceId", dashboard.recommendation.instanceId);
      }
      startPractice(skillId);
    });
  });
}

function focusRequestedSkill() {
  if (!window.location.hash) return;
  let targetId = "";
  try {
    targetId = decodeURIComponent(window.location.hash.slice(1));
  } catch {
    targetId = window.location.hash.slice(1);
  }
  if (!targetId.startsWith("skill-")) return;
  const target = document.getElementById(targetId);
  if (!target) return;
  requestAnimationFrame(() => {
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    target.focus({ preventScroll: true });
  });
}

function startPractice(skillId) {
  if (!skillId || busySkillId) return;
  busySkillId = skillId;
  window.location.href = `./practice.html?skill=${encodeURIComponent(skillId)}`;
}

async function loadSubject() {
  setMessage("");
  $("subjectLoading").classList.remove("hidden");
  $("subjectContent").classList.add("hidden");

  const [{ data: dash, error: dashError }, { data: status, error: statusError }, { data: lifecycle, error: lifecycleError }] = await Promise.all([
    invokeRateAware(supabase,"get-student-dashboard", { body: {} }),
    invokeRateAware(supabase,"get-mastery-check-status", { body: {} }),
    invokeRateAware(supabase,"get-chapter-mastery-lifecycle", { body: {} }),
  ]);

  if (dashError) {
    $("subjectLoading").textContent = uiText("learn.pages.physics-7.loadSubject.042",undefined,learningPagesTextHy);
    setMessage(rateLimitMessage(dashError) ?? uiText("learn.pages.physics-7.loadSubject.042",undefined,learningPagesTextHy), true);
    return;
  }
  dashboard = dash;
  masteryStatus = statusError || !status ? null : { ...status, ...(lifecycle ?? {}) };
  if (statusError) setMessage((rateLimitMessage(statusError) ?? (uiText("learn.pages.physics-7.loadSubject.043",undefined,learningPagesTextHy))), true);
  else if (lifecycleError) setMessage((rateLimitMessage(lifecycleError) ?? (uiText("learn.pages.practice.initialize.084",undefined,learningPagesTextHy))), true);

  renderSummary();
  renderActiveSession();
  renderTopics();
  if (dashboard?.recommendation?.instanceId) {
    await recordRecommendationTelemetry(
      supabase,
      dashboard.recommendation,
      "shown",
      "physics_course",
    );
  }
  $("subjectLoading").classList.add("hidden");
  $("subjectContent").classList.remove("hidden");
  focusRequestedSkill();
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

  $("authPanel").classList.add("hidden");
  $("subjectPanel").classList.remove("hidden");
  $("signOutBtn").classList.remove("hidden");
  await loadSubject();
}

$("refreshSubjectBtn")?.addEventListener("click", loadSubject);
$("signOutBtn")?.addEventListener("click", async () => {
  await signOutAccount(supabase, { redirect: "./index.html" });
});


function retryInitialize() { void initialize().catch(() => showSessionReadFailure(retryInitialize)); }
retryInitialize();
