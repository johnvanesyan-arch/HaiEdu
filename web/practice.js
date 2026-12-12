import {uiText} from './interface-locale.mjs';
import {learningPagesTextHy} from './learning-pages-copy.hy.mjs';
import {rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml} from './text-safety.mjs';
import {setRemediationQuestion} from "./remediation.js";
import {captureFocusHandoff} from './keyboard-focus.mjs';
import {invokeLearnerFunction,createAnswerRequest,showAnswerRecovery,clearAnswerRecovery,numericAnswerInput} from './answer-response-recovery.mjs';
import { signOutAccount, isTerminalAuthError, showSessionReadFailure } from './account-signout.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { recordRecommendationTelemetry } from "./recommendation-telemetry.js";
import {practiceSelectionComplete,practiceSelectionMessage} from './practice-selection.mjs';

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);

let dashboard = null;
let masteryCheckStatus = null;
let currentSession = null;
let current = null;
let answerSubmission = null;
let questionStartedAt = null;
let starting = false;

const PRACTICE_BOOTSTRAP_KEY = "amp:practice-bootstrap";
const desiredMode = new URLSearchParams(window.location.search).get("mode") === "chapter_review"
  ? "chapter_review"
  : "practice";
const isChapterReview = desiredMode === "chapter_review";

function reviewContext() {
  return currentSession?.reviewContext
    ?? currentSession?.review_context
    ?? currentSession?.metadata?.reviewContext
    ?? null;
}

function requiredChapterReview() {
  return currentSession?.reviewRequired === true
    || masteryCheckStatus?.reviewRequired === true
    || (reviewContext()?.startsWith("required_") ?? false);
}

function renderReviewContext() {
  if (!isChapterReview) return;
  $("practiceNoticeTitle").textContent = requiredChapterReview() ? uiText("learn.pages.practice.renderReviewContext.001",undefined,learningPagesTextHy) : uiText("learn.pages.practice.renderReviewContext.002",undefined,learningPagesTextHy);
  $("practiceNoticeText").textContent = requiredChapterReview()
    ? uiText("learn.pages.practice.renderReviewContext.003",undefined,learningPagesTextHy)
    : uiText("learn.pages.practice.renderReviewContext.004",undefined,learningPagesTextHy);
}

function readPracticeBootstrap(userId) {
  try {
    const raw = sessionStorage.getItem(PRACTICE_BOOTSTRAP_KEY);
    sessionStorage.removeItem(PRACTICE_BOOTSTRAP_KEY);
    if (!raw) return null;

    const cached = JSON.parse(raw);
    if (
      cached?.userId !== userId
      || !cached?.dashboard
      || !Number.isFinite(cached?.expiresAt)
      || cached.expiresAt < Date.now()
    ) {
      return null;
    }
    return cached.dashboard;
  } catch {
    sessionStorage.removeItem(PRACTICE_BOOTSTRAP_KEY);
    return null;
  }
}

const statusLabels = {
  insufficient_evidence: uiText("learn.pages.app._top_.005",undefined,learningPagesTextHy),
  needs_support: uiText("learn.pages.app._top_.006",undefined,learningPagesTextHy),
  developing: uiText("learn.pages.app._top_.007",undefined,learningPagesTextHy),
  secure: uiText("learn.pages.practice._top_.005",undefined,learningPagesTextHy),
};

const recommendationLabels = {
  review_prerequisite: uiText("learn.pages.app._top_.011",undefined,learningPagesTextHy),
  continue_current_skill: uiText("learn.pages.app._top_.012",undefined,learningPagesTextHy),
  advance_skill: uiText("learn.pages.app._top_.013",undefined,learningPagesTextHy),
  collect_more_evidence: uiText("learn.pages.practice._top_.006",undefined,learningPagesTextHy),
};

const schedulerLabels = {
  new_item: [uiText("learn.pages.practice._top_.007",undefined,learningPagesTextHy), uiText("learn.pages.practice._top_.008",undefined,learningPagesTextHy)],
  bridge: [uiText("learn.pages.practice._top_.009",undefined,learningPagesTextHy), uiText("learn.pages.practice._top_.010",undefined,learningPagesTextHy)],
  remediation: [uiText("learn.pages.practice._top_.011",undefined,learningPagesTextHy), uiText("learn.pages.practice._top_.012",undefined,learningPagesTextHy)],
  spaced_review: [uiText("learn.pages.practice._top_.013",undefined,learningPagesTextHy), uiText("learn.pages.practice._top_.014",undefined,learningPagesTextHy)],
};


