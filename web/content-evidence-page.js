import {uiText} from './interface-locale.mjs';
import {contentReviewTextHy} from './content-review-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import {rateLimitMessage} from './rate-budget-feedback.mjs';
import {errorTextHy,mappedErrorLabel} from './interface-errors.hy.mjs';
import { $, esc, contentSupabase, invokeContent, mountContentWorkspace } from "./content-workspace.js";

let dashboard = null;
let dashboardUserId = null;
let currentAnalytics = null;
let evidenceRequestId = 0;

const EVIDENCE_ERROR_HY = {
  account_or_session_inactive: uiText('contentReview.content-evidence-page.EVIDENCE_ERROR_HY.001', undefined, contentReviewTextHy),
  content_admin_required: uiText('contentReview.content-evidence-page.EVIDENCE_ERROR_HY.002', undefined, contentReviewTextHy),
  invalid_unit_code: uiText('contentReview.content-evidence-page.EVIDENCE_ERROR_HY.003', undefined, contentReviewTextHy),
  method_not_allowed: uiText('contentReview.content-evidence-page.EVIDENCE_ERROR_HY.004', undefined, contentReviewTextHy),
  pilot_analytics_failed: uiText('contentReview.content-evidence-page.EVIDENCE_ERROR_HY.005', undefined, contentReviewTextHy),
  pilot_analytics_unavailable: uiText('contentReview.content-evidence-page.EVIDENCE_ERROR_HY.006', undefined, contentReviewTextHy),
  server_not_configured: uiText('contentReview.content-evidence-page.EVIDENCE_ERROR_HY.007', undefined, contentReviewTextHy),
  unauthorized: uiText('contentReview.content-evidence-page.EVIDENCE_ERROR_HY.008', undefined, contentReviewTextHy),
};

function evidenceErrorHy(error) {if(rateLimitMessage(error))return rateLimitMessage(error);
  return mappedErrorLabel(EVIDENCE_ERROR_HY, [error?.code, error?.message, error],
    errorTextHy.pilotEvidenceLoadFailed);
}

function pct(value) {
  if (value === null || value === undefined) return "—";
  return `${Math.round(Number(value) * 100)}%`;
}

function contextForUnit(unit) {
  const program = dashboard?.catalog?.programs?.find((p) => p.id === unit.programId);
  return [program?.gradeLabelHy || (program?.gradeNumber ? uiText('contentReview.content-curriculum-map.render.001', {gradeNumber: String(program.gradeNumber)}, contentReviewTextHy) : ""), program?.subjectNameHy || program?.subjectNameEn || "", unit.code, unit.titleHy || unit.titleEn || ""].filter(Boolean).join(" · ");
}

function populateUnits() {
  const units = [...(dashboard?.catalog?.units ?? [])].sort((a,b) => contextForUnit(a).localeCompare(contextForUnit(b),"hy"));
  $("evidenceUnit").innerHTML = `<option value="">${escapeCopy(uiText('contentReview.content-evidence-page.populateUnits.009', undefined, contentReviewTextHy))}</option>` + units.map((unit) => `<option value="${esc(unit.code)}">${esc(contextForUnit(unit))}</option>`).join("");
}

function flagLabel(flag) {
  return ({
    high_exposure:uiText('contentReview.content-evidence-page.flagLabel.010', undefined, contentReviewTextHy),
    unexpectedly_easy:uiText('contentReview.content-evidence-page.flagLabel.011', undefined, contentReviewTextHy),
    unexpectedly_hard:uiText('contentReview.content-evidence-page.flagLabel.012', undefined, contentReviewTextHy),
    frequently_missed:uiText('contentReview.content-evidence-page.flagLabel.013', undefined, contentReviewTextHy),
    high_help_use:uiText('contentReview.content-evidence-page.flagLabel.014', undefined, contentReviewTextHy),
    high_exact_repeat:uiText('contentReview.content-evidence-page.flagLabel.015', undefined, contentReviewTextHy),
    possible_memorisation_signal:uiText('contentReview.content-evidence-page.flagLabel.016', undefined, contentReviewTextHy),
    unanswered_signal:uiText('contentReview.content-evidence-page.flagLabel.017', undefined, contentReviewTextHy),
  })[flag] || uiText('contentReview.content-evidence-page.flagLabel.018', {flag: String(flag)}, contentReviewTextHy);
}

