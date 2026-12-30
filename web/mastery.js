import {uiText} from './interface-locale.mjs';
import {learningPagesTextHy} from './learning-pages-copy.hy.mjs';
import {rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml} from './text-safety.mjs';
import {invokeLearnerFunction,createAnswerRequest,showAnswerRecovery,clearAnswerRecovery,numericAnswerInput} from './answer-response-recovery.mjs';
import {captureFocusHandoff} from './keyboard-focus.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { assessmentScopeText, assessmentGroupMarkup } from './assessment-reporting.mjs';
// A check scored by a versioned rule (I-2) brings its rule text and saved result record.
// Without them the page keeps today's wording and scores.
const savedScore = (record, fallback) => record?.score ?? fallback;
const groupsMarkup = record => (record?.groups ?? []).map((g) => assessmentGroupMarkup(g)).join("");

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
let currentSession = null;
let current = null;
let answerSubmission = null;
let startedAt = null;


function setStateBadge(text, tone = "neutral") {
  const badge = $("masteryStateBadge");
  if (!badge) return;
  badge.textContent = text;
  badge.className = `status-badge ${tone}`;
}

function routeForActive(active) {
  if (active?.mode === "diagnostic") return "./diagnostic.html";
  if (active?.mode === "practice") return "./practice.html";
  if (active?.mode === "chapter_review") return "./practice.html?mode=chapter_review";
  return "./mastery.html";
}

async function status() {
  const [{ data, error }, { data: lifecycle, error: lifecycleError }] = await Promise.all([
    invokeLearnerFunction(supabase,"get-mastery-check-status", { body: {} }),
    invokeLearnerFunction(supabase,"get-chapter-mastery-lifecycle", { body: {} }),
  ]);
  if (error) throw error;
  if (lifecycleError) console.warn("mastery lifecycle unavailable", lifecycleError);
  return { ...data, ...(lifecycle ?? {}) };
}

function renderRequired(skills = []) {
  $("requiredSkills").innerHTML = skills.length
    ? `<div class="assessment-skill-results" style="margin-top:1rem">${skills.map((s) => `<article class="assessment-skill-result"><div class="skill-code">${escapeHtml(s.code)}</div><div class="skill-title">${escapeHtml(s.nameHy)}</div>${s.needsUnaidedAnswer === true ? `<small class="student-skill-note" data-testid="needs-unaided-answer">${escapeHtml(uiText("learn.pages.skill.unaidedNote",undefined,learningPagesTextHy))}</small>` : ""}</article>`).join("")}</div>`
    : "";
}

function lifecycleState(statusPayload) {
  return statusPayload?.lifecycleState ?? statusPayload?.masteryState?.lifecycleState ?? statusPayload?.masteryState?.lifecycle_state ?? null;
}

function attemptNumber(value) {
  return Number(value?.attemptNumber ?? value?.attempt_number ?? value?.masteryAttemptNumber ?? value?.mastery_attempt_number ?? 0);
}

function isFinalFailure(value) {
  return lifecycleState(value) === "mastery_failed_final"
    || value?.finalFailure === true
    || (!value?.passed && attemptNumber(value) === 3);
}

function setResultActions({ primaryHref, primaryText, showReview = false, secondaryHref = "./physics-7.html", secondaryText = uiText("learn.pages.app.renderSessionCompletion.075",undefined,learningPagesTextHy) }) {
  const primary = $("resultPrimaryAction");
  primary.href = primaryHref;
  primary.textContent = primaryText;
  const review = $("resultReviewAction");
  review.classList.toggle("hidden", !showReview);
  const secondary = $("resultSecondaryAction");
  secondary.href = secondaryHref;
  secondary.textContent = secondaryText;
}

