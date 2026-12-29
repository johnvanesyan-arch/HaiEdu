import {uiText} from './interface-locale.mjs';
import {learningPagesTextHy} from './learning-pages-copy.hy.mjs';
import {rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml} from './text-safety.mjs';
import {setRemediationQuestion} from "./remediation.js";
import {learnerAccess,publishLearnerAccess} from './learner-access.mjs';
import {invokeLearnerFunction,createAnswerRequest,showAnswerRecovery,clearAnswerRecovery,numericAnswerInput} from './answer-response-recovery.mjs';
import {captureFocusHandoff} from './keyboard-focus.mjs';
import {practiceSelectionComplete,practiceSelectionMessage} from './practice-selection.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { routeSession, roleRoutingReady } from "./role-router.js";
import { signOutStudent } from "./student-signout.mjs";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const access=learnerAccess(supabase);
let initialAuthSequence=0,refreshTimer;
const $ = (id) => document.getElementById(id);

const authPanel = $("authPanel");
const modePanel = $("modePanel");
const practicePanel = $("practicePanel");
const authMessage = $("authMessage");
const modeMessage = $("modeMessage");
const signOutBtn = $("signOutBtn");
const answerForm = $("answerForm");
const submitBtn = $("submitBtn");
const nextBtn = $("nextBtn");
const backBtn = $("backBtn");
const answerArea = $("answerArea");
const feedback = $("feedback");
const stimulusEl = $("stimulus");
const masteryCard = $("masteryCard");

let currentSession = null;
let current = null;
let answerSubmission = null;
let questionStartedAt = null;
let dashboardData = null;
let dashboardLoadPromise = null;
let dashboardEpoch = 0;
let authenticatedAccountId = null;

const layerLabels = {
  knowledge: uiText("learn.pages.app._top_.001",undefined,learningPagesTextHy),
  application: uiText("learn.pages.app._top_.002",undefined,learningPagesTextHy),
  reasoning: uiText("learn.pages.app._top_.003",undefined,learningPagesTextHy),
  transfer: uiText("learn.pages.app._top_.004",undefined,learningPagesTextHy)
};

const statusLabels = {
  insufficient_evidence: uiText("learn.pages.app._top_.005",undefined,learningPagesTextHy),
  needs_support: uiText("learn.pages.app._top_.006",undefined,learningPagesTextHy),
  developing: uiText("learn.pages.app._top_.007",undefined,learningPagesTextHy),
  secure: uiText("learn.pages.app._top_.008",undefined,learningPagesTextHy)
};

const bandLabels = {
  strong: uiText("learn.pages.app._top_.009",undefined,learningPagesTextHy),
  developing: uiText("learn.pages.app._top_.007",undefined,learningPagesTextHy),
  needs_support: uiText("learn.pages.app._top_.006",undefined,learningPagesTextHy),
  not_assessed: uiText("learn.pages.app._top_.010",undefined,learningPagesTextHy)
};

const recommendationLabels = {
  review_prerequisite: uiText("learn.pages.app._top_.011",undefined,learningPagesTextHy),
  continue_current_skill: uiText("learn.pages.app._top_.012",undefined,learningPagesTextHy),
  advance_skill: uiText("learn.pages.app._top_.013",undefined,learningPagesTextHy),
  collect_more_evidence: uiText("learn.pages.app._top_.014",undefined,learningPagesTextHy)
};

function setAuthMessage(message, isError = false) {
  authMessage.textContent = message;
  authMessage.style.color = isError ? "#8a3342" : "#356246";
}

function setModeMessage(message, isError = false) {
  modeMessage.textContent = message;
  modeMessage.style.color = isError ? "#8a3342" : "#356246";
}

function setAuthenticated(isAuthenticated) {
  authPanel.classList.toggle("hidden", isAuthenticated);
  $("privacyLink").classList.toggle("hidden", !isAuthenticated);
  signOutBtn.classList.toggle("hidden", !isAuthenticated);
  if (isAuthenticated) {
    if (dashboardData) {
      renderDashboard(dashboardData);
      $("dashboardLoading").classList.add("hidden");
      $("dashboardContent").classList.toggle("hidden", Boolean(dashboardData?.navigationVersion));
    } else {
      void showDashboard();
    }
  } else {
    modePanel.classList.add("hidden");
    practicePanel.classList.add("hidden");
  }
}

async function signOut() {
  if (!(await signOutStudent(supabase))) return;
  current = null;
  currentSession = null;
  dashboardData = null;
  window.__HAIEDU_DASHBOARD__ = null;
  try { sessionStorage.removeItem("amp:practice-bootstrap"); } catch { /* optional storage */ }
  clearQuestion();
}

