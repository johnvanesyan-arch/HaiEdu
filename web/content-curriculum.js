import {uiText} from './interface-locale.mjs';
import {contentReviewTextHy} from './content-review-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import {errorTextHy} from './interface-errors.hy.mjs';
import {rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml as esc} from './text-safety.mjs';
import * as reviewNavigation from './content-list-navigation.mjs';
import { $, contentSupabase, loadContentDashboard } from "./content-workspace.js";
let data = null;
let initialized = false;
let observerStarted = false;
let applyTimer = null;
let curriculumSessionVersion = 0;
let curriculumUserId = null;
let restoringNavigation = false;



function optionHtml(value, label, selected = false) {
  return `<option value="${esc(value)}" ${selected ? "selected" : ""}>${esc(label)}</option>`;
}

function setOptions(select, rows, allLabel, current, labelFn) {
  const values = new Set(rows.map((row) => String(row.id)));
  const next = current && (values.has(String(current)) || restoringNavigation) ? String(current) : "";
  select.innerHTML = optionHtml("", allLabel, !next) + rows.map((row) => optionHtml(row.id, labelFn(row), String(row.id) === next)).join("");
  if (next && !values.has(next)) select.insertAdjacentHTML("beforeend", optionHtml(next,uiText('contentReview.content-curriculum.setOptions.001', undefined, contentReviewTextHy),true));
  select.value = next;
  return next;
}

function programsFor(gradeId, subjectId) {
  return (data?.catalog?.programs ?? []).filter((program) => {
    if (gradeId && program.gradeId !== gradeId) return false;
    if (subjectId && program.subjectId !== subjectId) return false;
    return true;
  }).sort((a, b) => (a.gradeNumber ?? 99) - (b.gradeNumber ?? 99) || String(a.subjectNameEn ?? "").localeCompare(String(b.subjectNameEn ?? "")) || String(a.versionLabel ?? "").localeCompare(String(b.versionLabel ?? "")));
}

function unitsFor(programIds) {
  const allowed = new Set(programIds);
  return (data?.catalog?.units ?? []).filter((unit) => allowed.has(unit.programId)).sort((a, b) => Number(a.sequenceOrder ?? 0) - Number(b.sequenceOrder ?? 0) || String(a.code).localeCompare(String(b.code)));
}