async function prepare() {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) {
    window.location.href = "./index.html";
    return;
  }

  try {
    const s = await status();
    const active = s.activeSession;
    if (s.rule?.textsHy?.rule) {
      $("masteryRuleText").textContent = s.rule.textsHy.rule;
      $("masteryRuleText").parentElement.classList.add("assessment-rule-wide");
    }

    if ((s.unitComplete || lifecycleState(s) === "mastery_passed") && s.latestCheck) {
      return renderStoredResult(s.latestCheck, true, s);
    }

    if (lifecycleState(s) === "mastery_failed_final" || s.finalFailure) {
      return renderStoredResult(s.latestCheck ?? {}, false, s);
    }

    if (active?.mode === "mastery_check") {
      setStateBadge(uiText("learn.pages.mastery.prepare.001",undefined,learningPagesTextHy), "info");
      currentSession = active;
      return openQuestionPanel();
    }

    if (active) {
      setStateBadge(uiText("learn.pages.mastery.prepare.002",undefined,learningPagesTextHy), "warning");
      $("stateTitle").textContent = uiText("learn.pages.diagnostic.prepare.003",undefined,learningPagesTextHy);
      $("stateText").textContent = uiText("learn.pages.mastery.prepare.003",undefined,learningPagesTextHy);
      $("blockingLink").href = routeForActive(active);
      $("blockingLink").textContent = active.mode === "diagnostic" ? uiText("learn.pages.app.renderDashboard.027",undefined,learningPagesTextHy) : active.mode === "chapter_review" ? uiText("learn.pages.mastery.prepare.004",undefined,learningPagesTextHy) : uiText("learn.pages.app.renderDashboard.028",undefined,learningPagesTextHy);
      $("blockingLink").classList.remove("hidden");
      return;
    }

    if (s.retryBlocked) {
      setStateBadge(uiText("learn.pages.mastery.prepare.005",undefined,learningPagesTextHy), "warning");
      $("stateTitle").textContent = uiText("learn.pages.mastery.prepare.006",undefined,learningPagesTextHy);
      $("stateText").textContent = s.messageHy ?? uiText("learn.pages.mastery.prepare.007",undefined,learningPagesTextHy);
      renderRequired(s.requiredSkills);
      $("blockingLink").href = "./practice.html?mode=chapter_review";
      $("blockingLink").textContent = uiText("learn.pages.mastery.prepare.008",undefined,learningPagesTextHy);
      $("blockingLink").classList.remove("hidden");
      return;
    }

    if (!s.eligible) {
      setStateBadge(uiText("learn.pages.mastery.prepare.009",undefined,learningPagesTextHy), "neutral");
      $("stateTitle").textContent = uiText("learn.pages.mastery.prepare.010",undefined,learningPagesTextHy);
      $("stateText").textContent = s.messageHy;
      renderRequired(s.requiredSkills);
      if (s.requiredSkills?.[0]?.id) {
        const first = s.requiredSkills[0];
        $("blockingLink").href = `./practice.html?skill=${encodeURIComponent(first.id)}`;
        $("blockingLink").textContent = uiText("learn.pages.mastery.prepare.011",{code:`${first.code}`},learningPagesTextHy);
        $("blockingLink").classList.remove("hidden");
      }
      return;
    }

    setStateBadge(uiText("learn.pages.mastery.prepare.012",undefined,learningPagesTextHy), "info");
    const nextAttempt = Number(s.nextAttemptNumber ?? s.attemptNumber ?? 1);
    $("stateTitle").textContent = nextAttempt > 1 ? uiText("learn.pages.app.renderDashboard.023",undefined,learningPagesTextHy) : uiText("learn.pages.mastery.prepare.013",undefined,learningPagesTextHy);
    const attemptText = nextAttempt > 1 ? uiText("learn.pages.mastery.prepare.014",{nextAttempt:`${nextAttempt}`},learningPagesTextHy) : "";
    $("stateText").textContent = s.rule?.textsHy?.rule
      ? uiText("learn.pages.mastery.prepare.018",{value1:`${attemptText}`,questions:`${s.rule.questions}`},learningPagesTextHy)
      : uiText("learn.pages.mastery.prepare.015",{value1:`${attemptText}`},learningPagesTextHy);
    $("startBtn").classList.remove("hidden");
  } catch (err) {
    setStateBadge(uiText("learn.pages.mastery.prepare.016",undefined,learningPagesTextHy), "danger");
    $("stateTitle").textContent = uiText("learn.pages.mastery.prepare.017",undefined,learningPagesTextHy);
    $("stateText").textContent = (rateLimitMessage(err) ?? (err?.message ?? String(err)));
  }
}