function dispatchStatus(message, error = false) {
  window.dispatchEvent(new CustomEvent("amp-status", { detail: { message, error } }));
}

function showGate(title, text, actions = []) {
  $("practicePanel").classList.add("hidden");
  $("completionPanel").classList.add("hidden");
  const gate = $("practiceGate");
  gate.classList.remove("hidden");
  gate.innerHTML = "";

  const wrapper = document.createElement("div");
  wrapper.className = "practice-blocked";
  const heading = document.createElement("h2");
  heading.textContent = title;
  const paragraph = document.createElement("p");
  paragraph.className = "subtle";
  paragraph.textContent = text;
  wrapper.append(heading, paragraph);

  if (actions.length) {
    const row = document.createElement("div");
    row.className = "row";
    for (const action of actions) {
      const link = document.createElement("a");
      link.className = action.primary ? "button-link" : "ghost button-link";
      link.href = action.href;
      link.textContent = action.label;
      row.appendChild(link);
    }
    wrapper.appendChild(row);
  }
  gate.appendChild(wrapper);
}

function showPractice() {
  $("practiceGate").classList.add("hidden");
  $("completionPanel").classList.add("hidden");
  $("practicePanel").classList.remove("hidden");
}

function requestedSkillId() {
  return new URLSearchParams(window.location.search).get("skill");
}

function matchingSkill(skillId) {
  return (dashboard?.skills ?? []).find((skill) => skill.id === skillId) ?? null;
}

function currentTargetSkill() {
  const id = currentSession?.targetSkill?.id ?? currentSession?.target_skill_id ?? current?.skill?.id ?? null;
  return id ? matchingSkill(id) : null;
}

function renderInitialMastery(skill) {
  const mastery = skill?.mastery;
  if (!mastery) {
    $("masteryText").textContent = uiText("learn.pages.practice.renderInitialMastery.015",undefined,learningPagesTextHy);
    $("masteryStatus").textContent = uiText("learn.pages.practice.renderInitialMastery.016",undefined,learningPagesTextHy);
    $("masteryBar").style.width = "0%";
    $("masteryBar").parentElement?.setAttribute("aria-valuenow", "0");
    return;
  }
  updateMastery({ score: mastery.score, evidenceCount: mastery.evidenceCount, status: mastery.status }, null);
}

function blockForActiveNonPractice(session) {
  if (!session) return false;
  if (session.mode === desiredMode) return false;
  if (session.mode === "practice" && desiredMode === "chapter_review") {
    showGate(uiText("learn.pages.practice.blockForActiveNonPractice.017",undefined,learningPagesTextHy), uiText("learn.pages.practice.blockForActiveNonPractice.018",undefined,learningPagesTextHy), [
      { href: "./practice.html", label: uiText("learn.pages.app.renderDashboard.028",undefined,learningPagesTextHy), primary: true },
    ]);
    return true;
  }

  if (session.mode === "diagnostic") {
    showGate(
      uiText("learn.pages.practice.blockForActiveNonPractice.019",undefined,learningPagesTextHy),
      uiText("learn.pages.practice.blockForActiveNonPractice.020",undefined,learningPagesTextHy),
      [
        { href: "./index.html?resume=1", label: uiText("learn.pages.app.renderDashboard.027",undefined,learningPagesTextHy), primary: true },
        { href: "./index.html", label: uiText("learn.pages.practice.blockForActiveNonPractice.021",undefined,learningPagesTextHy), primary: false },
      ],
    );
    return true;
  }

  if (session.mode === "mastery_check") {
    showGate(
      uiText("learn.pages.practice.blockForActiveNonPractice.022",undefined,learningPagesTextHy),
      uiText("learn.pages.practice.blockForActiveNonPractice.023",undefined,learningPagesTextHy),
      [
        { href: "./mastery.html", label: uiText("learn.pages.practice.blockForActiveNonPractice.024",undefined,learningPagesTextHy), primary: true },
        { href: "./index.html", label: uiText("learn.pages.practice.blockForActiveNonPractice.021",undefined,learningPagesTextHy), primary: false },
      ],
    );
    return true;
  }

  showGate(uiText("learn.pages.practice.blockForActiveNonPractice.025",undefined,learningPagesTextHy), uiText("learn.pages.practice.blockForActiveNonPractice.026",undefined,learningPagesTextHy), [
    { href: "./index.html", label: uiText("learn.pages.practice.blockForActiveNonPractice.021",undefined,learningPagesTextHy), primary: true },
  ]);
  return true;
}