function renderAnalytics() {
  const analytics = currentAnalytics;
  if (!analytics) {
    $("evidenceMetrics").innerHTML = "";
    $("evidenceFlagList").innerHTML = `<div class="card content-work-card"><p class="subtle">${escapeCopy(uiText('contentReview.content-evidence-page.renderAnalytics.019', undefined, contentReviewTextHy))}</p></div>`;
    return;
  }
  const integrity = analytics.integrity ?? {};
  const metrics = [
    [uiText('contentReview.content-evidence-page.metrics.020', undefined, contentReviewTextHy), integrity.distinctStudents ?? 0],
    [uiText('contentReview.content-evidence-page.metrics.021', undefined, contentReviewTextHy), integrity.exposureCount ?? 0],
    [uiText('contentReview.content-evidence-page.metrics.022', undefined, contentReviewTextHy), pct(integrity.exactRepeatRate ?? 0)],
    [uiText('contentReview.content-evidence-page.metrics.023', undefined, contentReviewTextHy), integrity.exactRepeatFallbackCount ?? 0],
    [uiText('contentReview.content-evidence-page.metrics.024', undefined, contentReviewTextHy), integrity.protectedPoolLeakCount ?? 0],
    [uiText('contentReview.content-evidence-page.metrics.025', undefined, contentReviewTextHy), integrity.flaggedItemCount ?? 0],
  ];
  $("evidenceMetrics").innerHTML = metrics.map(([label,value]) => `<article class="card evidence-metric"><span>${esc(label)}</span><strong>${esc(value)}</strong></article>`).join("");
  const flagged = (analytics.items ?? []).filter((item) => (item.flags ?? []).length);
  $("evidenceFlagList").innerHTML = flagged.length ? flagged.map((item) => `<article class="evidence-flag-row"><div><strong>${esc(item.itemCode)}</strong><p>${esc((item.flags ?? []).map(flagLabel).join(" · "))}</p></div><a class="ghost button-link" href="./content-item.html?id=${encodeURIComponent(item.itemId)}&from=evidence">${escapeCopy(uiText('contentReview.content-evidence-page.renderAnalytics.026', undefined, contentReviewTextHy))}</a></article>`).join("") : `<div class="card content-work-card"><strong>${escapeCopy(uiText('contentReview.content-evidence-page.renderAnalytics.027', undefined, contentReviewTextHy))}</strong><p class="subtle">${escapeCopy(uiText('contentReview.content-evidence-page.renderAnalytics.028', undefined, contentReviewTextHy))}</p></div>`;
}

async function loadEvidence() {
  const requestId = ++evidenceRequestId;
  const unitCode = $("evidenceUnit").value;
  if (!unitCode) {
    $("evidenceMessage").textContent = "";
    currentAnalytics = null;
    renderAnalytics();
    return;
  }
  currentAnalytics = null;
  $("evidenceMetrics").innerHTML = "";
  $("evidenceFlagList").innerHTML = "";
  $("evidenceMessage").textContent = uiText('contentReview.content-evidence-page.loadEvidence.029', undefined, contentReviewTextHy);
  try {
    const result = await invokeContent("get-pilot-item-analytics", { unitCode });
    if (requestId !== evidenceRequestId || $("evidenceUnit").value !== unitCode) return;
    currentAnalytics = result.analytics ?? null;
    $("evidenceMessage").textContent = "";
    renderAnalytics();
  } catch (error) {
    if (requestId !== evidenceRequestId || $("evidenceUnit").value !== unitCode) return;
    $("evidenceMessage").textContent = (rateLimitMessage(error) ?? (evidenceErrorHy(error)));
    currentAnalytics = null;
    renderAnalytics();
  }
}

async function render(data, session) {
  dashboardUserId = session?.user?.id ?? null;
  evidenceRequestId += 1;
  dashboard = data;
  currentAnalytics = null;
  $("evidenceMessage").textContent = "";
  populateUnits();
  renderAnalytics();
}
$("evidenceUnit").addEventListener("change", loadEvidence);
$("refreshEvidenceBtn").addEventListener("click", loadEvidence);
contentSupabase.auth.onAuthStateChange((event, session) => {
  const nextUserId = event === "SIGNED_OUT" ? null : session?.user?.id;
  if (event !== "SIGNED_OUT" && (!nextUserId || nextUserId === dashboardUserId)) return;
  dashboardUserId = nextUserId;
  evidenceRequestId += 1;
  dashboard = null;
  currentAnalytics = null;
  populateUnits();
  $("evidenceMessage").textContent = "";
  $("evidenceMetrics").innerHTML = "";
  $("evidenceFlagList").innerHTML = "";
});
await mountContentWorkspace(render);