function rebuildSelectors(source = "") {
  if (!data?.catalog) return;
  const grade = $("gradeFilter");
  const subject = $("subjectFilter");
  const program = $("programFilter");
  const unit = $("unitFilter");
  if (!grade || !subject || !program || !unit) return;

  if (!initialized) {
    const params = new URLSearchParams(location.search);
    const requestedProgram = params.get("program");
    const requestedUnit = params.get("unit");
    const saved = document.body?.dataset.reviewNavigation ? reviewNavigation.readNavigation(curriculumUserId,'bank') : null;
    restoringNavigation = !!saved;
    if (saved) for (const id of ['gradeFilter','subjectFilter','programFilter','unitFilter']) $(id).dataset.preferred = typeof saved.filters[id] === 'string' ? saved.filters[id] : '';
    const preferredProgram = saved ? null : data.catalog.programs.find((row) => row.id === requestedProgram) ?? programsFor("", "")[0] ?? null;
    if (preferredProgram) {
      grade.dataset.preferred = preferredProgram.gradeId;
      subject.dataset.preferred = preferredProgram.subjectId;
      program.dataset.preferred = preferredProgram.id;
      const preferredUnit = data.catalog.units.find((row) => row.id === requestedUnit && row.programId === preferredProgram.id)
        ?? unitsFor([preferredProgram.id])[0] ?? null;
      unit.dataset.preferred = preferredUnit?.id ?? "";
    }
  }

  if (source === "program" && program.value) {
    const selected = data.catalog.programs.find((row) => row.id === program.value);
    if (selected) {
      grade.value = selected.gradeId;
      subject.value = selected.subjectId;
    }
  }
  if (source === "unit" && unit.value) {
    const selectedUnit = data.catalog.units.find((row) => row.id === unit.value);
    const selectedProgram = selectedUnit ? data.catalog.programs.find((row) => row.id === selectedUnit.programId) : null;
    if (selectedProgram) {
      grade.value = selectedProgram.gradeId;
      subject.value = selectedProgram.subjectId;
      program.value = selectedProgram.id;
    }
  }
  if (source === "grade") {
    program.value = "";
    unit.value = "";
  }
  if (source === "subject") {
    program.value = "";
    unit.value = "";
  }
  if (source === "program") unit.value = "";

  const currentGrade = grade.value || grade.dataset.preferred || "";
  const usedGradeIds = new Set((data.catalog.programs ?? []).map((p) => p.gradeId));
  const gradeRows = (data.catalog.grades ?? []).filter((g) => usedGradeIds.has(g.id));
  const gradeValue = setOptions(grade, gradeRows, uiText('contentReview.content-curriculum.gradeValue.002', undefined, contentReviewTextHy), currentGrade, (g) => g.labelHy || uiText('contentReview.content-curriculum.gradeValue.003', {number: String(g.number)}, contentReviewTextHy));

  const currentSubject = subject.value || subject.dataset.preferred || "";
  const allowedProgramsForSubjects = programsFor(gradeValue, "");
  const usedSubjectIds = new Set(allowedProgramsForSubjects.map((p) => p.subjectId));
  const subjectRows = (data.catalog.subjects ?? []).filter((s) => usedSubjectIds.has(s.id));
  const subjectValue = setOptions(subject, subjectRows, uiText('contentReview.content-curriculum.subjectValue.004', undefined, contentReviewTextHy), currentSubject, (s) => s.nameHy || s.nameEn || s.code);

  const currentProgram = program.value || program.dataset.preferred || "";
  const programRows = programsFor(gradeValue, subjectValue);
  const programValue = setOptions(program, programRows, uiText('contentReview.content-curriculum.programValue.005', undefined, contentReviewTextHy), currentProgram, (p) => {
    const subjectName = p.subjectNameHy || p.subjectNameEn || uiText('contentReview.content-curriculum.subjectName.006', undefined, contentReviewTextHy);
    const gradeName = p.gradeLabelHy || (p.gradeNumber ? uiText('contentReview.content-curriculum-map.render.001', {gradeNumber: String(p.gradeNumber)}, contentReviewTextHy) : uiText('contentReview.content-curriculum-map.render.002', undefined, contentReviewTextHy));
    return `${gradeName} · ${subjectName} · ${p.versionLabel || uiText('contentReview.content-curriculum.programValue.007', undefined, contentReviewTextHy)}`;
  });

  const currentUnit = unit.value || unit.dataset.preferred || "";
  const eligibleProgramIds = programValue ? [programValue] : programRows.map((p) => p.id);
  const unitRows = unitsFor(eligibleProgramIds);
  setOptions(unit, unitRows, uiText('contentReview.content-curriculum.rebuildSelectors.008', undefined, contentReviewTextHy), currentUnit, (u) => `${u.code} · ${u.titleHy || u.titleEn || uiText('contentReview.content-curriculum-map.render.008', undefined, contentReviewTextHy)}`);

  delete grade.dataset.preferred;
  delete subject.dataset.preferred;
  delete program.dataset.preferred;
  delete unit.dataset.preferred;
  initialized = true;
  restoringNavigation = false;
}

function itemInScope(item) {
  const gradeId = $("gradeFilter")?.value || "";
  const subjectId = $("subjectFilter")?.value || "";
  const programId = $("programFilter")?.value || "";
  const unitId = $("unitFilter")?.value || "";
  if (!gradeId && !subjectId && !programId && !unitId) return true;
  const context = item.curriculum;
  if (!context) return false;
  if (gradeId && context.grade?.id !== gradeId) return false;
  if (subjectId && context.subject?.id !== subjectId) return false;
  if (programId && context.program?.id !== programId) return false;
  if (unitId && context.unit?.id !== unitId) return false;
  return true;
}

function contextItems() {
  return (data?.items ?? []).filter(itemInScope);
}

function scopedStats(items) {
  const active = items.filter((item) => !item.retiredAt);
  return [
    [uiText('contentReview.content-curriculum-map.render.009', undefined, contentReviewTextHy), items.length],
    [uiText('contentReview.content-curriculum.scopedStats.009', undefined, contentReviewTextHy), active.filter((item) => item.lifecycleStatus === "published").length],
    [uiText('contentReview.content-curriculum.scopedStats.010', undefined, contentReviewTextHy), active.filter((item) => ["needs_review", "in_review", "changes_requested", "unreviewed"].includes(item.reviewStatus)).length],
    [uiText('contentReview.content-curriculum-map.render.011', undefined, contentReviewTextHy), active.filter((item) => item.reviewStatus === "approved").length],
    [uiText('contentReview.content-curriculum-map.render.007', undefined, contentReviewTextHy), active.filter((item) => item.latestQa && !item.latestQa.passed).length],
    [uiText('contentReview.content-curriculum.scopedStats.011', undefined, contentReviewTextHy), items.filter((item) => Boolean(item.retiredAt)).length],
  ];
}