async function handleDiagnosticGateError(error, data, canApply = () => true) {
  let detail = data;
  if (error?.context?.json) {
    try { detail = await error.context.clone().json(); } catch { /* Use the normal error display. */ }
  }
  if (!canApply()) return true;
  if (detail?.error !== "chapter_diagnostic_required") return false;
  showGate(uiText("learn.pages.practice.handleDiagnosticGateError.027",undefined,learningPagesTextHy), detail.messageHy, [
    { href: "./diagnostic.html", label: uiText("learn.pages.practice.handleDiagnosticGateError.028",undefined,learningPagesTextHy), primary: true },
  ]);
  return true;
}

async function startOrResumePractice() {
  if (starting) return;
  starting = true;

  if (!dashboard?.latestDiagnostic) {
    showGate(uiText("learn.pages.practice.handleDiagnosticGateError.027",undefined,learningPagesTextHy), uiText("learn.pages.practice.startOrResumePractice.029",undefined,learningPagesTextHy), [
      { href: "./diagnostic.html", label: uiText("learn.pages.practice.handleDiagnosticGateError.028",undefined,learningPagesTextHy), primary: true },
    ]);
    starting = false;
    return;
  }

  const active = dashboard?.activeSession ?? null;
  if (active) {
    if (blockForActiveNonPractice(active)) {
      starting = false;
      return;
    }
    currentSession = active;
    renderReviewContext();
    showPractice();
    renderInitialMastery(currentTargetSkill());
    await loadSessionItem();
    starting = false;
    return;
  }

  const masteryActive = masteryCheckStatus?.activeSession?.mode === "mastery_check"
    ? masteryCheckStatus.activeSession
    : null;
  if (masteryActive && blockForActiveNonPractice(masteryActive)) {
    starting = false;
    return;
  }

  const requested = requestedSkillId();
  let targetSkill = requested ? matchingSkill(requested) : null;
  if (requested && !targetSkill) {
    showGate(uiText("learn.pages.practice.startOrResumePractice.030",undefined,learningPagesTextHy), uiText("learn.pages.practice.startOrResumePractice.031",undefined,learningPagesTextHy), [
      { href: "./physics-7.html", label: uiText("learn.pages.practice.startOrResumePractice.032",undefined,learningPagesTextHy), primary: true },
    ]);
    starting = false;
    return;
  }

  // A generic Practice entry belongs to the server's selection policy. Named
  // recommendation/remedial links still supply an explicit ?skill selection.
  // Do not turn a cached dashboard recommendation (or stale event ID) into one.
  const recommendationInstanceId = targetSkill?.id
    ? sessionStorage.getItem("pendingRecommendationInstanceId")
    : null;
  const body = desiredMode === "chapter_review"
    ? { mode: "chapter_review" }
    : targetSkill?.id
      ? { mode: "practice", targetSkillId: targetSkill.id, recommendationInstanceId }
      : { mode: "practice", recommendationInstanceId };
  const { data, error } = await invokeLearnerFunction(supabase,"start-learning-session", { body });
  starting = false;

  if (!error && recommendationInstanceId) {
    sessionStorage.removeItem("pendingRecommendationInstanceId");
  }

  if (await handleDiagnosticGateError(error, data)) return;
  if (error) {
    showGate(uiText("learn.pages.practice.startOrResumePractice.033",undefined,learningPagesTextHy), error.message, [
      { href: "./physics-7.html", label: uiText("learn.pages.practice.startOrResumePractice.034",undefined,learningPagesTextHy), primary: true },
    ]);
    return;
  }

  if (practiceSelectionComplete(data, desiredMode)) {
    const context = new URLSearchParams();
    const selection = new URLSearchParams(window.location.search);
    for (const key of ["enrollment", "release", "unit"]) {
      for (const value of selection.getAll(key)) context.append(key, value);
    }
    showGate(practiceSelectionMessage.title, practiceSelectionMessage.description, [
      { href: `./physics-7.html${context.size ? `?${context}` : ""}`, label: practiceSelectionMessage.chooseSkill, primary: true },
    ]);
    return;
  }

  if (data?.unitComplete) {
    renderUnitComplete(data);
    return;
  }

  if (!data?.session) {
    showGate(uiText("learn.pages.practice.startOrResumePractice.035",undefined,learningPagesTextHy), data?.messageHy ?? uiText("learn.pages.app.startSession.045",undefined,learningPagesTextHy), [
      { href: "./index.html", label: uiText("learn.pages.practice.startOrResumePractice.036",undefined,learningPagesTextHy), primary: true },
    ]);
    return;
  }

  currentSession = {
    ...data.session,
    reviewContext: data.reviewContext ?? data.session?.metadata?.reviewContext ?? null,
    reviewCycleNumber: data.reviewCycleNumber ?? data.session?.metadata?.reviewCycleNumber ?? null,
    reviewSessionNumber: data.reviewSessionNumber ?? data.session?.metadata?.reviewSessionNumber ?? null,
    reviewRequired: data.required ?? null,
  };
  renderReviewContext();
  const destination = new URL(isChapterReview ? "./practice.html?mode=chapter_review" : "./practice.html", window.location.href);
  // Starting a session consumes the skill hint, not the selected enrollment.
  // Keep every supplied context value so malformed/ambiguous input still fails
  // closed in the shared course gate rather than silently choosing a class.
  const selection = new URLSearchParams(window.location.search);
  for (const key of ["enrollment", "release", "unit"]) {
    for (const value of selection.getAll(key)) destination.searchParams.append(key, value);
  }
  history.replaceState({}, "", destination);
  showPractice();
  renderInitialMastery(targetSkill ?? currentTargetSkill());
  await loadSessionItem();
}

