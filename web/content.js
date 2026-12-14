import {uiText} from './interface-locale.mjs';
import {contentEditorTextHy} from './content-editor-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import {beginClientFailure} from './client-failure-reporter.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {errorTextHy,mappedErrorLabel} from './interface-errors.hy.mjs';
import {escapeHtml as esc} from './text-safety.mjs';
import { signOutAccount } from './account-signout.mjs';
import {rememberReviewItem} from './content-review-resume.mjs';
import * as reviewNavigation from './content-list-navigation.mjs';
import {arrangementEditorMarkup,bindArrangementEditor,collectArrangementEditor} from './arrangement-editor.mjs';
import {arrangementMarkup} from './arrangement-ui.mjs';
import {typedEditorMarkup,bindTypedEditor,collectTypedEditor} from './typed-fields-editor.mjs';
import {typedFieldsMarkup} from './typed-fields-ui.mjs';
import {exactNumberEditorMarkup,collectExactNumberEditor} from './exact-number-editor.mjs';
import {exactNumberMarkup} from './exact-number-ui.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { clearContentDashboardCache, loadContentDashboard } from "./content-workspace.js";
import { renderLearningStimulus } from "./learning-stimulus.mjs";
import {decodeLearningAudio} from './learning-audio.mjs';

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
const contentMode = document.body.dataset.contentMode || "legacy";
let itemTab = "preview";
let dashboard = null;
let selectedId = null;
let selectedDetail = null;
let detailLoadToken = 0;
let editorDirty = false;
let workflowBusy = false;
let workflowAction = "";
let qaRerunRequired = false;
let workflowNeedsRefresh = false;
let navigationRestored = false;
let activeSession = null;
let bootstrapPromise = null;
let disposePreviewStimulus;

function updateReviewNavigation() {
  if (!document.body.dataset.reviewNavigation || contentMode !== 'item') return;
  const context = reviewNavigation.readNavigation(activeSession?.user?.id);
  const requested = new URLSearchParams(location.search).get('id');
  const allowed = new Set((dashboard?.items ?? []).filter(item => context?.source !== 'review' || !item.retiredAt).map(item => item.id));
  const ids = context?.ids.filter(id => allowed.has(id)) ?? [];
  const index = ids.indexOf(requested);
  $('reviewListNavigation')?.classList.toggle('hidden', !context);
  document.querySelectorAll('.content-back-row a').forEach(link => link.classList.toggle('hidden', !!context));
  if (!context) return;
  $('returnToReviewList').href = reviewNavigation.returnHref(context);
  $('returnToReviewList').textContent = context.source === 'bank' ? uiText('contentEditor.content.updateReviewNavigation.001', undefined, contentEditorTextHy) : uiText('contentEditor.content.updateReviewNavigation.002', undefined, contentEditorTextHy);
  $('reviewListPosition').textContent = index < 0 ? uiText('contentEditor.content.updateReviewNavigation.003', undefined, contentEditorTextHy) : `${index + 1} / ${ids.length} ${uiText('contentEditor.content.updateReviewNavigation.004', undefined, contentEditorTextHy)}`;
  for (const [control,offset] of [['previousReviewItem',-1],['nextReviewItem',1]]) {
    const button = $(control), id = index < 0 ? null : ids[index + offset];
    button.disabled = workflowBusy || !selectedDetail || !id;
    button.onclick = () => { if (!workflowBusy && selectedDetail && id) location.assign(reviewNavigation.itemHref(id,context.source,context)); };
  }
}
function setWorkflowBusy(value, action = "") {
  workflowBusy = value;
  workflowAction = value ? action : "";
  updateReviewNavigation();
  updateEditorDirtyUi();
}
function openBankItem(row) {
  if (!document.body.dataset.reviewNavigation) return location.assign(`./content-item.html?id=${encodeURIComponent(row.dataset.id)}&from=bank`);
  window.dispatchEvent(new Event('haiedu:content-scope-now'));
  if (row.hidden) return;
  const ids = [...document.querySelectorAll('#itemRows tr[data-id]')].filter(r => !r.hidden).map(r => r.dataset.id);
  if (!ids.includes(row.dataset.id)) return;
  const context = reviewNavigation.saveNavigation(activeSession?.user?.id,'bank',ids,reviewNavigation.captureFields(reviewNavigation.bankFields));
  location.assign(reviewNavigation.itemHref(row.dataset.id,'bank',context));
}


function setMessage(text, bad = false) {
  const target = $("consoleMessage");
  if (!target) return;
  target.textContent = text || "";
  target.classList.toggle("bad", Boolean(bad));
  const feedback = $("actionStatusFeedback");
  if (feedback) {
    if (feedback.textContent !== target.textContent) feedback.textContent = target.textContent;
    feedback.classList.toggle("bad", Boolean(bad));
  }
  target.classList.toggle("hidden", !!$("actionStatusPanel"));
}

function itemTypeLabel(value) {
  return ({
    single_choice: uiText('contentEditor.content.itemTypeLabel.005', undefined, contentEditorTextHy),
    typed_fields: uiText('contentEditor.content.itemTypeLabel.006', undefined, contentEditorTextHy),
    exact_number: uiText('contentEditor.content.itemTypeLabel.007', undefined, contentEditorTextHy),
    matching: uiText('contentEditor.content.itemTypeLabel.008', undefined, contentEditorTextHy),
    ordering: uiText('contentEditor.content.itemTypeLabel.009', undefined, contentEditorTextHy),
    true_false: uiText('contentEditor.content.itemTypeLabel.010', undefined, contentEditorTextHy),
    numeric: uiText('contentEditor.content.itemTypeLabel.011', undefined, contentEditorTextHy),
    quantity: uiText('contentEditor.content.itemTypeLabel.012', undefined, contentEditorTextHy),
  })[value] || value || "—";
}

function difficultyBandLabel(value) {
  return ({
    foundation: uiText('contentEditor.content.difficultyBandLabel.013', undefined, contentEditorTextHy),
    core: uiText('contentEditor.content.difficultyBandLabel.014', undefined, contentEditorTextHy),
    challenge: uiText('contentEditor.content.difficultyBandLabel.015', undefined, contentEditorTextHy),
  })[value] || value || "—";
}

function lifecycleLabel(value) {
  return ({
    draft: uiText('contentEditor.content.lifecycleLabel.016', undefined, contentEditorTextHy),
    review: uiText('contentEditor.content.lifecycleLabel.017', undefined, contentEditorTextHy),
    published: uiText('contentEditor.content.lifecycleLabel.018', undefined, contentEditorTextHy),
    archived: uiText('contentEditor.content.lifecycleLabel.019', undefined, contentEditorTextHy),
  })[value] || value || "—";
}

function reviewDecisionLabel(value) {
  return ({
    approved: uiText('contentEditor.content.reviewDecisionLabel.020', undefined, contentEditorTextHy),
    submitted: uiText('contentEditor.content.reviewDecisionLabel.021', undefined, contentEditorTextHy),
    changes_requested: uiText('contentEditor.content.reviewDecisionLabel.022', undefined, contentEditorTextHy),
  })[value] || value || "—";
}

function reviewTypeLabel(value) {
  return value === "content" ? uiText('contentEditor.content.reviewTypeLabel.023', undefined, contentEditorTextHy) : (value || "—");
}

function purposeLabel(value) {
  return ({
    diagnostic: uiText('contentEditor.content.purposeLabel.024', undefined, contentEditorTextHy),
    practice: uiText('contentEditor.content.purposeLabel.025', undefined, contentEditorTextHy),
    mastery_check: uiText('contentEditor.content.purposeLabel.026', undefined, contentEditorTextHy),
    chapter_review: uiText('contentEditor.content.purposeLabel.027', undefined, contentEditorTextHy),
  })[value] || value || "—";
}

function smeValidationLabel(value) {
  return ({
    provisional_no_sme_review: uiText('contentEditor.content.smeValidationLabel.028', undefined, contentEditorTextHy),
    sme_reviewed: uiText('contentEditor.content.smeValidationLabel.029', undefined, contentEditorTextHy),
  })[value] || uiText('contentEditor.content.smeValidationLabel.030', undefined, contentEditorTextHy);
}

const CONTENT_ERROR_HY = {
  account_or_session_inactive: uiText('contentEditor.content.CONTENT_ERROR_HY.031', undefined, contentEditorTextHy),
  changes_request_failed: uiText('contentEditor.content.CONTENT_ERROR_HY.032', undefined, contentEditorTextHy),
  content_admin_required: uiText('contentEditor.content.CONTENT_ERROR_HY.033', undefined, contentEditorTextHy),
  content_revision_failed: uiText('contentEditor.content.CONTENT_ERROR_HY.034', undefined, contentEditorTextHy),
  invalid_action: uiText('contentEditor.content.CONTENT_ERROR_HY.035', undefined, contentEditorTextHy),
  invalid_difficulty: uiText('contentEditor.content.CONTENT_ERROR_HY.036', undefined, contentEditorTextHy),
  invalid_json: uiText('contentEditor.content.CONTENT_ERROR_HY.037', undefined, contentEditorTextHy),
  invalid_misconception_code: uiText('contentEditor.content.CONTENT_ERROR_HY.038', undefined, contentEditorTextHy),
  item_approval_failed: uiText('contentEditor.content.CONTENT_ERROR_HY.039', undefined, contentEditorTextHy),
  item_id_required: uiText('contentEditor.content.CONTENT_ERROR_HY.040', undefined, contentEditorTextHy),
  item_restore_failed: uiText('contentEditor.content.CONTENT_ERROR_HY.041', undefined, contentEditorTextHy),
  item_retirement_failed: uiText('contentEditor.content.CONTENT_ERROR_HY.042', undefined, contentEditorTextHy),
  metadata_update_failed: uiText('contentEditor.content.CONTENT_ERROR_HY.043', undefined, contentEditorTextHy),
  method_not_allowed: uiText('contentEditor.content.CONTENT_ERROR_HY.044', undefined, contentEditorTextHy),
  misconception_mapping_failed: uiText('contentEditor.content.CONTENT_ERROR_HY.045', undefined, contentEditorTextHy),
  qa_record_failed: uiText('contentEditor.content.CONTENT_ERROR_HY.046', undefined, contentEditorTextHy),
  replacement_cannot_be_same_item: uiText('contentEditor.content.CONTENT_ERROR_HY.047', undefined, contentEditorTextHy),
  replacement_not_active_published: uiText('contentEditor.content.CONTENT_ERROR_HY.048', undefined, contentEditorTextHy),
  replacement_qa_not_passed: uiText('contentEditor.content.CONTENT_ERROR_HY.049', undefined, contentEditorTextHy),
  replacement_skill_mismatch: uiText('contentEditor.content.CONTENT_ERROR_HY.050', undefined, contentEditorTextHy),
  retirement_reason_required: uiText('contentEditor.content.CONTENT_ERROR_HY.051', undefined, contentEditorTextHy),
  review_submit_failed: uiText('contentEditor.content.CONTENT_ERROR_HY.052', undefined, contentEditorTextHy),
  revision_payload_required: uiText('contentEditor.content.CONTENT_ERROR_HY.053', undefined, contentEditorTextHy),
  server_not_configured: uiText('contentEditor.content.CONTENT_ERROR_HY.054', undefined, contentEditorTextHy),
  authoring_review_unavailable: uiText('contentEditor.content.CONTENT_ERROR_HY.055', undefined, contentEditorTextHy),
  sme_validation_managed_separately: uiText('contentEditor.content.CONTENT_ERROR_HY.056', undefined, contentEditorTextHy),
  technical_qa_must_pass_before_approval: uiText('contentEditor.content.CONTENT_ERROR_HY.057', undefined, contentEditorTextHy),
  technical_qa_must_pass_before_review: uiText('contentEditor.content.CONTENT_ERROR_HY.058', undefined, contentEditorTextHy),
  template_code_required: uiText('contentEditor.content.CONTENT_ERROR_HY.059', undefined, contentEditorTextHy),
  unauthorized: uiText('contentEditor.content.CONTENT_ERROR_HY.060', undefined, contentEditorTextHy),
  variant_materialization_failed: uiText('contentEditor.content.CONTENT_ERROR_HY.061', undefined, contentEditorTextHy),
  variant_preview_failed: uiText('contentEditor.content.CONTENT_ERROR_HY.062', undefined, contentEditorTextHy),
  variant_seed_required: uiText('contentEditor.content.CONTENT_ERROR_HY.063', undefined, contentEditorTextHy),
  version_increment_failed: uiText('contentEditor.content.CONTENT_ERROR_HY.064', undefined, contentEditorTextHy),
  version_snapshot_failed: uiText('contentEditor.content.CONTENT_ERROR_HY.065', undefined, contentEditorTextHy),
};