async function showDashboard({ force = false } = {}) {
  if(force){dashboardData=null;window.__HAIEDU_DASHBOARD__=null;}
  if (!force && dashboardData) {
    renderDashboard(dashboardData);
    $("dashboardLoading").classList.add("hidden");
    $("dashboardContent").classList.toggle("hidden", Boolean(dashboardData?.navigationVersion));
    return dashboardData;
  }
  if (dashboardLoadPromise) return dashboardLoadPromise;

  const epoch = dashboardEpoch;
  const pending = (async () => {
  current = null;
  currentSession = null;
  practicePanel.classList.add("hidden");
  modePanel.classList.remove("hidden");
  $("dashboardLoading").classList.remove("hidden");
  $("dashboardContent").classList.add("hidden");
  setModeMessage("");

  const {data:auth,error:authError}=await supabase.auth.getSession().catch(error=>({error}));
  if(epoch!==dashboardEpoch)return;
  if(authError||!auth?.session||!access.matchesSession(auth.session)){publishLearnerAccess({contexts:[],accessStatus:'unavailable'});return;}
  const { data, error } = await invokeLearnerFunction(supabase,"get-student-dashboard", { body: { navigation: true } });
  if (epoch !== dashboardEpoch) return;
  if (error) {
    publishLearnerAccess({contexts:[],accessStatus:"unavailable"});
    $("dashboardLoading").textContent = uiText("learn.pages.app.showDashboard.015",undefined,learningPagesTextHy);
    return setModeMessage(error.message, true);
  }

  dashboardData = data;
  window.__HAIEDU_DASHBOARD__ = data;
  window.dispatchEvent(new CustomEvent("amp-dashboard-ready", { detail: data }));
  renderDashboard(data);
  $("dashboardLoading").classList.add("hidden");
  $("dashboardContent").classList.toggle("hidden", Boolean(dashboardData?.navigationVersion));
  return data;
  })().finally(() => { if (dashboardLoadPromise === pending) dashboardLoadPromise = null; });
  dashboardLoadPromise = pending;
  return pending;
}

function renderDashboard(data) {
  if (data?.navigationVersion) {
    window.HaiEduCourseAccess = data;
    window.dispatchEvent(new CustomEvent("haiedu-navigation-ready", { detail: data }));
    window.dispatchEvent(new CustomEvent("haiedu-course-access", { detail: data }));
    $("dashboardContent").classList.add("hidden");
    return;
  }
  const diagnostic = data.latestDiagnostic;
  $("diagnosticScore").textContent = diagnostic ? `${diagnostic.correct} / ${diagnostic.answered} · ${diagnostic.percent}%` : uiText("learn.pages.app.renderDashboard.016",undefined,learningPagesTextHy);
  $("diagnosticMeta").textContent = diagnostic
    ? uiText("learn.pages.app.renderDashboard.017",undefined,learningPagesTextHy)
    : uiText("learn.pages.app.renderDashboard.018",undefined,learningPagesTextHy);

  const allSkills = data.progress ?? { completedSkills: 0, totalSkills: 10, percent: 0 };
  // Counts follow the skills the active check rule requires (all of them when the server names none).
  const progress = allSkills.requiredTotal
    ? { completedSkills: allSkills.requiredCompleted, totalSkills: allSkills.requiredTotal, percent: Math.round((allSkills.requiredCompleted / allSkills.requiredTotal) * 100) }
    : allSkills;
  $("completedSkills").textContent = `${progress.completedSkills} / ${progress.totalSkills}`;
  $("overallProgressBar").style.width = `${progress.percent}%`;

  const recommendation = data.recommendation ?? {};
  const skill = recommendation.skill;
  const actionText = {
    resume_session: uiText("learn.pages.app.renderDashboard.019",undefined,learningPagesTextHy),
    take_diagnostic: uiText("learn.pages.app.renderDashboard.020",undefined,learningPagesTextHy),
    practice_skill: uiText("learn.pages.app.renderDashboard.021",undefined,learningPagesTextHy),
    required_chapter_review: uiText("learn.pages.app.renderDashboard.022",undefined,learningPagesTextHy),
    mastery_check_retry: uiText("learn.pages.app.renderDashboard.023",undefined,learningPagesTextHy),
    review_chapter: uiText("learn.pages.app.renderDashboard.024",undefined,learningPagesTextHy),
    unit_complete: uiText("learn.pages.app.renderDashboard.025",undefined,learningPagesTextHy),
  }[recommendation.action] ?? uiText("learn.pages.app.renderDashboard.026",undefined,learningPagesTextHy);

  $("nextStepLabel").textContent = actionText;
  $("nextStepSkill").textContent = skill ? `${skill.code} · ${skill.nameHy}` : "—";
  $("recommendationTitle").textContent = skill ? `${skill.code} — ${skill.nameHy}` : actionText;
  $("recommendationText").textContent = recommendation.reasonHy ?? "—";

  const resumeBtn = $("resumeLearningBtn");
  resumeBtn.disabled = recommendation.action === "unit_complete";
  resumeBtn.textContent = actionText;

  if (recommendation.action === "resume_session" && data.activeSession) {
    const active = data.activeSession;
    $("recommendationTitle").textContent = active.mode === "diagnostic" ? uiText("learn.pages.app.renderDashboard.027",undefined,learningPagesTextHy) : uiText("learn.pages.app.renderDashboard.028",undefined,learningPagesTextHy);
    $("recommendationText").textContent = uiText("learn.pages.app.renderDashboard.029",{answered:`${active.answered}`,planned:`${active.planned}`},learningPagesTextHy);
  }

  if (!diagnostic) {
    $("practiceCardText").textContent = uiText("learn.pages.app.renderDashboard.030",undefined,learningPagesTextHy);
  } else {
    $("practiceCardText").textContent = uiText("learn.pages.app.renderDashboard.031",undefined,learningPagesTextHy);
  }

  $("startPracticeBtn").textContent = diagnostic ? uiText("learn.pages.app.renderDashboard.032",undefined,learningPagesTextHy) : uiText("learn.pages.app.renderDashboard.033",undefined,learningPagesTextHy);
  $("startDiagnosticBtn").textContent = diagnostic ? uiText("learn.pages.app.renderDashboard.034",undefined,learningPagesTextHy) : uiText("learn.pages.app.renderDashboard.035",undefined,learningPagesTextHy);
  renderSkillMap(data.skills ?? [], skill?.id ?? null);
}