async function loadSessionItem() {
  if (!currentSession?.id) return;
  const focusSessionId = currentSession.id;
  const nextAction = $("nextBtn");
  const focusHandoff = captureFocusHandoff(nextAction.parentElement, {from: document.activeElement === nextAction ? nextAction : null});
  try {
    setRemediationQuestion(null);
    const nextBtn = $("nextBtn");
    const submitBtn = $("submitBtn");
    nextBtn.disabled = true;
    submitBtn.disabled = true;
    $("feedback").className = "feedback hidden";
    $("feedback").innerHTML = "";
    $("prompt").textContent = uiText("learn.pages.app.loadSessionItem.047",undefined,learningPagesTextHy);
    $("answerArea").innerHTML = "";
    $("stimulus").innerHTML = "";
    $("stimulus").classList.add("hidden");
    $("nextExplanation").textContent = uiText("learn.pages.practice.loadSessionItem.037",undefined,learningPagesTextHy);

    const { data, error } = await invokeLearnerFunction(supabase,"get-session-item", {
      body: { sessionId: currentSession.id },
    });

    if (await handleDiagnosticGateError(error, data)) return;
    if (error) {
      $("prompt").textContent = uiText("learn.pages.app.loadSessionItem.048",undefined,learningPagesTextHy);
      $("feedback").className = "feedback bad";
      $("feedback").textContent = (rateLimitMessage(error) ?? (error.message));
      nextBtn.disabled = false;
      nextBtn.textContent = uiText("learn.pages.practice.loadSessionItem.038",undefined,learningPagesTextHy);
      nextBtn.dataset.action = "retry";
      if (currentSession?.id === focusSessionId) focusHandoff.move(nextBtn);
      return;
    }

    renderSessionItem(data);
    if (currentSession?.id === focusSessionId) focusHandoff.move(data?.complete ? $("completionTitle") : $("prompt"));
  } finally { focusHandoff.cancel(); }
}

function renderSessionItem(data) {
  if (data?.complete) {
    setRemediationQuestion(null);
    current = null;
    questionStartedAt = null;
    renderCompletion(data);
    return;
  }

  clearAnswerRecovery($("answerForm"));
  current = data;
  currentSession = { ...currentSession, ...data.session };
  questionStartedAt = performance.now();
  renderQuestion(data);
  setRemediationQuestion(data);
}

$("answerForm").addEventListener("haiedu-hint-refresh", (event) => {
  $("feedback").className = "feedback hidden";
  $("feedback").textContent = "";
  renderSessionItem(event.detail);
  if (!event.detail.complete) $("prompt").focus();
});

