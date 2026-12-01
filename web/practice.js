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
  $("practiceNoticeTitle").textContent = requiredChapterReview() ? "Պահանջվող Գլխի կրկնություն" : "Լրացուցիչ կրկնություն";
  $("practiceNoticeText").textContent = requiredChapterReview()
    ? "Այս կրկնությունը պետք է ավարտեք՝ յուրացման ստուգումը կրկին անցնելու համար։ Հարցերն ընտրվում են ամբողջ գլխից, իսկ ուշադրություն պահանջող հմտությունները կարող են հանդիպել ավելի հաճախ։"
    : "Հարցերն ընտրվում են ամբողջ գլխից։ Ուշադրություն պահանջող հմտությունները կարող են հանդիպել ավելի հաճախ։";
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
  insufficient_evidence: "Տվյալները քիչ են",
  needs_support: "Աջակցություն է պետք",
  developing: "Զարգացող",
  secure: "Ամրապնդված",
};

const recommendationLabels = {
  review_prerequisite: "Համակարգը խորհուրդ է տալիս վերադառնալ անհրաժեշտ նախապայման հմտությանը։",
  continue_current_skill: "Շարունակեք աշխատել ընթացիկ հմտության վրա։",
  advance_skill: "Ընթացիկ հմտությունը կայուն է. կարելի է անցնել հաջորդ հմտությանը։",
  collect_more_evidence: "Պետք են ևս մի քանի ինքնուրույն պատասխաններ՝ հմտության վիճակը վստահ գնահատելու համար։",
};