function completionBadge(skill) {
  if (!skill.complete) return "";
  if (skill.completionSource === "recent_recovery") {
    return `<span class="check-chip recent-recovery">${escapeHtml(uiText("learn.pages.app.completionBadge.036",undefined,learningPagesTextHy))}</span>`;
  }
  if (skill.completionSource === "mastery") {
    return `<span class="check-chip">${escapeHtml(uiText("learn.pages.app.completionBadge.037",undefined,learningPagesTextHy))}</span>`;
  }
  return `<span class="check-chip completion-neutral">${escapeHtml(uiText("learn.pages.app.completionBadge.038",undefined,learningPagesTextHy))}</span>`;
}

function renderSkillMap(skills, recommendedSkillId) {
  const container = $("skillMap");
  container.innerHTML = "";
  for (const skill of skills) {
    const tile = document.createElement("article");
    tile.className = `skill-tile${skill.id === recommendedSkillId ? " recommended" : ""}`;
    const diag = skill.diagnostic ?? { band: "not_assessed", correct: 0, total: 0, percent: null };
    const mastery = skill.mastery;
    const diagnosticText = diag.total ? `${diag.correct}/${diag.total}` : "—";
    const masteryText = mastery
      ? uiText("learn.pages.app.renderSkillMap.039",{percent:`${mastery.percent}`,value2:`${statusLabels[mastery.status] ?? mastery.status}`},learningPagesTextHy)
      : uiText("learn.pages.app.renderSkillMap.040",undefined,learningPagesTextHy);
    tile.innerHTML = `
      <div class="skill-top">
        <div>
          <div class="skill-code">${escapeHtml(skill.code)}</div>
          <div class="skill-title">${escapeHtml(skill.nameHy)}</div>
        </div>
        ${completionBadge(skill)}
      </div>
      <div class="skill-meta">
        <span class="band-badge ${escapeHtml(diag.band)}">${escapeHtml(uiText("learn.pages.app.renderSkillMap.041",undefined,learningPagesTextHy))} ${escapeHtml(bandLabels[diag.band] ?? diag.band)} · ${escapeHtml(diagnosticText)}</span>
        <span class="mastery-chip">${escapeHtml(masteryText)}</span>
        <span class="mastery-chip">${escapeHtml(layerLabels[skill.layer] ?? skill.layer)}</span>
      </div>`;
    container.appendChild(tile);
  }
}

async function resumeRecommendedAction() {
  if (!dashboardData?.recommendation) return;
  const action = dashboardData.recommendation.action;
  if (action === "resume_session" && dashboardData.activeSession) {
    return resumeSession(dashboardData.activeSession);
  }
  if (action === "take_diagnostic") return startSession("diagnostic");
  if (action === "practice_skill") return startSession("practice", dashboardData.recommendation.skill?.id ?? null);
  if (action === "required_chapter_review" || action === "review_chapter") {
    window.location.href = "./practice.html?mode=chapter_review";
    return;
  }
  if (action === "mastery_check_retry") {
    window.location.href = "./mastery.html";
  }
}

async function resumeSession(session) {
  currentSession = session;
  modePanel.classList.add("hidden");
  practicePanel.classList.remove("hidden");
  await loadSessionItem();
}

