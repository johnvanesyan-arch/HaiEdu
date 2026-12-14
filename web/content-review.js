import {uiText} from './interface-locale.mjs';
import {contentReviewTextHy} from './content-review-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import * as reviewNavigation from './content-list-navigation.mjs';
import { $, esc, contentSupabase, curriculumContext, mountContentWorkspace, qaLabel, reviewLabel } from "./content-workspace.js";

let dashboard = null;
let navigationRestored = false;
let visibleItemIds = [];
let dashboardUserId = null;
let queue = new URLSearchParams(location.search).get("queue") || "all";

function matchesQueue(item) {
  if (item.retiredAt) return false;
  if (queue === "changes_requested") return item.reviewStatus === "changes_requested";
  if (queue === "qa_failed") return item.latestQa?.passed === false;
  if (queue === "unreviewed") return item.reviewStatus === "unreviewed";
  if (queue === "needs_review") return ["needs_review","in_review"].includes(item.reviewStatus);
  return ["unreviewed","needs_review","in_review","changes_requested"].includes(item.reviewStatus) || item.latestQa?.passed === false;
}

function rank(item) {
  if (item.reviewStatus === "changes_requested") return 0;
  if (item.latestQa?.passed === false) return 1;
  if (item.reviewStatus === "needs_review") return 2;
  if (item.reviewStatus === "unreviewed") return 3;
  return 4;
}

function renderRows() {
  const query = $("queueSearch").value.trim().toLocaleLowerCase("hy");
  const items = (dashboard?.items ?? []).filter(matchesQueue).filter((item) => {
    if (!query) return true;
    return [item.code,item.promptHy,item.skill?.code,item.skill?.nameHy,curriculumContext(item)].join(" ").toLocaleLowerCase("hy").includes(query);
  }).sort((a,b) => rank(a)-rank(b) || String(a.code).localeCompare(String(b.code)));
  visibleItemIds = items.map(item => item.id);
  $("queueCount").textContent = uiText('contentReview.content-review.renderRows.001', {length: String(items.length)}, contentReviewTextHy);
  $("queueList").innerHTML = items.length ? items.map((item) => {
    const qa = qaLabel(item);
    return `<article class="content-list-row">
      <div class="content-list-main"><strong>${esc(item.code)}</strong><p>${esc(item.promptHy || uiText('contentReview.content-home.renderResume.002', undefined, contentReviewTextHy))}</p></div>
      <div class="content-list-meta"><span>${esc(curriculumContext(item))}</span><span>${escapeCopy(uiText('contentReview.content-review.renderRows.002', undefined, contentReviewTextHy))} ${esc(item.skill?.code || "—")} · v${esc(item.versionNo)}</span><div class="content-status-line"><span class="content-chip">${esc(reviewLabel(item.reviewStatus))}</span><span class="content-chip ${qa.key === "fail" ? "fail" : qa.key === "pass" ? "good" : ""}">${esc(qa.text)}</span></div></div>
      <a class="button-link" data-review-item="${esc(item.id)}" href="./content-item.html?id=${encodeURIComponent(item.id)}&from=review">${escapeCopy(uiText('contentReview.content-evidence-page.renderAnalytics.026', undefined, contentReviewTextHy))}</a>
    </article>`;
  }).join("") : `<div class="card content-work-card"><strong>${escapeCopy(uiText('contentReview.content-review.renderRows.003', undefined, contentReviewTextHy))}</strong><p class="subtle">${escapeCopy(uiText('contentReview.content-review.renderRows.004', undefined, contentReviewTextHy))}</p></div>`;
  document.querySelectorAll("[data-queue]").forEach((button) => button.classList.toggle("active", button.dataset.queue === queue));
}

function render(data, session) {
  dashboardUserId = session?.user?.id ?? null;
  dashboard = data;
  const saved = document.body?.dataset.reviewNavigation ? reviewNavigation.readNavigation(dashboardUserId,'review') : null;
  if (!navigationRestored && saved) {
    queue = ['all','needs_review','changes_requested','qa_failed','unreviewed'].includes(saved.filters.queue) ? saved.filters.queue : 'all';
    reviewNavigation.restoreFields(saved,['queueSearch']);
  }
  renderRows();
  if (!navigationRestored && saved) { const userId = dashboardUserId; reviewNavigation.restorePosition(saved, () => dashboardUserId === userId && !!dashboard); }
  navigationRestored = true;
}

document.querySelectorAll("[data-queue]").forEach((button) => button.addEventListener("click", () => {
  queue = button.dataset.queue;
  const url = new URL(location.href);
  if (queue === "all") url.searchParams.delete("queue"); else url.searchParams.set("queue", queue);
  history.replaceState({}, "", url);
  renderRows();
}));
$("queueSearch").addEventListener("input", renderRows);
contentSupabase.auth.onAuthStateChange((event, session) => {
  const nextUserId = event === "SIGNED_OUT" ? null : session?.user?.id;
  if (event !== "SIGNED_OUT" && (!nextUserId || nextUserId === dashboardUserId)) return;
  const identityChanged = event === 'SIGNED_OUT' || !!dashboardUserId;
  if (identityChanged && document.body?.dataset.reviewNavigation) reviewNavigation.clearNavigation(dashboardUserId);
  navigationRestored = false;
  if (identityChanged && document.body?.dataset.reviewNavigation) { $('queueSearch').value = ''; queue = 'all'; }
  dashboardUserId = nextUserId;
  dashboard = null;
  $("queueList").innerHTML = "";
  $("queueCount").textContent = "";
});
if (document.body?.dataset.reviewNavigation) $('queueList').addEventListener('click', event => {
  const link = event.target.closest('a[data-review-item]');
  if (!link || !dashboardUserId) return;
  const context = reviewNavigation.saveNavigation(dashboardUserId,'review',visibleItemIds,{queue,...reviewNavigation.captureFields(['queueSearch'])});
  link.href = reviewNavigation.itemHref(link.dataset.reviewItem,'review',context);
});
await mountContentWorkspace(render);