function renderScopedStats(items) {
  const host = $("stats");
  if (!host) return;
  host.innerHTML = scopedStats(items).map(([label, value]) => `<article class="card quality-stat"><span class="stat-label">${esc(label)}</span><strong>${esc(value)}</strong></article>`).join("");
}

function updateSkillFilter(items) {
  const select = $("skillFilter");
  if (!select) return false;
  const current = select.value;
  const skills = [...new Map(items.map((item) => [item.skill?.code, item.skill])).values()].filter((skill) => skill?.code).sort((a, b) => String(a.code).localeCompare(String(b.code)));
  const valid = skills.some((skill) => skill.code === current);
  select.innerHTML = `<option value="">${escapeCopy(uiText('contentReview.content-curriculum.updateSkillFilter.012', undefined, contentReviewTextHy))}</option>${skills.map((skill) => `<option value="${esc(skill.code)}">${esc(skill.code)}${skill.nameHy ? ` · ${esc(skill.nameHy)}` : ""}</option>`).join("")}`;
  select.value = valid ? current : "";
  return Boolean(current && !valid);
}

function scopeSummary() {
  const grade = $("gradeFilter");
  const subject = $("subjectFilter");
  const program = $("programFilter");
  const unit = $("unitFilter");
  const labels = [grade, subject, program, unit].filter((select) => select?.value).map((select) => select.options[select.selectedIndex]?.textContent).filter(Boolean);
  return labels.length ? labels.join("  →  ") : uiText('contentReview.content-curriculum.scopeSummary.013', undefined, contentReviewTextHy);
}

function addContextToDetail() {
  const panel = $("detailPanel");
  const selected = document.querySelector("#itemRows tr.selected");
  if (!panel || !selected || !data || !panel.querySelector(".detail-heading")) return;
  const item = data.items.find((row) => row.id === selected.dataset.id);
  const existing = panel.querySelector("#curriculumContextCard");
  if (!item?.curriculum) {
    existing?.remove();
    return;
  }
  if (existing?.dataset.itemId === item.id) return;
  existing?.remove();
  const context = item.curriculum;
  const card = document.createElement("div");
  card.id = "curriculumContextCard";
  card.dataset.itemId = item.id;
  card.className = "curriculum-context-card";
  card.innerHTML = `
    <div><span class="curriculum-context-kicker">${escapeCopy(uiText('contentReview.content-curriculum.addContextToDetail.014', undefined, contentReviewTextHy))}</span><strong>${esc(context.subject?.nameHy || context.subject?.nameEn || "—")} · ${esc(context.grade?.labelHy || (context.grade?.number ? uiText('contentReview.content-curriculum.gradeValue.003', {number: String(context.grade.number)}, contentReviewTextHy) : "—"))}</strong></div>
    <div><span class="curriculum-context-kicker">${escapeCopy(uiText('contentReview.content-curriculum.subjectName.006', undefined, contentReviewTextHy))}</span><span>${esc(context.program?.versionLabel || "—")}</span></div>
    <div><span class="curriculum-context-kicker">${escapeCopy(uiText('contentReview.content-curriculum-map.render.008', undefined, contentReviewTextHy))}</span><span>${esc(context.unit?.code || "—")} · ${esc(context.unit?.titleEn || context.unit?.titleHy || "—")}</span></div>`;
  panel.querySelector(".detail-heading")?.insertAdjacentElement("afterend", card);
}

function applyScope({ ensureSelection = false } = {}) {
  if (!data) return;
  const items = contextItems();
  const allowed = new Set(items.map((item) => item.id));
  const skillReset = updateSkillFilter(items);
  if (skillReset) {
    $("skillFilter")?.dispatchEvent(new Event("change", { bubbles: true }));
  }

  let visibleRendered = 0;
  document.querySelectorAll("#itemRows tr[data-id]").forEach((row) => {
    const visible = allowed.has(row.dataset.id);
    row.hidden = !visible;
    if (visible) visibleRendered += 1;
  });

  renderScopedStats(items);
  if ($("resultCount")) $("resultCount").textContent = uiText('contentReview.content-curriculum.applyScope.015', {visibleRendered: String(visibleRendered), length: String(items.length)}, contentReviewTextHy);
  if ($("curriculumSummary")) $("curriculumSummary").textContent = scopeSummary();
  $("allContentBtn")?.classList.toggle("active", !$("gradeFilter")?.value && !$("subjectFilter")?.value && !$("programFilter")?.value && !$("unitFilter")?.value);

  if (ensureSelection) {
    const selected = document.querySelector("#itemRows tr.selected");
    if (!selected || selected.hidden) {
      const first = [...document.querySelectorAll("#itemRows tr[data-id]")].find((row) => !row.hidden);
      if (first) first.click();
      else if ($("detailPanel")) $("detailPanel").innerHTML = `<h2>${escapeCopy(uiText('contentReview.content-curriculum.applyScope.016', undefined, contentReviewTextHy))}</h2><p class="subtle">${escapeCopy(uiText('contentReview.content-curriculum.applyScope.017', undefined, contentReviewTextHy))}</p>`;
    }
  }
  addContextToDetail();
}