function renderQuestion(data) {
  const { skill, item, session } = data;
  $("skillCode").textContent = isChapterReview ? "" : skill?.code ?? "—";
  $("skillCode").classList.toggle("hidden", isChapterReview);
  $("skillName").textContent = skill?.nameHy ?? "—";
  $("itemCode").dataset.itemCode = item.code;
  $("itemCode").textContent = isChapterReview ? "" : item.code;
  $("itemCode").classList.toggle("hidden", isChapterReview);
  $("difficulty").textContent = uiText("learn.pages.practice.renderQuestion.039",{difficulty:`${item.difficulty}`},learningPagesTextHy);
  $("prompt").textContent = item.promptHy;
  $("sessionProgress").textContent = `${session.position} / ${session.total}`;

  const before = Math.max(0, ((session.position - 1) / session.total) * 100);
  $("sessionProgressBar").style.width = `${before}%`;
  $("sessionProgressBar").parentElement?.setAttribute("aria-valuenow", String(Math.round(before)));

  const selectionMode = data.scheduler?.selectionMode ?? data.remediation?.selectionReason ?? "new_item";
  const [badge, note] = isChapterReview
    ? [uiText("learn.pages.practice.renderQuestion.040",undefined,learningPagesTextHy), uiText("learn.pages.practice.renderQuestion.041",undefined,learningPagesTextHy)]
    : schedulerLabels[selectionMode] ?? schedulerLabels.new_item;
  $("adaptiveBadge").textContent = badge;
  $("adaptiveNote").textContent = note;

  renderStimulus(item.stimulus);
  renderAnswerInput(item);
  $("submitBtn").disabled = false;
  $("nextBtn").disabled = true;
  $("nextBtn").textContent = uiText("learn.pages.app.renderQuestion.051",undefined,learningPagesTextHy);
  $("nextBtn").dataset.action = "next";
}

