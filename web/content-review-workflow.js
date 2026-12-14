import {uiText} from './interface-locale.mjs';
import {contentReviewTextHy} from './content-review-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {errorTextHy,mappedErrorLabel,ownErrorLabel} from './interface-errors.hy.mjs';
import {escapeHtml as esc} from './text-safety.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
let renderToken = 0;
let scheduled = null;
let initialized = false;
let reviewSessionVersion = 0;
let reviewSessionEnded = false;
let reviewUserId = null;

const REVIEW_HISTORY_ERROR_HY = {
  account_or_session_inactive: uiText('contentReview.content-evidence-page.EVIDENCE_ERROR_HY.001', undefined, contentReviewTextHy),
  content_admin_required: uiText('contentReview.content-evidence-page.EVIDENCE_ERROR_HY.002', undefined, contentReviewTextHy),
  content_review_history_failed: uiText('contentReview.content-review-workflow.REVIEW_HISTORY_ERROR_HY.001', undefined, contentReviewTextHy),
  invalid_json: uiText('contentReview.content-review-workflow.REVIEW_HISTORY_ERROR_HY.002', undefined, contentReviewTextHy),
  item_id_required: uiText('contentReview.content-review-workflow.REVIEW_HISTORY_ERROR_HY.003', undefined, contentReviewTextHy),
  item_not_found: uiText('contentReview.content-review-workflow.REVIEW_HISTORY_ERROR_HY.004', undefined, contentReviewTextHy),
  method_not_allowed: uiText('contentReview.content-evidence-page.EVIDENCE_ERROR_HY.004', undefined, contentReviewTextHy),
  review_history_failed: uiText('contentReview.content-review-workflow.REVIEW_HISTORY_ERROR_HY.001', undefined, contentReviewTextHy),
  server_not_configured: uiText('contentReview.content-evidence-page.EVIDENCE_ERROR_HY.007', undefined, contentReviewTextHy),
  unauthorized: uiText('contentReview.content-evidence-page.EVIDENCE_ERROR_HY.008', undefined, contentReviewTextHy),
};

function reviewHistoryErrorHy(...values) {
  // invoke() already maps provider failures. Preserve only one of these fixed
  // labels when the final render catch handles that same error a second time.
  const knownLabel = Object.keys(REVIEW_HISTORY_ERROR_HY)
    .map(code => ownErrorLabel(REVIEW_HISTORY_ERROR_HY, code))
    .find(label => label !== undefined && values.some(value => value === label));
  return mappedErrorLabel(REVIEW_HISTORY_ERROR_HY, values,
    knownLabel ?? errorTextHy.reviewHistoryLoadFailed);
}


async function invoke(name, body = {}) {
  const { data, error } = await invokeRateAware(supabase,name, { body });
  if (error) {if(rateLimitMessage(error))throw error;
    const response = error.context;
    const payload = response instanceof Response ? await response.clone().json().catch(() => null) : null;
    throw new Error(reviewHistoryErrorHy(payload?.detail, payload?.error, data?.detail, data?.error, error.message));
  }
  if (data?.error) throw (rateLimitMessage(data?.error) ? data?.error : (new Error(reviewHistoryErrorHy(data.detail, data.error))));
  return data;
}