// These are fixed validation messages created locally by this editor and its
// imported answer/stimulus editors, not arbitrary provider-supplied Armenian.
const LOCAL_CONTENT_ERROR_HY = new Set([
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.066', undefined, contentEditorTextHy),
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.067', undefined, contentEditorTextHy),
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.068', undefined, contentEditorTextHy),
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.069', undefined, contentEditorTextHy),
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.070', undefined, contentEditorTextHy),
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.071', undefined, contentEditorTextHy),
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.072', undefined, contentEditorTextHy),
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.073', undefined, contentEditorTextHy),
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.074', undefined, contentEditorTextHy),
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.075', undefined, contentEditorTextHy),
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.076', undefined, contentEditorTextHy),
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.077', undefined, contentEditorTextHy),
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.078', undefined, contentEditorTextHy),
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.079', undefined, contentEditorTextHy),
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.080', undefined, contentEditorTextHy),
  uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.081', undefined, contentEditorTextHy),
]);
const localWorkflowErrors = new WeakSet();
function contentErrorHy(...values) {
  return mappedErrorLabel(CONTENT_ERROR_HY, values, errorTextHy.operationFailed);
}
function contentErrorMessage(error, fallback = errorTextHy.operationFailed) {
  const rate = rateLimitMessage(error);
  if (rate) return rate;
  const message = error?.message;
  if (localWorkflowErrors.has(error) || LOCAL_CONTENT_ERROR_HY.has(message) || Object.values(CONTENT_ERROR_HY).includes(message)) return message;
  return mappedErrorLabel(CONTENT_ERROR_HY, [error?.code, message], fallback);
}

async function invoke(name, body = {}) {
  const audioObservation=beginClientFailure(supabase,'audio_load');
  const { data, error, response } = await invokeRateAware(supabase,name, { body });
  if (error) {if(rateLimitMessage(error))throw error;
    const response = error.context;
    const payload = response instanceof Response ? await response.clone().json().catch(() => null) : null;
    if (payload?.requiresQaRerun) {
      const problems = Array.isArray(payload.errors)
        ? payload.errors.map(qaMessageHy).filter(Boolean).join(" ")
        : "";
      const workflowError = new Error(
        `${uiText('contentEditor.content.workflowError.082', undefined, contentEditorTextHy)}${problems ? ` ${problems}` : ""}`,
      );
      workflowError.requiresQaRerun = true;
      localWorkflowErrors.add(workflowError);
      throw workflowError;
    }
    throw new Error(contentErrorHy(payload?.detail, payload?.error, data?.detail, data?.error, error.message));
  }
  if (data?.error) throw (rateLimitMessage(data?.error) ? data?.error : (new Error(contentErrorHy(data.detail, data.error))));
  return name==='get-learning-audio'?decodeLearningAudio(data,response,body.action,audioObservation):data;
}

function renderStats(stats) {
  const host = $("stats");
  if (!host) return;
  const cards = [
    [uiText('contentEditor.content.cards.083', undefined, contentEditorTextHy), stats.totalItems], [uiText('contentEditor.content.lifecycleLabel.018', undefined, contentEditorTextHy), stats.published], [uiText('contentEditor.content.cards.084', undefined, contentEditorTextHy), stats.reviewQueue],
    [uiText('contentEditor.content.reviewDecisionLabel.020', undefined, contentEditorTextHy), stats.approved], [uiText('contentEditor.content.cards.085', undefined, contentEditorTextHy), stats.qaFailed], [uiText('contentEditor.content.lifecycleLabel.019', undefined, contentEditorTextHy), stats.retired],
  ];
  host.innerHTML = cards.map(([label, value]) => `<article class="card quality-stat"><span class="stat-label">${esc(label)}</span><strong>${esc(value)}</strong></article>`).join("");
}

function populateSkillFilter(items) {
  const select = $("skillFilter");
  if (!select) return;
  const current = select.value;
  const skills = [...new Map(items.map((i) => [i.skill.code, i.skill])).values()].filter((s) => s.code);
  select.innerHTML = `<option value="">${escapeCopy(uiText('contentEditor.content.populateSkillFilter.086', undefined, contentEditorTextHy))}</option>${skills.map((s) => `<option value="${esc(s.code)}">${esc(s.code)}</option>`).join("")}`;
  if (skills.some((s) => s.code === current)) select.value = current;
}

function filteredItems() {
  const q = ($("searchInput")?.value || "").trim().toLowerCase();
  const skill = $("skillFilter")?.value || "";
  const review = $("reviewFilter")?.value || "";
  const qa = $("qaFilter")?.value || "";
  return (dashboard?.items ?? []).filter((item) => {
    const hay = `${item.code} ${item.skill?.code} ${item.skill?.nameHy} ${item.promptHy}`.toLowerCase();
    if (q && !hay.includes(q)) return false;
    if (skill && item.skill?.code !== skill) return false;
    if (review && item.reviewStatus !== review) return false;
    if (qa === "pass" && item.latestQa?.passed !== true) return false;
    if (qa === "fail" && item.latestQa?.passed !== false) return false;
    if (qa === "missing" && item.latestQa) return false;
    return true;
  });
}

function renderRows() {
  const body = $("itemRows");
  if (!body) return;
  const items = filteredItems();
  if ($("resultCount")) $("resultCount").textContent = uiText('contentEditor.content.renderRows.087', {length: String(items.length)}, contentEditorTextHy);
  body.innerHTML = items.map((item) => {
    const qa = !item.latestQa ? `<span class="qa-missing">${escapeCopy(uiText('contentEditor.content.qa.088', undefined, contentEditorTextHy))}</span>` : item.latestQa.passed ? `<span class="qa-pass">${escapeCopy(uiText('contentEditor.content.qa.089', undefined, contentEditorTextHy))}</span>` : `<span class="qa-fail">${escapeCopy(uiText('contentEditor.content.cards.085', undefined, contentEditorTextHy))}</span>`;
    if (contentMode === "bank") {
      const context = [item.curriculum?.grade?.labelHy || (item.curriculum?.grade?.number ? uiText('contentEditor.content.context.090', {number: String(item.curriculum.grade.number)}, contentEditorTextHy) : ""), item.curriculum?.subject?.nameHy || item.curriculum?.subject?.nameEn || "", item.curriculum?.unit?.titleHy || item.curriculum?.unit?.code || ""].filter(Boolean).join(" · ") || uiText('contentEditor.content.context.091', undefined, contentEditorTextHy);
      const review = ({ unreviewed:uiText('contentEditor.content.review.092', undefined, contentEditorTextHy), needs_review:uiText('contentEditor.content.review.093', undefined, contentEditorTextHy), in_review:uiText('contentEditor.content.review.094', undefined, contentEditorTextHy), changes_requested:uiText('contentEditor.content.reviewDecisionLabel.022', undefined, contentEditorTextHy), approved:uiText('contentEditor.content.reviewDecisionLabel.020', undefined, contentEditorTextHy) })[item.reviewStatus] || item.reviewStatus;
      return `<tr data-id="${item.id}" class="${item.retiredAt ? "retired-row" : ""}">
        <td><strong>${esc(item.code)}</strong><div class="subtle tiny">${esc(itemTypeLabel(item.type))}</div></td>
        <td>${esc(context)}</td>
        <td>${esc(item.skill?.code || "—")}</td>
        <td><span class="review-chip">${esc(review)}</span></td>
        <td>${qa}</td>
        <td>v${esc(item.versionNo)}</td>
      </tr>`;
    }
    return `<tr data-id="${item.id}" class="${item.id === selectedId ? "selected" : ""} ${item.retiredAt ? "retired-row" : ""}">
      <td><strong>${esc(item.code)}</strong><div class="subtle tiny">${esc(item.type)}</div></td>
      <td>${esc(item.skill?.code)}</td>
      <td>${esc(item.difficulty)} <span class="difficulty-chip">${esc(difficultyBandLabel(item.difficultyBand))}</span></td>
      <td>${esc(item.itemFamily)}</td>
      <td><span class="review-chip">${esc(item.reviewStatus)}</span></td>
      <td>${qa}</td>
      <td>v${esc(item.versionNo)}</td>
      <td><span class="life-chip">${item.retiredAt ? uiText('contentEditor.content.lifecycleLabel.019', undefined, contentEditorTextHy) : esc(lifecycleLabel(item.lifecycleStatus))}</span></td>
    </tr>`;
  }).join("");
  body.querySelectorAll("tr[data-id]").forEach((row) => {
    row.tabIndex = 0;
    row.setAttribute("role", "link");
    const open = () => {
      if (contentMode === "bank") openBankItem(row);
      else selectItem(row.dataset.id);
    };
    row.addEventListener("click", open);
    row.addEventListener("keydown", (event) => {
      if (!["Enter", " "].includes(event.key)) return;
      event.preventDefault();
      open();
    });
  });
}
function renderLoadingDetail() {
  disposePreviewStimulus?.();disposePreviewStimulus=null;
  if ($("detailPanel")) $("detailPanel").innerHTML = `<h2>${escapeCopy(uiText('contentEditor.content.renderLoadingDetail.095', undefined, contentEditorTextHy))}</h2><p class="subtle">${escapeCopy(uiText('contentEditor.content.renderLoadingDetail.096', undefined, contentEditorTextHy))}</p>`;
}

async function selectItem(id) {
  if (id !== selectedId && editorDirty) {
    const discard = confirm(uiText('contentEditor.content.discard.097', undefined, contentEditorTextHy));
    if (!discard) {
      renderRows();
      return;
    }
  }
  editorDirty = false;
  if (selectedId !== id) { qaRerunRequired = false; workflowNeedsRefresh = false; }
  setMessage("");
  selectedId = id;
  document.body.dataset.contentItemId = id;
  selectedDetail = null;
  updateReviewNavigation();
  if ($("itemRows")) renderRows();
  renderLoadingDetail();
  const token = ++detailLoadToken;
  try {
    const data = await invoke("manage-content-quality", { action: "get_item_detail", itemId: id });
    if (token !== detailLoadToken || selectedId !== id) return;
    selectedDetail = data.detail;
    renderDetail();
    if (document.body.dataset.reviewNavigation && contentMode === 'item' && selectedDetail?.item?.id === id && activeSession?.user?.id) {
      rememberReviewItem(activeSession.user.id, id, reviewNavigation.readNavigation(activeSession.user.id));
    }
  } catch (err) {
    if (token !== detailLoadToken) return;
    $("detailPanel").innerHTML = `<h2>${escapeCopy(uiText('contentEditor.content.selectItem.098', undefined, contentEditorTextHy))}</h2><p class="message bad">${esc(contentErrorMessage(err))}</p>`;
  } finally {
    if (token === detailLoadToken) updateReviewNavigation();
  }
}