async function startSession(mode, targetSkillId = null) {
  if (["practice", "chapter_review"].includes(mode) && !dashboardData?.latestDiagnostic) {
    window.location.href = "./diagnostic.html";
    return;
  }
  if (mode === "diagnostic") return window.location.assign("./diagnostic.html");
  const requestEpoch=dashboardEpoch,requestAccountId=authenticatedAccountId;
  setModeMessage(mode === "diagnostic" ? uiText("learn.pages.app.startSession.042",undefined,learningPagesTextHy) : uiText("learn.pages.app.startSession.043",undefined,learningPagesTextHy));
  $("startDiagnosticBtn").disabled = true;
  $("startPracticeBtn").disabled = true;
  $("resumeLearningBtn").disabled = true;

  const body = mode === "practice" && targetSkillId ? { mode, targetSkillId } : { mode };
  const { data, error } = await invokeLearnerFunction(supabase,"start-learning-session", { body });
  if(requestEpoch!==dashboardEpoch||requestAccountId!==authenticatedAccountId)return;

  $("startDiagnosticBtn").disabled = false;
  $("startPracticeBtn").disabled = false;
  $("resumeLearningBtn").disabled = false;

  if (error) return setModeMessage(uiText("learn.pages.app.startSession.044",{message:`${error.message}`},learningPagesTextHy), true);
  if (practiceSelectionComplete(data,mode)) {
    currentSession=null;current=null;
    modePanel.classList.remove('hidden');practicePanel.classList.add('hidden');
    setModeMessage('');
    const message=document.createElement('span');message.dataset.testid='practice-selection-complete';
    message.textContent=practiceSelectionMessage.title+' '+practiceSelectionMessage.description;
    const choose=document.createElement('a');choose.className='button-link';choose.textContent=practiceSelectionMessage.chooseSkill;
    const context=new URLSearchParams(),selection=new URLSearchParams(location.search);
    for(const key of ['enrollment','release','unit'])for(const value of selection.getAll(key))context.append(key,value);
    choose.href='./physics-7.html'+(context.size?'?'+context:'');
    message.append(document.createElement('br'),choose);modeMessage.append(message);
    return;
  }
  if (data?.unitComplete) {
    modePanel.classList.add("hidden");
    practicePanel.classList.remove("hidden");
    renderUnitComplete(data);
    return;
  }

  if (!data?.session?.id) return setModeMessage(uiText("learn.pages.app.startSession.045",undefined,learningPagesTextHy),true);

  currentSession = data.session;
  modePanel.classList.add("hidden");
  practicePanel.classList.remove("hidden");
  await loadSessionItem();
}

function clearQuestion() {
  $("sessionMode").textContent = "—";
  $("sessionProgress").textContent = "—";
  $("skillCode").textContent = "—";
  $("skillName").textContent = "—";
  $("itemCode").textContent = "—";
  $("difficulty").textContent = "—";
  $("sessionProgressBar").style.width = "0%";
  $("prompt").textContent = uiText("learn.pages.app.clearQuestion.046",undefined,learningPagesTextHy);
  answerArea.innerHTML = "";
  stimulusEl.innerHTML = "";
  stimulusEl.classList.add("hidden");
  feedback.className = "feedback hidden";
  feedback.innerHTML = "";
  submitBtn.disabled = true;
  nextBtn.disabled = true;
  nextBtn.dataset.action = "next";
}

async function loadSessionItem() {
  if (!currentSession?.id) return;
  const focusSessionId = currentSession.id;
  const focusHandoff = captureFocusHandoff(nextBtn.parentElement, {from: document.activeElement === nextBtn ? nextBtn : null});
  try {
    setRemediationQuestion(null);
    nextBtn.disabled = true;
    nextBtn.dataset.action = "next";
    submitBtn.disabled = true;
    feedback.className = "feedback hidden";
    feedback.innerHTML = "";
    $("prompt").textContent = uiText("learn.pages.app.loadSessionItem.047",undefined,learningPagesTextHy);
    answerArea.innerHTML = "";
    stimulusEl.innerHTML = "";
    stimulusEl.classList.add("hidden");

    const { data, error } = await invokeLearnerFunction(supabase,"get-session-item", { body: { sessionId: currentSession.id } });
    if (error) {
      $("prompt").textContent = uiText("learn.pages.app.loadSessionItem.048",undefined,learningPagesTextHy);
      feedback.className = "feedback bad";
      feedback.textContent = (rateLimitMessage(error) ?? (error.message));
      if (currentSession?.id === focusSessionId) focusHandoff.move($("prompt"));
      return;
    }

    renderSessionItem(data);
    if (currentSession?.id === focusSessionId) focusHandoff.move($("prompt"));
  } finally { focusHandoff.cancel(); }
}

function renderSessionItem(data) {
  if (data?.complete) {
    setRemediationQuestion(null);
    current = null;
    questionStartedAt = null;
    renderSessionCompletion(data);
    return;
  }

  clearAnswerRecovery(answerForm);
  current = data;
  currentSession = { ...currentSession, ...data.session };
  questionStartedAt = performance.now();
  renderQuestion(data);
  setRemediationQuestion(data);
}

answerForm.addEventListener("haiedu-hint-refresh", (event) => {
  $("feedback").className = "feedback hidden";
  $("feedback").textContent = "";
  renderSessionItem(event.detail);
  if (!event.detail.complete) $("prompt").focus();
});