const schedulerLabels = {
  new_item: ["Նոր հարց", "Նոր առաջադրանք է ընտրվել՝ ձեր ընթացիկ մակարդակին համապատասխան։"],
  bridge: ["Քայլ առ քայլ", "Համակարգը ժամանակավորապես ընտրել է ավելի մատչելի հարց՝ գաղափարը վերականգնելու համար։"],
  remediation: ["Սխալի վերականգնում", "Համակարգը վերադառնում է դժվարություն առաջացրած գաղափարին՝ այլ ձևակերպմամբ։"],
  spaced_review: ["Ամրապնդում", "Ավելի վաղ տեսած գաղափարը վերադառնում է ժամանակային ընդմիջումից հետո։"],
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
    $("masteryText").textContent = "Տվյալներ դեռ չկան";
    $("masteryStatus").textContent = "Սկսելու փուլ";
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
    showGate("Վարժանքն ընթացքի մեջ է", "Գլխի կրկնությունից առաջ ավարտեք ընթացիկ վարժանքը։", [
      { href: "./practice.html", label: "Շարունակել վարժանքը", primary: true },
    ]);
    return true;
  }

  if (session.mode === "diagnostic") {
    showGate(
      "Ախտորոշիչը դեռ ընթացքի մեջ է",
      "Նոր վարժանք սկսելուց առաջ ավարտեք կամ շարունակեք ընթացիկ Գլուխ I-ի ախտորոշիչը։ Գործող սեսիան չի ջնջվել։",
      [
        { href: "./index.html?resume=1", label: "Շարունակել ախտորոշիչը", primary: true },
        { href: "./index.html", label: "Վերադառնալ Գլխավոր", primary: false },
      ],
    );
    return true;
  }

  if (session.mode === "mastery_check") {
    showGate(
      "Յուրացման ստուգումը դեռ ընթացքի մեջ է",
      "Վարժանք սկսելուց առաջ ավարտեք ընթացիկ անկախ ստուգումը։ Գործող ստուգումը չի ջնջվել։",
      [
        { href: "./mastery.html", label: "Շարունակել ստուգումը", primary: true },
        { href: "./index.html", label: "Վերադառնալ Գլխավոր", primary: false },
      ],
    );
    return true;
  }

  showGate("Այլ սեսիա է ընթացքի մեջ", "Սկզբում վերադարձեք Գլխավոր էջ և ավարտեք ընթացիկ ուսուցման գործողությունը։", [
    { href: "./index.html", label: "Վերադառնալ Գլխավոր", primary: true },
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
  showGate("Նախ ավարտեք գլխի ախտորոշիչը", detail.messageHy, [
    { href: "./diagnostic.html", label: "Բացել ախտորոշիչը", primary: true },
  ]);
  return true;
}

async function startOrResumePractice() {
  if (starting) return;
  starting = true;

  if (!dashboard?.latestDiagnostic) {
    showGate("Նախ ավարտեք գլխի ախտորոշիչը", "Վարժանքները կբացվեն այս գլխի սկզբնական ախտորոշիչն ավարտելուց հետո՝ անկախ արդյունքից։", [
      { href: "./diagnostic.html", label: "Բացել ախտորոշիչը", primary: true },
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
    showGate("Հմտությունը չի գտնվել", "Այս հղումը չի համապատասխանում Գլուխ I-ի հասանելի հմտությանը։", [
      { href: "./physics-7.html", label: "Բացել Ֆիզիկա 7", primary: true },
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
    showGate("Չհաջողվեց սկսել վարժանքը", error.message, [
      { href: "./physics-7.html", label: "Վերադառնալ Ֆիզիկա 7", primary: true },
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
    showGate("Վարժանքը հասանելի չէ", data?.messageHy ?? "Այս պահին նոր վարժանքի սեսիա չի ստեղծվել։", [
      { href: "./index.html", label: "Տեսնել հաջորդ քայլը", primary: true },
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
    $("prompt").textContent = "Հարցը բեռնվում է…";
    $("answerArea").innerHTML = "";
    $("stimulus").innerHTML = "";
    $("stimulus").classList.add("hidden");
    $("nextExplanation").textContent = "Հաջորդ հարցը կընտրվի ձեր պատասխանի հիման վրա։";

    const { data, error } = await invokeLearnerFunction(supabase,"get-session-item", {
      body: { sessionId: currentSession.id },
    });

    if (await handleDiagnosticGateError(error, data)) return;
    if (error) {
      $("prompt").textContent = "Չհաջողվեց բեռնել հարցը։";
      $("feedback").className = "feedback bad";
      $("feedback").textContent = (rateLimitMessage(error) ?? (error.message));
      nextBtn.disabled = false;
      nextBtn.textContent = "Կրկին փորձել";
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
  $("difficulty").textContent = `Դժվարություն ${item.difficulty}/5`;
  $("prompt").textContent = item.promptHy;
  $("sessionProgress").textContent = `${session.position} / ${session.total}`;

  const before = Math.max(0, ((session.position - 1) / session.total) * 100);
  $("sessionProgressBar").style.width = `${before}%`;
  $("sessionProgressBar").parentElement?.setAttribute("aria-valuenow", String(Math.round(before)));

  const selectionMode = data.scheduler?.selectionMode ?? data.remediation?.selectionReason ?? "new_item";
  const [badge, note] = isChapterReview
    ? ["Գլխի կրկնություն", "Հարցերն ընտրվում են ամբողջ գլխից։ Ավելի շատ ուշադրություն պահանջող հմտությունները կարող են հանդիպել ավելի հաճախ։"]
    : schedulerLabels[selectionMode] ?? schedulerLabels.new_item;
  $("adaptiveBadge").textContent = badge;
  $("adaptiveNote").textContent = note;

  renderStimulus(item.stimulus);
  renderAnswerInput(item);
  $("submitBtn").disabled = false;
  $("nextBtn").disabled = true;
  $("nextBtn").textContent = "Հաջորդ հարց";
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
    for (const [value, text] of [["true", "Ճիշտ է"], ["false", "Սխալ է"]]) {
      const label = document.createElement("label");
      label.className = "option";
      label.innerHTML = `<input type="radio" name="answer" value="${value}" required><span>${text}</span>`;
      answerArea.appendChild(label);
    }
    return;
  }

  if (item.type === "numeric") {
    answerArea.innerHTML = numericAnswerInput("Պատասխան");
    return;
  }

  if (item.type === "quantity") {
    answerArea.innerHTML = `
      <div class="quantity-row">
        ${numericAnswerInput("Թվային արժեք")}
        <label>Միավոր<input id="unitAnswer" autocomplete="off" placeholder="Մուտքագրեք միավորը"></label>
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
    $("feedback").textContent = "Նախ ընտրեք կամ մուտքագրեք պատասխան։";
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
    nextBtn.textContent = data.session?.status === "completed" ? "Ավարտել սեսիան" : "Հաջորդ հարց";
    nextBtn.dataset.action = "next";

    const correct = Boolean(data.grading?.correct);
    setRemediationQuestion(current, data.grading?.correct === false && data.session?.status === "active" ? "incorrect" : "closed");
    const usedHelp = Boolean(data.grading?.usedHelp);
    const remediation = data.remediation?.messageHy ?? "";
    const feedback = $("feedback");
    feedback.className = `feedback ${correct ? "good" : "bad"}`;

    if (correct && usedHelp) {
      feedback.innerHTML = `<strong>Ճիշտ է՝ օգնությամբ։</strong><div>${escapeHtml(remediation || "Հմտությունը հետագայում պետք է հաստատվի նաև ինքնուրույն պատասխանով։")}</div>`;
      $("nextExplanation").textContent = "Հաջորդ հարցերը կօգնեն ստուգել՝ կարողանո՞ւմ եք նույն գաղափարը կիրառել նաև առանց օգնության։";
    } else if (correct) {
      feedback.innerHTML = `<strong>Ճիշտ է։</strong><div>${escapeHtml(remediation || "Այս պատասխանը գրանցվել է որպես ինքնուրույն դրական ապացույց։")}</div>`;
      $("nextExplanation").textContent = "Համակարգը կընտրի հաջորդ հարցը՝ հաշվի առնելով այս ինքնուրույն պատասխանը։";
    } else {
      feedback.innerHTML = `<strong>Դեռ ոչ։</strong><div>${escapeHtml(remediation || "Կարող եք բացել օգնությունը կամ անցնել հաջորդ հարմարեցված հարցին։")}</div>`;
      $("nextExplanation").textContent = "Կարող եք նախ բացել սխալի բացատրությունը, ապա շարունակել հաջորդ հարմարեցված հարցին։";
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
  $("masteryText").textContent = `${pct}% · ${mastery.evidenceCount} պատասխան`;
  $("masteryStatus").textContent = statusLabels[mastery.status] ?? mastery.status;
  $("masteryBar").style.width = `${pct}%`;
  $("masteryBar").parentElement?.setAttribute("aria-valuenow", String(pct));
  $("recommendation").textContent = recommendationLabels[recommendation?.action]
    ?? recommendation?.reason
    ?? "Այս ցուցանիշը ուսուցման ընթացիկ ապացույցն է, ոչ վերջնական հաստատում։";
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

  $("completionAnswered").textContent = `${answered} հարց`;
  $("completionCorrect").textContent = String(correct);
  $("completionPercent").textContent = `${percent}%`;

  if (isChapterReview) {
    const required = requiredChapterReview();
    $("completionTitle").textContent = required ? "Պահանջվող Գլխի կրկնությունն ավարտված է" : "Լրացուցիչ կրկնությունն ավարտված է";
    $("completionText").textContent = required
      ? "Դուք ավարտեցիք այս կրկնությունը։ Յուրացման ստուգման հաջորդ փորձն այժմ հասանելի է։"
      : "Արդյունքը պահպանվել է որպես Գլխի կրկնության առանձին ապացույց և չի փոխում անցած ստուգարքի արդյունքը։";
    const coverage = data.reviewCoverage;
    $("completionReason").textContent = coverage?.current_cycle_coverage_percent == null
      ? "Շարունակեք հաջորդ քայլով, երբ պատրաստ լինեք։"
      : `Գլխի կրկնության ընթացիկ ծածկույթ՝ ${coverage.current_cycle_coverage_percent}% (${coverage.current_cycle_unique_items_seen} / ${coverage.current_cycle_eligible_pool_size})։ Սա կրկնության առաջընթացն է, ոչ յուրացման գնահատական։`;
    const primary = $("completionPrimaryAction");
    primary.href = required ? "./mastery.html" : "./physics-7.html";
    primary.textContent = required ? "Կրկին անցնել յուրացման ստուգումը" : "Շարունակել";
    const secondary = $("completionSecondaryAction");
    secondary.href = required ? "./physics-7.html" : "./practice.html?mode=chapter_review";
    secondary.textContent = required ? "Դիտել արդյունքները" : "Կրկնել ևս մեկ անգամ";
    return;
  }

  const endedEarly = planned > answered;
  const messages = {
    mastery_reached: {
      title: "Հմտությունը յուրացված է",
      text: endedEarly
        ? `Դուք բավարար արդյունք ցույց տվեցիք այս հմտության վերաբերյալ, ուստի վարժանքն ավարտվեց նախատեսված առավելագույն ${planned} հարցից շուտ։ Ձեր գիտելիքը հետագայում կրկին կստուգվի ինքնուրույն առաջադրանքներով։`
        : "Դուք բավարար արդյունք ցույց տվեցիք այս հմտության վերաբերյալ։ Ձեր գիտելիքը հետագայում կրկին կստուգվի ինքնուրույն առաջադրանքներով։",
      reason: "հմտության յուրացումը հաստատվել է։",
    },
    independent_recovery: {
      title: "Հմտությունը կրկին ամրապնդված է",
      text: endedEarly
        ? `Դուք վերջին առաջադրանքներում ինքնուրույն կայուն արդյունք ցույց տվեցիք, ուստի վարժանքն ավարտվեց նախատեսված առավելագույն ${planned} հարցից շուտ։`
        : "Դուք վերջին առաջադրանքներում ինքնուրույն կայուն արդյունք ցույց տվեցիք։",
      reason: "ինքնուրույն կայուն արդյունք է գրանցվել։",
    },
    item_limit_reached: {
      title: "Վարժանքն ավարտված է",
      text: `Դուք ավարտեցիք այս վարժանքի համար նախատեսված առավելագույն ${planned} հարցերը։ Հաջորդ քայլը կորոշվի ձեր կուտակված արդյունքների հիման վրա։`,
      reason: "նախատեսված հարցերի առավելագույն քանակը լրացվել է։",
    },
    completed: {
      title: "Վարժանքն ավարտված է",
      text: "Արդյունքը պահպանվել է ձեր ընդհանուր առաջընթացում։",
      reason: "վարժանքն ավարտվել է։",
    },
  };
  const message = messages[reason] ?? messages.completed;
  $("completionTitle").textContent = message.title;
  $("completionText").textContent = message.text;
  $("completionReason").textContent = `Ավարտման պատճառ՝ ${message.reason}`;
}

function renderUnitComplete(data) {
  $("practiceGate").classList.add("hidden");
  $("practicePanel").classList.add("hidden");
  const panel = $("completionPanel");
  panel.classList.remove("hidden");
  $("completionTitle").textContent = "Նոր վարժանք պետք չէ";
  $("completionText").textContent = data.messageHy ?? "Գլուխ I-ի ընթացիկ հմտությունները ամրապնդված են։";
  $("completionAnswered").textContent = "—";
  $("completionCorrect").textContent = "—";
  $("completionPercent").textContent = "—";
  $("completionReason").textContent = "Գլխավոր էջում տեսեք հաջորդ առաջարկվող քայլը կամ յուրացման ստուգման կարգավիճակը։";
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
    document.title = "Ֆիզիկա 7 — Գլխի կրկնություն";
    $("practiceEyebrow").textContent = "ԳԼԽԻ ԿՐԿՆՈՒԹՅՈՒՆ";
    $("practiceHeading").textContent = "Ֆիզիկա 7 · Գլուխ I";
    $("practiceNoticeTitle").textContent = "Գլխի կրկնություն";
    $("practiceNoticeText").textContent = "12 հարց ամբողջ գլխից · ուշադրություն պահանջող հմտությունները կարող են հանդիպել ավելի հաճախ · հուշումները հասանելի են։";
    $("sessionMode").textContent = "Գլխի կրկնություն";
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
    showGate("Չհաջողվեց բեռնել ուսուցման վիճակը", dashError.message, [
      { href: "./index.html", label: "Վերադառնալ Գլխավոր", primary: true },
    ]);
    return;
  }

  dashboard = dash;
  masteryCheckStatus = checkError ? lifecycle ?? null : { ...check, ...(lifecycle ?? {}) };
  if (checkError) dispatchStatus("Յուրացման ստուգման վիճակը ժամանակավորապես չբեռնվեց։", true);
  else if (lifecycleError) dispatchStatus("Յուրացման փորձերի վիճակը ժամանակավորապես չբեռնվեց։", true);
  await startOrResumePractice();
}

$("answerForm")?.addEventListener("submit", submitAnswer);
$("nextBtn")?.addEventListener("click", () => loadSessionItem());

function retryInitialize() { void initialize().catch(() => showSessionReadFailure(retryInitialize)); }
retryInitialize();