function optionRowsHtml(options, disabled) {
  return (options ?? []).map((o) => `<div class="option-editor-row" data-option-row>
    <label class="option-key-field">${escapeCopy(uiText('contentEditor.content.optionRowsHtml.099', undefined, contentEditorTextHy))}<input class="option-key" value="${esc(o.key)}" ${disabled ? "disabled" : ""} /></label>
    <label>${escapeCopy(uiText('contentEditor.content.optionRowsHtml.100', undefined, contentEditorTextHy))}<textarea class="option-hy" rows="2" ${disabled ? "disabled" : ""}>${esc(o.contentHy ?? "")}</textarea></label>
    <label>${escapeCopy(uiText('contentEditor.content.optionRowsHtml.101', undefined, contentEditorTextHy))}<input class="option-en" value="${esc(o.contentEn ?? "")}" ${disabled ? "disabled" : ""} /></label>
    <button type="button" class="ghost remove-option-btn" ${disabled ? "disabled" : ""}>${escapeCopy(uiText('contentEditor.content.optionRowsHtml.102', undefined, contentEditorTextHy))}</button>
  </div>`).join("");
}

function misconceptionRowsHtml(detail, disabled) {
  const available = detail.availableMisconceptions ?? [];
  const rows = detail.misconceptions ?? [];
  return rows.map((m) => {
    const choices = available.some((x) => x.code === m.code)
      ? available
      : m.code
        ? [{ code: m.code, title_hy: m.titleHy || uiText('contentEditor.content.choices.103', undefined, contentEditorTextHy), existingOnly: true }, ...available]
        : available;
    return `<div class="misconception-editor-row" data-misconception-row>
    <label>${escapeCopy(uiText('contentEditor.content.optionRowsHtml.099', undefined, contentEditorTextHy))}<select class="misconception-code" ${disabled ? "disabled" : ""}>${choices.map((x) => `<option value="${esc(x.code)}" ${x.code === m.code ? "selected" : ""}>${esc(x.code)} — ${esc(x.title_hy)}${x.existingOnly ? uiText('contentEditor.content.misconceptionRowsHtml.104', undefined, contentEditorTextHy) : ""}</option>`).join("")}</select></label>
    <label>${escapeCopy(uiText('contentEditor.content.misconceptionRowsHtml.105', undefined, contentEditorTextHy))}<input class="misconception-response" value="${esc(m.responseKey ?? "*")}" ${disabled ? "disabled" : ""} /></label>
    <label class="wide">${escapeCopy(uiText('contentEditor.content.misconceptionRowsHtml.106', undefined, contentEditorTextHy))}<input class="misconception-note" value="${esc(m.mappingNote ?? "")}" ${disabled ? "disabled" : ""} /></label>
    <button type="button" class="ghost remove-misconception-btn" ${disabled ? "disabled" : ""}>${escapeCopy(uiText('contentEditor.content.optionRowsHtml.102', undefined, contentEditorTextHy))}</button>
  </div>`;
  }).join("");
}

function answerEditorHtml(detail, disabled) {
  const item = detail.item;
  const key = detail.answerKey ?? {};
  if (['matching','ordering'].includes(item.type)) return arrangementEditorMarkup(detail,disabled);
  if (item.type === 'typed_fields') return typedEditorMarkup(detail,disabled);
  if (item.type === 'exact_number') return exactNumberEditorMarkup(detail,disabled);
  if (item.type === "single_choice") {
    return `<div class="answer-grid"><label>${escapeCopy(uiText('contentEditor.content.answerEditorHtml.107', undefined, contentEditorTextHy))}<select id="answerSingleChoice" ${disabled ? "disabled" : ""}></select></label></div>`;
  }
  if (item.type === "true_false") {
    return `<div class="answer-grid"><label>${escapeCopy(uiText('contentEditor.content.answerEditorHtml.108', undefined, contentEditorTextHy))}<select id="answerTrueFalse" ${disabled ? "disabled" : ""}><option value="true" ${key.answer === true ? "selected" : ""}>${escapeCopy(uiText('contentEditor.content.answerEditorHtml.109', undefined, contentEditorTextHy))}</option><option value="false" ${key.answer === false ? "selected" : ""}>${escapeCopy(uiText('contentEditor.content.answerEditorHtml.110', undefined, contentEditorTextHy))}</option></select></label></div>`;
  }
  const quantity = item.type === "quantity";
  return `<div class="answer-grid">
    <label>${escapeCopy(uiText('contentEditor.content.answerEditorHtml.111', undefined, contentEditorTextHy))}<input id="answerNumeric" type="number" step="any" value="${esc(key.answer ?? "")}" ${disabled ? "disabled" : ""} /></label>
    <label>${escapeCopy(uiText('contentEditor.content.answerEditorHtml.112', undefined, contentEditorTextHy))}<input id="answerTolerance" type="number" min="0" step="any" value="${esc(key.tolerance ?? 0)}" ${disabled ? "disabled" : ""} /></label>
    ${quantity ? `<label>${escapeCopy(uiText('contentEditor.content.answerEditorHtml.113', undefined, contentEditorTextHy))}<input id="answerCanonicalUnit" value="${esc(key.canonicalUnit ?? "")}" ${disabled ? "disabled" : ""} /></label><label>${escapeCopy(uiText('contentEditor.content.answerEditorHtml.114', undefined, contentEditorTextHy))}<input id="answerAcceptedUnits" value="${esc((key.acceptedUnits ?? []).join(", "))}" placeholder="m, cm, mm" ${disabled ? "disabled" : ""} /></label>` : ""}

  </div>`;
}

function learnerPreviewHtml(detail) {
  const item = detail.item;
  const options = item.type === "single_choice"
    ? (detail.options ?? []).map((option) => `<div class="learner-preview-option"><strong>${esc(option.key)}.</strong> ${esc(option.contentHy || "")}</div>`).join("")
    : item.type === "true_false"
      ? `<div class="learner-preview-option">${escapeCopy(uiText('contentEditor.content.options.115', undefined, contentEditorTextHy))}</div><div class="learner-preview-option">${escapeCopy(uiText('contentEditor.content.options.116', undefined, contentEditorTextHy))}</div>`
      : ['matching','ordering'].includes(item.type) ? arrangementMarkup(item.type,item.config.responseDefinition,null,true) : item.type === 'typed_fields' ? typedFieldsMarkup(item.config.responseDefinition,null,true) : item.type === 'exact_number' ? exactNumberMarkup(item.config.responseDefinition,null,true) : `<div class="learner-preview-option subtle">${escapeCopy(uiText('contentEditor.content.options.117', undefined, contentEditorTextHy))}</div>`;
  return `<section class="detail-section learner-preview" data-item-tab="preview"><h3>${escapeCopy(uiText('contentEditor.content.learnerPreviewHtml.118', undefined, contentEditorTextHy))}</h3><p class="learner-preview-prompt">${esc(item.promptHy || uiText('contentEditor.content.learnerPreviewHtml.119', undefined, contentEditorTextHy))}</p><div id="learnerPreviewStimulus"></div><div class="learner-preview-options">${options}</div></section>`;
}

function authoringReviewHtml(detail) {
  const draft = detail.authoringReview;
  if (!draft) return "";
  const source = draft.source;
  const inherited = draft.version !== detail.item.versionNo;
  const paragraphs = text => String(text || "").split(/\n\n+/).map(p => `<p style="white-space:pre-wrap">${esc(p)}</p>`).join("");
  return `<section class="detail-section authoring-review-context" data-item-tab="preview">
    <h3>${escapeCopy(uiText('contentEditor.content.authoringReviewHtml.120', undefined, contentEditorTextHy))}</h3>
    <p class="subtle">${escapeCopy(uiText('contentEditor.content.authoringReviewHtml.121', undefined, contentEditorTextHy))} <strong>${esc(draft.locale)}</strong> ${escapeCopy(uiText('contentEditor.content.authoringReviewHtml.122', undefined, contentEditorTextHy))}${esc(draft.version)}${escapeCopy(uiText('contentEditor.content.authoringReviewHtml.123', undefined, contentEditorTextHy))}</p>
    ${inherited ? `<p class="editor-warning">${escapeCopy(uiText('contentEditor.content.authoringReviewHtml.124', undefined, contentEditorTextHy))}</p>` : ''}
    ${source ? `${draft.sourceRegistered ? `<p class="subtle">${escapeCopy(uiText('contentEditor.content.authoringReviewHtml.125', undefined, contentEditorTextHy))}</p>` : `<div class="editor-warning"><strong>${source.kind === 'listening' ? uiText('contentEditor.content.authoringReviewHtml.126', undefined, contentEditorTextHy) : uiText('contentEditor.content.authoringReviewHtml.127', undefined, contentEditorTextHy)}</strong><p>${escapeCopy(uiText('contentEditor.content.authoringReviewHtml.128', undefined, contentEditorTextHy))}</p></div>`}<h4>${source.format === 'summary' ? uiText('contentEditor.content.authoringReviewHtml.129', undefined, contentEditorTextHy) : source.kind === 'listening' ? uiText('contentEditor.content.authoringReviewHtml.130', undefined, contentEditorTextHy) : uiText('contentEditor.content.authoringReviewHtml.131', undefined, contentEditorTextHy)} · ${esc(source.title)}</h4>${paragraphs(source.text)}` : ''}
    ${draft.hint ? `<h4>${escapeCopy(uiText('contentEditor.content.authoringReviewHtml.132', undefined, contentEditorTextHy))}</h4>${paragraphs(draft.hint)}` : ''}
    ${draft.feedback ? `<h4>${escapeCopy(uiText('contentEditor.content.authoringReviewHtml.133', undefined, contentEditorTextHy))}</h4>${paragraphs(draft.feedback)}` : ''}
    ${draft.optionFeedback?.length ? `<h4>${escapeCopy(uiText('contentEditor.content.authoringReviewHtml.134', undefined, contentEditorTextHy))}</h4><ul>${draft.optionFeedback.map(o => `<li><strong>${esc(o.key)}</strong> — ${esc(o.text)}</li>`).join('')}</ul>` : ''}
    ${draft.fieldFeedback?.length ? `<h4>${escapeCopy(uiText('contentEditor.content.authoringReviewHtml.135', undefined, contentEditorTextHy))}</h4><ul>${draft.fieldFeedback.map(f => `<li><strong>${esc(f.id)}</strong> — ${esc(f.text)}</li>`).join('')}</ul>` : ''}
    <p class="subtle">${esc(draft.sourceReference || '')}</p>
  </section>`;
}