function renderQuestion(data) {
  const { skill, item, session } = data;
  const isDiagnostic = session.mode === "diagnostic";
  $("sessionMode").textContent = isDiagnostic ? uiText("learn.pages.app.renderQuestion.049",undefined,learningPagesTextHy) : uiText("learn.pages.app.renderQuestion.050",undefined,learningPagesTextHy);
  $("sessionProgress").textContent = `${session.position} / ${session.total}`;
  $("skillCode").textContent = skill?.code ?? "—";
  $("skillName").textContent = skill?.nameHy ?? "—";
  $("itemCode").textContent = item.code;
  $("difficulty").textContent = `${item.difficulty}/5`;
  $("prompt").textContent = item.promptHy;
  $("sessionProgressBar").style.width = `${Math.max(0, ((session.position - 1) / session.total) * 100)}%`;
  masteryCard.classList.toggle("hidden", isDiagnostic);
  renderStimulus(item.stimulus);
  renderAnswerInput(item);
  submitBtn.disabled = false;
  nextBtn.disabled = true;
  nextBtn.textContent = uiText("learn.pages.app.renderQuestion.051",undefined,learningPagesTextHy);
  nextBtn.dataset.action = "next";
}

function renderAnswerInput(item) {
  answerArea.innerHTML = "";
  if (item.type === "single_choice") {
    for (const option of item.options ?? []) {
      const label = document.createElement("label");
      label.className = "option";
      label.innerHTML = `<input type="radio" name="answer" value="${escapeHtml(option.option_key)}" required><span><strong>${escapeHtml(option.option_key)}.</strong> ${escapeHtml(option.content_hy)}</span>`;
      answerArea.appendChild(label);
    }
    return;
  }
  if (item.type === "true_false") {
    for (const [value, text] of [["true", uiText("learn.pages.app.renderAnswerInput.052",undefined,learningPagesTextHy)], ["false", uiText("learn.pages.app.renderAnswerInput.053",undefined,learningPagesTextHy)]]) {
      const label = document.createElement("label");
      label.className = "option";
      label.innerHTML = `<input type="radio" name="answer" value="${value}" required><span>${text}</span>`;
      answerArea.appendChild(label);
    }
    return;
  }
  if (item.type === "numeric") {
    answerArea.innerHTML = numericAnswerInput(uiText("learn.pages.app.renderAnswerInput.054",undefined,learningPagesTextHy));
    return;
  }
  if (item.type === "quantity") {
    answerArea.innerHTML = `
      <div class="quantity-row">
        ${numericAnswerInput(uiText("learn.pages.app.renderAnswerInput.057",undefined,learningPagesTextHy))}
        <label>${escapeHtml(uiText("learn.pages.app.renderAnswerInput.055",undefined,learningPagesTextHy))}<input id="unitAnswer" autocomplete="off" placeholder="${escapeHtml(uiText("learn.pages.app.renderAnswerInput.056",undefined,learningPagesTextHy))}"></label>
      </div>`;
  }
}

function collectResponse() {
  const type = current?.item?.type;
  if (type === "single_choice") {
    const selected = document.querySelector('input[name="answer"]:checked');
    return selected ? { value: selected.value } : null;
  }
  if (type === "true_false") {
    const selected = document.querySelector('input[name="answer"]:checked');
    return selected ? { value: selected.value === "true" } : null;
  }
  if (type === "numeric") {
    const value = $("numericAnswer")?.value?.trim();
    return value ? { value } : null;
  }
  if (type === "quantity") {
    const value = $("numericAnswer")?.value?.trim();
    const unit = $("unitAnswer")?.value?.trim();
    return value && unit ? { value, unit } : null;
  }
  return null;
}