async function startCheck() {
  $("startBtn").disabled = true;
  $("stateText").textContent = uiText("learn.pages.mastery.startCheck.018",undefined,learningPagesTextHy);
  const { data, error } = await invokeLearnerFunction(supabase,"start-learning-session", { body: { mode: "mastery_check" } });
  $("startBtn").disabled = false;
  if (error) {
    $("stateText").textContent = (rateLimitMessage(error) ?? (error.message));
    return;
  }
  if (data.unitComplete) return prepare();
  if (data.masteryEligible === false) {
    setStateBadge(uiText("learn.pages.mastery.prepare.009",undefined,learningPagesTextHy), "neutral");
    $("stateTitle").textContent = uiText("learn.pages.mastery.prepare.010",undefined,learningPagesTextHy);
    $("stateText").textContent = data.messageHy ?? uiText("learn.pages.mastery.startCheck.019",undefined,learningPagesTextHy);
    renderRequired(data.requiredSkills ?? []);
    return;
  }
  currentSession = data.session;
  openQuestionPanel();
}

async function openQuestionPanel() {
  $("stateCard").classList.add("hidden");
  $("resultPanel").classList.add("hidden");
  $("questionPanel").classList.remove("hidden");
  await loadItem();
}

async function loadItem() {
  if (!currentSession?.id) return;
  const focusSessionId = currentSession.id, next = $("nextBtn");
  const focusHandoff = captureFocusHandoff(next.parentElement, {from: document.activeElement === next ? next : null});
  try {
    $("prompt").textContent = uiText("learn.pages.app.loadSessionItem.047",undefined,learningPagesTextHy);
    $("answerArea").innerHTML = "";
    $("feedback").className = "feedback hidden";
    $("nextBtn").classList.add("hidden");
    $("submitBtn").disabled = true;

    const { data, error } = await invokeLearnerFunction(supabase,"get-session-item", { body: { sessionId: currentSession.id } });
    if (error) {
      $("prompt").textContent = uiText("learn.pages.app.loadSessionItem.048",undefined,learningPagesTextHy);
      $("feedback").className = "feedback bad";
      $("feedback").textContent = (rateLimitMessage(error) ?? (error.message));
      $("nextBtn").textContent = uiText("learn.pages.practice.loadSessionItem.038",undefined,learningPagesTextHy);
      $("nextBtn").classList.remove("hidden");
      if (currentSession?.id === focusSessionId) focusHandoff.move($("nextBtn"));
      return;
    }
    if (data?.complete) {
      const s = await status();
      if (s.latestCheck) {
        renderStoredResult(s.latestCheck, s.unitComplete, s);
        if (currentSession?.id === focusSessionId) focusHandoff.move($("resultTitle"));
      }
      return;
    }
    clearAnswerRecovery($("answerForm"));
    current = data;
    startedAt = performance.now();
    renderQuestion(data);
    if (currentSession?.id === focusSessionId) focusHandoff.move($("prompt"));
  } finally { focusHandoff.cancel(); }
}

function renderQuestion(data) {
  const { skill, item, session } = data;
  $("progressText").textContent = `${session.position} / ${session.total}`;
  $("skillCode").textContent = skill?.code ?? "—";
  $("skillName").textContent = skill?.nameHy ?? "—";
  $("itemCode").textContent = item.code;
  $("difficulty").textContent = `${item.difficulty}/5`;
  const progress = Math.max(0, ((session.position - 1) / session.total) * 100);
  $("progressBar").style.width = `${progress}%`;
  $("progressBar").parentElement?.setAttribute("aria-valuenow", String(Math.round(progress)));
  $("prompt").textContent = item.promptHy;
  renderStimulus(item.stimulus);
  renderAnswer(item);
  $("submitBtn").disabled = false;
}