function scheduleApply() {
  clearTimeout(applyTimer);
  applyTimer = setTimeout(() => applyScope(), 80);
}

async function refreshData({ ensureSelection = false, rebuild = false, force = false } = {}) {
  const version = curriculumSessionVersion;
  try {
    const { data: sessionData } = await contentSupabase.auth.getSession();
    if (version !== curriculumSessionVersion) return;
    if (!sessionData.session) return;
    if (curriculumUserId && curriculumUserId !== sessionData.session.user.id) return;
    curriculumUserId = sessionData.session.user.id;
    const next = await loadContentDashboard(sessionData.session, { force });
    if (version !== curriculumSessionVersion) return;
    data = next;
    if (rebuild || !initialized) rebuildSelectors();
    applyScope({ ensureSelection });
  } catch (err) {
    if (version !== curriculumSessionVersion) return;
    if ($("curriculumSummary")) $("curriculumSummary").textContent = rateLimitMessage(err) ?? (force ? errorTextHy.contentRefreshFailed : errorTextHy.contentUnavailable);
  }
}

function handleContextChange(source) {
  rebuildSelectors(source);
  applyScope({ ensureSelection: document.body.dataset.contentMode !== "bank" });
}

function start() {
  if (observerStarted || !$("gradeFilter") || !$("itemRows")) return;
  observerStarted = true;

  $("gradeFilter").addEventListener("change", () => handleContextChange("grade"));
  $("subjectFilter").addEventListener("change", () => handleContextChange("subject"));
  $("programFilter").addEventListener("change", () => handleContextChange("program"));
  $("unitFilter").addEventListener("change", () => handleContextChange("unit"));
  $("allContentBtn").addEventListener("click", () => {
    ["gradeFilter", "subjectFilter", "programFilter", "unitFilter"].forEach((id) => { if ($(id)) $(id).value = ""; });
    rebuildSelectors();
    applyScope({ ensureSelection: document.body.dataset.contentMode !== "bank" });
  });

  new MutationObserver(scheduleApply).observe($("itemRows"), { childList: true, subtree: true });
  const detailPanel = $("detailPanel");
  if (detailPanel) new MutationObserver(scheduleApply).observe(detailPanel, { childList: true, subtree: true });

  refreshData({ ensureSelection: document.body.dataset.contentMode !== "bank", rebuild: true });
}

window.addEventListener("haiedu:content-scope-now", () => applyScope());

window.addEventListener("haiedu:content-dashboard", (event) => {
  const next = event.detail?.dashboard;
  if (!next) return;
  data = next;
  if (event.detail?.userId) curriculumUserId = event.detail.userId;
  if (!initialized) rebuildSelectors();
  applyScope();
});

contentSupabase.auth.onAuthStateChange((event, session) => {
  const userChanged = session && curriculumUserId !== session.user.id;
  if (event === "SIGNED_OUT" || userChanged) {
    curriculumSessionVersion += 1;
    clearTimeout(applyTimer);
    data = null;
    initialized = false;
    curriculumUserId = null;
  }
  if (event === "SIGNED_OUT" || !session) return;
  curriculumUserId = session.user.id;
  if (event === "TOKEN_REFRESHED" && !userChanged) return;
  const version = curriculumSessionVersion;
  setTimeout(() => {
    if (version !== curriculumSessionVersion) return;
    if (observerStarted && (userChanged || !data)) refreshData({ rebuild: true });
    else start();
  }, 0);
});
const initialSessionVersion = curriculumSessionVersion;
const { data: { session } } = await contentSupabase.auth.getSession();
if (session && initialSessionVersion === curriculumSessionVersion) {
  curriculumUserId = session.user.id;
  start();
}