async function submitAnswer(event) {
  event.preventDefault();
  if (answerSubmission || !current || !currentSession?.id) return;
  const response = collectResponse();
  if (!response) {
    feedback.className = "feedback bad";
    feedback.textContent = uiText("learn.pages.app.submitAnswer.058",undefined,learningPagesTextHy);
    return;
  }

  const submission = { item: current, sessionId: currentSession.id };
  const isCurrentSubmission = () => answerSubmission === submission
    && current === submission.item && currentSession?.id === submission.sessionId;
  const focusHandoff = captureFocusHandoff(answerForm);
  answerSubmission = submission;
  answerForm.dataset.answerSubmitting = "true";
  submitBtn.disabled = true;
  try {
    const responseTimeMs = questionStartedAt ? Math.round(performance.now() - questionStartedAt) : null;
    const request = submission.item.answerRequest ??= createAnswerRequest(supabase,"submit-answer", {
      body: {
        sessionId: submission.sessionId,
        sessionItemId: submission.item.sessionItemId,
        itemId: submission.item.item.id,
        response,
        responseTimeMs,
        hintUsed: false
      }
    }, {isCurrent: () => current === submission.item && currentSession?.id === submission.sessionId});
    const {data,error,stale} = await request.send();
    if (stale || !isCurrentSubmission()) return;

    if (error) {
      if (!showAnswerRecovery(answerForm,feedback,request,{error})) submission.item.answerRequest = null;
      focusHandoff.move(submitBtn);
      return;
    }

    clearAnswerRecovery(answerForm);
    submission.item.answerRequest = null;
    const total = current.session.total;
    $("sessionProgressBar").style.width = `${Math.min(100, (current.session.position / total) * 100)}%`;
    nextBtn.disabled = false;
    nextBtn.textContent = data.session?.status === "completed" ? uiText("learn.pages.app.submitAnswer.059",undefined,learningPagesTextHy) : uiText("learn.pages.app.renderQuestion.051",undefined,learningPagesTextHy);

    if (current.session.mode === "diagnostic") {
      feedback.className = "feedback neutral";
      feedback.innerHTML = `<strong>${escapeHtml(uiText("learn.pages.app.submitAnswer.060",undefined,learningPagesTextHy))}</strong><div>${escapeHtml(uiText("learn.pages.app.submitAnswer.061",undefined,learningPagesTextHy))}</div>`;
      focusHandoff.move(nextBtn);
      return;
    }

    const correct = data.grading?.correct;
    setRemediationQuestion(current, correct === false && data.session?.status === "active" ? "incorrect" : "closed");
    feedback.className = `feedback ${correct ? "good" : "bad"}`;
    feedback.innerHTML = `<strong>${correct ? uiText("learn.pages.app.submitAnswer.062",undefined,learningPagesTextHy) : uiText("learn.pages.app.submitAnswer.063",undefined,learningPagesTextHy)}</strong><div>${correct ? uiText("learn.pages.app.submitAnswer.064",undefined,learningPagesTextHy) : uiText("learn.pages.app.submitAnswer.065",undefined,learningPagesTextHy)}</div>`;
    updateMastery(data.mastery, data.recommendation);
    focusHandoff.move(nextBtn);
  } finally {
    focusHandoff.cancel();
    if (answerSubmission === submission) {
      answerSubmission = null;
      delete answerForm.dataset.answerSubmitting;
      if (current !== submission.item || currentSession?.id !== submission.sessionId) {
        clearAnswerRecovery(answerForm);
        answerForm.dispatchEvent(new Event("haiedu-answer-controls-refresh", { bubbles: true }));
      }
    }
  }
}

function updateMastery(mastery, recommendation) {
  if (!mastery) return;
  const pct = Math.max(0, Math.min(100, Math.round(Number(mastery.score) * 100)));
  $("masteryText").textContent = uiText("learn.pages.app.updateMastery.066",{pct:`${pct}`,evidenceCount:`${mastery.evidenceCount}`},learningPagesTextHy);
  $("masteryStatus").textContent = statusLabels[mastery.status] ?? mastery.status;
  $("masteryBar").style.width = `${pct}%`;
  $("recommendation").textContent = recommendationLabels[recommendation?.action] ?? recommendation?.reason ?? "—";
}

function renderSessionCompletion(data) {
  const mode = data.session?.mode ?? currentSession?.mode;
  const diagnostic = mode === "diagnostic";
  const summary = data.summary ?? {};
  const answered = Number(summary.answered ?? data.session?.answered_count ?? 0);
  const planned = Number(summary.planned ?? data.session?.planned_item_count ?? answered);
  const correct = Number(summary.correct ?? data.session?.correct_count ?? 0);
  const percent = Number(summary.percent ?? (answered ? Math.round((correct / answered) * 100) : 0));

  $("sessionMode").textContent = diagnostic ? uiText("learn.pages.app.renderQuestion.049",undefined,learningPagesTextHy) : uiText("learn.pages.app.renderQuestion.050",undefined,learningPagesTextHy);
  $("sessionProgress").textContent = `${answered} / ${planned}`;
  $("skillCode").textContent = uiText("learn.pages.app.renderSessionCompletion.067",undefined,learningPagesTextHy);
  $("skillName").textContent = diagnostic ? uiText("learn.pages.app.renderSessionCompletion.068",undefined,learningPagesTextHy) : uiText("learn.pages.app.renderSessionCompletion.069",undefined,learningPagesTextHy);
  $("itemCode").textContent = "—";
  $("difficulty").textContent = "—";
  $("sessionProgressBar").style.width = "100%";
  $("prompt").textContent = diagnostic
    ? uiText("learn.pages.app.renderSessionCompletion.070",undefined,learningPagesTextHy)
    : uiText("learn.pages.app.renderSessionCompletion.071",undefined,learningPagesTextHy);
  answerArea.innerHTML = "";
  stimulusEl.innerHTML = "";
  stimulusEl.classList.add("hidden");
  submitBtn.disabled = true;
  masteryCard.classList.add("hidden");
  feedback.className = "feedback good";
  feedback.innerHTML = `<strong>${correct} / ${answered} ${escapeHtml(uiText("learn.pages.app.renderSessionCompletion.072",undefined,learningPagesTextHy))}${percent}%)</strong><div>${diagnostic ? uiText("learn.pages.app.renderSessionCompletion.073",undefined,learningPagesTextHy) : uiText("learn.pages.app.renderSessionCompletion.074",undefined,learningPagesTextHy)}</div>`;
  nextBtn.disabled = false;
  nextBtn.textContent = diagnostic ? uiText("learn.pages.app.renderSessionCompletion.075",undefined,learningPagesTextHy) : uiText("learn.pages.app.renderSessionCompletion.076",undefined,learningPagesTextHy);
  nextBtn.dataset.action = "dashboard";
}

