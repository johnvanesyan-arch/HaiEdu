import {uiText} from './interface-locale.mjs';
import {contentReviewTextHy} from './content-review-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import { $, esc, contentSupabase, curriculumContext, mountContentWorkspace, qaLabel, reviewLabel } from "./content-workspace.js";
import {readReviewResume, isReviewResumeKey} from './content-review-resume.mjs';
import {readNavigation, itemHref} from './content-list-navigation.mjs';

let homeDashboard = null;
let homeUserId = null;
let resumeMarkup = null;

function renderResume() {
  const host = $("reviewResume");
  if (!host || !homeUserId || !homeDashboard) return;
  const last = readReviewResume(homeUserId);
  const item = last && (homeDashboard.items ?? []).find(value => value.id === last.itemId);
  let html;
  if (item && !item.retiredAt) {
    const qa = qaLabel(item);
    const context = last.token ? readNavigation(homeUserId,last.source,last.token) : null;
    html = `<p class="subtle small">${escapeCopy(uiText('contentReview.content-home.renderResume.001', undefined, contentReviewTextHy))}</p>
      <h3 class="content-resume-code">${esc(item.code)}</h3>
      <p class="content-resume-prompt">${esc(item.promptHy || uiText('contentReview.content-home.renderResume.002', undefined, contentReviewTextHy))}</p>
      <p class="subtle small">${esc(curriculumContext(item))} · ${esc(item.skill?.code || "—")}</p>
      <div class="content-status-line"><span class="content-chip">${esc(reviewLabel(item.reviewStatus))}</span><span class="content-chip ${qa.key === "fail" ? "fail" : qa.key === "pass" ? "good" : ""}">${esc(qa.text)}</span></div>
      <a id="resumeReviewLink" class="button-link" href="${esc(itemHref(item.id,last.source,context))}">${item.reviewStatus === 'approved' ? uiText('contentReview.content-home.renderResume.003', undefined, contentReviewTextHy) : uiText('contentReview.content-home.renderResume.004', undefined, contentReviewTextHy)} →</a>`;
  } else {
    const pending = (homeDashboard.items ?? []).some(needsAction);
    const message = item?.retiredAt ? uiText('contentReview.content-home.message.005', undefined, contentReviewTextHy) : last ? uiText('contentReview.content-home.message.006', undefined, contentReviewTextHy) : uiText('contentReview.content-home.message.007', undefined, contentReviewTextHy);
    html = `<p class="subtle">${message}</p><a id="startReviewLink" class="button-link" href="./${pending ? 'content-review.html' : 'content-bank.html'}">${pending ? uiText('contentReview.content-home.renderResume.008', undefined, contentReviewTextHy) : uiText('contentReview.content-home.renderResume.009', undefined, contentReviewTextHy)} →</a>`;
  }
  if (html !== resumeMarkup) { host.innerHTML = html; resumeMarkup = html; }
}

function priority(item) {
  if (item.reviewStatus === "changes_requested") return 0;
  if (item.latestQa?.passed === false) return 1;
  if (item.reviewStatus === "needs_review") return 2;
  if (item.reviewStatus === "unreviewed") return 3;
  if (item.reviewStatus === "in_review") return 4;
  return 9;
}

function needsAction(item) {
  return !item.retiredAt && (priority(item) < 9);
}

function render(dashboard, session) {
  homeDashboard = dashboard;
  homeUserId = session.user.id;
  renderResume();
  const stats = dashboard.stats ?? {};
  const changes = (dashboard.items ?? []).filter((item) => !item.retiredAt && item.reviewStatus === "changes_requested").length;
  const unreviewed = (dashboard.items ?? []).filter((item) => !item.retiredAt && item.reviewStatus === "unreviewed").length;
  const cards = [
    [uiText('contentReview.content-curriculum.scopedStats.010', undefined, contentReviewTextHy), stats.reviewQueue ?? 0, "content-review.html", uiText('contentReview.content-home.cards.010', undefined, contentReviewTextHy)],
    [uiText('contentReview.content-home.cards.011', undefined, contentReviewTextHy), changes, "content-review.html?queue=changes_requested", uiText('contentReview.content-home.cards.012', undefined, contentReviewTextHy)],
    [uiText('contentReview.content-home.cards.013', undefined, contentReviewTextHy), stats.qaFailed ?? 0, "content-review.html?queue=qa_failed", uiText('contentReview.content-home.cards.014', undefined, contentReviewTextHy)],
    [uiText('contentReview.content-home.cards.015', undefined, contentReviewTextHy), unreviewed, "content-review.html?queue=unreviewed", uiText('contentReview.content-home.cards.016', undefined, contentReviewTextHy)],
  ];
  $("homeAttentionStats").innerHTML = cards.map(([label,value,href,copy]) => `<a class="card content-action-card" href="./${href}"><span>${esc(label)}</span><strong>${esc(value)}</strong><p>${esc(copy)}</p></a>`).join("");

  const priorityItems = (dashboard.items ?? []).filter(needsAction).sort((a,b) => priority(a)-priority(b) || String(a.code).localeCompare(String(b.code))).slice(0,8);
  $("priorityList").innerHTML = priorityItems.length ? priorityItems.map((item) => {
    const qa = qaLabel(item);
    return `<a class="content-priority-row" href="./content-item.html?id=${encodeURIComponent(item.id)}&from=review">
      <div><strong>${esc(item.code)}</strong><small>${esc(curriculumContext(item))} · ${esc(item.skill?.code || "—")}</small></div>
      <div class="content-status-line"><span class="content-chip ${item.reviewStatus === "changes_requested" ? "warn" : ""}">${esc(reviewLabel(item.reviewStatus))}</span><span class="content-chip ${qa.key === "fail" ? "fail" : qa.key === "pass" ? "good" : ""}">${esc(qa.text)}</span></div>
    </a>`;
  }).join("") : `<p class="subtle">${escapeCopy(uiText('contentReview.content-home.render.017', undefined, contentReviewTextHy))}</p>`;

  $("bankTotal").textContent = String(stats.totalItems ?? 0);
  $("bankApproved").textContent = String(stats.approved ?? 0);
  $("bankPublished").textContent = String(stats.published ?? 0);
  $("bankRetired").textContent = String(stats.retired ?? 0);
}

contentSupabase.auth.onAuthStateChange((event, session) => {
  const next = event === 'SIGNED_OUT' ? null : session?.user?.id;
  if (event !== 'SIGNED_OUT' && (!next || next === homeUserId)) return;
  homeDashboard = null;
  homeUserId = null;
  resumeMarkup = null;
  for (const id of ['reviewResume','priorityList','homeAttentionStats']) if ($(id)) $(id).innerHTML = '';
});
window.addEventListener('focus',renderResume);
window.addEventListener('storage',event => { if (isReviewResumeKey(event.key,homeUserId)) renderResume(); });
await mountContentWorkspace(render);