function renderAnswer(item) {
  const area = $("answerArea");
  area.innerHTML = "";
  if (item.type === "single_choice") {
    for (const option of item.options ?? []) {
      const label = document.createElement("label");
      label.className = "option";
      label.innerHTML = `<input type="radio" name="answer" value="${escapeHtml(option.option_key)}" required><span><strong>${escapeHtml(option.option_key)}.</strong> ${escapeHtml(option.content_hy)}</span>`;
      area.appendChild(label);
    }
    return;
  }
  if (item.type === "true_false") {
    area.innerHTML = `<label class="option"><input type="radio" name="answer" value="true" required><span>${escapeHtml(uiText("learn.pages.app.renderAnswerInput.052",undefined,learningPagesTextHy))}</span></label><label class="option"><input type="radio" name="answer" value="false" required><span>${escapeHtml(uiText("learn.pages.app.renderAnswerInput.053",undefined,learningPagesTextHy))}</span></label>`;
    return;
  }
  if (item.type === "numeric") {
    area.innerHTML = numericAnswerInput(uiText("learn.pages.app.renderAnswerInput.054",undefined,learningPagesTextHy));
    return;
  }
  if (item.type === "quantity") {
    area.innerHTML = `<div class="quantity-row">${numericAnswerInput(uiText("learn.pages.app.renderAnswerInput.057",undefined,learningPagesTextHy))}<label>${escapeHtml(uiText("learn.pages.app.renderAnswerInput.055",undefined,learningPagesTextHy))}<input id="unitAnswer" autocomplete="off" placeholder="${escapeHtml(uiText("learn.pages.app.renderAnswerInput.056",undefined,learningPagesTextHy))}"></label></div>`;
  }
}