function renderAnswerInput(item) {
  const answerArea = $("answerArea");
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

function lockAnswerControls() {
  $("answerArea").querySelectorAll("input, select, textarea, button").forEach((control) => {
    control.disabled = true;
  });
}

async function submitAnswer(event) {
  event.preventDefault();
  if (answerSubmission || !current || !currentSession?.id) return;

  const response = collectResponse();
  if (!response) {
    $("feedback").className = "feedback bad";
    $("feedback").textContent = uiText("learn.pages.app.submitAnswer.058",undefined,learningPagesTextHy);
    return;
  }

  const form = $("answerForm");
  const focusHandoff = captureFocusHandoff(form);
  const submission = { item: current, sessionId: currentSession.id };
  const isCurrentSubmission = () => answerSubmission === submission
    && current === submission.item && currentSession?.id === submission.sessionId;
  answerSubmission = submission;
  form.dataset.answerSubmitting = "true";
  $("submitBtn").disabled = true;
  try {
    const responseTimeMs = questionStartedAt ? Math.round(performance.now() - questionStartedAt) : null;
    const request = submission.item.answerRequest ??= createAnswerRequest(supabase,"submit-answer", {
      body: {
        sessionId: submission.sessionId,
        sessionItemId: submission.item.sessionItemId,
        itemId: submission.item.item.id,
        response,
        responseTimeMs,
        hintUsed: false,
      },
    }, {isCurrent: () => current === submission.item && currentSession?.id === submission.sessionId});
    const {data,error,stale} = await request.send();
    if (stale || !isCurrentSubmission()) return;

    if (await handleDiagnosticGateError(error, data, isCurrentSubmission)) return;
    if (!isCurrentSubmission()) return;
    if (error) {
      if (!showAnswerRecovery(form,$("feedback"),request,{error})) submission.item.answerRequest = null;
      focusHandoff.move($("submitBtn"));
      return;
    }

    clearAnswerRecovery(form);
    submission.item.answerRequest = null;
    lockAnswerControls();
    const total = current.session.total;
    const done = Math.min(100, (current.session.position / total) * 100);
    $("sessionProgressBar").style.width = `${done}%`;
    $("sessionProgressBar").parentElement?.setAttribute("aria-valuenow", String(Math.round(done)));

    const nextBtn = $("nextBtn");
    nextBtn.disabled = false;
    nextBtn.textContent = data.session?.status === "completed" ? uiText("learn.pages.practice.submitAnswer.042",undefined,learningPagesTextHy) : uiText("learn.pages.app.renderQuestion.051",undefined,learningPagesTextHy);
    nextBtn.dataset.action = "next";

    const correct = Boolean(data.grading?.correct);
    setRemediationQuestion(current, data.grading?.correct === false && data.session?.status === "active" ? "incorrect" : "closed");
    const usedHelp = Boolean(data.grading?.usedHelp);
    const remediation = data.remediation?.messageHy ?? "";
    const feedback = $("feedback");
    feedback.className = `feedback ${correct ? "good" : "bad"}`;

    if (correct && usedHelp) {
      feedback.innerHTML = `<strong>${escapeHtml(uiText("learn.pages.practice.submitAnswer.043",undefined,learningPagesTextHy))}</strong><div>${escapeHtml(remediation || uiText("learn.pages.practice.submitAnswer.044",undefined,learningPagesTextHy))}</div>`;
      $("nextExplanation").textContent = uiText("learn.pages.practice.submitAnswer.045",undefined,learningPagesTextHy);
    } else if (correct) {
      feedback.innerHTML = `<strong>${escapeHtml(uiText("learn.pages.app.submitAnswer.062",undefined,learningPagesTextHy))}</strong><div>${escapeHtml(remediation || uiText("learn.pages.practice.submitAnswer.046",undefined,learningPagesTextHy))}</div>`;
      $("nextExplanation").textContent = uiText("learn.pages.practice.submitAnswer.047",undefined,learningPagesTextHy);
    } else {
      feedback.innerHTML = `<strong>${escapeHtml(uiText("learn.pages.practice.submitAnswer.048",undefined,learningPagesTextHy))}</strong><div>${escapeHtml(remediation || uiText("learn.pages.practice.submitAnswer.049",undefined,learningPagesTextHy))}</div>`;
      $("nextExplanation").textContent = uiText("learn.pages.practice.submitAnswer.050",undefined,learningPagesTextHy);
    }

    updateMastery(data.mastery, data.recommendation);
    focusHandoff.move(nextBtn);
    if (data.recommendation?.instanceId) {
      void recordRecommendationTelemetry(
        supabase,
        data.recommendation,
        "shown",
        "practice_feedback",
      );
    }
  } finally {
    focusHandoff.cancel();
    if (answerSubmission === submission) {
      answerSubmission = null;
      delete form.dataset.answerSubmitting;
      if (current !== submission.item || currentSession?.id !== submission.sessionId) {
        clearAnswerRecovery($("answerForm"));
        form.dispatchEvent(new Event("haiedu-answer-controls-refresh", { bubbles: true }));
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
  $("masteryBar").parentElement?.setAttribute("aria-valuenow", String(pct));
  $("recommendation").textContent = recommendationLabels[recommendation?.action]
    ?? recommendation?.reason
    ?? uiText("learn.pages.practice.updateMastery.051",undefined,learningPagesTextHy);
}

function renderCompletion(data) {
  $("practiceGate").classList.add("hidden");
  $("practicePanel").classList.add("hidden");
  const panel = $("completionPanel");
  panel.classList.remove("hidden");

  const summary = data.summary ?? {};
  const answered = Number(summary.answered ?? data.session?.answered_count ?? 0);
  const planned = Number(summary.planned ?? data.session?.planned_item_count ?? answered);
  const correct = Number(summary.correct ?? data.session?.correct_count ?? 0);
  const percent = Number(summary.percent ?? (answered ? Math.round((correct / answered) * 100) : 0));
  const reason = summary.reason ?? data.session?.metadata?.completionReason ?? "completed";

  $("completionAnswered").textContent = uiText("learn.pages.practice.renderCompletion.052",{answered:`${answered}`},learningPagesTextHy);
  $("completionCorrect").textContent = String(correct);
  $("completionPercent").textContent = `${percent}%`;

  if (isChapterReview) {
    const required = requiredChapterReview();
    $("completionTitle").textContent = required ? uiText("learn.pages.practice.renderCompletion.053",undefined,learningPagesTextHy) : uiText("learn.pages.practice.renderCompletion.054",undefined,learningPagesTextHy);
    $("completionText").textContent = required
      ? uiText("learn.pages.practice.renderCompletion.055",undefined,learningPagesTextHy)
      : uiText("learn.pages.practice.renderCompletion.056",undefined,learningPagesTextHy);
    const coverage = data.reviewCoverage;
    $("completionReason").textContent = coverage?.current_cycle_coverage_percent == null
      ? uiText("learn.pages.practice.renderCompletion.057",undefined,learningPagesTextHy)
      : uiText("learn.pages.practice.renderCompletion.058",{current_cycle_coverage_percent:`${coverage.current_cycle_coverage_percent}`,current_cycle_unique_items_seen:`${coverage.current_cycle_unique_items_seen}`,current_cycle_eligible_pool_size:`${coverage.current_cycle_eligible_pool_size}`},learningPagesTextHy);
    const primary = $("completionPrimaryAction");
    primary.href = required ? "./mastery.html" : "./physics-7.html";
    primary.textContent = required ? uiText("learn.pages.app.renderDashboard.023",undefined,learningPagesTextHy) : uiText("learn.pages.practice.renderCompletion.059",undefined,learningPagesTextHy);
    const secondary = $("completionSecondaryAction");
    secondary.href = required ? "./physics-7.html" : "./practice.html?mode=chapter_review";
    secondary.textContent = required ? uiText("learn.pages.app.renderSessionCompletion.075",undefined,learningPagesTextHy) : uiText("learn.pages.practice.renderCompletion.060",undefined,learningPagesTextHy);
    return;
  }

  const endedEarly = planned > answered;
  const messages = {
    mastery_reached: {
      title: uiText("learn.pages.practice.renderCompletion.061",undefined,learningPagesTextHy),
      text: endedEarly
        ? uiText("learn.pages.practice.renderCompletion.062",{planned:`${planned}`},learningPagesTextHy)
        : uiText("learn.pages.practice.renderCompletion.063",undefined,learningPagesTextHy),
      reason: uiText("learn.pages.practice.renderCompletion.064",undefined,learningPagesTextHy),
    },
    independent_recovery: {
      title: uiText("learn.pages.practice.renderCompletion.065",undefined,learningPagesTextHy),
      text: endedEarly
        ? uiText("learn.pages.practice.renderCompletion.066",{planned:`${planned}`},learningPagesTextHy)
        : uiText("learn.pages.practice.renderCompletion.067",undefined,learningPagesTextHy),
      reason: uiText("learn.pages.practice.renderCompletion.068",undefined,learningPagesTextHy),
    },
    item_limit_reached: {
      title: uiText("learn.pages.practice.renderCompletion.069",undefined,learningPagesTextHy),
      text: uiText("learn.pages.practice.renderCompletion.070",{planned:`${planned}`},learningPagesTextHy),
      reason: uiText("learn.pages.practice.renderCompletion.071",undefined,learningPagesTextHy),
    },
    completed: {
      title: uiText("learn.pages.practice.renderCompletion.069",undefined,learningPagesTextHy),
      text: uiText("learn.pages.practice.renderCompletion.072",undefined,learningPagesTextHy),
      reason: uiText("learn.pages.practice.renderCompletion.073",undefined,learningPagesTextHy),
    },
  };
  const message = messages[reason] ?? messages.completed;
  $("completionTitle").textContent = message.title;
  $("completionText").textContent = message.text;
  $("completionReason").textContent = uiText("learn.pages.practice.renderCompletion.074",{reason:`${message.reason}`},learningPagesTextHy);
}

function renderUnitComplete(data) {
  $("practiceGate").classList.add("hidden");
  $("practicePanel").classList.add("hidden");
  const panel = $("completionPanel");
  panel.classList.remove("hidden");
  $("completionTitle").textContent = uiText("learn.pages.practice.renderUnitComplete.075",undefined,learningPagesTextHy);
  $("completionText").textContent = data.messageHy ?? uiText("learn.pages.practice.renderUnitComplete.076",undefined,learningPagesTextHy);
  $("completionAnswered").textContent = "—";
  $("completionCorrect").textContent = "—";
  $("completionPercent").textContent = "—";
  $("completionReason").textContent = uiText("learn.pages.practice.renderUnitComplete.077",undefined,learningPagesTextHy);
}

function renderStimulus(stimulus) {
  const stimulusEl = $("stimulus");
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
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Չափիչ սարքի սանդղակ");
  const x1 = 50, x2 = 590, y = 58;
  const lower = Number(spec.lower ?? spec.base ?? 0);
  const divisions = Number(spec.divisions ?? Math.max(5, Number(spec.mark_offset ?? 0) + 2));
  const upper = spec.upper !== undefined ? Number(spec.upper) : lower + Number(spec.division_value ?? 1) * divisions;

  const axis = document.createElementNS(svgNS, "line");
  axis.setAttribute("x1", x1); axis.setAttribute("x2", x2); axis.setAttribute("y1", y); axis.setAttribute("y2", y);
  axis.setAttribute("stroke", "#495668"); axis.setAttribute("stroke-width", "3");
  svg.appendChild(axis);

  for (let i = 0; i <= divisions; i += 1) {
    const x = x1 + (x2 - x1) * (i / divisions);
    const tick = document.createElementNS(svgNS, "line");
    tick.setAttribute("x1", x); tick.setAttribute("x2", x); tick.setAttribute("y1", y - 15); tick.setAttribute("y2", y + 15);
    tick.setAttribute("stroke", "#495668"); tick.setAttribute("stroke-width", i === 0 || i === divisions ? "3" : "1.5");
    svg.appendChild(tick);
  }

  for (const [x, text] of [[x1, String(lower)], [x2, String(upper)]]) {
    const label = document.createElementNS(svgNS, "text");
    label.setAttribute("x", x); label.setAttribute("y", 100); label.setAttribute("text-anchor", "middle"); label.textContent = text;
    svg.appendChild(label);
  }

  if (spec.mark_offset !== undefined) {
    const x = x1 + (x2 - x1) * (Number(spec.mark_offset) / divisions);
    const marker = document.createElementNS(svgNS, "polygon");
    marker.setAttribute("points", `${x - 9},18 ${x + 9},18 ${x},38`);
    marker.setAttribute("fill", "#263a55");
    svg.appendChild(marker);
  }

  const unitText = document.createElementNS(svgNS, "text");
  unitText.setAttribute("x", 320); unitText.setAttribute("y", 116); unitText.setAttribute("text-anchor", "middle");
  unitText.textContent = spec.unit ?? "";
  svg.appendChild(unitText);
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
  for (let i = 0; i < visualCount; i += 1) stack.appendChild(document.createElement("div"));
  outer.appendChild(stack);
  const caption = document.createElement("p");
  caption.className = "cylinder-label";
  caption.textContent = spec.count
    ? `${spec.count} հատ · ընդհանուր հաստություն ${spec.total_thickness} ${spec.unit}`
    : "Անուղղակի չափում՝ մի քանի նույնական շերտ միասին";
  outer.appendChild(caption);
  return outer;
}

async function initialize() {
  if (isChapterReview) {
    document.title = uiText("learn.pages.practice.initialize.078",undefined,learningPagesTextHy);
    $("practiceEyebrow").textContent = uiText("learn.pages.practice.initialize.079",undefined,learningPagesTextHy);
    $("practiceHeading").textContent = uiText("learn.pages.practice.initialize.080",undefined,learningPagesTextHy);
    $("practiceNoticeTitle").textContent = uiText("learn.pages.practice.renderQuestion.040",undefined,learningPagesTextHy);
    $("practiceNoticeText").textContent = uiText("learn.pages.practice.initialize.081",undefined,learningPagesTextHy);
    $("sessionMode").textContent = uiText("learn.pages.practice.renderQuestion.040",undefined,learningPagesTextHy);
    $("masteryCard").classList.add("hidden");
  }
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) {
    window.location.replace("./index.html");
    return;
  }

  const cachedDashboard = readPracticeBootstrap(sessionData.session.user.id);
  if (cachedDashboard?.latestDiagnostic) {
    dashboard = cachedDashboard;
    await startOrResumePractice();
    return;
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData?.user) {
    if (isTerminalAuthError(userError)) await signOutAccount(supabase, { scope: "local", expectedSession: sessionData.session, redirect: "./index.html" });
    else showSessionReadFailure(retryInitialize);
    return;
  }

  const [{ data: dash, error: dashError }, { data: check, error: checkError }, { data: lifecycle, error: lifecycleError }] = await Promise.all([
    invokeLearnerFunction(supabase,"get-student-dashboard", { body: {} }),
    invokeLearnerFunction(supabase,"get-mastery-check-status", { body: {} }),
    invokeLearnerFunction(supabase,"get-chapter-mastery-lifecycle", { body: {} }),
  ]);

  if (dashError) {
    showGate(uiText("learn.pages.practice.initialize.082",undefined,learningPagesTextHy), dashError.message, [
      { href: "./index.html", label: uiText("learn.pages.practice.blockForActiveNonPractice.021",undefined,learningPagesTextHy), primary: true },
    ]);
    return;
  }

  dashboard = dash;
  masteryCheckStatus = checkError ? lifecycle ?? null : { ...check, ...(lifecycle ?? {}) };
  if (checkError) dispatchStatus(uiText("learn.pages.practice.initialize.083",undefined,learningPagesTextHy), true);
  else if (lifecycleError) dispatchStatus(uiText("learn.pages.practice.initialize.084",undefined,learningPagesTextHy), true);
  await startOrResumePractice();
}

$("answerForm")?.addEventListener("submit", submitAnswer);
$("nextBtn")?.addEventListener("click", () => loadSessionItem());

function retryInitialize() { void initialize().catch(() => showSessionReadFailure(retryInitialize)); }
retryInitialize();