function activateItemTab(tab) {
  itemTab = tab;
  document.body.dataset.contentActiveTab = tab;
  const panel = $("detailPanel");
  if (!panel) return;
  panel.querySelectorAll("[data-item-tab]").forEach((section) => { section.hidden = section.dataset.itemTab !== tab; });
  panel.querySelectorAll("[data-item-tab-button]").forEach((button) => {
    const active = button.dataset.itemTabButton === tab;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function wireItemTabs() {
  const panel = $("detailPanel");
  if (!panel) return;
  panel.querySelectorAll("[data-item-tab-button]").forEach((button) => button.addEventListener("click", () => activateItemTab(button.dataset.itemTabButton)));
  activateItemTab(itemTab);
}

window.addEventListener("haiedu:content-tab-refresh", () => activateItemTab(itemTab));

const QA_MESSAGE_HY = {
  missing_item_code: uiText('contentEditor.content.QA_MESSAGE_HY.136', undefined, contentEditorTextHy),
  empty_prompt: uiText('contentEditor.content.QA_MESSAGE_HY.137', undefined, contentEditorTextHy),
  authoring_source_registration_pending: uiText('contentEditor.content.QA_MESSAGE_HY.138', undefined, contentEditorTextHy),
  invalid_difficulty: uiText('contentEditor.content.QA_MESSAGE_HY.139', undefined, contentEditorTextHy),
  difficulty_band_mismatch: uiText('contentEditor.content.QA_MESSAGE_HY.140', undefined, contentEditorTextHy),
  missing_answer_key: uiText('contentEditor.content.QA_MESSAGE_HY.141', undefined, contentEditorTextHy),
  insufficient_options: uiText('contentEditor.content.QA_MESSAGE_HY.142', undefined, contentEditorTextHy),
  answer_not_in_options: uiText('contentEditor.content.QA_MESSAGE_HY.143', undefined, contentEditorTextHy),
  true_false_answer_not_boolean: uiText('contentEditor.content.QA_MESSAGE_HY.144', undefined, contentEditorTextHy),
  numeric_answer_not_number: uiText('contentEditor.content.QA_MESSAGE_HY.145', undefined, contentEditorTextHy),
  numeric_tolerance_missing: uiText('contentEditor.content.QA_MESSAGE_HY.146', undefined, contentEditorTextHy),
  quantity_unit_metadata_missing: uiText('contentEditor.content.QA_MESSAGE_HY.147', undefined, contentEditorTextHy),
  canonical_unit_not_in_accepted_units: uiText('contentEditor.content.QA_MESSAGE_HY.148', undefined, contentEditorTextHy),
  unsupported_item_type: uiText('contentEditor.content.QA_MESSAGE_HY.149', undefined, contentEditorTextHy),
  arrangement_contract_invalid: uiText('contentEditor.content.QA_MESSAGE_HY.150', undefined, contentEditorTextHy),
  typed_fields_contract_invalid: uiText('contentEditor.content.QA_MESSAGE_HY.151', undefined, contentEditorTextHy),
  exact_number_contract_invalid: uiText('contentEditor.content.QA_MESSAGE_HY.152', undefined, contentEditorTextHy),
  source_reference_missing: uiText('contentEditor.content.QA_MESSAGE_HY.153', undefined, contentEditorTextHy),
  item_family_unspecified: uiText('contentEditor.content.QA_MESSAGE_HY.154', undefined, contentEditorTextHy),
  misconception_mapping_missing: uiText('contentEditor.content.QA_MESSAGE_HY.155', undefined, contentEditorTextHy),
  misconception_mapping_incomplete: uiText('contentEditor.content.QA_MESSAGE_HY.156', undefined, contentEditorTextHy),
  duplicate_prompt_in_skill: uiText('contentEditor.content.QA_MESSAGE_HY.157', undefined, contentEditorTextHy),
  generated_variant_seed_missing: uiText('contentEditor.content.CONTENT_ERROR_HY.063', undefined, contentEditorTextHy),
  generated_variant_preview_failed: uiText('contentEditor.content.QA_MESSAGE_HY.158', undefined, contentEditorTextHy),
  generated_variant_generator_qa_failed: uiText('contentEditor.content.QA_MESSAGE_HY.159', undefined, contentEditorTextHy),
  generated_prompt_not_reproducible: uiText('contentEditor.content.QA_MESSAGE_HY.160', undefined, contentEditorTextHy),
  generated_answer_not_reproducible: uiText('contentEditor.content.QA_MESSAGE_HY.161', undefined, contentEditorTextHy),
  generated_parameters_not_reproducible: uiText('contentEditor.content.QA_MESSAGE_HY.162', undefined, contentEditorTextHy),
  generated_fingerprint_not_reproducible: uiText('contentEditor.content.QA_MESSAGE_HY.163', undefined, contentEditorTextHy),
  answer_position_distribution_imbalanced: uiText('contentEditor.content.QA_MESSAGE_HY.164', undefined, contentEditorTextHy),
  answer_position_distribution_check_failed: uiText('contentEditor.content.QA_MESSAGE_HY.165', undefined, contentEditorTextHy),
  shuffle_disabled_without_option_order_rationale: uiText('contentEditor.content.QA_MESSAGE_HY.166', undefined, contentEditorTextHy),
  evidence_purpose_missing: uiText('contentEditor.content.QA_MESSAGE_HY.167', undefined, contentEditorTextHy),
  evidence_purpose_invalid: uiText('contentEditor.content.QA_MESSAGE_HY.168', undefined, contentEditorTextHy),
  family_evidence_blueprint_invalid: uiText('contentEditor.content.QA_MESSAGE_HY.169', undefined, contentEditorTextHy),
  family_evidence_blueprint_check_failed: uiText('contentEditor.content.QA_MESSAGE_HY.170', undefined, contentEditorTextHy),
  family_evidence_purpose_missing: uiText('contentEditor.content.QA_MESSAGE_HY.171', undefined, contentEditorTextHy),
  family_evidence_purpose_invalid: uiText('contentEditor.content.QA_MESSAGE_HY.172', undefined, contentEditorTextHy),
  family_evidence_blueprint_incomplete: uiText('contentEditor.content.QA_MESSAGE_HY.173', undefined, contentEditorTextHy),
  family_evidence_purpose_duplicate: uiText('contentEditor.content.QA_MESSAGE_HY.174', undefined, contentEditorTextHy),
}

function qaMessageHy(code) {
  return QA_MESSAGE_HY[code] || uiText('contentEditor.content.qaMessageHy.175', {code: String(code)}, contentEditorTextHy);
}

function renderDetail() {
  disposePreviewStimulus?.();disposePreviewStimulus=null;
  const item = dashboard?.items?.find((i) => i.id === selectedId);
  const detail = selectedDetail;
  if (!item || !detail) return;

  const editable = detail.editing?.contentEditable === true;
  const disabled = !editable;
  const qaErrors = item.latestQa?.errors ?? [];
  const qaWarnings = (item.latestQa?.warnings ?? []).filter(
    (warning) => !["content_review_not_approved", "sme_review_pending"].includes(warning),
  );
  const qaPassed = item.latestQa?.passed === true;
  const contentReviewApproved = item.reviewStatus === "approved";
  const smeReviewPending = item.validationState === "provisional_no_sme_review";
  const reviewStatusLabel = ({
    unreviewed: uiText('contentEditor.content.review.092', undefined, contentEditorTextHy),
    needs_review: uiText('contentEditor.content.review.093', undefined, contentEditorTextHy),
    in_review: uiText('contentEditor.content.review.094', undefined, contentEditorTextHy),
    changes_requested: uiText('contentEditor.content.reviewDecisionLabel.022', undefined, contentEditorTextHy),
    approved: uiText('contentEditor.content.reviewDecisionLabel.020', undefined, contentEditorTextHy),
  })[item.reviewStatus] || item.reviewStatus || "—";

  const purposes = (detail.pools ?? []).map((p) => `${purposeLabel(p.purpose)}${p.protected ? uiText('contentEditor.content.purposes.176', undefined, contentEditorTextHy) : ""}${p.enabled ? "" : uiText('contentEditor.content.purposes.177', undefined, contentEditorTextHy)}`).join(" · ") || purposeLabel(detail.item.config?.sprint11dBucket) || "—";
  const generatedWarning = detail.editing?.reason === "generated_variant_requires_template_edit"
    ? `<div class="editor-warning"><strong>${escapeCopy(uiText('contentEditor.content.generatedWarning.178', undefined, contentEditorTextHy))}</strong> ${escapeCopy(uiText('contentEditor.content.generatedWarning.179', undefined, contentEditorTextHy))}</div>`
    : detail.item.retiredAt ? `<div class="editor-warning"><strong>${escapeCopy(uiText('contentEditor.content.generatedWarning.180', undefined, contentEditorTextHy))}</strong> ${escapeCopy(uiText('contentEditor.content.generatedWarning.181', undefined, contentEditorTextHy))}</div>` : "";

  $("detailPanel").innerHTML = `
    <div class="detail-heading">
      <div><p class="eyebrow">${esc(item.skill?.code)}</p><h2>${esc(item.code)}</h2></div>
      <span class="review-chip">v${esc(item.versionNo)}</span>
    </div>
    <div class="immutable-summary"><span><strong>${escapeCopy(uiText('contentEditor.content.renderDetail.182', undefined, contentEditorTextHy))}</strong> ${esc(itemTypeLabel(item.type))}</span><span><strong>${escapeCopy(uiText('contentEditor.content.renderDetail.183', undefined, contentEditorTextHy))}</strong> ${esc(item.skill?.code)}</span><span><strong>${escapeCopy(uiText('contentEditor.content.renderDetail.184', undefined, contentEditorTextHy))}</strong> ${esc(purposes)}</span></div>
    <section id="actionStatusPanel" class="action-status-panel" aria-labelledby="actionStatusTitle">
      <div class="action-status-heading"><div><p class="eyebrow">${escapeCopy(uiText('contentEditor.content.renderDetail.185', undefined, contentEditorTextHy))}</p><h3 id="actionStatusTitle" role="status" aria-live="polite"></h3><p id="actionStatusHint"></p></div><button id="actionStatusDetails" type="button" class="ghost hidden"></button></div>
      <div id="unsavedChangesNotice" class="hidden">${escapeCopy(uiText('contentEditor.content.renderDetail.186', undefined, contentEditorTextHy))}</div>
      <div class="action-status-steps">
        <div id="saveStatusStep" class="action-status-step"><strong>${escapeCopy(uiText('contentEditor.content.renderDetail.187', undefined, contentEditorTextHy))}</strong><p id="saveStatusReason"></p><button id="saveRevisionBtn" type="button" aria-describedby="saveStatusReason">${escapeCopy(uiText('contentEditor.content.renderDetail.188', undefined, contentEditorTextHy))}</button></div>
        <div id="qaStatusStep" class="action-status-step"><strong>${escapeCopy(uiText('contentEditor.content.renderDetail.189', undefined, contentEditorTextHy))}</strong><p id="qaStatusReason"></p><button id="runQaBtn" type="button" class="secondary" aria-describedby="qaStatusReason">${escapeCopy(uiText('contentEditor.content.renderDetail.190', undefined, contentEditorTextHy))}</button></div>
        <div id="reviewStatusStep" class="action-status-step"><strong>${escapeCopy(uiText('contentEditor.content.renderDetail.191', undefined, contentEditorTextHy))}</strong><p id="reviewStatusReason"></p><button id="approveBtn" type="button" aria-describedby="reviewStatusReason">${escapeCopy(uiText('contentEditor.content.renderDetail.192', undefined, contentEditorTextHy))}</button></div>
      </div>
      <p id="actionStatusGovernance" class="subtle tiny"></p>
      <p id="actionStatusFeedback" class="message" role="status" aria-live="polite"></p>
    </section>
    ${generatedWarning}
    <nav class="item-tab-nav" aria-label="${escapeCopy(uiText('contentEditor.content.renderDetail.193', undefined, contentEditorTextHy))}">
      <button type="button" class="item-tab-button" data-item-tab-button="preview">${escapeCopy(uiText('contentEditor.content.renderDetail.194', undefined, contentEditorTextHy))}</button>
      <button type="button" class="item-tab-button" data-item-tab-button="content">${escapeCopy(uiText('contentEditor.content.renderDetail.195', undefined, contentEditorTextHy))}</button>
      <button type="button" class="item-tab-button" data-item-tab-button="metadata">${escapeCopy(uiText('contentEditor.content.renderDetail.196', undefined, contentEditorTextHy))}</button>
      <button type="button" class="item-tab-button" data-item-tab-button="review">${escapeCopy(uiText('contentEditor.content.renderDetail.197', undefined, contentEditorTextHy))}</button>
      <button type="button" class="item-tab-button" data-item-tab-button="history">${escapeCopy(uiText('contentEditor.content.renderDetail.198', undefined, contentEditorTextHy))}</button>
    </nav>
    ${learnerPreviewHtml(detail)}
    ${authoringReviewHtml(detail)}

    <section class="detail-section editor-section" data-item-tab="content">
      <div class="section-heading"><div><h3>${escapeCopy(uiText('contentEditor.content.renderDetail.199', undefined, contentEditorTextHy))}</h3><p class="subtle tiny">${escapeCopy(uiText('contentEditor.content.renderDetail.200', undefined, contentEditorTextHy))}</p></div></div>
      <label>${escapeCopy(uiText('contentEditor.content.renderDetail.201', undefined, contentEditorTextHy))}<textarea id="editPromptHy" rows="4" ${disabled ? "disabled" : ""}>${esc(detail.item.promptHy ?? "")}</textarea></label>
      <label>${escapeCopy(uiText('contentEditor.content.renderDetail.202', undefined, contentEditorTextHy))} <span class="subtle tiny">${escapeCopy(uiText('contentEditor.content.renderDetail.203', undefined, contentEditorTextHy))}</span><textarea id="editPromptEn" rows="3" ${disabled ? "disabled" : ""}>${esc(detail.item.promptEn ?? "")}</textarea></label>
      ${editable ? `<button type="button" id="chooseAudioBtn" class="secondary">${escapeCopy(uiText('contentEditor.content.renderDetail.204', undefined, contentEditorTextHy))}</button><div id="audioCatalog" role="status"></div><button type="button" id="chooseTaskSetBtn" class="secondary">${escapeCopy(uiText('contentEditor.content.renderDetail.205', undefined, contentEditorTextHy))}</button><div id="taskSetCatalog" role="status"></div>` : ''}
    </section>

    ${item.type === "single_choice" ? `<section class="detail-section editor-section" data-item-tab="content"><div class="section-heading"><div><h3>${escapeCopy(uiText('contentEditor.content.renderDetail.206', undefined, contentEditorTextHy))}</h3><p class="subtle tiny">${escapeCopy(uiText('contentEditor.content.renderDetail.207', undefined, contentEditorTextHy))}</p></div>${editable ? `<button type="button" id="addOptionBtn" class="ghost">${escapeCopy(uiText('contentEditor.content.renderDetail.208', undefined, contentEditorTextHy))}</button>` : ""}</div><div id="optionEditor">${optionRowsHtml(detail.options, disabled)}</div></section>` : ""}

    <section class="detail-section editor-section" data-item-tab="content"><h3>${escapeCopy(uiText('contentEditor.content.answerEditorHtml.108', undefined, contentEditorTextHy))}</h3>${answerEditorHtml(detail, disabled)}</section>

    <section class="detail-section editor-section" data-item-tab="metadata">
      <h3>${escapeCopy(uiText('contentEditor.content.renderDetail.196', undefined, contentEditorTextHy))}</h3>
      <div class="metadata-grid">
        <label>${escapeCopy(uiText('contentEditor.content.renderDetail.209', undefined, contentEditorTextHy))}<select id="metaDifficulty" ${disabled ? "disabled" : ""}>${[1,2,3,4,5].map((n)=>`<option value="${n}" ${n===item.difficulty?"selected":""}>${n}</option>`).join("")}</select></label>
        <label class="wide">${escapeCopy(uiText('contentEditor.content.renderDetail.210', undefined, contentEditorTextHy))}<input id="metaSource" value="${esc(item.sourceReference ?? "")}" ${disabled ? "disabled" : ""} /></label>
        <div class="wide metadata-governance-field"><span>${escapeCopy(uiText('contentEditor.content.renderDetail.211', undefined, contentEditorTextHy))}</span><strong>${esc(smeValidationLabel(item.validationState))}</strong><small>${escapeCopy(uiText('contentEditor.content.renderDetail.212', undefined, contentEditorTextHy))}</small></div>
      </div>
    </section>

    <details class="detail-section editor-section editor-advanced" data-item-tab="metadata">
      <summary>${escapeCopy(uiText('contentEditor.content.renderDetail.213', undefined, contentEditorTextHy))}</summary>
      <label>${escapeCopy(uiText('contentEditor.content.renderDetail.214', undefined, contentEditorTextHy))}<input id="metaFamily" value="${esc(item.itemFamily)}" ${disabled ? "disabled" : ""} /></label>
      <div class="section-heading"><div><h3>${escapeCopy(uiText('contentEditor.content.renderDetail.215', undefined, contentEditorTextHy))}</h3><p class="subtle tiny">${escapeCopy(uiText('contentEditor.content.renderDetail.216', undefined, contentEditorTextHy))} ${esc(item.skill?.code)} ${escapeCopy(uiText('contentEditor.content.renderDetail.217', undefined, contentEditorTextHy))}</p></div>${editable && (detail.availableMisconceptions ?? []).length ? `<button type="button" id="addMisconceptionBtn" class="ghost">${escapeCopy(uiText('contentEditor.content.renderDetail.218', undefined, contentEditorTextHy))}</button>` : ""}</div>
      <div id="misconceptionEditor">${misconceptionRowsHtml(detail, disabled) || `<p class="subtle tiny">${escapeCopy(uiText('contentEditor.content.renderDetail.219', undefined, contentEditorTextHy))}</p>`}</div>
    </details>

    <details id="contentAdvanced" class="detail-section editor-section editor-advanced" data-item-tab="content">
      <summary>${escapeCopy(uiText('contentEditor.content.renderDetail.220', undefined, contentEditorTextHy))}</summary>
      <p class="subtle tiny">${escapeCopy(uiText('contentEditor.content.renderDetail.221', undefined, contentEditorTextHy))}</p>
      <label>${escapeCopy(uiText('contentEditor.content.renderDetail.222', undefined, contentEditorTextHy))}<textarea id="editStimulus" class="code-field" rows="6" spellcheck="false" ${disabled ? "disabled" : ""}>${esc(JSON.stringify(detail.item.stimulus ?? {}, null, 2))}</textarea></label>
      ${!['matching','ordering','typed_fields','exact_number'].includes(item.type) ? `<label>${escapeCopy(uiText('contentEditor.content.renderDetail.223', undefined, contentEditorTextHy))}<input id="answerFeedbackCode" value="${esc(detail.answerKey?.feedbackCode ?? "")}" ${disabled ? "disabled" : ""} /></label>` : ''}
    </details>

    ${editable ? `<section class="detail-section save-revision-section" data-item-tab="content"><label>${escapeCopy(uiText('contentEditor.content.renderDetail.224', undefined, contentEditorTextHy))}<input id="changeSummary" placeholder="${escapeCopy(uiText('contentEditor.content.renderDetail.225', undefined, contentEditorTextHy))}" /></label><p class="subtle tiny">${escapeCopy(uiText('contentEditor.content.renderDetail.226', undefined, contentEditorTextHy))} <strong>${escapeCopy(uiText('contentEditor.content.renderDetail.227', undefined, contentEditorTextHy))}</strong> ${escapeCopy(uiText('contentEditor.content.renderDetail.228', undefined, contentEditorTextHy))}</p></section>` : ""}

    <section id="technicalQaSection" class="detail-section" data-item-tab="review">
      <h3>${escapeCopy(uiText('contentEditor.content.renderDetail.229', undefined, contentEditorTextHy))}</h3>
      <p><strong>${!item.latestQa ? uiText('contentEditor.content.renderDetail.230', undefined, contentEditorTextHy) : qaPassed ? uiText('contentEditor.content.renderDetail.231', undefined, contentEditorTextHy) : uiText('contentEditor.content.renderDetail.232', undefined, contentEditorTextHy)}</strong>${item.latestQa ? ` · v${esc(item.latestQa.versionNo)}` : ""}</p>
      ${qaErrors.length ? `<ul class="error-list">${qaErrors.map((x)=>`<li>${esc(qaMessageHy(x))}</li>`).join("")}</ul>` : ""}
      ${qaWarnings.length ? `<ul class="warning-list">${qaWarnings.map((x)=>`<li>${esc(qaMessageHy(x))}</li>`).join("")}</ul>` : ""}

    </section>
    <section class="detail-section governance-status-section" data-item-tab="review">
      <h3>${escapeCopy(uiText('contentEditor.content.renderDetail.233', undefined, contentEditorTextHy))}</h3>
      <div class="governance-status-grid">
        <div>
          <span>${escapeCopy(uiText('contentEditor.content.renderDetail.234', undefined, contentEditorTextHy))}</span>
          <strong class="${contentReviewApproved ? "governance-ok" : "governance-pending"}">${contentReviewApproved ? uiText('contentEditor.content.renderDetail.235', undefined, contentEditorTextHy) : uiText('contentEditor.content.renderDetail.236', undefined, contentEditorTextHy)}</strong>
        </div>
        <div>
          <span>${escapeCopy(uiText('contentEditor.content.renderDetail.237', undefined, contentEditorTextHy))}</span>
          <strong class="${smeReviewPending ? "governance-pending" : "governance-ok"}">${smeReviewPending ? uiText('contentEditor.content.renderDetail.236', undefined, contentEditorTextHy) : uiText('contentEditor.content.renderDetail.238', undefined, contentEditorTextHy)}</strong>
        </div>
      </div>
      <p class="subtle tiny">${escapeCopy(uiText('contentEditor.content.renderDetail.239', undefined, contentEditorTextHy))}</p>
    </section>
    <section id="contentDecisionSection" class="detail-section" data-item-tab="review">
      <h3>${escapeCopy(uiText('contentEditor.content.renderDetail.240', undefined, contentEditorTextHy))}</h3>
      <p>${escapeCopy(uiText('contentEditor.content.renderDetail.241', undefined, contentEditorTextHy))} <strong>${esc(reviewStatusLabel)}</strong> ${escapeCopy(uiText('contentEditor.content.renderDetail.242', undefined, contentEditorTextHy))} <strong>v${esc(item.versionNo)}</strong></p>
      <p class="subtle">${qaPassed
        ? (item.reviewStatus === "approved"
          ? uiText('contentEditor.content.renderDetail.243', undefined, contentEditorTextHy)
          : uiText('contentEditor.content.renderDetail.244', undefined, contentEditorTextHy))
        : uiText('contentEditor.content.renderDetail.245', undefined, contentEditorTextHy)}</p>
      <div class="workflow-actions">
        ${editable ? `<button id="editQuestionBtn" class="secondary">${escapeCopy(uiText('contentEditor.content.renderDetail.246', undefined, contentEditorTextHy))}</button>` : ""}

      </div>
    </section>
    <section class="detail-section" data-item-tab="history">
      <h3>${escapeCopy(uiText('contentEditor.content.renderDetail.247', undefined, contentEditorTextHy))}</h3>
      <p>${item.retiredAt ? `${uiText('contentEditor.content.renderDetail.248', undefined, contentEditorTextHy)} ${esc(item.retiredReason || "—")}` : `${uiText('contentEditor.content.renderDetail.241', undefined, contentEditorTextHy)} ${esc(lifecycleLabel(item.lifecycleStatus))}`}</p>
      <div class="workflow-actions">${item.retiredAt ? `<button id="restoreBtn" class="secondary">${escapeCopy(uiText('contentEditor.content.renderDetail.249', undefined, contentEditorTextHy))}</button>` : `<button id="retireBtn" class="danger-btn">${escapeCopy(uiText('contentEditor.content.renderDetail.250', undefined, contentEditorTextHy))}</button>`}</div>
    </section>
    <section class="detail-section tiny subtle" data-item-tab="history">
      ${escapeCopy(uiText('contentEditor.content.renderDetail.251', undefined, contentEditorTextHy))} ${esc(detail.template?.code ?? "—")} · ${esc(detail.template?.kind ?? "—")}<br/>
      ${escapeCopy(uiText('contentEditor.content.renderDetail.252', undefined, contentEditorTextHy))} ${esc(detail.item.variantKey ?? "—")}${detail.item.variantSeed ? ` · seed ${esc(detail.item.variantSeed)}` : ""}<br/>
      ${escapeCopy(uiText('contentEditor.content.renderDetail.253', undefined, contentEditorTextHy))} ${item.latestSnapshot ? `v${esc(item.latestSnapshot.versionNo)} · ${esc(item.latestSnapshot.changeSummary || "")}` : "—"}<br/>
      ${escapeCopy(uiText('contentEditor.content.renderDetail.254', undefined, contentEditorTextHy))} ${item.latestReview ? `${esc(reviewDecisionLabel(item.latestReview.decision))} · ${esc(reviewTypeLabel(item.latestReview.type))}` : "—"}
    </section>`;

  const stimulusRoot = $("learnerPreviewStimulus");
  try {
    disposePreviewStimulus=renderLearningStimulus(stimulusRoot, detail.item.stimulus,{invoke,context:{itemId:detail.item.id},isCurrent:()=>selectedDetail===detail&&Boolean(activeSession)});
  } catch (err) {
    stimulusRoot.textContent = contentErrorMessage(err);
    stimulusRoot.classList.add("message", "bad");
    stimulusRoot.setAttribute("role", "alert");
  }

  $("runQaBtn")?.addEventListener("click", runQaCurrent);
  $("chooseAudioBtn")?.addEventListener("click",async()=>{
    const button=$("chooseAudioBtn"),host=$("audioCatalog");button.disabled=true;host.textContent=uiText('contentEditor.content.renderDetail.255', undefined, contentEditorTextHy);
    try{
      const result=await invoke('get-learning-audio',{action:'catalog',itemId:detail.item.id});
      if(selectedDetail!==detail||!activeSession)return;
      if(!result.versions?.length){host.textContent=uiText('contentEditor.content.renderDetail.256', undefined, contentEditorTextHy);return;}
      const label=document.createElement('label');label.textContent=uiText('contentEditor.content.renderDetail.257', undefined, contentEditorTextHy);
      const select=document.createElement('select');const empty=document.createElement('option');empty.value='';empty.textContent=uiText('contentEditor.content.renderDetail.258', undefined, contentEditorTextHy);select.append(empty);
      for(const audio of result.versions){const option=document.createElement('option');option.value=audio.id;option.textContent=`${audio.title} · ${Math.round(audio.durationMs/1000)} ${uiText('contentEditor.content.renderDetail.259', undefined, contentEditorTextHy)}`;select.append(option);}
      select.value=detail.item.stimulus?.audioVersionId||'';
      select.onchange=()=>{if(!select.value)return;const field=$("editStimulus");field.value=JSON.stringify({kind:'audio',schemaVersion:'haiedu-audio-v1',audioVersionId:select.value},null,2);field.dispatchEvent(new Event('input',{bubbles:true}));};
      label.append(select);host.replaceChildren(label);
    }catch{if(selectedDetail===detail)host.textContent=uiText('contentEditor.content.renderDetail.260', undefined, contentEditorTextHy);}
    finally{if(selectedDetail===detail)button.disabled=false;}
  });
  $("chooseTaskSetBtn")?.addEventListener("click",async()=>{
    const button=$("chooseTaskSetBtn"),host=$("taskSetCatalog");button.disabled=true;host.textContent=uiText('contentEditor.content.renderDetail.261', undefined, contentEditorTextHy);
    try{
      const result=await invoke('get-learning-task-set',{action:'catalog',itemId:detail.item.id});
      if(selectedDetail!==detail||!activeSession)return;
      if(!result.versions?.length){host.textContent=uiText('contentEditor.content.renderDetail.262', undefined, contentEditorTextHy);return;}
      const label=document.createElement('label');label.textContent=uiText('contentEditor.content.renderDetail.263', undefined, contentEditorTextHy);
      const select=document.createElement('select'),empty=document.createElement('option');empty.value='';empty.textContent=uiText('contentEditor.content.renderDetail.264', undefined, contentEditorTextHy);select.append(empty);
      for(const set of result.versions){const option=document.createElement('option');option.value=set.id;option.textContent=uiText('contentEditor.content.renderDetail.265', {title: String(set.title), total: String(set.total)}, contentEditorTextHy);select.append(option);}
      select.value=detail.item.stimulus?.taskSetVersionId||'';
      select.onchange=()=>{if(!select.value)return;const field=$("editStimulus");field.value=JSON.stringify({kind:'task_set',schemaVersion:'haiedu-task-set-v1',taskSetVersionId:select.value},null,2);field.dispatchEvent(new Event('input',{bubbles:true}));};
      label.append(select);host.replaceChildren(label);
    }catch{if(selectedDetail===detail&&activeSession)host.textContent=uiText('contentEditor.content.renderDetail.266', undefined, contentEditorTextHy);}
    finally{if(selectedDetail===detail&&activeSession)button.disabled=false;}
  });
  $("approveBtn")?.addEventListener("click", approveCurrent);
  $("editQuestionBtn")?.addEventListener("click", () => {
    activateItemTab("content");
    $("editPromptHy")?.focus();
  });
  $("saveRevisionBtn")?.addEventListener("click", saveRevision);
  $("retireBtn")?.addEventListener("click", retireItem);
  $("restoreBtn")?.addEventListener("click", () => action("restore"));
  $("addOptionBtn")?.addEventListener("click", addOptionRow);
  $("addMisconceptionBtn")?.addEventListener("click", addMisconceptionRow);
  wireEditorRows();
  syncSingleChoiceAnswer(detail.answerKey?.answer);
  if (['matching','ordering'].includes(item.type)) bindArrangementEditor($('arrangementEditor'));
  if (item.type === 'typed_fields') bindTypedEditor($('typedFieldsEditor'));
  wireEditorDirtyTracking();
  editorDirty = false;
  updateEditorDirtyUi();
  wireItemTabs();
}

function currentQaPassed(item) {
  return item?.latestQa?.passed === true && !qaRerunRequired &&
    !(item.latestQa.versionNo != null && item.versionNo != null && Number(item.latestQa.versionNo) !== Number(item.versionNo));
}

function questionActionStatus(item, detail) {
  const editable = detail?.editing?.contentEditable === true;
  const archived = Boolean(item?.retiredAt);
  const passed = currentQaPassed(item);
  const stale = qaRerunRequired || (item?.latestQa?.versionNo != null && item?.versionNo != null && Number(item.latestQa.versionNo) !== Number(item.versionNo));
  const approved = item?.reviewStatus === "approved";
  const busy = ({save:uiText('contentEditor.content.busy.267', undefined, contentEditorTextHy),qa:uiText('contentEditor.content.busy.268', undefined, contentEditorTextHy),approve:uiText('contentEditor.content.busy.269', undefined, contentEditorTextHy),retire:uiText('contentEditor.content.busy.270', undefined, contentEditorTextHy),restore:uiText('contentEditor.content.busy.271', undefined, contentEditorTextHy)})[workflowAction] || uiText('contentEditor.content.busy.272', undefined, contentEditorTextHy);
  const locked = archived ? uiText('contentEditor.content.locked.273', undefined, contentEditorTextHy) : detail?.editing?.reason === "generated_variant_requires_template_edit" ? uiText('contentEditor.content.locked.274', undefined, contentEditorTextHy) : uiText('contentEditor.content.locked.275', undefined, contentEditorTextHy);
  const pending = workflowBusy ? busy : workflowNeedsRefresh ? uiText('contentEditor.content.pending.276', undefined, contentEditorTextHy) : !detail ? uiText('contentEditor.content.pending.277', undefined, contentEditorTextHy) : "";
  const qaIssue = item?.latestQa?.errors?.[0] ? qaMessageHy(item.latestQa.errors[0]) : uiText('contentEditor.content.qaIssue.278', undefined, contentEditorTextHy);
  const qaReason = editorDirty ? uiText('contentEditor.content.qaReason.279', undefined, contentEditorTextHy) : stale ? uiText('contentEditor.content.qaReason.280', undefined, contentEditorTextHy) : !item?.latestQa ? uiText('contentEditor.content.renderDetail.230', undefined, contentEditorTextHy) : passed ? uiText('contentEditor.content.qaReason.281', undefined, contentEditorTextHy) : `${uiText('contentEditor.content.qaReason.282', undefined, contentEditorTextHy)} ${qaIssue}${item.latestQa.errors?.length > 1 ? ` ${uiText('contentEditor.content.qaReason.283', undefined, contentEditorTextHy)} ${item.latestQa.errors.length - 1} ${uiText('contentEditor.content.qaReason.284', undefined, contentEditorTextHy)}` : ""}`;
  let next = editorDirty ? "save" : !passed ? "qa" : !approved ? "review" : "done";
  let title = editorDirty ? uiText('contentEditor.content.title.285', undefined, contentEditorTextHy) : stale ? uiText('contentEditor.content.title.286', undefined, contentEditorTextHy) : !item?.latestQa ? uiText('contentEditor.content.title.287', undefined, contentEditorTextHy) : !passed ? uiText('contentEditor.content.title.288', undefined, contentEditorTextHy) : !approved ? uiText('contentEditor.content.title.289', undefined, contentEditorTextHy) : uiText('contentEditor.content.title.290', undefined, contentEditorTextHy);
  let hint = editorDirty ? uiText('contentEditor.content.hint.291', undefined, contentEditorTextHy) : !passed ? qaReason : approved ? uiText('contentEditor.content.hint.292', undefined, contentEditorTextHy) : item?.reviewStatus === "changes_requested" ? uiText('contentEditor.content.hint.293', undefined, contentEditorTextHy) : uiText('contentEditor.content.hint.294', undefined, contentEditorTextHy);
  let destination = archived ? "history" : editorDirty ? "content" : !passed ? (item?.latestQa && !stale ? "review" : "") : !approved ? "review" : "";
  if (archived) { next="restore"; title=uiText('contentEditor.content.questionActionStatus.295', undefined, contentEditorTextHy); hint=locked; }
  if (pending) { next="pending"; title=workflowBusy ? busy : uiText('contentEditor.content.questionActionStatus.296', undefined, contentEditorTextHy); hint=pending; destination=workflowNeedsRefresh && !workflowBusy ? "refresh" : ""; }
  return {next,title,hint,destination,
    save:{disabled:!!pending || !editable || !editorDirty || archived,reason:pending || (!editable || archived ? locked : editorDirty ? uiText('contentEditor.content.questionActionStatus.297', undefined, contentEditorTextHy) : uiText('contentEditor.content.questionActionStatus.298', undefined, contentEditorTextHy))},
    qa:{disabled:!!pending || editorDirty || archived,reason:pending || (archived ? locked : qaReason)},
    review:{disabled:!!pending || editorDirty || !passed || approved || archived,reason:pending || (archived ? locked : editorDirty ? uiText('contentEditor.content.questionActionStatus.299', undefined, contentEditorTextHy) : !passed ? stale ? uiText('contentEditor.content.questionActionStatus.300', undefined, contentEditorTextHy) : uiText('contentEditor.content.questionActionStatus.301', undefined, contentEditorTextHy) : approved ? uiText('contentEditor.content.questionActionStatus.302', undefined, contentEditorTextHy) : uiText('contentEditor.content.questionActionStatus.303', undefined, contentEditorTextHy))}};
}

function updateEditorDirtyUi() {
  $("unsavedChangesNotice")?.classList.toggle("hidden", !editorDirty);
  const item = dashboard?.items?.find((entry) => entry.id === selectedId);
  const state = questionActionStatus(item, selectedDetail);
  const text = (id, value) => { const node=$(id); if(node && node.textContent !== value) node.textContent=value; };
  if ($("actionStatusPanel")) $("actionStatusPanel").dataset.state=state.next;
  text("actionStatusTitle",state.title);
  text("actionStatusHint",state.hint);
  for (const [key,button,reason,step] of [["save","saveRevisionBtn","saveStatusReason","saveStatusStep"],["qa","runQaBtn","qaStatusReason","qaStatusStep"],["review","approveBtn","reviewStatusReason","reviewStatusStep"]]) {
    if ($(button)) $(button).disabled=state[key].disabled;
    text(reason,state[key].reason);
    $(step)?.classList.toggle("is-next",state.next===key);
  }
  text("runQaBtn",item?.latestQa ? uiText('contentEditor.content.updateEditorDirtyUi.304', undefined, contentEditorTextHy) : uiText('contentEditor.content.renderDetail.190', undefined, contentEditorTextHy));
  text("approveBtn",item?.reviewStatus === "approved" ? uiText('contentEditor.content.reviewDecisionLabel.020', undefined, contentEditorTextHy) : uiText('contentEditor.content.renderDetail.192', undefined, contentEditorTextHy));
  text("actionStatusGovernance",item?.validationState === "provisional_no_sme_review" ? uiText('contentEditor.content.updateEditorDirtyUi.305', undefined, contentEditorTextHy) : uiText('contentEditor.content.updateEditorDirtyUi.306', undefined, contentEditorTextHy));
  const details=$("actionStatusDetails");
  if(details){
    details.classList.toggle("hidden",!state.destination);
    text("actionStatusDetails",({content:uiText('contentEditor.content.updateEditorDirtyUi.307', undefined, contentEditorTextHy),review:uiText('contentEditor.content.updateEditorDirtyUi.308', undefined, contentEditorTextHy),history:uiText('contentEditor.content.updateEditorDirtyUi.309', undefined, contentEditorTextHy),refresh:uiText('contentEditor.content.updateEditorDirtyUi.310', undefined, contentEditorTextHy)})[state.destination] || "");
    details.onclick=()=>{ if(workflowBusy)return; if(state.destination==="refresh"){$("refreshBtn")?.click();return;} activateItemTab(state.destination); const target=state.destination==="content" ? $("editPromptHy") : state.destination==="history" ? $("restoreBtn") : $("technicalQaSection"); target?.scrollIntoView?.({block:"nearest"}); target?.focus?.(); };
  }
  // Freeze fields during a write; editing them then could otherwise be lost on refresh.
  document.querySelectorAll('.editor-section input, .editor-section textarea, .editor-section select, .editor-section button, #changeSummary').forEach(control=>{
    if(workflowBusy && control.dataset.workflowDisabled === undefined){control.dataset.workflowDisabled=String(control.disabled);control.disabled=true;}
    else if(!workflowBusy && control.dataset.workflowDisabled !== undefined){control.disabled=control.dataset.workflowDisabled==="true";delete control.dataset.workflowDisabled;}
  });
  for(const id of ["retireBtn","restoreBtn"]){if($(id)){$(id).disabled=workflowBusy || workflowNeedsRefresh;$(id).setAttribute("aria-describedby","actionStatusHint");}}
  if($("refreshBtn"))$("refreshBtn").disabled=workflowBusy;
}

function markEditorDirty() {
  if (!selectedDetail?.editing?.contentEditable || workflowBusy) return;
  editorDirty = true;
  updateEditorDirtyUi();
}

function wireEditorDirtyTracking() {
  document.querySelectorAll(".editor-section input, .editor-section textarea, .editor-section select").forEach((control) => {
    control.addEventListener("input", markEditorDirty);
    control.addEventListener("change", markEditorDirty);
  });
}

function removeOptionRow(event) {
  event.currentTarget.closest("[data-option-row]")?.remove();
  syncSingleChoiceAnswer();
  markEditorDirty();
}

function updateOptionKey() {
  syncSingleChoiceAnswer();
}

function removeMisconceptionRow(event) {
  event.currentTarget.closest("[data-misconception-row]")?.remove();
  if (!document.querySelector("[data-misconception-row]")) $("misconceptionEditor").innerHTML = `<p class="subtle tiny">${escapeCopy(uiText('contentEditor.content.renderDetail.219', undefined, contentEditorTextHy))}</p>`;
  markEditorDirty();
}

function wireEditorRows() {
  // Adding rows rewires existing controls; stable handlers are deduplicated by the browser.
  document.querySelectorAll(".remove-option-btn").forEach((button) => button.addEventListener("click", removeOptionRow));
  document.querySelectorAll(".option-key").forEach((input) => input.addEventListener("input", updateOptionKey));
  document.querySelectorAll(".remove-misconception-btn").forEach((button) => button.addEventListener("click", removeMisconceptionRow));
}

function nextOptionKey() {
  const used = new Set([...document.querySelectorAll(".option-key")].map((x) => x.value.trim()));
  for (let code = 65; code <= 90; code += 1) {
    const key = String.fromCharCode(code);
    if (!used.has(key)) return key;
  }
  return `O${used.size + 1}`;
}

function addOptionRow() {
  const host = $("optionEditor");
  const wrapper = document.createElement("div");
  wrapper.innerHTML = optionRowsHtml([{ key: nextOptionKey(), contentHy: "", contentEn: "" }], false);
  host.appendChild(wrapper.firstElementChild);
  wireEditorRows();
  syncSingleChoiceAnswer();
  markEditorDirty();
}

function syncSingleChoiceAnswer(initialValue) {
  const select = $("answerSingleChoice");
  if (!select) return;
  const previous = initialValue ?? select.value;
  const keys = [...document.querySelectorAll(".option-key")].map((x) => x.value.trim()).filter(Boolean);
  select.innerHTML = keys.map((key) => `<option value="${esc(key)}">${esc(key)}</option>`).join("");
  if (keys.includes(String(previous))) select.value = String(previous);
}

function addMisconceptionRow() {
  const detail = selectedDetail;
  if (!detail?.availableMisconceptions?.length) return;
  const host = $("misconceptionEditor");
  if (host.querySelector("p")) host.innerHTML = "";
  const first = detail.availableMisconceptions[0];
  const wrapper = document.createElement("div");
  wrapper.innerHTML = misconceptionRowsHtml({ ...detail, misconceptions: [{ code: first.code, responseKey: "*", mappingNote: "" }] }, false);
  host.appendChild(wrapper.firstElementChild);
  wireEditorRows();
  markEditorDirty();
}

function collectOptions() {
  return [...document.querySelectorAll("[data-option-row]")].map((row) => ({
    key: row.querySelector(".option-key").value.trim(),
    contentHy: row.querySelector(".option-hy").value.trim(),
    contentEn: row.querySelector(".option-en").value.trim() || null,
  }));
}

function collectMisconceptions() {
  return [...document.querySelectorAll("[data-misconception-row]")].map((row) => ({
    code: row.querySelector(".misconception-code").value,
    responseKey: row.querySelector(".misconception-response").value.trim() || "*",
    mappingNote: row.querySelector(".misconception-note").value.trim() || null,
  }));
}

function collectAnswerKey(type) {
  if (['matching','ordering'].includes(type)) return {answer:collectArrangementEditor($('arrangementEditor')).key,feedbackCode:selectedDetail?.answerKey?.feedbackCode??null};
  if (type === 'typed_fields') return {answer:collectTypedEditor($('typedFieldsEditor')).key,feedbackCode:selectedDetail?.answerKey?.feedbackCode??null};
  if (type === 'exact_number') return {answer:collectExactNumberEditor($('exactNumberEditor')).key,feedbackCode:selectedDetail?.answerKey?.feedbackCode??null};
  const feedbackCode = $("answerFeedbackCode")?.value.trim() || null;
  if (type === "single_choice") return { answer: $("answerSingleChoice").value, feedbackCode };
  if (type === "true_false") return { answer: $("answerTrueFalse").value === "true", feedbackCode };
  const answer = Number($("answerNumeric").value);
  const tolerance = Number($("answerTolerance").value);
  if (!Number.isFinite(answer)) throw new Error(uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.066', undefined, contentEditorTextHy));
  if (!Number.isFinite(tolerance) || tolerance < 0) throw new Error(uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.067', undefined, contentEditorTextHy));
  if (type === "quantity") {
    const canonicalUnit = $("answerCanonicalUnit").value.trim();
    const acceptedUnits = $("answerAcceptedUnits").value.split(",").map((x) => x.trim()).filter(Boolean);
    if (!canonicalUnit) throw new Error(uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.068', undefined, contentEditorTextHy));
    if (!acceptedUnits.includes(canonicalUnit)) throw new Error(uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.069', undefined, contentEditorTextHy));
    return { answer, tolerance, canonicalUnit, acceptedUnits, feedbackCode };
  }
  return { answer, tolerance, feedbackCode };
}

function buildRevisionPayload(item, defaultSummary = "Content editor revision") {
  let stimulus;
  try { stimulus = JSON.parse($("editStimulus").value || "{}"); }
  catch { const error = new Error(uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.070', undefined, contentEditorTextHy)); error.fieldId="editStimulus"; throw error; }
  const misconceptions = collectMisconceptions();
  const removedAllMisconceptions = (selectedDetail?.misconceptions?.length ?? 0) > 0 && misconceptions.length === 0;
  if (
    removedAllMisconceptions
    && !window.confirm(uiText('contentEditor.content.buildRevisionPayload.311', undefined, contentEditorTextHy))
  ) {
    throw new Error(uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.071', undefined, contentEditorTextHy));
  }

  const payload = {
    ...(['matching','ordering'].includes(item.type) ? {responseDefinition:collectArrangementEditor($('arrangementEditor')).definition} : {}),
    ...(item.type === 'typed_fields' ? {responseDefinition:collectTypedEditor($('typedFieldsEditor')).definition} : {}),
    ...(item.type === 'exact_number' ? {responseDefinition:collectExactNumberEditor($('exactNumberEditor')).definition} : {}),
    promptHy: $("editPromptHy").value.trim(),
    promptEn: $("editPromptEn").value.trim() || null,
    stimulus,
    difficulty: Number($("metaDifficulty").value),
    itemFamily: $("metaFamily").value.trim(),
    sourceReference: $("metaSource").value.trim() || null,
    options: item.type === "single_choice" ? collectOptions() : [],
    answerKey: collectAnswerKey(item.type),
    misconceptions,
    confirmEmptyMisconceptions: removedAllMisconceptions,
    changeSummary: $("changeSummary")?.value.trim() || defaultSummary,
  };
  if (!payload.promptHy) throw new Error(uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.072', undefined, contentEditorTextHy));
  if (!payload.itemFamily) { const error=new Error(uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.073', undefined, contentEditorTextHy)); error.fieldId="metaFamily"; throw error; }
  return payload;
}

async function persistCurrentRevision(defaultSummary = uiText('contentEditor.content.persistCurrentRevision.312', undefined, contentEditorTextHy)) {
  const check = sessionCheck;
  const item = dashboard.items.find((i) => i.id === selectedId);
  if (!item || !selectedDetail?.editing?.contentEditable) return false;
  const payload = buildRevisionPayload(item, defaultSummary);
  await invoke("manage-content-quality", { action: "save_content_revision", itemId: selectedId, payload });
  if (check !== sessionCheck || !activeSession) return false;
  editorDirty = false;
  updateEditorDirtyUi();
  return true;
}

function revealEditorField(id) {
  const control = $(id);
  if (!control) return;
  activateItemTab(control.closest?.("[data-item-tab]")?.dataset.itemTab || "content");
  let details = control.closest?.("details");
  while (details) { details.open = true; details = details.parentElement?.closest("details"); }
  control.focus();
  control.scrollIntoView?.({block:"nearest"});
}

async function saveRevision() {
  let invalidField = null;
  const item = dashboard.items.find((i) => i.id === selectedId);
  if (!item || !selectedDetail?.editing?.contentEditable || workflowBusy || workflowNeedsRefresh || !editorDirty) return;
  const check = sessionCheck;
  try {
    setWorkflowBusy(true,"save");
    setMessage(uiText('contentEditor.content.busy.267', undefined, contentEditorTextHy));
    if (!(await persistCurrentRevision())) return;
    workflowNeedsRefresh = true;
    clearContentDashboardCache(activeSession?.user?.id);
    if (!(await refresh(selectedId, { force: true }))) return;
    if (check !== sessionCheck || !activeSession) return;
    setMessage(uiText('contentEditor.content.saveRevision.313', {code: String(item.code)}, contentEditorTextHy));
  } catch (err) {
    if (check !== sessionCheck || !activeSession) return;
    invalidField = err.fieldId ?? null;
    setMessage(contentErrorMessage(err), true);
  } finally {
    if (check === sessionCheck) { setWorkflowBusy(false); if (invalidField) revealEditorField(invalidField); }
  }
}

async function ensureQaPassed({ force = false } = {}) {
  const item = dashboard.items.find((i) => i.id === selectedId);
  if (!item) throw new Error(uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.074', undefined, contentEditorTextHy));
  if (!force && item.latestQa?.passed === true) return true;
  const result = await invoke("manage-content-quality", { action: "run_qa", itemId: selectedId });
  return result.qa?.passed === true;
}

async function runQaCurrent() {
  if (workflowBusy || workflowNeedsRefresh) return;
  const item = dashboard.items.find((i) => i.id === selectedId);
  if (!item) return;
  const check = sessionCheck;
  if (editorDirty) {
    activateItemTab("content");
    setMessage(uiText('contentEditor.content.runQaCurrent.314', undefined, contentEditorTextHy), true);
    return;
  }
  try {
    setWorkflowBusy(true,"qa");
    setMessage(uiText('contentEditor.content.busy.268', undefined, contentEditorTextHy));
    const passed = await ensureQaPassed({ force: true });
    if (check !== sessionCheck || !activeSession) return;
    qaRerunRequired = false;
    workflowNeedsRefresh = true;
    clearContentDashboardCache(activeSession?.user?.id);
    if (!(await refresh(selectedId, { force: true }))) return;
    if (check !== sessionCheck || !activeSession) return;
    setMessage(
      passed
        ? uiText('contentEditor.content.runQaCurrent.315', {code: String(item.code)}, contentEditorTextHy)
        : uiText('contentEditor.content.runQaCurrent.316', {code: String(item.code)}, contentEditorTextHy),
      !passed,
    );
  } catch (err) {
    if (check !== sessionCheck || !activeSession) return;
    setMessage(contentErrorMessage(err), true);
  } finally {
    if (check === sessionCheck) setWorkflowBusy(false);
  }
}

async function approveCurrent() {
  if (workflowBusy || workflowNeedsRefresh) return;
  const item = dashboard.items.find((i) => i.id === selectedId);
  if (!item) return;
  const check = sessionCheck;
  if (editorDirty) {
    activateItemTab("content");
    setMessage(uiText('contentEditor.content.approveCurrent.317', undefined, contentEditorTextHy), true);
    return;
  }
  if (item.latestQa?.passed !== true || !currentQaPassed(item)) {
    activateItemTab("review");
    setMessage(uiText('contentEditor.content.approveCurrent.318', undefined, contentEditorTextHy), true);
    return;
  }
  if (item.reviewStatus === "approved") {
    setMessage(uiText('contentEditor.content.approveCurrent.319', undefined, contentEditorTextHy));
    return;
  }
  try {
    setWorkflowBusy(true,"approve");
    setMessage(uiText('contentEditor.content.busy.269', undefined, contentEditorTextHy));
    await invoke("manage-content-quality", { action: "approve", itemId: selectedId, reviewType: "content" });
    if (check !== sessionCheck || !activeSession) return;
    workflowNeedsRefresh = true;
    clearContentDashboardCache(activeSession?.user?.id);
    if (!(await refresh(selectedId, { force: true }))) return;
    if (check !== sessionCheck || !activeSession) return;
    setMessage(uiText('contentEditor.content.approveCurrent.320', {code: String(item.code)}, contentEditorTextHy));
  } catch (err) {
    if (check !== sessionCheck || !activeSession) return;
    if (err.requiresQaRerun) { qaRerunRequired=true; activateItemTab("review"); }
    setMessage(contentErrorMessage(err), true);
  } finally {
    if (check === sessionCheck) setWorkflowBusy(false);
  }
}

async function retireItem() {
  const reason = prompt(uiText('contentEditor.content.reason.321', undefined, contentEditorTextHy));
  if (!reason?.trim()) return;
  const replacementCode = (prompt(uiText('contentEditor.content.replacementCode.322', undefined, contentEditorTextHy), "") ?? "").trim();
  let replacementItemId = null;
  if (replacementCode) {
    const replacement = dashboard.items.find((i) => i.code === replacementCode);
    if (!replacement) return setMessage(uiText('contentEditor.content.retireItem.323', undefined, contentEditorTextHy), true);
    replacementItemId = replacement.id;
  }
  await action("retire", { reason, replacementItemId });
}

async function action(name, extra = {}) {
  if (workflowBusy || workflowNeedsRefresh) return;
  const check = sessionCheck;
  try {
    setWorkflowBusy(true,name);
    setMessage(uiText('contentEditor.content.busy.272', undefined, contentEditorTextHy));
    await invoke("manage-content-quality", { action: name, itemId: selectedId, ...extra });
    if (check !== sessionCheck || !activeSession) return;
    workflowNeedsRefresh = true;
    clearContentDashboardCache(activeSession?.user?.id);
    if (!(await refresh(selectedId, { force: true }))) return;
    if (check !== sessionCheck || !activeSession) return;
    setMessage(uiText('contentEditor.content.action.324', undefined, contentEditorTextHy));
  } catch (err) {
    if (check !== sessionCheck || !activeSession) return;
    setMessage(contentErrorMessage(err), true);
  } finally {
    if (check === sessionCheck) setWorkflowBusy(false);
  }
}

async function refresh(reselect = selectedId, { force = false } = {}) {
  const check = sessionCheck;
  try {
    const nextDashboard = await loadContentDashboard(activeSession, { force });
    if (check !== sessionCheck || !activeSession) return false;
    if (editorDirty) {
      setMessage(uiText('contentEditor.content.refresh.325', undefined, contentEditorTextHy));
      return true;
    }
    dashboard = nextDashboard;
    workflowNeedsRefresh = false;
    window.dispatchEvent(new CustomEvent("haiedu:content-dashboard", { detail: { dashboard, userId: activeSession.user.id } }));
    if (contentMode === "item") {
      const requested = new URLSearchParams(location.search).get("id") || reselect;
      if (!requested || !dashboard.items.some((item) => item.id === requested)) {
        selectedDetail = null; updateReviewNavigation();
        if ($("detailPanel")) $("detailPanel").innerHTML = `<h2>${escapeCopy(uiText('contentEditor.content.refresh.326', undefined, contentEditorTextHy))}</h2><p class="subtle">${escapeCopy(uiText('contentEditor.content.refresh.327', undefined, contentEditorTextHy))}</p>`;
        return true;
      }
      selectedId = requested;
      await selectItem(requested);
      return true;
    }
    renderStats(dashboard.stats);
    populateSkillFilter(dashboard.items);
    if (contentMode === "bank") {
      selectedId = null;
      if (document.body.dataset.reviewNavigation && !navigationRestored) {
        reviewNavigation.restoreFields(reviewNavigation.readNavigation(activeSession.user.id,'bank'),['searchInput','skillFilter','reviewFilter','qaFilter']);
        navigationRestored = true;
      }
      renderRows();
      if (document.body.dataset.reviewNavigation) window.dispatchEvent(new Event('haiedu:content-scope-now'));
      return true;
    }
    const nextId = dashboard.items.some((i) => i.id === reselect) ? reselect : dashboard.items[0]?.id ?? null;
    selectedId = nextId;
    renderRows();
    if (selectedId) await selectItem(selectedId);
    else if ($("detailPanel")) $("detailPanel").innerHTML = `<h2>${escapeCopy(uiText('contentEditor.content.refresh.328', undefined, contentEditorTextHy))}</h2><p class="subtle">${escapeCopy(uiText('contentEditor.content.refresh.329', undefined, contentEditorTextHy))}</p>`;
    return true;
  } catch (err) {
    if (check !== sessionCheck || !activeSession) return false;
    setMessage(contentErrorMessage(err, force ? errorTextHy.contentRefreshFailed : errorTextHy.contentUnavailable), true);
    return false;
  }
}
let sessionCheck = 0;
async function showForSession(session, { force = false } = {}) {
  const check = ++sessionCheck;
  setWorkflowBusy(false);
  $("console").classList.add("hidden");
  const userChanged = activeSession && activeSession.user.id !== session?.user?.id;
  if (!session || userChanged) {
    if (document.body.dataset.reviewNavigation) reviewNavigation.clearNavigation(activeSession?.user?.id);
    navigationRestored = false;
    disposePreviewStimulus?.();disposePreviewStimulus=null;
    bootstrapPromise = null;
    clearContentDashboardCache(activeSession?.user?.id);
    detailLoadToken += 1;
    activeSession = null;
    dashboard = null;
    selectedId = null;
    selectedDetail = null;
    editorDirty = false;
    qaRerunRequired = false;
    workflowNeedsRefresh = false;
    delete document.body.dataset.contentItemId;
    if ($("detailPanel")) $("detailPanel").innerHTML = "";
    if ($("itemRows")) $("itemRows").innerHTML = "";
    if ($("consoleMessage")) $("consoleMessage").textContent = "";
  }
  if (!session) {
    $("authPanel").classList.remove("hidden");
    $("signOutBtn").classList.add("hidden");
    return;
  }
  activeSession = session;
  $("authPanel").classList.add("hidden");
  $("signOutBtn").classList.remove("hidden");
  const allowed = await refresh(selectedId, { force });
  if (check !== sessionCheck) return;
  if (!allowed) {
    $("authMessage").textContent = uiText('contentEditor.content.showForSession.330', undefined, contentEditorTextHy);
    $("authPanel").classList.remove("hidden");
    return;
  }
  $("authMessage").textContent = "";
  $("console").classList.remove("hidden");
  if (document.body.dataset.reviewNavigation && contentMode === 'bank') reviewNavigation.restorePosition(reviewNavigation.readNavigation(activeSession.user.id,'bank'), () => check === sessionCheck && !!activeSession);
}

function bootstrapSession(session, options) {
  const pending = showForSession(session, options);
  bootstrapPromise = pending;
  return pending.finally(() => { if (bootstrapPromise === pending) bootstrapPromise = null; });
}

$("signOutBtn")?.addEventListener("click", () => signOutAccount(supabase, { canLeave: () => !workflowBusy && (!editorDirty || confirm(uiText('contentEditor.content.view.331', undefined, contentEditorTextHy))) }));
$("refreshBtn")?.addEventListener("click", () => {
  if (workflowBusy) return;
  if (editorDirty && !confirm(uiText('contentEditor.content.view.332', undefined, contentEditorTextHy))) return;
  editorDirty = false;
  clearContentDashboardCache(activeSession?.user?.id);
  void refresh(selectedId, { force: true });
});
["searchInput","skillFilter","reviewFilter","qaFilter"].forEach((id) => $(id)?.addEventListener(id === "searchInput" ? "input" : "change", renderRows));

window.addEventListener("beforeunload", (event) => {
  if (!editorDirty) return;
  event.preventDefault();
  event.returnValue = "";
});

supabase.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") return void showForSession(null);
  if (!session) return;
  if (activeSession && activeSession.user.id !== session.user.id) return void bootstrapSession(session);
  if (["USER_UPDATED", "MFA_CHALLENGE_VERIFIED"].includes(event)) {
    clearContentDashboardCache(session.user.id);
    return void bootstrapSession(session, { force: true });
  }
  if ($("console").classList.contains("hidden") && !bootstrapPromise) {
    void bootstrapSession(session);
  }
});
const initialSessionCheck = sessionCheck;
const { data: { session } } = await supabase.auth.getSession();
if (initialSessionCheck === sessionCheck && session) {
  await bootstrapSession(session);
} else if (initialSessionCheck === sessionCheck) {
  await showForSession(null);
}