function renderUnitComplete(data) {
  clearQuestion();
  $("sessionMode").textContent = uiText("learn.pages.app.renderQuestion.050",undefined,learningPagesTextHy);
  $("sessionProgress").textContent = uiText("learn.pages.app.renderSessionCompletion.067",undefined,learningPagesTextHy);
  $("skillCode").textContent = data.unitCode ?? "PHY7-U01";
  $("skillName").textContent = uiText("learn.pages.app.renderUnitComplete.077",undefined,learningPagesTextHy);
  $("prompt").textContent = data.messageHy ?? uiText("learn.pages.app.renderUnitComplete.078",undefined,learningPagesTextHy);
  $("sessionProgressBar").style.width = "100%";
  feedback.className = "feedback good";
  feedback.innerHTML = `<strong>${escapeHtml(uiText("learn.pages.app.renderUnitComplete.079",undefined,learningPagesTextHy))}</strong>`;
  masteryCard.classList.add("hidden");
  nextBtn.disabled = false;
  nextBtn.textContent = uiText("learn.pages.app.renderSessionCompletion.076",undefined,learningPagesTextHy);
  nextBtn.dataset.action = "dashboard";
}

async function handleNext() {
  if (nextBtn.dataset.action === "dashboard") return showDashboard();
  return loadSessionItem();
}

function renderStimulus(stimulus) {
  stimulusEl.innerHTML = "";
  if (!stimulus || Object.keys(stimulus).length === 0) {
    stimulusEl.classList.add("hidden");
    return;
  }
  stimulusEl.classList.remove("hidden");
  switch (stimulus.kind) {
    case "scale_spec": stimulusEl.appendChild(renderScale(stimulus)); break;
    case "displacement": stimulusEl.appendChild(renderDisplacement(stimulus)); break;
    case "unit_conversion": stimulusEl.innerHTML = `<div class="conversion"><span>${escapeHtml(stimulus.from_value)} ${escapeHtml(stimulus.from_unit)}</span><span>→</span><span>? ${escapeHtml(stimulus.to_unit)}</span></div>`; break;
    case "measurement_result": stimulusEl.innerHTML = `<div class="conversion"><span>${escapeHtml(stimulus.value)} ± ${escapeHtml(stimulus.error)} ${escapeHtml(stimulus.unit)}</span></div>`; break;
    case "stack_measurement": stimulusEl.appendChild(renderStack(stimulus)); break;
    case "displacement_procedure": stimulusEl.innerHTML = `<div class="conversion"><span>V₁</span><span>→</span><span>մարմինը ջրում</span><span>→</span><span>V₂</span><span>→</span><span>V₂ − V₁</span></div>`; break;
    default: stimulusEl.innerHTML = `<pre>${escapeHtml(JSON.stringify(stimulus, null, 2))}</pre>`;
  }
}

function renderScale(spec) {
  const wrap = document.createElement("div");
  wrap.className = "scale-wrap";
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 640 120");
  svg.setAttribute("class", "scale-svg");
  const x1 = 50, x2 = 590, y = 58;
  const lower = Number(spec.lower ?? spec.base ?? 0);
  const divisions = Number(spec.divisions ?? Math.max(5, Number(spec.mark_offset ?? 0) + 2));
  const upper = spec.upper !== undefined ? Number(spec.upper) : lower + Number(spec.division_value ?? 1) * divisions;
  const axis = document.createElementNS(svgNS, "line");
  axis.setAttribute("x1", x1); axis.setAttribute("x2", x2); axis.setAttribute("y1", y); axis.setAttribute("y2", y); axis.setAttribute("stroke", "#495668"); axis.setAttribute("stroke-width", "3"); svg.appendChild(axis);
  for (let i = 0; i <= divisions; i++) {
    const x = x1 + (x2 - x1) * (i / divisions);
    const tick = document.createElementNS(svgNS, "line");
    tick.setAttribute("x1", x); tick.setAttribute("x2", x); tick.setAttribute("y1", y - 15); tick.setAttribute("y2", y + 15); tick.setAttribute("stroke", "#495668"); tick.setAttribute("stroke-width", i === 0 || i === divisions ? "3" : "1.5"); svg.appendChild(tick);
  }
  for (const [x, text] of [[x1, String(lower)], [x2, String(upper)]]) {
    const label = document.createElementNS(svgNS, "text");
    label.setAttribute("x", x); label.setAttribute("y", 100); label.setAttribute("text-anchor", "middle"); label.textContent = text; svg.appendChild(label);
  }
  if (spec.mark_offset !== undefined) {
    const x = x1 + (x2 - x1) * (Number(spec.mark_offset) / divisions);
    const marker = document.createElementNS(svgNS, "polygon"); marker.setAttribute("points", `${x - 9},18 ${x + 9},18 ${x},38`); marker.setAttribute("fill", "#263a55"); svg.appendChild(marker);
  }
  const unitText = document.createElementNS(svgNS, "text");
  unitText.setAttribute("x", 320); unitText.setAttribute("y", 116); unitText.setAttribute("text-anchor", "middle"); unitText.textContent = spec.unit ?? ""; svg.appendChild(unitText);
  wrap.appendChild(svg);
  return wrap;
}