function collectResponse() {
  const type = current?.item?.type;
  if (type === "single_choice" || type === "true_false") {
    const selected = document.querySelector('input[name="answer"]:checked');
    if (!selected) return null;
    return { value: type === "true_false" ? selected.value === "true" : selected.value };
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

async function submit(event) {
  event.preventDefault();
  if (answerSubmission || !current || !currentSession?.id) return;
  const response = collectResponse();
  if (!response) {
    $("feedback").className = "feedback bad";
    $("feedback").textContent = uiText("learn.pages.diagnostic.submit.011",undefined,learningPagesTextHy);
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
    const responseTimeMs = startedAt ? Math.round(performance.now() - startedAt) : null;
    const request = submission.item.answerRequest ??= createAnswerRequest(supabase,"submit-mastery-answer", {
      body: {
        sessionId: submission.sessionId,
        sessionItemId: submission.item.sessionItemId,
        itemId: submission.item.item.id,
        response,
        responseTimeMs,
      },
    }, {isCurrent: () => current === submission.item && currentSession?.id === submission.sessionId});
    const {data,error,stale} = await request.send();
    if (stale || !isCurrentSubmission()) return;
    if (error) {
      if (!showAnswerRecovery(form,$("feedback"),request,{error})) submission.item.answerRequest = null;
      focusHandoff.move($("submitBtn"));
      return;
    }

    clearAnswerRecovery(form);
    submission.item.answerRequest = null;
    const position = current.session.position;
    const total = current.session.total;
    const progress = Math.min(100, (position / total) * 100);
    $("progressBar").style.width = `${progress}%`;
    $("progressBar").parentElement?.setAttribute("aria-valuenow", String(Math.round(progress)));
    if (data.finalResult) {
      renderFinalResult({ ...data.finalResult.lifecycle, ...data.finalResult });
      focusHandoff.move($("resultTitle"));
      return;
    }

    $("feedback").className = "feedback neutral";
    $("feedback").innerHTML = `<strong>${escapeHtml(uiText("learn.pages.app.submitAnswer.060",undefined,learningPagesTextHy))}</strong><div>${escapeHtml(uiText("learn.pages.mastery.submit.020",undefined,learningPagesTextHy))}</div>`;
    $("nextBtn").textContent = uiText("learn.pages.app.renderQuestion.051",undefined,learningPagesTextHy);
    $("nextBtn").classList.remove("hidden");
    focusHandoff.move($("nextBtn"));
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

function renderFinalResult(result) {
  $("questionPanel").classList.add("hidden");
  $("stateCard").classList.add("hidden");
  $("resultPanel").classList.remove("hidden");
  const finalFailure = isFinalFailure(result);
  $("resultTitle").textContent = result.passed
    ? uiText("learn.pages.mastery.renderFinalResult.021",undefined,learningPagesTextHy)
    : finalFailure ? uiText("learn.pages.mastery.renderFinalResult.022",undefined,learningPagesTextHy) : uiText("learn.pages.mastery.prepare.006",undefined,learningPagesTextHy);
  const score = savedScore(result.assessmentResult, result.score);
  $("resultScore").textContent = `${score.correct}/${score.answered} · ${score.percent}%`;
  $("resultRule").textContent = result.ruleTextsHy?.rule ?? uiText("learn.pages.mastery.renderFinalResult.023",undefined,learningPagesTextHy);
  renderSkillResults(result.skillResults ?? [], result.assessmentResult);

  if (result.passed) {
    $("resultRule").textContent += uiText("learn.pages.mastery.renderFinalResult.024",{value1:`${attemptNumber(result) || 1}`},learningPagesTextHy);
    setResultActions({ primaryHref: "./physics-7.html", primaryText: uiText("learn.pages.practice.renderCompletion.059",undefined,learningPagesTextHy), showReview: true });
  } else if (finalFailure) {
    $("resultRule").textContent = uiText("learn.pages.mastery.renderFinalResult.025",undefined,learningPagesTextHy);
    setResultActions({ primaryHref: "./practice.html?mode=chapter_review", primaryText: uiText("learn.pages.app.renderDashboard.024",undefined,learningPagesTextHy) });
  } else {
    $("resultRule").textContent += uiText("learn.pages.mastery.renderFinalResult.027",{value1:`${result.failedSkills?.map((s) => s.code).join(", ") || uiText("learn.pages.mastery.renderFinalResult.026",undefined,learningPagesTextHy)}`},learningPagesTextHy);
    setResultActions({ primaryHref: "./practice.html?mode=chapter_review", primaryText: uiText("learn.pages.mastery.prepare.008",undefined,learningPagesTextHy) });
  }
  $("resultRule").textContent += ` ${assessmentScopeText}`;
}

function renderStoredResult(check, passed, statusPayload = {}) {
  $("stateCard").classList.add("hidden");
  $("questionPanel").classList.add("hidden");
  $("resultPanel").classList.remove("hidden");
  const finalFailure = !passed && isFinalFailure({ ...check, ...statusPayload });
  $("resultTitle").textContent = passed
    ? uiText("learn.pages.mastery.renderFinalResult.021",undefined,learningPagesTextHy)
    : finalFailure ? uiText("learn.pages.mastery.renderFinalResult.022",undefined,learningPagesTextHy) : uiText("learn.pages.mastery.prepare.006",undefined,learningPagesTextHy);
  const score = savedScore(check.assessmentResult, { correct: check.correct, answered: check.answered, percent: check.percent ?? 0 });
  $("resultScore").textContent = `${score.correct}/${score.answered} · ${score.percent}%`;
  $("resultRule").textContent = passed
    ? uiText("learn.pages.mastery.renderStoredResult.029",{value1:`${attemptNumber(check) ? uiText("learn.pages.mastery.renderStoredResult.028",{value1:`${attemptNumber(check)}`},learningPagesTextHy) : ""}`},learningPagesTextHy)
    : finalFailure
      ? uiText("learn.pages.mastery.renderFinalResult.025",undefined,learningPagesTextHy)
      : uiText("learn.pages.mastery.renderStoredResult.030",undefined,learningPagesTextHy);
  renderSkillResults(check.skillResults ?? [], check.assessmentResult);
  $("resultRule").textContent += ` ${assessmentScopeText}`;
  if (passed) setResultActions({ primaryHref: "./physics-7.html", primaryText: uiText("learn.pages.practice.renderCompletion.059",undefined,learningPagesTextHy), showReview: true });
  else setResultActions({
    primaryHref: "./practice.html?mode=chapter_review",
    primaryText: finalFailure ? uiText("learn.pages.app.renderDashboard.024",undefined,learningPagesTextHy) : uiText("learn.pages.mastery.prepare.008",undefined,learningPagesTextHy),
  });
}

function renderSkillResults(results, record = null) {
  // A saved result record says which skills decide the pass; the others are shown without a pass/fail tone.
  const scored = Array.isArray(record?.scoredSkillIds) ? new Set(record.scoredSkillIds) : null;
  $("resultSkills").innerHTML = groupsMarkup(record) + results.map((r) => {
    const passed = Number(r.correct) >= 1;
    const tone = scored && !scored.has(r.skillId) ? "neutral" : passed ? "success" : "danger";
    return `<article class="assessment-skill-result">
      <div class="skill-top">
        <div><div class="skill-code">${escapeHtml(r.code)}</div><div class="skill-title">${escapeHtml(r.nameHy)}</div></div>
        <span class="status-badge ${tone}">${r.correct}/${r.total}</span>
      </div>
    </article>`;
  }).join("");
}

function renderStimulus(stimulus) {
  const el = $("stimulus");
  el.innerHTML = "";
  if (!stimulus || Object.keys(stimulus).length === 0) { el.classList.add("hidden"); return; }
  el.classList.remove("hidden");
  if (stimulus.kind === "unit_conversion") {
    el.innerHTML = `<div class="conversion"><span>${escapeHtml(stimulus.from_value)} ${escapeHtml(stimulus.from_unit)}</span><span>→</span><span>? ${escapeHtml(stimulus.to_unit)}</span></div>`;
    return;
  }
  if (stimulus.kind === "measurement_result") {
    el.innerHTML = `<div class="conversion"><span>${escapeHtml(stimulus.value)} ± ${escapeHtml(stimulus.error)} ${escapeHtml(stimulus.unit)}</span></div>`;
    return;
  }
  if (stimulus.kind === "displacement" || stimulus.kind === "displacement_procedure") {
    const v1 = stimulus.V1 ?? "V₁";
    const v2 = stimulus.V2 ?? "V₂";
    el.innerHTML = `<div class="conversion"><span>V₁ = ${escapeHtml(v1)} ${escapeHtml(stimulus.unit ?? "")}</span><span>→</span><span>V₂ = ${escapeHtml(v2)} ${escapeHtml(stimulus.unit ?? "")}</span></div>`;
    return;
  }
  if (stimulus.kind === "stack_measurement") {
    el.innerHTML = `<div class="conversion"><span>${escapeHtml(stimulus.count ?? "")} հատ</span><span>→</span><span>${escapeHtml(stimulus.total_thickness ?? "?")} ${escapeHtml(stimulus.unit ?? "")}</span></div>`;
    return;
  }
  if (stimulus.kind === "scale_spec") {
    el.appendChild(renderScale(stimulus));
    return;
  }
  el.innerHTML = `<pre>${escapeHtml(JSON.stringify(stimulus, null, 2))}</pre>`;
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
    tick.setAttribute("x1", x); tick.setAttribute("x2", x); tick.setAttribute("y1", y - 15); tick.setAttribute("y2", y + 15); tick.setAttribute("stroke", "#495668"); svg.appendChild(tick);
  }
  for (const [x, text] of [[x1, String(lower)], [x2, String(upper)]]) {
    const label = document.createElementNS(svgNS, "text");
    label.setAttribute("x", x); label.setAttribute("y", 100); label.setAttribute("text-anchor", "middle"); label.textContent = text; svg.appendChild(label);
  }
  if (spec.mark_offset !== undefined) {
    const x = x1 + (x2 - x1) * (Number(spec.mark_offset) / divisions);
    const marker = document.createElementNS(svgNS, "polygon");
    marker.setAttribute("points", `${x - 9},18 ${x + 9},18 ${x},38`);
    marker.setAttribute("fill", "#263a55");
    svg.appendChild(marker);
  }
  const unit = document.createElementNS(svgNS, "text");
  unit.setAttribute("x", 320); unit.setAttribute("y", 116); unit.setAttribute("text-anchor", "middle"); unit.textContent = spec.unit ?? ""; svg.appendChild(unit);
  wrap.appendChild(svg);
  return wrap;
}

$("startBtn").addEventListener("click", startCheck);
$("answerForm").addEventListener("submit", submit);
$("nextBtn").addEventListener("click", loadItem);
prepare();