function selectedItemId() {
  return document.querySelector("#itemRows tr.selected")?.dataset.id
    ?? document.body.dataset.contentItemId
    ?? new URLSearchParams(location.search).get("id")
    ?? null;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("hy-AM", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function reviewerLabel(review) {
  if (!review?.reviewer) return uiText('contentReview.content-review-workflow.reviewerLabel.005', undefined, contentReviewTextHy);
  return review.reviewer.displayName || review.reviewer.role || uiText('contentReview.content-review-workflow.reviewerLabel.006', undefined, contentReviewTextHy);
}

function decisionLabel(decision) {
  const labels = {
    changes_requested: uiText('contentReview.content-home.cards.011', undefined, contentReviewTextHy),
    submitted: uiText('contentReview.content-review-workflow.labels.007', undefined, contentReviewTextHy),
    approved: uiText('contentReview.content-curriculum-map.render.011', undefined, contentReviewTextHy),
  };
  return labels[decision] || decision || uiText('contentReview.content-review-workflow.decisionLabel.008', undefined, contentReviewTextHy);
}

function reviewHistoryHtml(reviews) {
  if (!reviews?.length) return `<p class="subtle tiny">${escapeCopy(uiText('contentReview.content-review-workflow.reviewHistoryHtml.009', undefined, contentReviewTextHy))}</p>`;
  return `<ol class="review-history-list">${reviews.map((review) => `
    <li class="review-history-entry ${review.decision === "changes_requested" ? "is-change-request" : ""}">
      <div class="review-history-head">
        <strong>${esc(decisionLabel(review.decision))}</strong>
        <span>v${esc(review.versionNo)} · ${esc(formatDate(review.createdAt))}</span>
      </div>
      <div class="subtle tiny">${esc(reviewerLabel(review))} · ${esc(review.reviewType === "content" ? uiText('contentReview.content-review-workflow.reviewHistoryHtml.010', undefined, contentReviewTextHy) : (review.reviewType || uiText('contentReview.content-review-workflow.reviewHistoryHtml.010', undefined, contentReviewTextHy)))}</div>
      ${review.notes ? `<p class="review-history-note">${esc(review.notes)}</p>` : ""}
    </li>`).join("")}</ol>`;
}

function injectReviewUi(data, expectedItemId) {
  if (selectedItemId() !== expectedItemId) return;
  const panel = $("detailPanel");
  if (!panel || !panel.querySelector(".detail-heading")) return;

  panel.querySelector("#changeRequestCallout")?.remove();
  panel.querySelector("#reviewHistorySection")?.remove();

  const request = data.currentVersionChangeRequest;
  if (data.item?.reviewStatus === "changes_requested" && request) {
    const callout = document.createElement("section");
    callout.id = "changeRequestCallout";
    callout.className = "change-request-callout";
    callout.setAttribute("role", "status");
    callout.dataset.itemTab = "review";
    callout.innerHTML = `
      <div class="change-request-title"><strong>${escapeCopy(uiText('contentReview.content-home.cards.011', undefined, contentReviewTextHy))}</strong><span>v${esc(request.versionNo)}</span></div>
      <p>${esc(request.notes || uiText('contentReview.content-review-workflow.injectReviewUi.011', undefined, contentReviewTextHy))}</p>
      <div class="tiny">${escapeCopy(uiText('contentReview.content-review-workflow.injectReviewUi.012', undefined, contentReviewTextHy))} ${esc(reviewerLabel(request))} · ${esc(formatDate(request.createdAt))}</div>
      <div class="tiny change-request-help">${escapeCopy(uiText('contentReview.content-review-workflow.injectReviewUi.013', undefined, contentReviewTextHy))}</div>`;
    const anchor = panel.querySelector(".immutable-summary") || panel.querySelector(".detail-heading");
    anchor.insertAdjacentElement("afterend", callout);
  }

  const workflowSection = panel.querySelector("#contentDecisionSection")
    || [...panel.querySelectorAll('.detail-section[data-item-tab="review"]')].find((section) =>
      section.querySelector("h3")?.textContent.trim() === uiText('contentReview.content-review-workflow.workflowSection.014', undefined, contentReviewTextHy));
  if (workflowSection) {
    const history = document.createElement("section");
    history.id = "reviewHistorySection";
    history.className = "detail-section review-history-section";
    history.dataset.itemTab = "history";
    history.innerHTML = `
      <div class="section-heading"><div><h3>${escapeCopy(uiText('contentReview.content-review-workflow.injectReviewUi.015', undefined, contentReviewTextHy))}</h3><p class="subtle tiny">${escapeCopy(uiText('contentReview.content-review-workflow.injectReviewUi.016', undefined, contentReviewTextHy))}</p></div></div>
      ${reviewHistoryHtml(data.reviews ?? [])}`;
    workflowSection.insertAdjacentElement("afterend", history);
  }
  window.dispatchEvent(new CustomEvent("haiedu:content-tab-refresh"));
}

async function enhanceSelectedItem() {
  if (reviewSessionEnded) return;
  const itemId = selectedItemId();
  const panel = $("detailPanel");
  if (!itemId || !panel?.querySelector(".detail-heading")) return;

  const token = ++renderToken;
  try {
    const data = await invoke("get-content-review-history", { itemId });
    if (token !== renderToken) return;
    injectReviewUi(data, itemId);
  } catch (err) {
    if (token !== renderToken || selectedItemId() !== itemId) return;
    const workflowSection = panel.querySelector("#contentDecisionSection")
      || [...panel.querySelectorAll('.detail-section[data-item-tab="review"]')].find((section) =>
        section.querySelector("h3")?.textContent.trim() === uiText('contentReview.content-review-workflow.workflowSection.014', undefined, contentReviewTextHy));
    if (workflowSection && !$("reviewHistorySection")) {
      const error = document.createElement("section");
      error.id = "reviewHistorySection";
      error.className = "detail-section review-history-section";
      error.dataset.itemTab = "history";
      error.innerHTML = `<h3>${escapeCopy(uiText('contentReview.content-review-workflow.injectReviewUi.015', undefined, contentReviewTextHy))}</h3><p class="message bad">${esc(rateLimitMessage(err) ?? reviewHistoryErrorHy(err?.code, err?.message, err))}</p>`;
      workflowSection.insertAdjacentElement("afterend", error);
      window.dispatchEvent(new CustomEvent("haiedu:content-tab-refresh"));
    }
  }
}

function scheduleEnhancement() {
  if (reviewSessionEnded) return;
  clearTimeout(scheduled);
  scheduled = setTimeout(() => {
    scheduled = null;
    enhanceSelectedItem();
  }, 120);
}

function watchConsole() {
  const panel = $("detailPanel");
  const rows = $("itemRows");
  if (panel) {
    new MutationObserver(() => {
      if (panel.querySelector(".detail-heading") && !panel.querySelector("#reviewHistorySection")) scheduleEnhancement();
    }).observe(panel, { childList: true, subtree: true });
  }
  if (rows) {
    new MutationObserver(scheduleEnhancement).observe(rows, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }
  scheduleEnhancement();
}

function initWhenReady() {
  if (reviewSessionEnded) return;
  const panel = $("detailPanel");
  if (!panel) return;
  if (!initialized) {
    initialized = true;
    watchConsole();
  } else scheduleEnhancement();
}

supabase.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") {
    reviewSessionVersion += 1;
    reviewSessionEnded = true;
    reviewUserId = null;
    renderToken += 1;
    clearTimeout(scheduled);
    return;
  }
  if (!session || (event === "TOKEN_REFRESHED" && reviewUserId === session.user.id)) return;
  if (reviewUserId !== session.user.id) {
    renderToken += 1;
    clearTimeout(scheduled);
  }
  reviewUserId = session.user.id;
  reviewSessionEnded = false;
  const version = ++reviewSessionVersion;
  setTimeout(() => { if (version === reviewSessionVersion) initWhenReady(); }, 0);
});
const initialSessionVersion = reviewSessionVersion;
const { data: { session } } = await supabase.auth.getSession();
if (session && initialSessionVersion === reviewSessionVersion) {
  reviewUserId = session.user.id;
  initWhenReady();
}