function renderDisplacement(spec) {
  const outer = document.createElement("div");
  const max = Math.max(Number(spec.V2 ?? 1), Number(spec.V1 ?? 1));
  outer.className = "cylinders";
  outer.appendChild(cylinder("V₁", Number(spec.V1), max, spec.unit));
  outer.appendChild(cylinder("V₂", Number(spec.V2), max, spec.unit));
  return outer;
}

function cylinder(label, value, max, unit) {
  const box = document.createElement("div");
  const vessel = document.createElement("div");
  vessel.className = "cylinder";
  const water = document.createElement("div");
  water.className = "water";
  water.style.height = `${Math.max(15, Math.min(90, (value / max) * 82))}%`;
  vessel.appendChild(water);
  const caption = document.createElement("div");
  caption.className = "cylinder-label";
  caption.textContent = `${label} = ${value} ${unit ?? ""}`;
  box.append(vessel, caption);
  return box;
}

function renderStack(spec) {
  const outer = document.createElement("div");
  const stack = document.createElement("div");
  stack.className = "stack";
  const visualCount = Math.min(10, Number(spec.count ?? 8));
  for (let i = 0; i < visualCount; i++) stack.appendChild(document.createElement("div"));
  outer.appendChild(stack);
  const caption = document.createElement("p");
  caption.className = "cylinder-label";
  caption.textContent = spec.count ? `${spec.count} հատ · ընդհանուր հաստություն ${spec.total_thickness} ${spec.unit}` : "Անուղղակի չափում՝ մի քանի նույնական շերտ միասին";
  outer.appendChild(caption);
  return outer;
}


$("startDiagnosticBtn").addEventListener("click", () => startSession("diagnostic"));
$("startPracticeBtn").addEventListener("click", () => startSession("practice"));
$("resumeLearningBtn").addEventListener("click", resumeRecommendedAction);
$("refreshDashboardBtn").addEventListener("click", () => showDashboard({ force: true }));
signOutBtn.addEventListener("click", signOut);
backBtn.addEventListener("click", showDashboard);
nextBtn.addEventListener("click", handleNext);
answerForm.addEventListener("submit", submitAnswer);

supabase.auth.onAuthStateChange((event, session) => {
  if(event!=="INITIAL_SESSION")initialAuthSequence++;
  const accountId = session?.user?.id ?? null;
  if (authenticatedAccountId !== accountId || event === "SIGNED_OUT") {
    authenticatedAccountId = accountId; ++dashboardEpoch;
    dashboardData = null; dashboardLoadPromise = null;
    window.HaiEduCourseAccess = { contexts: [] };
    window.__HAIEDU_DASHBOARD__ = null;
    window.dispatchEvent(new CustomEvent("haiedu-course-access", { detail: { contexts: [] } }));
    $("dashboardContent").classList.add("hidden");
  }
  const authEpoch = dashboardEpoch;
  if (event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION") return;
  // Check the active profile before fetching any student data.
  setTimeout(async () => {
    const route = await routeSession(session);
    if (authEpoch === dashboardEpoch && !route.redirected && !route.blocked) setAuthenticated(Boolean(session));
  }, 0);
});
// Home owns the navigation response; its shell must not fetch the same access
// independently. Refreshes discard pending work without retaining permissions.
access.subscribe(({reason})=>{
 if(!['access','join','restore','pagehide','TOKEN_REFRESHED','USER_UPDATED','session'].includes(reason))return;
 ++dashboardEpoch;dashboardData=null;dashboardLoadPromise=null;window.__HAIEDU_DASHBOARD__=null;
 clearTimeout(refreshTimer);
 if(reason==='pagehide'){publishLearnerAccess({contexts:[]});return;}
 const epoch=dashboardEpoch;
 refreshTimer=setTimeout(async()=>{
  try{
  const {data,error}=await supabase.auth.getSession();
  if(epoch!==dashboardEpoch)return;
  if(error||!data?.session){publishLearnerAccess({contexts:[],accessStatus:'signed_out'});setAuthenticated(false);return;}
  const route=await routeSession(data.session);
  if(epoch===dashboardEpoch&&!route.redirected&&!route.blocked)await showDashboard({force:true});
  }catch{if(epoch===dashboardEpoch)publishLearnerAccess({contexts:[],accessStatus:"unavailable"});}
 },0);
});
const startupAuthSequence=initialAuthSequence;
const { data: sessionData } = await supabase.auth.getSession();
const route = await roleRoutingReady;
if(startupAuthSequence===initialAuthSequence&&!route.redirected&&!route.blocked)setAuthenticated(Boolean(sessionData.session));
