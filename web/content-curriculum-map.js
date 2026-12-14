import {uiText} from './interface-locale.mjs';
import {contentReviewTextHy} from './content-review-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import { $, esc, mountContentWorkspace } from "./content-workspace.js";

function statsFor(items) {
  const active = items.filter((item) => !item.retiredAt);
  return {
    total: items.length,
    review: active.filter((item) => ["unreviewed","needs_review","in_review","changes_requested"].includes(item.reviewStatus)).length,
    qa: active.filter((item) => item.latestQa?.passed === false).length,
    approved: active.filter((item) => item.reviewStatus === "approved").length,
  };
}

function render(dashboard) {
  const programs = dashboard.catalog?.programs ?? [];
  const units = dashboard.catalog?.units ?? [];
  $("curriculumProgramList").innerHTML = programs.length ? programs.map((program) => {
    const programUnits = units.filter((unit) => unit.programId === program.id);
    const programItems = (dashboard.items ?? []).filter((item) => item.curriculum?.program?.id === program.id);
    const pstats = statsFor(programItems);
    return `<details class="card curriculum-program-card">
      <summary class="curriculum-program-head"><div><span class="mode-kicker">${esc(program.gradeLabelHy || (program.gradeNumber ? uiText('contentReview.content-curriculum-map.render.001', {gradeNumber: String(program.gradeNumber)}, contentReviewTextHy) : uiText('contentReview.content-curriculum-map.render.002', undefined, contentReviewTextHy)))}</span><h2>${esc(program.subjectNameHy || program.subjectNameEn || uiText('contentReview.content-curriculum-map.render.003', undefined, contentReviewTextHy))}</h2><p class="subtle">${escapeCopy(uiText('contentReview.content-curriculum-map.render.004', undefined, contentReviewTextHy))} ${esc(program.versionLabel || "—")}</p></div><div class="content-status-line"><span class="content-chip">${pstats.total} ${escapeCopy(uiText('contentReview.content-curriculum-map.render.005', undefined, contentReviewTextHy))}</span><span class="content-chip warn">${pstats.review} ${escapeCopy(uiText('contentReview.content-curriculum-map.render.006', undefined, contentReviewTextHy))}</span><span class="content-chip ${pstats.qa ? "fail" : "good"}">${pstats.qa} ${escapeCopy(uiText('contentReview.content-curriculum-map.render.007', undefined, contentReviewTextHy))}</span></div></summary>
      <div class="curriculum-units">${programUnits.map((unit) => {
        const items = programItems.filter((item) => item.curriculum?.unit?.id === unit.id);
        const s = statsFor(items);
        return `<div class="curriculum-unit-row"><div><strong>${esc(unit.code)} · ${esc(unit.titleHy || unit.titleEn || uiText('contentReview.content-curriculum-map.render.008', undefined, contentReviewTextHy))}</strong></div><span>${escapeCopy(uiText('contentReview.content-curriculum-map.render.009', undefined, contentReviewTextHy))} <strong>${s.total}</strong></span><span>${escapeCopy(uiText('contentReview.content-curriculum-map.render.010', undefined, contentReviewTextHy))} <strong>${s.review}</strong></span><span>QA <strong>${s.qa}</strong></span><span>${escapeCopy(uiText('contentReview.content-curriculum-map.render.011', undefined, contentReviewTextHy))} <strong>${s.approved}</strong></span><a class="ghost button-link" href="./content-bank.html?program=${encodeURIComponent(program.id)}&unit=${encodeURIComponent(unit.id)}">${escapeCopy(uiText('contentReview.content-curriculum-map.render.012', undefined, contentReviewTextHy))}</a></div>`;
      }).join("") || `<p class="subtle">${escapeCopy(uiText('contentReview.content-curriculum-map.render.013', undefined, contentReviewTextHy))}</p>`}</div>
    </details>`;
  }).join("") : `<div class="card content-work-card">${escapeCopy(uiText('contentReview.content-curriculum-map.render.014', undefined, contentReviewTextHy))}</div>`;
}

await mountContentWorkspace(render);
