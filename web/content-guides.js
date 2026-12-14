import {uiText} from './interface-locale.mjs';
import {contentGuidesTextHy} from './content-guides-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {errorTextHy,mappedErrorLabel,ownErrorLabel} from './interface-errors.hy.mjs';
import {escapeHtml as esc} from './text-safety.mjs';
import { signOutAccount } from './account-signout.mjs';
import { createClient,createAccountMfaScope,accountSessionIdentity } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
let catalog = [];
let selectedId = null;
let detail = null;
let loadToken = 0;
let catalogLoadToken = 0;
let editorDirty = false;
let currentActor = null;
let guideSessionSnapshot = null;
let guideObservedUserId = null;
let guideObservedSessionId = null;
let guideMfaEpoch = 0;
let guideMfaRun = null;
let activeGuideTab = "content";
let previewToken = 0;
const workflowsInFlight = new Map();

const statusLabels = {
  draft: uiText('contentGuides.content-guides.statusLabels.001', undefined, contentGuidesTextHy),
  review: uiText('contentGuides.content-guides.statusLabels.002', undefined, contentGuidesTextHy),
  published: uiText('contentGuides.content-guides.statusLabels.003', undefined, contentGuidesTextHy),
  archived: uiText('contentGuides.content-guides.statusLabels.004', undefined, contentGuidesTextHy),
};

const variantBucketLabels = {
  diagnostic: uiText('contentGuides.content-guides.variantBucketLabels.005', undefined, contentGuidesTextHy),
  practice: uiText('contentGuides.content-guides.variantBucketLabels.006', undefined, contentGuidesTextHy),
  mastery_check: uiText('contentGuides.content-guides.variantBucketLabels.007', undefined, contentGuidesTextHy),
  chapter_review: uiText('contentGuides.content-guides.variantBucketLabels.008', undefined, contentGuidesTextHy),
  fixed: uiText('contentGuides.content-guides.variantBucketLabels.009', undefined, contentGuidesTextHy),
  other: uiText('contentGuides.content-guides.variantBucketLabels.010', undefined, contentGuidesTextHy),
};

const difficultyBandLabels = {
  foundation: uiText('contentGuides.content-guides.difficultyBandLabels.011', undefined, contentGuidesTextHy),
  core: uiText('contentGuides.content-guides.difficultyBandLabels.012', undefined, contentGuidesTextHy),
  challenge: uiText('contentGuides.content-guides.difficultyBandLabels.013', undefined, contentGuidesTextHy),
};

const errorLabels = {
  mfa_required: uiText('contentGuides.content-guides.errorLabels.014', undefined, contentGuidesTextHy),
  stale_authoring_version: uiText('contentGuides.content-guides.errorLabels.015', undefined, contentGuidesTextHy),
  draft_required_before_review: uiText('contentGuides.content-guides.errorLabels.016', undefined, contentGuidesTextHy),
  review_required_before_publish: uiText('contentGuides.content-guides.errorLabels.017', undefined, contentGuidesTextHy),
  published_content_must_match_review: uiText('contentGuides.content-guides.errorLabels.018', undefined, contentGuidesTextHy),
  unsaved_changes_must_be_saved: uiText('contentGuides.content-guides.errorLabels.019', undefined, contentGuidesTextHy),
  published_guide_required_before_archive: uiText('contentGuides.content-guides.errorLabels.020', undefined, contentGuidesTextHy),
  skill_fallback_still_required: uiText('contentGuides.content-guides.errorLabels.021', undefined, contentGuidesTextHy),
  skill_fallback_missing: uiText('contentGuides.content-guides.errorLabels.022', undefined, contentGuidesTextHy),
  change_rationale_required: uiText('contentGuides.content-guides.errorLabels.023', undefined, contentGuidesTextHy),
  guide_validation_failed: uiText('contentGuides.content-guides.errorLabels.024', undefined, contentGuidesTextHy),
  account_or_session_inactive: uiText('contentGuides.content-guides.errorLabels.025', undefined, contentGuidesTextHy),
  content_authoring_role_required: uiText('contentGuides.content-guides.errorLabels.026', undefined, contentGuidesTextHy),
  mfa_enrollment_cancelled: uiText('contentGuides.content-guides.errorLabels.027', undefined, contentGuidesTextHy),
  mfa_verification_failed: uiText('contentGuides.content-guides.errorLabels.028', undefined, contentGuidesTextHy),
  expected_authoring_version_required: uiText('contentGuides.content-guides.errorLabels.029', undefined, contentGuidesTextHy),
  guide_catalog_failed: uiText('contentGuides.content-guides.errorLabels.030', undefined, contentGuidesTextHy),
  guide_create_failed: uiText('contentGuides.content-guides.errorLabels.031', undefined, contentGuidesTextHy),
  guide_history_failed: uiText('contentGuides.content-guides.errorLabels.032', undefined, contentGuidesTextHy),
  guide_identity_required: uiText('contentGuides.content-guides.errorLabels.033', undefined, contentGuidesTextHy),
  guide_not_found: uiText('contentGuides.content-guides.errorLabels.034', undefined, contentGuidesTextHy),
  guide_scope_required: uiText('contentGuides.content-guides.errorLabels.035', undefined, contentGuidesTextHy),
  guide_target_required: uiText('contentGuides.content-guides.errorLabels.036', undefined, contentGuidesTextHy),
  guide_workflow_failed: uiText('contentGuides.content-guides.errorLabels.037', undefined, contentGuidesTextHy),
  invalid_action: uiText('contentGuides.content-guides.errorLabels.038', undefined, contentGuidesTextHy),
  invalid_json: uiText('contentGuides.content-guides.errorLabels.039', undefined, contentGuidesTextHy),
  method_not_allowed: uiText('contentGuides.content-guides.errorLabels.040', undefined, contentGuidesTextHy),
  server_not_configured: uiText('contentGuides.content-guides.errorLabels.041', undefined, contentGuidesTextHy),
  unauthorized: uiText('contentGuides.content-guides.errorLabels.042', undefined, contentGuidesTextHy),
};


function messageFor(error) {
  return rateLimitMessage(error) ?? mappedErrorLabel(errorLabels,
    [error?.code, error?.message, error], errorTextHy.operationFailed);
}

function setMessage(text, bad = false) {
  $("guideMessage").textContent = text || "";
  $("guideMessage").classList.toggle("bad", Boolean(bad));
}

async function invoke(body) {
  const { data, error } = await invokeRateAware(supabase,"manage-remediation-guides", { body });
  if (error) {if(rateLimitMessage(error))throw error;
    const context = error.context;
    let payload = null;
    try { payload = context ? await context.json() : null; } catch { payload = null; }
    const thrown = new Error(payload?.detail || payload?.error || error.message);
    thrown.code = payload?.error || error.message;
    thrown.validation = payload?.validation;
    throw thrown;
  }
  if (data?.error) {if(rateLimitMessage(data?.error))throw data?.error;
    const thrown = new Error(data.detail || data.error);
    thrown.code = data.error;
    thrown.validation = data.validation;
    throw thrown;
  }
  return data;
}

function uniqueBy(items, key, label) {
  const values = new Map();
  for (const item of items) {
    const id = key(item);
    if (id) values.set(String(id), label(item));
  }
  return [...values.entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1]), "hy"));
}

function fillSelect(id, values, allLabel = uiText('contentGuides.content-guides.fillSelect.043', undefined, contentGuidesTextHy)) {
  const select = $(id);
  const current = select.value;
  select.innerHTML = `<option value="">${esc(allLabel)}</option>${values.map(([value, label]) => `<option value="${esc(value)}">${esc(label)}</option>`).join("")}`;
  if (values.some(([value]) => String(value) === current)) select.value = current;
}

const academicFilterIds = ["subjectFilter", "gradeFilter", "programmeFilter", "unitFilter", "skillFilter", "templateFilter"];

function matchesAcademicSelection(guide, through = "template") {
  const positions = { subject: 0, grade: 1, programme: 2, unit: 3, skill: 4, template: 5 };
  const max = positions[through] ?? positions.template;
  const subject = $("subjectFilter").value;
  const grade = $("gradeFilter").value;
  const programme = $("programmeFilter").value;
  const unit = $("unitFilter").value;
  const skill = $("skillFilter").value;
  const template = $("templateFilter").value;
  if (max >= 0 && subject && guide.subjectId !== subject) return false;
  if (max >= 1 && grade && guide.gradeId !== grade) return false;
  if (max >= 2 && programme && !(guide.programmes ?? []).some((p) => p.id === programme)) return false;
  if (max >= 3 && unit && !(guide.units ?? []).some((u) => u.id === unit)) return false;
  if (max >= 4 && skill && guide.skillId !== skill) return false;
  if (max >= 5 && template && guide.itemTemplateId !== template) return false;
  return true;
}

function populateFilters() {
  fillSelect("subjectFilter", uniqueBy(catalog, (g) => g.subjectId, (g) => g.subjectNameHy));
  const bySubject = catalog.filter((g) => matchesAcademicSelection(g, "subject"));
  fillSelect("gradeFilter", uniqueBy(bySubject, (g) => g.gradeId, (g) => g.gradeLabelHy || uiText('contentGuides.content-guides.populateFilters.044', {gradeNumber: String(g.gradeNumber)}, contentGuidesTextHy)));

  const byGrade = catalog.filter((g) => matchesAcademicSelection(g, "grade"));
  const programmes = [];
  for (const guide of byGrade) {
    for (const programme of guide.programmes ?? []) {
      programmes.push({ ...programme, context: `${guide.subjectNameHy} · ${guide.gradeLabelHy || uiText('contentGuides.content-guides.populateFilters.044', {gradeNumber: String(guide.gradeNumber)}, contentGuidesTextHy)}` });
    }
  }
  fillSelect("programmeFilter", uniqueBy(programmes, (p) => p.id, (p) => `${p.context} · ${p.versionLabel || p.id}`));

  const byProgramme = catalog.filter((g) => matchesAcademicSelection(g, "programme"));
  const units = [];
  for (const guide of byProgramme) {
    for (const unit of guide.units ?? []) units.push(unit);
  }
  fillSelect("unitFilter", uniqueBy(units, (u) => u.id, (u) => `${u.code || ""} ${u.titleHy || ""}`.trim()));

  const byUnit = catalog.filter((g) => matchesAcademicSelection(g, "unit"));
  fillSelect("skillFilter", uniqueBy(byUnit, (g) => g.skillId, (g) => `${g.skillCode} — ${g.skillNameHy}`));

  const bySkill = catalog.filter((g) => matchesAcademicSelection(g, "skill"));
  fillSelect("templateFilter", uniqueBy(
    bySkill.filter((g) => g.itemTemplateId),
    (g) => g.itemTemplateId,
    (g) => g.itemTemplateCode,
  ));
}

function filteredGuides() {
  const query = $("guideSearch").value.trim().toLocaleLowerCase("hy");
  const subject = $("subjectFilter").value;
  const grade = $("gradeFilter").value;
  const programme = $("programmeFilter").value;
  const unit = $("unitFilter").value;
  const skill = $("skillFilter").value;
  const template = $("templateFilter").value;
  const scope = $("scopeFilter").value;
  const status = $("statusFilter").value;
  return catalog.filter((guide) => {
    const haystack = [guide.subjectNameHy, guide.gradeLabelHy, guide.skillCode, guide.skillNameHy, guide.itemTemplateCode,
      guide.specializationCode, guide.content?.titleHy,
      ...(guide.programmes ?? []).map((p) => p.versionLabel),
      ...(guide.units ?? []).flatMap((u) => [u.code, u.titleHy]),
    ].join(" ").toLocaleLowerCase("hy");
    if (query && !haystack.includes(query)) return false;
    if (subject && guide.subjectId !== subject) return false;
    if (grade && guide.gradeId !== grade) return false;
    if (programme && !(guide.programmes ?? []).some((p) => p.id === programme)) return false;
    if (unit && !(guide.units ?? []).some((u) => u.id === unit)) return false;
    if (skill && guide.skillId !== skill) return false;
    if (template && guide.itemTemplateId !== template) return false;
    if (scope && guide.guideScope !== scope) return false;
    if (status && guide.lifecycleStatus !== status) return false;
    return true;
  });
}

function selectedFilterLabels() {
  return academicFilterIds
    .map((id) => $(id))
    .filter((select) => select.value)
    .map((select) => select.options[select.selectedIndex]?.textContent)
    .filter(Boolean);
}

function renderStats(actor) {
  currentActor = actor ?? currentActor;
  const counts = Object.fromEntries(Object.keys(statusLabels).map((status) => [status, catalog.filter((g) => g.lifecycleStatus === status).length]));
  $("guideStats").innerHTML = Object.entries(statusLabels).map(([status, label]) => `<article class="card guide-stat"><span class="stat-label">${esc(label)}</span><strong>${esc(counts[status])}</strong></article>`).join("");
  renderAssurance();
}

function renderAssurance() {
  $("assuranceLevel").textContent = currentActor?.aal === "aal2" ? uiText('contentGuides.content-guides.renderAssurance.045', undefined, contentGuidesTextHy) : uiText('contentGuides.content-guides.renderAssurance.046', undefined, contentGuidesTextHy);
}

function renderRows() {
  const guides = filteredGuides();
  $("guideCount").textContent = uiText('contentGuides.content-guides.renderRows.047', {length: String(guides.length)}, contentGuidesTextHy);
  const labels = selectedFilterLabels();
  $("activeScopeSummary").textContent = labels.length
    ? `${uiText('contentGuides.content-guides.renderRows.048', undefined, contentGuidesTextHy)} ${labels.join(" → ")}`
    : uiText('contentGuides.content-guides.renderRows.049', undefined, contentGuidesTextHy);
  $("guideRows").innerHTML = guides.map((guide) => {
    const id = `${guide.guideScope}:${guide.guideSourceId}`;
    const code = guide.guideScope === "template" ? guide.itemTemplateCode : guide.skillCode;
    const scope = guide.guideScope === "template" ? uiText('contentGuides.content-guides.scope.050', undefined, contentGuidesTextHy) : uiText('contentGuides.content-guides.scope.051', undefined, contentGuidesTextHy);
    const programme = (guide.programmes ?? []).map((entry) => entry.versionLabel).filter(Boolean).join(" · ") || "—";
    const units = (guide.units ?? []).map((entry) => `${entry.code || ""} ${entry.titleHy || ""}`.trim()).filter(Boolean).join(" · ") || "—";
    return `<tr data-guide-id="${esc(id)}" class="${selectedId === id ? "selected" : ""}">
      <td><span class="guide-chip">${scope}</span></td>
      <td><strong>${esc(guide.subjectNameHy)}</strong><div class="subtle small">${esc(guide.gradeLabelHy || uiText('contentGuides.content-guides.populateFilters.044', {gradeNumber: String(guide.gradeNumber)}, contentGuidesTextHy))}</div></td>
      <td><strong>${esc(programme)}</strong><div class="subtle small">${esc(units)}</div></td>
      <td><strong>${esc(code)}</strong><div class="subtle small">${esc(guide.content?.titleHy || guide.skillNameHy)}</div></td>
      <td>${esc(guide.specializationCode || uiText('contentGuides.content-guides.renderRows.052', undefined, contentGuidesTextHy))}</td>
      <td><span class="status-chip" data-status="${esc(guide.lifecycleStatus)}">${esc(statusLabels[guide.lifecycleStatus] || guide.lifecycleStatus)}</span></td>
      <td>${escapeCopy(uiText('contentGuides.content-guides.renderRows.053', undefined, contentGuidesTextHy))} ${esc(guide.authoringVersion)} ${uiText('contentGuides.content-guides.renderRows.054', undefined, contentGuidesTextHy)} ${esc(guide.runtimeVersion)}</td>
    </tr>`;
  }).join("");
  document.querySelectorAll("#guideRows tr[data-guide-id]").forEach((row) => {
    row.tabIndex = 0;
    row.setAttribute("role", "link");
    row.addEventListener("click", () => openGuide(row.dataset.guideId));
    row.addEventListener("keydown", (event) => {
      if (!["Enter", " "].includes(event.key)) return;
      event.preventDefault();
      openGuide(row.dataset.guideId);
    });
  });
}

function guideIdFromUrl() {
  return new URLSearchParams(window.location.search).get("id");
}

function updateGuideUrl(id, replace = false) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("id", id);
  else url.searchParams.delete("id");
  window.history[replace ? "replaceState" : "pushState"]({}, "", url);
}

function setWorkspaceMode(mode) {
  const console = $("guideConsole");
  console.classList.toggle("catalog-mode", mode === "catalog");
  console.classList.toggle("editor-mode", mode === "editor");
}

async function openGuide(id, { replace = false, force = false } = {}) {
  if (!id) return;
  if (!force && id !== selectedId && editorDirty && !confirm(uiText('contentGuides.content-guides.openGuide.055', undefined, contentGuidesTextHy))) {
    renderRows();
    return;
  }
  setWorkspaceMode("editor");
  updateGuideUrl(id, replace);
  activeGuideTab = "content";
  await selectGuide(id, true);
  $("guideEditor")?.scrollTo({ top: 0, behavior: "auto" });
}

function returnToGuideList({ replace = false, force = false } = {}) {
  if (!force && editorDirty && !confirm(uiText('contentGuides.content-guides.returnToGuideList.056', undefined, contentGuidesTextHy))) return;
  invalidateGuidePreview();
  ++loadToken;
  editorDirty = false;
  selectedId = null;
  detail = null;
  updateGuideUrl(null, replace);
  setWorkspaceMode("catalog");
  renderRows();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function validationLabel(code) {
  const translations = {
    source_title_missing: uiText('contentGuides.content-guides.translations.057', undefined, contentGuidesTextHy),
    source_locator_missing: uiText('contentGuides.content-guides.translations.058', undefined, contentGuidesTextHy),
    source_url_missing: uiText('contentGuides.content-guides.translations.059', undefined, contentGuidesTextHy),
    source_url_invalid: uiText('contentGuides.content-guides.translations.060', undefined, contentGuidesTextHy),
    preview_variant_missing: uiText('contentGuides.content-guides.translations.061', undefined, contentGuidesTextHy),
    invalid_placeholder_syntax: uiText('contentGuides.content-guides.translations.062', undefined, contentGuidesTextHy),
    skill_guide_placeholders_not_allowed: uiText('contentGuides.content-guides.translations.063', undefined, contentGuidesTextHy),
    worked_example_duplicates_live_item: uiText('contentGuides.content-guides.translations.064', undefined, contentGuidesTextHy),
    worked_example_reuses_live_task: uiText('contentGuides.content-guides.translations.065', undefined, contentGuidesTextHy),
    worked_example_too_similar_to_live_item: uiText('contentGuides.content-guides.translations.066', undefined, contentGuidesTextHy),
    hint_1_obvious_answer_leakage: uiText('contentGuides.content-guides.translations.067', undefined, contentGuidesTextHy),
    hint_2_obvious_answer_leakage: uiText('contentGuides.content-guides.translations.068', undefined, contentGuidesTextHy),
    misconception_code_required: uiText('contentGuides.content-guides.translations.069', undefined, contentGuidesTextHy),
  };
  const translated = ownErrorLabel(translations, code);
  if (translated !== undefined) return translated;
  if (code.startsWith("missing_")) return uiText('contentGuides.content-guides.validationLabel.070', undefined, contentGuidesTextHy);
  if (code.startsWith("placeholder_not_allowed:")) return `${uiText('contentGuides.content-guides.validationLabel.071', undefined, contentGuidesTextHy)} ${code.split(":")[1]}։`;
  if (code.startsWith("variant_parameter_missing:")) return `${uiText('contentGuides.content-guides.validationLabel.072', undefined, contentGuidesTextHy)} ${code.split(":")[1]} ${uiText('contentGuides.content-guides.validationLabel.073', undefined, contentGuidesTextHy)}`;
  if (code.startsWith("answer_like_")) return uiText('contentGuides.content-guides.validationLabel.074', undefined, contentGuidesTextHy);
  if (code.startsWith("worked_example_reuses_live_numeric_value:")) return `${uiText('contentGuides.content-guides.validationLabel.075', undefined, contentGuidesTextHy)} ${code.split(":")[1]}։`;
  return code;
}

function renderValidation(validation) {
  const errors = validation?.errors ?? [];
  const warnings = validation?.warnings ?? [];
  const items = [
    ...errors.map((code) => `<li><strong>${escapeCopy(uiText('contentGuides.content-guides.items.076', undefined, contentGuidesTextHy))}</strong> ${esc(validationLabel(code))}</li>`),
    ...warnings.map((code) => `<li><strong>${escapeCopy(uiText('contentGuides.content-guides.items.077', undefined, contentGuidesTextHy))}</strong> ${esc(validationLabel(code))}</li>`),
  ];
  $("validationPanel").classList.toggle("has-errors", Boolean(errors.length));
  $("validationPanel").innerHTML = `<strong>${errors.length ? uiText('contentGuides.content-guides.renderValidation.078', undefined, contentGuidesTextHy) : uiText('contentGuides.content-guides.renderValidation.079', undefined, contentGuidesTextHy)}</strong>${items.length ? `<ul>${items.join("")}</ul>` : ""}`;
  if (Number.isInteger(validation?.checkedVariantCount)) {
    $("validationPanel").innerHTML += `<p>${escapeCopy(uiText('contentGuides.content-guides.renderValidation.080', undefined, contentGuidesTextHy))} ${esc(validation.checkedVariantCount)} ${escapeCopy(uiText('contentGuides.content-guides.renderValidation.081', undefined, contentGuidesTextHy))}</p>`;
  }
  const failures = validation?.variantFailures ?? [];
  if (failures.length) {
    $("validationPanel").innerHTML += `<details><summary>${escapeCopy(uiText('contentGuides.content-guides.renderValidation.082', undefined, contentGuidesTextHy))} ${esc(failures.length)}</summary><ul>${failures.map((failure) => `<li><strong>${esc(failure.itemCode || failure.variantId)}</strong><ul>${(failure.errors ?? []).map((code) => `<li>${esc(validationLabel(code))}</li>`).join("")}</ul></li>`).join("")}</ul></details>`;
  }
}

function contentFromEditor() {
  const guide = detail.guide;
  const specialization = $("specializationCode").value.trim();
  return {
    skillId: guide.skillId,
    itemTemplateId: guide.itemTemplateId,
    misconceptionCode: guide.guideScope === "skill" ? specialization : "",
    triggerErrorCode: guide.guideScope === "template" ? (specialization || null) : null,
    titleHy: $("guideTitleHy").value.trim(),
    strategyHy: $("guideStrategyHy").value.trim(),
    hint1Hy: $("guideHint1Hy").value.trim(),
    hint2Hy: $("guideHint2Hy").value.trim(),
    workedExampleHy: $("guideWorkedExampleHy").value.trim(),
    allowedParameterKeys: $("allowedParameterKeys").value.split(",").map((x) => x.trim()).filter(Boolean),
    metadata: detail.guide.content?.metadata ?? {},
  };
}

function referenceEditorValues(value) {
  const refs = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const firstNonBlank = (...values) => {
    for (const entry of values) {
      const text = String(entry ?? "").trim();
      if (text) return text;
    }
    return "";
  };
  return {
    sourceTitle: firstNonBlank(refs.sourceTitle),
    sourceLocator: firstNonBlank(refs.sourceLocator, refs.textbookLocator, refs.programmeOutcomeLocator),
    sourceUrl: firstNonBlank(refs.sourceUrl),
    notes: firstNonBlank(refs.notes),
    textbookLocator: firstNonBlank(refs.textbookLocator),
    textbookSha256: firstNonBlank(refs.textbookSha256),
    programmeOutcomeLocator: firstNonBlank(refs.programmeOutcomeLocator),
  };
}

function referencesFromEditor() {
  const original = detail?.guide?.referenceMetadata && typeof detail.guide.referenceMetadata === "object"
    ? { ...detail.guide.referenceMetadata }
    : {};
  const presented = referenceEditorValues(original);
  const edited = {
    sourceTitle: $("sourceTitle").value.trim(),
    sourceLocator: $("sourceLocator").value.trim(),
    sourceUrl: $("sourceUrl").value.trim(),
    notes: $("sourceNotes").value.trim(),
  };
  for (const [key, value] of Object.entries(edited)) {
    if (Object.prototype.hasOwnProperty.call(original, key) || value !== presented[key]) {
      original[key] = value;
    }
  }
  return original;
}

function canonicalProvenanceHtml(value) {
  const refs = referenceEditorValues(value);
  const rows = [
    [uiText('contentGuides.content-guides.rows.083', undefined, contentGuidesTextHy), refs.textbookLocator],
    [uiText('contentGuides.content-guides.rows.084', undefined, contentGuidesTextHy), refs.programmeOutcomeLocator],
    [uiText('contentGuides.content-guides.rows.085', undefined, contentGuidesTextHy), refs.textbookSha256],
  ].filter(([, value]) => value);
  if (!rows.length) return "";
  return `<div class="guide-provenance-block">
    <strong>${escapeCopy(uiText('contentGuides.content-guides.canonicalProvenanceHtml.086', undefined, contentGuidesTextHy))}</strong>
    <dl>${rows.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>
    <p class="subtle small">${escapeCopy(uiText('contentGuides.content-guides.canonicalProvenanceHtml.087', undefined, contentGuidesTextHy))}</p>
  </div>`;
}

function renderHistory(history) {
  const entries = history ?? [];
  if (!entries.length) return `<p class="subtle">${escapeCopy(uiText('contentGuides.content-guides.renderHistory.088', undefined, contentGuidesTextHy))}</p>`;
  const option = (entry) => `<option value="${esc(entry.authoring_version)}">${escapeCopy(uiText('contentGuides.content-guides.option.089', undefined, contentGuidesTextHy))} ${esc(entry.authoring_version)} · ${esc(statusLabels[entry.lifecycle_status] || entry.lifecycle_status)}</option>`;
  const leftDefault = entries[1]?.authoring_version ?? entries[0].authoring_version;
  const rightDefault = entries[0].authoring_version;
  return `<div class="history-compare-controls">
      <label>${escapeCopy(uiText('contentGuides.content-guides.renderHistory.090', undefined, contentGuidesTextHy))}<select id="historyVersionA">${entries.map(option).join("")}</select></label>
      <label>${escapeCopy(uiText('contentGuides.content-guides.renderHistory.091', undefined, contentGuidesTextHy))}<select id="historyVersionB">${entries.map(option).join("")}</select></label>
    </div>
    <label class="changed-only-toggle"><input id="historyChangedOnly" type="checkbox" checked /> ${escapeCopy(uiText('contentGuides.content-guides.renderHistory.092', undefined, contentGuidesTextHy))}</label>
    <p class="subtle small">${escapeCopy(uiText('contentGuides.content-guides.renderHistory.093', undefined, contentGuidesTextHy))}</p>
    <div id="historyComparison" class="history-comparison" data-left="${esc(leftDefault)}" data-right="${esc(rightDefault)}"></div>
    <ul class="history-list">${entries.map((entry) => `<li>
    <div class="history-head"><strong>${escapeCopy(uiText('contentGuides.content-guides.option.089', undefined, contentGuidesTextHy))} ${esc(entry.authoring_version)} · ${esc(statusLabels[entry.lifecycle_status] || entry.lifecycle_status)}</strong><span class="subtle small">${esc(new Date(entry.created_at).toLocaleString("hy-AM"))}</span></div>
    <p>${esc(entry.change_rationale)}</p>
    <p class="subtle small">${escapeCopy(uiText('contentGuides.content-guides.renderHistory.094', undefined, contentGuidesTextHy))} ${esc(entry.actor_role)} · ${esc(entry.actor_aal)}${entry.published_runtime_version ? ` ${uiText('contentGuides.content-guides.renderHistory.095', undefined, contentGuidesTextHy)} ${esc(entry.published_runtime_version)}` : ""}</p>
  </li>`).join("")}</ul>`;
}

const comparisonFields = [
  ["titleHy", uiText('contentGuides.content-guides.comparisonFields.096', undefined, contentGuidesTextHy)],
  ["strategyHy", uiText('contentGuides.content-guides.comparisonFields.097', undefined, contentGuidesTextHy)],
  ["hint1Hy", uiText('contentGuides.content-guides.comparisonFields.098', undefined, contentGuidesTextHy)],
  ["hint2Hy", uiText('contentGuides.content-guides.comparisonFields.099', undefined, contentGuidesTextHy)],
  ["workedExampleHy", uiText('contentGuides.content-guides.comparisonFields.100', undefined, contentGuidesTextHy)],
  ["specialization", uiText('contentGuides.content-guides.comparisonFields.101', undefined, contentGuidesTextHy)],
  ["allowedParameterKeys", uiText('contentGuides.content-guides.comparisonFields.102', undefined, contentGuidesTextHy)],
  ["sourceTitle", uiText('contentGuides.content-guides.comparisonFields.103', undefined, contentGuidesTextHy)],
  ["sourceLocator", uiText('contentGuides.content-guides.comparisonFields.104', undefined, contentGuidesTextHy)],
  ["sourceUrl", uiText('contentGuides.content-guides.comparisonFields.105', undefined, contentGuidesTextHy)],
  ["textbookLocator", uiText('contentGuides.content-guides.rows.083', undefined, contentGuidesTextHy)],
  ["programmeOutcomeLocator", uiText('contentGuides.content-guides.rows.084', undefined, contentGuidesTextHy)],
  ["textbookSha256", uiText('contentGuides.content-guides.rows.085', undefined, contentGuidesTextHy)],
];

function historyField(entry, key) {
  const content = entry?.content_snapshot ?? {};
  const refs = entry?.reference_metadata ?? {};
  if (key === "specialization") return content.triggerErrorCode || content.misconceptionCode || "—";
  if (key === "allowedParameterKeys") return (content.allowedParameterKeys ?? []).join(", ") || "—";
  if (["sourceTitle", "sourceLocator", "sourceUrl", "textbookLocator", "programmeOutcomeLocator", "textbookSha256"].includes(key)) {
    if (key === "sourceLocator") return refs.sourceLocator || refs.textbookLocator || refs.programmeOutcomeLocator || "—";
    return refs[key] || "—";
  }
  return content[key] || "—";
}

function renderHistoryComparison() {
  const panel = $("historyComparison");
  if (!panel) return;
  const history = detail?.history ?? [];
  const leftVersion = Number($("historyVersionA").value || panel.dataset.left);
  const rightVersion = Number($("historyVersionB").value || panel.dataset.right);
  const left = history.find((entry) => entry.authoring_version === leftVersion);
  const right = history.find((entry) => entry.authoring_version === rightVersion);
  if (!left || !right) {
    panel.innerHTML = `<p class="message bad">${escapeCopy(uiText('contentGuides.content-guides.renderHistoryComparison.106', undefined, contentGuidesTextHy))}</p>`;
    return;
  }
  const changedOnly = $("historyChangedOnly")?.checked ?? true;
  const fields = comparisonFields.filter(([key]) => !changedOnly || String(historyField(left, key)) !== String(historyField(right, key)));
  if (!fields.length) {
    panel.innerHTML = `<p class="history-empty">${escapeCopy(uiText('contentGuides.content-guides.renderHistoryComparison.107', undefined, contentGuidesTextHy))}</p>`;
    return;
  }
  panel.innerHTML = `<table class="comparison-table">
    <thead><tr><th>${escapeCopy(uiText('contentGuides.content-guides.renderHistoryComparison.108', undefined, contentGuidesTextHy))}</th><th>${escapeCopy(uiText('contentGuides.content-guides.option.089', undefined, contentGuidesTextHy))} ${esc(leftVersion)}</th><th>${escapeCopy(uiText('contentGuides.content-guides.option.089', undefined, contentGuidesTextHy))} ${esc(rightVersion)}</th></tr></thead>
    <tbody>${fields.map(([key, label]) => {
      const leftValue = String(historyField(left, key));
      const rightValue = String(historyField(right, key));
      const changed = leftValue !== rightValue;
      return `<tr><th>${esc(label)}</th><td class="comparison-value${changed ? " changed" : ""}">${esc(leftValue)}</td><td class="comparison-value${changed ? " changed" : ""}">${esc(rightValue)}</td></tr>`;
    }).join("")}</tbody>
  </table>`;
}

function variantBucket(variant) {
  return variant?.variant_parameters?.bucket
    || (String(variant?.variant_key || "").startsWith("fixed:") ? "fixed" : "other");
}

function renderVariantOptions() {
  const select = $("previewVariant");
  if (!select) return;
  const current = select.value;
  const query = $("variantSearch").value.trim().toLocaleLowerCase("hy");
  const bucket = $("variantBucketFilter").value;
  const variants = (detail?.variants ?? []).filter((variant) => {
    if (bucket && variantBucket(variant) !== bucket) return false;
    const haystack = [variant.code, variant.variant_key, variant.prompt_hy].join(" ").toLocaleLowerCase("hy");
    return !query || haystack.includes(query);
  });
  select.innerHTML = variants.length
    ? variants.map((variant) => {
      const prompt = String(variant.prompt_hy || "").replace(/\s+/g, " ").trim();
      const shortPrompt = prompt.length > 95 ? `${prompt.slice(0, 92)}…` : prompt;
      return `<option value="${esc(variant.id)}">${esc(variant.code || variant.variant_key)} · ${esc(variantBucketLabels[variantBucket(variant)] || variantBucket(variant))} · ${esc(shortPrompt)}</option>`;
    }).join("")
    : `<option value="">${escapeCopy(uiText('contentGuides.content-guides.renderVariantOptions.109', undefined, contentGuidesTextHy))}</option>`;
  if (variants.some((variant) => variant.id === current)) select.value = current;
  $("previewGuideBtn").disabled = !select.value;
  renderVariantDetails();
}

function renderVariantDetails() {
  invalidateGuidePreview();
  const panel = $("variantDetails");
  if (!panel) return;
  const variant = (detail?.variants ?? []).find((entry) => entry.id === $("previewVariant").value);
  if (!variant) {
    panel.innerHTML = `<p>${escapeCopy(uiText('contentGuides.content-guides.renderVariantDetails.110', undefined, contentGuidesTextHy))}</p>`;
    return;
  }
  const params = variant.variant_parameters ?? {};
  const parameterEntries = Object.entries(params);
  panel.innerHTML = `<p><strong>${esc(variant.code || variant.variant_key)}</strong> · ${esc(variantBucketLabels[variantBucket(variant)] || variantBucket(variant))}${variant.difficulty_band ? ` · ${esc(difficultyBandLabels[variant.difficulty_band] || variant.difficulty_band)}` : ""}</p>
    <p>${esc(variant.prompt_hy || "—")}</p>
    <div class="variant-parameters"><strong>${escapeCopy(uiText('contentGuides.content-guides.renderVariantDetails.111', undefined, contentGuidesTextHy))}</strong><div class="parameter-chip-list">${parameterEntries.length
      ? parameterEntries.map(([key, value]) => `<span class="parameter-chip"><span>${esc(key)}</span><strong>${esc(value)}</strong></span>`).join("")
      : `<span class="subtle small">${escapeCopy(uiText('contentGuides.content-guides.renderVariantDetails.112', undefined, contentGuidesTextHy))}</span>`}</div></div>`;
}

function invalidateGuidePreview() {
  ++previewToken;
  const preview = $("previewPanel");
  if (preview) {
    preview.innerHTML = "";
    preview.classList.add("hidden");
  }
  const validation = $("validationPanel");
  if (validation) {
    validation.innerHTML = uiText('contentGuides.content-guides.invalidateGuidePreview.113', undefined, contentGuidesTextHy);
    validation.classList.remove("has-errors");
  }
  setMessage("");
}

function runtimeSummaryHtml(guide) {
  const version = guide.runtimeStatus === "published" ? esc(guide.runtimeVersion || "—") : uiText('contentGuides.content-guides.version.114', undefined, contentGuidesTextHy);
  return `<span><strong>${escapeCopy(uiText('contentGuides.content-guides.runtimeSummaryHtml.115', undefined, contentGuidesTextHy))}</strong><br>${version}</span>`;
}

function lifecycleSteps(status) {
  const steps = [
    ["draft", uiText('contentGuides.content-guides.statusLabels.001', undefined, contentGuidesTextHy)],
    ["review", uiText('contentGuides.content-guides.statusLabels.002', undefined, contentGuidesTextHy)],
    ["published", uiText('contentGuides.content-guides.statusLabels.003', undefined, contentGuidesTextHy)],
  ];
  const activeIndex = steps.findIndex(([key]) => key === status);
  return `<ol class="lifecycle-steps" aria-label="${escapeCopy(uiText('contentGuides.content-guides.lifecycleSteps.116', undefined, contentGuidesTextHy))}">${steps.map(([key, label], index) => {
    const state = status === "archived" ? "" : index < activeIndex ? "complete" : index === activeIndex ? "current" : "";
    return `<li class="${state}"${state === "current" ? ` aria-current="step"` : ""}><span>${index + 1}</span>${label}</li>`;
  }).join("")}</ol>${status === "archived" ? `<p class="archive-state-note">${escapeCopy(uiText('contentGuides.content-guides.lifecycleSteps.117', undefined, contentGuidesTextHy))}</p>` : ""}`;
}

function activateGuideTab(tab) {
  const available = ["content", "preview", "sources", "history"];
  activeGuideTab = available.includes(tab) ? tab : "content";
  document.querySelectorAll("[data-guide-tab-button]").forEach((button) => {
    const active = button.dataset.guideTabButton === activeGuideTab;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
  });
  document.querySelectorAll("[data-guide-tab]").forEach((panel) => {
    panel.classList.toggle("hidden", panel.dataset.guideTab !== activeGuideTab);
  });
}

function wireGuideTabs() {
  const buttons = [...document.querySelectorAll("[data-guide-tab-button]")];
  buttons.forEach((button, index) => {
    const key = button.dataset.guideTabButton;
    button.id = `guideTab-${key}`;
    button.setAttribute("aria-controls", `guidePanel-${key}`);
    const panel = document.querySelector(`[data-guide-tab="${key}"]`);
    if (panel) {
      panel.id = `guidePanel-${key}`;
      panel.setAttribute("aria-labelledby", button.id);
      panel.tabIndex = 0;
    }
    button.addEventListener("click", () => activateGuideTab(button.dataset.guideTabButton));
    button.addEventListener("keydown", (event) => {
      let next;
      if (event.key === "ArrowRight") next = (index + 1) % buttons.length;
      else if (event.key === "ArrowLeft") next = (index - 1 + buttons.length) % buttons.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = buttons.length - 1;
      else return;
      event.preventDefault();
      activateGuideTab(buttons[next].dataset.guideTabButton);
      buttons[next].focus();
    });
  });
  activateGuideTab(activeGuideTab);
}

function updateLifecycleActionState() {
  if (!detail?.guide) return;
  const status = detail.guide.lifecycleStatus;
  const rationale = $("changeRationale")?.value.trim() || "";
  const rationaleReady = rationale.length >= 3;
  const rationalePanel = $("actionRationale");
  const rationaleLabel = $("changeRationaleLabel");
  const rationaleInput = $("changeRationale");
  const saveButton = $("saveDraftBtn");
  const reviewButton = $("submitReviewBtn");
  const publishButton = $("publishGuideBtn");
  const archiveButton = $("archiveGuideBtn");
  if (saveButton) {
    const showSave = editorDirty || ["published", "archived"].includes(status);
    saveButton.classList.toggle("hidden", !showSave);
    saveButton.disabled = false;
  }
  if (reviewButton) reviewButton.disabled = editorDirty;
  if (publishButton) publishButton.disabled = editorDirty;
  if (archiveButton) archiveButton.disabled = false;

  const showRationale = editorDirty || ["published", "archived"].includes(status);
  rationalePanel?.classList.toggle("hidden", !showRationale);
  if (rationaleLabel && rationaleInput) {
    if (status === "archived") {
      rationaleLabel.textContent = uiText('contentGuides.content-guides.updateLifecycleActionState.118', undefined, contentGuidesTextHy);
      rationaleInput.placeholder = uiText('contentGuides.content-guides.updateLifecycleActionState.119', undefined, contentGuidesTextHy);
    } else if (status === "published") {
      rationaleLabel.textContent = uiText('contentGuides.content-guides.updateLifecycleActionState.120', undefined, contentGuidesTextHy);
      rationaleInput.placeholder = uiText('contentGuides.content-guides.updateLifecycleActionState.121', undefined, contentGuidesTextHy);
    } else {
      rationaleLabel.textContent = uiText('contentGuides.content-guides.updateLifecycleActionState.122', undefined, contentGuidesTextHy);
      rationaleInput.placeholder = uiText('contentGuides.content-guides.updateLifecycleActionState.123', undefined, contentGuidesTextHy);
    }
  }

  const state = $("editorSaveState");
  if (!state) return;
  if (status === "review" && editorDirty) state.textContent = uiText('contentGuides.content-guides.updateLifecycleActionState.124', undefined, contentGuidesTextHy);
  else if (status === "draft" && editorDirty) state.textContent = uiText('contentGuides.content-guides.updateLifecycleActionState.125', undefined, contentGuidesTextHy);
  else if (editorDirty) state.textContent = uiText('contentGuides.content-guides.updateLifecycleActionState.126', undefined, contentGuidesTextHy);
  else if (status === "draft") state.textContent = uiText('contentGuides.content-guides.updateLifecycleActionState.127', undefined, contentGuidesTextHy);
  else state.textContent = uiText('contentGuides.content-guides.updateLifecycleActionState.128', undefined, contentGuidesTextHy);
  state.classList.toggle("has-unsaved", editorDirty);
  state.classList.toggle("needs-rationale", showRationale && !rationaleReady);
}

function markGuideDirty() {
  invalidateGuidePreview();
  editorDirty = true;
  updateLifecycleActionState();
}

function lifecycleActionsHtml(guide) {
  const status = guide.lifecycleStatus;
  const fallbackReady = Boolean(detail.fallback?.available);
  let actions = "";
  if (status === "draft") {
    actions = `<button id="saveDraftBtn" type="button" class="ghost">${escapeCopy(uiText('contentGuides.content-guides.lifecycleActionsHtml.129', undefined, contentGuidesTextHy))}</button><button id="submitReviewBtn" type="button">${escapeCopy(uiText('contentGuides.content-guides.lifecycleActionsHtml.130', undefined, contentGuidesTextHy))}</button>`;
  } else if (status === "review") {
    actions = `<button id="saveDraftBtn" type="button" class="ghost">${escapeCopy(uiText('contentGuides.content-guides.lifecycleActionsHtml.129', undefined, contentGuidesTextHy))}</button><button id="publishGuideBtn" type="button">${escapeCopy(uiText('contentGuides.content-guides.lifecycleActionsHtml.131', undefined, contentGuidesTextHy))}</button>`;
  } else if (status === "published") {
    actions = `<button id="saveDraftBtn" type="button">${escapeCopy(uiText('contentGuides.content-guides.lifecycleActionsHtml.132', undefined, contentGuidesTextHy))}</button>`;
  } else if (status === "archived") {
    actions = `<button id="saveDraftBtn" type="button">${escapeCopy(uiText('contentGuides.content-guides.lifecycleActionsHtml.133', undefined, contentGuidesTextHy))}</button>`;
  }
  const archiveMenu = status === "published" ? `<details class="guide-more-menu"><summary>${escapeCopy(uiText('contentGuides.content-guides.archiveMenu.134', undefined, contentGuidesTextHy))}</summary><div class="guide-more-menu-panel">${fallbackReady
    ? `<button id="archiveGuideBtn" type="button" class="danger">${escapeCopy(uiText('contentGuides.content-guides.archiveMenu.135', undefined, contentGuidesTextHy))}</button><p>${escapeCopy(uiText('contentGuides.content-guides.archiveMenu.136', undefined, contentGuidesTextHy))}</p>`
    : `<p>${escapeCopy(uiText('contentGuides.content-guides.archiveMenu.137', undefined, contentGuidesTextHy))}</p>`}</div></details>` : "";
  return `<div class="guide-action-bar">
    <div id="actionRationale" class="action-rationale"><label><span id="changeRationaleLabel">${escapeCopy(uiText('contentGuides.content-guides.updateLifecycleActionState.122', undefined, contentGuidesTextHy))}</span><input id="changeRationale" placeholder="${escapeCopy(uiText('contentGuides.content-guides.updateLifecycleActionState.123', undefined, contentGuidesTextHy))}" /></label><span id="editorSaveState" class="editor-save-state" aria-live="polite"></span></div>
    <div class="guide-actions">${actions}${archiveMenu}</div>
  </div>`;
}

function renderEditorLegacy() {
  const guide = detail.guide;
  const content = guide.content ?? {};
  const refs = guide.referenceMetadata ?? {};
  const variants = detail.variants ?? [];
  const isTemplate = guide.guideScope === "template";
  const canReview = guide.lifecycleStatus === "draft";
  const canPublish = guide.lifecycleStatus === "review";
  const canArchive = guide.lifecycleStatus === "published" && detail.fallback?.available;
  const code = isTemplate ? guide.itemTemplateCode : guide.skillCode;
  const variantBuckets = [...new Set(variants.map((variant) => variant.variant_parameters?.bucket || (String(variant.variant_key || "").startsWith("fixed:") ? "fixed" : "other")))];

  $("guideEditor").innerHTML = `
    <div class="section-heading"><div><p class="eyebrow">${isTemplate ? uiText('contentGuides.content-guides.renderEditorLegacy.138', undefined, contentGuidesTextHy) : uiText('contentGuides.content-guides.renderEditorLegacy.139', undefined, contentGuidesTextHy)}</p><h2>${esc(code)}</h2></div><span class="status-chip" data-status="${esc(guide.lifecycleStatus)}">${esc(statusLabels[guide.lifecycleStatus])}</span></div>
    <p class="subtle">${esc(guide.subjectNameHy)} · ${esc(guide.gradeLabelHy || uiText('contentGuides.content-guides.populateFilters.044', {gradeNumber: String(guide.gradeNumber)}, contentGuidesTextHy))} · ${esc(guide.skillNameHy)}</p>
    <div class="editor-summary"><span><strong>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.140', undefined, contentGuidesTextHy))}</strong><br>${esc(guide.authoringVersion)}</span>${runtimeSummaryHtml(guide)}<span><strong>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.141', undefined, contentGuidesTextHy))}</strong><br>${detail.fallback?.available ? uiText('contentGuides.content-guides.renderEditorLegacy.142', undefined, contentGuidesTextHy) : uiText('contentGuides.content-guides.renderEditorLegacy.143', undefined, contentGuidesTextHy)}</span></div>

    <section class="guide-form-section">
      <h3>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.144', undefined, contentGuidesTextHy))}</h3>
      <label>${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.096', undefined, contentGuidesTextHy))}<input id="guideTitleHy" value="${esc(content.titleHy)}" /></label>
      <label>${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.097', undefined, contentGuidesTextHy))}<textarea id="guideStrategyHy" rows="3">${esc(content.strategyHy)}</textarea></label>
      <label>${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.098', undefined, contentGuidesTextHy))}<textarea id="guideHint1Hy" rows="3">${esc(content.hint1Hy)}</textarea></label>
      <label>${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.099', undefined, contentGuidesTextHy))}<textarea id="guideHint2Hy" rows="3">${esc(content.hint2Hy)}</textarea></label>
      <label>${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.100', undefined, contentGuidesTextHy))}<textarea id="guideWorkedExampleHy" rows="4">${esc(content.workedExampleHy)}</textarea></label>
      <div class="guide-form-grid">
        <label>${isTemplate ? uiText('contentGuides.content-guides.renderEditorLegacy.145', undefined, contentGuidesTextHy) : uiText('contentGuides.content-guides.renderEditorLegacy.146', undefined, contentGuidesTextHy)}<input id="specializationCode" value="${esc(isTemplate ? (content.triggerErrorCode || "") : content.misconceptionCode)}" /></label>
        <label>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.147', undefined, contentGuidesTextHy))}<input id="allowedParameterKeys" value="${esc((content.allowedParameterKeys ?? []).join(", "))}" ${isTemplate ? "" : "disabled"} placeholder="sourceValue, sourceUnit" /></label>
      </div>
    </section>

    <section class="guide-form-section">
      <h3>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.148', undefined, contentGuidesTextHy))}</h3>
      <div class="guide-form-grid">
        <label>${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.103', undefined, contentGuidesTextHy))}<input id="sourceTitle" value="${esc(refs.sourceTitle)}" /></label>
        <label>${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.104', undefined, contentGuidesTextHy))}<input id="sourceLocator" value="${esc(refs.sourceLocator)}" /></label>
        <label class="wide">${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.105', undefined, contentGuidesTextHy))}<input id="sourceUrl" type="url" value="${esc(refs.sourceUrl)}" /></label>
        <label class="wide">${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.149', undefined, contentGuidesTextHy))}<textarea id="sourceNotes" rows="2">${esc(refs.notes)}</textarea></label>
      </div>
    </section>

    <section class="guide-form-section">
      <h3>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.150', undefined, contentGuidesTextHy))}</h3>
      <div class="variant-tools">
        <label>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.151', undefined, contentGuidesTextHy))}<input id="variantSearch" type="search" placeholder="${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.152', undefined, contentGuidesTextHy))}" /></label>
        <label>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.153', undefined, contentGuidesTextHy))}<select id="variantBucketFilter"><option value="">${escapeCopy(uiText('contentGuides.content-guides.fillSelect.043', undefined, contentGuidesTextHy))}</option>${variantBuckets.map((bucket) => `<option value="${esc(bucket)}">${esc(variantBucketLabels[bucket] || bucket)}</option>`).join("")}</select></label>
      </div>
      <label>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.154', undefined, contentGuidesTextHy))}<select id="previewVariant"></select></label>
      <div id="variantDetails" class="variant-details subtle small"></div>
      <p class="subtle small">${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.155', undefined, contentGuidesTextHy))}</p>
      <button id="previewGuideBtn" type="button" class="ghost">${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.156', undefined, contentGuidesTextHy))}</button>
      <div id="validationPanel" class="validation-panel"><strong>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.157', undefined, contentGuidesTextHy))}</strong></div>
      <div id="previewPanel" class="preview-panel hidden"></div>
    </section>

    <section class="guide-form-section">
      <h3>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.158', undefined, contentGuidesTextHy))}</h3>
      <label>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.159', undefined, contentGuidesTextHy))}<textarea id="changeRationale" rows="2" placeholder="${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.160', undefined, contentGuidesTextHy))}"></textarea></label>
      <div class="guide-actions">
        <button id="saveDraftBtn" type="button">${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.161', undefined, contentGuidesTextHy))}</button>
        <button id="submitReviewBtn" type="button" class="ghost" ${canReview ? "" : "disabled"}>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.162', undefined, contentGuidesTextHy))}</button>
        <button id="publishGuideBtn" type="button" class="ghost" ${canPublish ? "" : "disabled"}>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.163', undefined, contentGuidesTextHy))}</button>
        <button id="archiveGuideBtn" type="button" class="danger" ${canArchive ? "" : "disabled"}>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.164', undefined, contentGuidesTextHy))}</button>
      </div>
      ${guide.lifecycleStatus === "published" && !detail.fallback?.available ? `<p class="subtle small">${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.165', undefined, contentGuidesTextHy))}</p>` : ""}
    </section>

    <section class="guide-form-section"><h3>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.166', undefined, contentGuidesTextHy))}</h3>${renderHistory(detail.history)}</section>`;

  ["guideTitleHy","guideStrategyHy","guideHint1Hy","guideHint2Hy","guideWorkedExampleHy","specializationCode","allowedParameterKeys","sourceTitle","sourceLocator","sourceUrl","sourceNotes"]
    .forEach((id) => $(id)?.addEventListener("input", () => { editorDirty = true; }));
  $("previewGuideBtn").addEventListener("click", previewGuide);
  $("variantSearch").addEventListener("input", renderVariantOptions);
  $("variantBucketFilter").addEventListener("change", renderVariantOptions);
  $("previewVariant").addEventListener("change", renderVariantDetails);
  $("saveDraftBtn").addEventListener("click", () => runWorkflow("save_draft"));
  $("submitReviewBtn").addEventListener("click", () => runWorkflow("submit_review"));
  $("publishGuideBtn").addEventListener("click", () => runWorkflow("publish"));
  $("archiveGuideBtn").addEventListener("click", () => runWorkflow("archive"));
  $("historyVersionA")?.addEventListener("change", renderHistoryComparison);
  $("historyVersionB")?.addEventListener("change", renderHistoryComparison);
  if ($("historyVersionA")) $("historyVersionA").value = String(detail.history?.[1]?.authoring_version ?? detail.history?.[0]?.authoring_version ?? "");
  if ($("historyVersionB")) $("historyVersionB").value = String(detail.history?.[0]?.authoring_version ?? "");
  renderVariantOptions();
  renderHistoryComparison();
}

function renderEditor() {
  const guide = detail.guide;
  const content = guide.content ?? {};
  const refs = guide.referenceMetadata ?? {};
  const referenceView = referenceEditorValues(refs);
  const variants = detail.variants ?? [];
  const isTemplate = guide.guideScope === "template";
  const code = isTemplate ? guide.itemTemplateCode : guide.skillCode;
  const variantBuckets = [...new Set(variants.map((variant) => variantBucket(variant)))];
  const archivedDisabled = guide.lifecycleStatus === "archived" ? "disabled" : "";

  $("guideEditor").innerHTML = `
    <button id="backToGuideListBtn" type="button" class="guide-back-button">${escapeCopy(uiText('contentGuides.content-guides.renderEditor.167', undefined, contentGuidesTextHy))}</button>
    <header class="guide-editor-header">
      <div>
        <p class="eyebrow">${isTemplate ? uiText('contentGuides.content-guides.renderEditorLegacy.138', undefined, contentGuidesTextHy) : uiText('contentGuides.content-guides.renderEditorLegacy.139', undefined, contentGuidesTextHy)}</p>
        <h2>${esc(code)}</h2>
        <p class="subtle">${esc(guide.subjectNameHy)} · ${esc(guide.gradeLabelHy || uiText('contentGuides.content-guides.populateFilters.044', {gradeNumber: String(guide.gradeNumber)}, contentGuidesTextHy))} · ${esc(guide.skillNameHy)}</p>
      </div>
      <span class="status-chip" data-status="${esc(guide.lifecycleStatus)}">${esc(statusLabels[guide.lifecycleStatus])}</span>
    </header>
    ${lifecycleSteps(guide.lifecycleStatus)}
    <div class="editor-summary">
      <span><strong>${escapeCopy(uiText('contentGuides.content-guides.renderEditor.168', undefined, contentGuidesTextHy))}</strong><br>${esc(guide.authoringVersion)}</span>
      ${runtimeSummaryHtml(guide)}
      <span><strong>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.141', undefined, contentGuidesTextHy))}</strong><br>${detail.fallback?.available ? uiText('contentGuides.content-guides.renderEditorLegacy.142', undefined, contentGuidesTextHy) : uiText('contentGuides.content-guides.renderEditorLegacy.143', undefined, contentGuidesTextHy)}</span>
    </div>

    <nav class="guide-tab-nav" aria-label="${escapeCopy(uiText('contentGuides.content-guides.renderEditor.169', undefined, contentGuidesTextHy))}" role="tablist">
      <button type="button" data-guide-tab-button="content" role="tab">${escapeCopy(uiText('contentGuides.content-guides.renderEditor.170', undefined, contentGuidesTextHy))}</button>
      <button type="button" data-guide-tab-button="preview" role="tab">${escapeCopy(uiText('contentGuides.content-guides.renderEditor.171', undefined, contentGuidesTextHy))}</button>
      <button type="button" data-guide-tab-button="sources" role="tab">${escapeCopy(uiText('contentGuides.content-guides.renderEditor.172', undefined, contentGuidesTextHy))}</button>
      <button type="button" data-guide-tab-button="history" role="tab">${escapeCopy(uiText('contentGuides.content-guides.renderEditor.173', undefined, contentGuidesTextHy))}</button>
    </nav>

    <div class="guide-tab-panel" data-guide-tab="content" role="tabpanel">
      <section class="guide-form-section guide-content-fields">
        <div class="section-heading"><div><h3>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.144', undefined, contentGuidesTextHy))}</h3><p class="subtle small">${escapeCopy(uiText('contentGuides.content-guides.renderEditor.174', undefined, contentGuidesTextHy))}</p></div></div>
        <label>${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.096', undefined, contentGuidesTextHy))}<input id="guideTitleHy" value="${esc(content.titleHy)}" ${archivedDisabled} /></label>
        <label>${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.097', undefined, contentGuidesTextHy))}<textarea id="guideStrategyHy" rows="3" ${archivedDisabled}>${esc(content.strategyHy)}</textarea></label>
        <label>${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.098', undefined, contentGuidesTextHy))}<textarea id="guideHint1Hy" rows="3" ${archivedDisabled}>${esc(content.hint1Hy)}</textarea></label>
        <label>${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.099', undefined, contentGuidesTextHy))}<textarea id="guideHint2Hy" rows="3" ${archivedDisabled}>${esc(content.hint2Hy)}</textarea></label>
        <label>${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.100', undefined, contentGuidesTextHy))}<textarea id="guideWorkedExampleHy" rows="5" ${archivedDisabled}>${esc(content.workedExampleHy)}</textarea></label>
      </section>
      <details class="advanced-settings guide-form-section">
        <summary>${escapeCopy(uiText('contentGuides.content-guides.renderEditor.175', undefined, contentGuidesTextHy))}</summary>
        <p class="subtle small">${escapeCopy(uiText('contentGuides.content-guides.renderEditor.176', undefined, contentGuidesTextHy))}</p>
        <div class="guide-form-grid">
          <label>${isTemplate ? uiText('contentGuides.content-guides.renderEditorLegacy.145', undefined, contentGuidesTextHy) : uiText('contentGuides.content-guides.renderEditorLegacy.146', undefined, contentGuidesTextHy)}<input id="specializationCode" value="${esc(isTemplate ? (content.triggerErrorCode || "") : content.misconceptionCode)}" ${archivedDisabled} /></label>
          <label>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.147', undefined, contentGuidesTextHy))}<input id="allowedParameterKeys" value="${esc((content.allowedParameterKeys ?? []).join(", "))}" ${isTemplate ? archivedDisabled : "disabled"} placeholder="sourceValue, sourceUnit" /></label>
        </div>
      </details>
    </div>

    <div class="guide-tab-panel hidden" data-guide-tab="preview" role="tabpanel">
      <section class="guide-form-section">
        <div class="section-heading"><div><h3>${escapeCopy(uiText('contentGuides.content-guides.renderEditor.171', undefined, contentGuidesTextHy))}</h3><p class="subtle small">${escapeCopy(uiText('contentGuides.content-guides.renderEditor.177', undefined, contentGuidesTextHy))}</p></div></div>
        <div class="variant-tools">
          <label>${escapeCopy(uiText('contentGuides.content-guides.renderEditor.178', undefined, contentGuidesTextHy))}<input id="variantSearch" type="search" placeholder="${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.152', undefined, contentGuidesTextHy))}" /></label>
          <label>${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.153', undefined, contentGuidesTextHy))}<select id="variantBucketFilter"><option value="">${escapeCopy(uiText('contentGuides.content-guides.fillSelect.043', undefined, contentGuidesTextHy))}</option>${variantBuckets.map((bucket) => `<option value="${esc(bucket)}">${esc(variantBucketLabels[bucket] || bucket)}</option>`).join("")}</select></label>
        </div>
        <label>${escapeCopy(uiText('contentGuides.content-guides.renderEditor.179', undefined, contentGuidesTextHy))}<select id="previewVariant"></select></label>
        <div id="variantDetails" class="variant-details subtle small"></div>
        <p class="subtle small">${escapeCopy(uiText('contentGuides.content-guides.renderEditor.180', undefined, contentGuidesTextHy))}</p>
        <button id="previewGuideBtn" type="button">${escapeCopy(uiText('contentGuides.content-guides.renderEditor.181', undefined, contentGuidesTextHy))}</button>
        <div id="validationPanel" class="validation-panel"><strong>${escapeCopy(uiText('contentGuides.content-guides.invalidateGuidePreview.113', undefined, contentGuidesTextHy))}</strong></div>
        <div id="previewPanel" class="preview-panel hidden"></div>
      </section>
    </div>

    <div class="guide-tab-panel hidden" data-guide-tab="sources" role="tabpanel">
      <section class="guide-form-section">
        <div class="section-heading"><div><h3>${escapeCopy(uiText('contentGuides.content-guides.renderEditor.182', undefined, contentGuidesTextHy))}</h3><p class="subtle small">${escapeCopy(uiText('contentGuides.content-guides.renderEditor.183', undefined, contentGuidesTextHy))}</p></div></div>
        ${canonicalProvenanceHtml(refs)}
        <div class="guide-form-grid">
          <label>${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.103', undefined, contentGuidesTextHy))}<input id="sourceTitle" value="${esc(referenceView.sourceTitle)}" ${archivedDisabled} /></label>
          <label>${escapeCopy(uiText('contentGuides.content-guides.renderEditor.184', undefined, contentGuidesTextHy))}<input id="sourceLocator" value="${esc(referenceView.sourceLocator)}" ${archivedDisabled} /></label>
          <label class="wide">${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.105', undefined, contentGuidesTextHy))}<input id="sourceUrl" type="url" value="${esc(referenceView.sourceUrl)}" ${archivedDisabled} /></label>
          <label class="wide">${escapeCopy(uiText('contentGuides.content-guides.renderEditorLegacy.149', undefined, contentGuidesTextHy))}<textarea id="sourceNotes" rows="4" ${archivedDisabled}>${esc(referenceView.notes)}</textarea></label>
        </div>
      </section>
    </div>

    <div class="guide-tab-panel hidden" data-guide-tab="history" role="tabpanel">
      <section class="guide-form-section history-section">
        <div class="section-heading"><div><h3>${escapeCopy(uiText('contentGuides.content-guides.renderEditor.185', undefined, contentGuidesTextHy))}</h3><p class="subtle small">${escapeCopy(uiText('contentGuides.content-guides.renderEditor.186', undefined, contentGuidesTextHy))}</p></div></div>
        ${renderHistory(detail.history)}
      </section>
    </div>
    ${lifecycleActionsHtml(guide)}`;

  $("backToGuideListBtn")?.addEventListener("click", () => returnToGuideList());
  ["guideTitleHy", "guideStrategyHy", "guideHint1Hy", "guideHint2Hy", "guideWorkedExampleHy", "specializationCode", "allowedParameterKeys", "sourceTitle", "sourceLocator", "sourceUrl", "sourceNotes"]
    .forEach((id) => $(id)?.addEventListener("input", markGuideDirty));
  $("changeRationale")?.addEventListener("input", updateLifecycleActionState);
  $("previewGuideBtn")?.addEventListener("click", previewGuide);
  $("variantSearch")?.addEventListener("input", renderVariantOptions);
  $("variantBucketFilter")?.addEventListener("change", renderVariantOptions);
  $("previewVariant")?.addEventListener("change", renderVariantDetails);
  $("saveDraftBtn")?.addEventListener("click", () => runWorkflow("save_draft"));
  $("submitReviewBtn")?.addEventListener("click", () => runWorkflow("submit_review"));
  $("publishGuideBtn")?.addEventListener("click", () => runWorkflow("publish"));
  $("archiveGuideBtn")?.addEventListener("click", () => runWorkflow("archive"));
  $("historyVersionA")?.addEventListener("change", renderHistoryComparison);
  $("historyVersionB")?.addEventListener("change", renderHistoryComparison);
  $("historyChangedOnly")?.addEventListener("change", renderHistoryComparison);
  if ($("historyVersionA")) $("historyVersionA").value = String(detail.history?.[1]?.authoring_version ?? detail.history?.[0]?.authoring_version ?? "");
  if ($("historyVersionB")) $("historyVersionB").value = String(detail.history?.[0]?.authoring_version ?? "");
  wireGuideTabs();
  renderVariantOptions();
  renderHistoryComparison();
  updateLifecycleActionState();
}

async function selectGuide(id, force = false) {
  if (!force && id !== selectedId && editorDirty && !confirm(uiText('contentGuides.content-guides.openGuide.055', undefined, contentGuidesTextHy))) {
    renderRows();
    return;
  }
  invalidateGuidePreview();
  editorDirty = false;
  selectedId = id;
  renderRows();
  const [guideScope, guideSourceId] = id.split(":");
  const token = ++loadToken;
  $("guideEditor").innerHTML = `<h2>${escapeCopy(uiText('contentGuides.content-guides.selectGuide.187', undefined, contentGuidesTextHy))}</h2><p class="subtle">${escapeCopy(uiText('contentGuides.content-guides.selectGuide.188', undefined, contentGuidesTextHy))}</p>`;
  try {
    const response = await invoke({ action: "get", guideScope, guideSourceId });
    if (token !== loadToken) return;
    detail = response;
    renderEditor();
  } catch (error) {
    if (token !== loadToken) return;
    $("guideEditor").innerHTML = `<h2>${escapeCopy(uiText('contentGuides.content-guides.selectGuide.189', undefined, contentGuidesTextHy))}</h2><p class="message bad">${esc(messageFor(error))}</p>`;
  }
}

async function previewGuide() {
  const token = ++previewToken;
  const guideId = selectedId;
  const variantId = $("previewVariant")?.value;
  try {
    if (!variantId) {
      setMessage(uiText('contentGuides.content-guides.previewGuide.190', undefined, contentGuidesTextHy), true);
      return;
    }
    setMessage(uiText('contentGuides.content-guides.previewGuide.191', undefined, contentGuidesTextHy));
    const guide = detail.guide;
    const response = await invoke({
      action: "preview",
      guideScope: guide.guideScope,
      guideSourceId: guide.guideSourceId,
      variantId,
      content: contentFromEditor(),
      referenceMetadata: referencesFromEditor(),
    });
    if (token !== previewToken || selectedId !== guideId || $("previewVariant")?.value !== variantId) return;
    renderValidation(response.validation);
    const preview = response.preview;
    $("previewPanel").classList.remove("hidden");
    $("previewPanel").innerHTML = `<strong>${escapeCopy(uiText('contentGuides.content-guides.previewGuide.192', undefined, contentGuidesTextHy))} ${esc(preview.itemCode || uiText('contentGuides.content-guides.previewGuide.193', undefined, contentGuidesTextHy))}</strong>
      <p class="subtle small"><strong>${escapeCopy(uiText('contentGuides.content-guides.previewGuide.194', undefined, contentGuidesTextHy))}</strong> ${esc(preview.itemPromptHy || "—")}</p>
      <div class="preview-card"><strong>${esc(preview.titleHy)}</strong><p>${esc(preview.strategyHy)}</p></div>
      <div class="preview-card"><strong>${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.098', undefined, contentGuidesTextHy))}</strong><p>${esc(preview.hint1Hy)}</p></div>
      <div class="preview-card"><strong>${escapeCopy(uiText('contentGuides.content-guides.comparisonFields.099', undefined, contentGuidesTextHy))}</strong><p>${esc(preview.hint2Hy)}</p></div>
      <div class="preview-card"><strong>${escapeCopy(uiText('contentGuides.content-guides.previewGuide.195', undefined, contentGuidesTextHy))}</strong><p>${esc(preview.workedExampleHy)}</p></div>`;
    setMessage(response.validation.errors.length ? uiText('contentGuides.content-guides.previewGuide.196', undefined, contentGuidesTextHy) : uiText('contentGuides.content-guides.previewGuide.197', undefined, contentGuidesTextHy), Boolean(response.validation.errors.length));
  } catch (error) {
    if (token !== previewToken || selectedId !== guideId || $("previewVariant")?.value !== variantId) return;
    setMessage((rateLimitMessage(error) ?? (messageFor(error))), true);
  }
}

function setMfaDialogMessage(text, bad = false) {
  $("mfaDialogMessage").textContent = text || "";
  $("mfaDialogMessage").classList.toggle("bad", Boolean(bad));
}

function guideMfaOwnerCurrent(run) {
  return run.epoch === guideMfaEpoch && run.owner === guideObservedUserId
    && run.owner === guideSessionUserId && Boolean(run.owner);
}

function guideMfaUiCurrent(run) {
  return guideMfaRun === run && !run.closed && guideMfaOwnerCurrent(run);
}

function observeGuideSession(session, event) {
  const identity = accountSessionIdentity(session);
  const next = session?.user?.id ?? null, nextSession = identity?.sessionId ?? null;
  const replaced = event === "SIGNED_OUT" || next !== guideObservedUserId || nextSession !== guideObservedSessionId;
  if (replaced) {
    if (next && next === guideObservedUserId) {
      sessionCheck += 1; loadToken += 1; previewToken += 1; guideSessionLoading = false;
      currentActor = null; renderAssurance();
    }
    guideMfaEpoch += 1;
    guideObservedUserId = next;
    guideObservedSessionId = nextSession;
    if (guideMfaRun) void finishMfaDialog(false, guideMfaRun, false);
  }
  guideSessionSnapshot = session ?? null;
  return replaced;
}

function openMfaDialog(title, run) {
  if (!guideMfaUiCurrent(run)) return false;
  $("mfaDialogTitle").textContent = title;
  setMfaDialogMessage("");
  if (!$("mfaDialog").open) $("mfaDialog").showModal();
  return true;
}

async function finishMfaDialog(result, run = guideMfaRun, cleanup = true) {
  if (!run || run.closed) return;
  const owned = guideMfaOwnerCurrent(run), verifying = run.verificationAttempted;
  run.closed = true;
  if (guideMfaRun === run) {
    guideMfaRun = null;
    if ($("mfaDialog").open) $("mfaDialog").close();
    for (const id of ["mfaVerificationCode", "mfaEnrollmentCode", "mfaFactorSelect"]) {
      const input = $(id); if (input) input.value = "";
    }
    const secret = $("mfaSecret"), qr = $("mfaQrImage");
    if (secret) secret.textContent = "";
    qr?.removeAttribute("src");
    $("mfaDialogBody").replaceChildren();
    setMfaDialogMessage("");
  }
  run.resolve(Boolean(result && owned));
  // A request already sent can still finish remotely. Never compensate a
  // cancelled verification or a departed account using the shared client.
  try {
    if (!result && cleanup && !verifying && run.pendingFactor && owned) {
      await run.scope?.cancelEnrollment(run.pendingFactor).catch(() => null);
    }
  } finally { run.scope?.dispose(); }
}

function markAal2() {
  currentActor = { ...(currentActor ?? {}), aal: "aal2" };
  renderAssurance();
}

async function challengeVerifiedFactor(verifiedFactors, run) {
  if (!openMfaDialog(uiText('contentGuides.content-guides.challengeVerifiedFactor.198', undefined, contentGuidesTextHy), run)) return;
  const body = $("mfaDialogBody");
  body.className = "mfa-dialog-body";
  body.innerHTML = `<p>${escapeCopy(uiText('contentGuides.content-guides.challengeVerifiedFactor.199', undefined, contentGuidesTextHy))}</p>
    <label>${escapeCopy(uiText('contentGuides.content-guides.challengeVerifiedFactor.200', undefined, contentGuidesTextHy))}<select id="mfaFactorSelect"></select></label>
    <label>${escapeCopy(uiText('contentGuides.content-guides.challengeVerifiedFactor.201', undefined, contentGuidesTextHy))}<input id="mfaVerificationCode" inputmode="numeric" autocomplete="one-time-code" maxlength="8" /></label>
    <div class="mfa-dialog-actions"><button id="verifyMfaBtn" type="button">${escapeCopy(uiText('contentGuides.content-guides.challengeVerifiedFactor.202', undefined, contentGuidesTextHy))}</button><button id="cancelMfaBtn" type="button" class="ghost">${escapeCopy(uiText('contentGuides.content-guides.challengeVerifiedFactor.203', undefined, contentGuidesTextHy))}</button></div>`;
  const select = $("mfaFactorSelect");
  select.replaceChildren(...verifiedFactors.map((factor, index) => {
    const option = document.createElement("option");
    option.value = factor.id;
    option.textContent = factor.friendly_name || factor.phone || `${uiText('contentGuides.content-guides.challengeVerifiedFactor.200', undefined, contentGuidesTextHy)} ${index + 1}`;
    return option;
  }));
  $("verifyMfaBtn").addEventListener("click", async () => {
    if (!guideMfaUiCurrent(run) || run.verifying) return;
    const code = $("mfaVerificationCode").value.trim();
    if (!/^\d{6,8}$/.test(code)) {
      setMfaDialogMessage(uiText('contentGuides.content-guides.challengeVerifiedFactor.204', undefined, contentGuidesTextHy), true);
      return;
    }
    const button = $("verifyMfaBtn"), factorId = select.value;
    run.verifying = true;
    run.verificationAttempted = true;
    button.disabled = true;
    setMfaDialogMessage(uiText('contentGuides.content-guides.challengeVerifiedFactor.205', undefined, contentGuidesTextHy));
    try {
      await run.scope.verify({ factorId, code });
      if (!guideMfaUiCurrent(run)) return;
      markAal2();
      await finishMfaDialog(true, run);
    } catch (error) {
      if (guideMfaUiCurrent(run) && error?.message !== "account_session_changed") {
        setMfaDialogMessage(messageFor({ code: "mfa_verification_failed" }), true);
      }
    } finally {
      if (guideMfaUiCurrent(run)) { run.verifying = false; button.disabled = false; }
    }
  });
  $("cancelMfaBtn").addEventListener("click", () => finishMfaDialog(false, run));
  $("mfaVerificationCode").focus();
}

async function enrollTotpFactor(existingFactors, run) {
  // Other unverified factors may belong to an interrupted operation. This
  // capability may cancel only the enrollment it creates itself.
  const data = await run.scope.enroll({
    factorType: "totp",
    friendlyName: uiText('contentGuides.content-guides.data.206', undefined, contentGuidesTextHy),
  });
  if (!guideMfaUiCurrent(run)) return;
  run.pendingFactor = data.id;

  if (!openMfaDialog(uiText('contentGuides.content-guides.enrollTotpFactor.207', undefined, contentGuidesTextHy), run)) return;
  const body = $("mfaDialogBody");
  body.className = "mfa-dialog-body";
  body.innerHTML = `<ol>
      <li>${escapeCopy(uiText('contentGuides.content-guides.enrollTotpFactor.208', undefined, contentGuidesTextHy))}</li>
      <li>${escapeCopy(uiText('contentGuides.content-guides.enrollTotpFactor.209', undefined, contentGuidesTextHy))}</li>
      <li>${escapeCopy(uiText('contentGuides.content-guides.enrollTotpFactor.210', undefined, contentGuidesTextHy))}</li>
    </ol>
    <img id="mfaQrImage" class="mfa-qr" alt="${escapeCopy(uiText('contentGuides.content-guides.enrollTotpFactor.211', undefined, contentGuidesTextHy))}" />
    <span class="subtle small">${escapeCopy(uiText('contentGuides.content-guides.enrollTotpFactor.212', undefined, contentGuidesTextHy))}</span>
    <code id="mfaSecret" class="mfa-secret"></code>
    <label>${escapeCopy(uiText('contentGuides.content-guides.challengeVerifiedFactor.201', undefined, contentGuidesTextHy))}<input id="mfaEnrollmentCode" inputmode="numeric" autocomplete="one-time-code" maxlength="8" /></label>
    <div class="mfa-dialog-actions"><button id="completeMfaEnrollmentBtn" type="button">${escapeCopy(uiText('contentGuides.content-guides.enrollTotpFactor.213', undefined, contentGuidesTextHy))}</button><button id="cancelMfaBtn" type="button" class="ghost">${escapeCopy(uiText('contentGuides.content-guides.challengeVerifiedFactor.203', undefined, contentGuidesTextHy))}</button></div>`;
  const qr = String(data.totp?.qr_code || "");
  if (/^data:image\/(?:svg\+xml|png)(?:;[^,]+)?,/i.test(qr)) $("mfaQrImage").src = qr;
  else $("mfaQrImage").classList.add("hidden");
  $("mfaSecret").textContent = data.totp?.secret || "—";
  $("completeMfaEnrollmentBtn").addEventListener("click", async () => {
    if (!guideMfaUiCurrent(run) || run.verifying) return;
    const code = $("mfaEnrollmentCode").value.trim();
    if (!/^\d{6,8}$/.test(code)) {
      setMfaDialogMessage(uiText('contentGuides.content-guides.challengeVerifiedFactor.204', undefined, contentGuidesTextHy), true);
      return;
    }
    const button = $("completeMfaEnrollmentBtn");
    run.verifying = true;
    run.verificationAttempted = true;
    button.disabled = true;
    setMfaDialogMessage(uiText('contentGuides.content-guides.enrollTotpFactor.214', undefined, contentGuidesTextHy));
    try {
      await run.scope.verify({ factorId: data.id, code });
      if (!guideMfaUiCurrent(run)) return;
      run.pendingFactor = null;
      markAal2();
      await finishMfaDialog(true, run);
    } catch (error) {
      if (guideMfaUiCurrent(run) && error?.message !== "account_session_changed") {
        setMfaDialogMessage(messageFor({ code: "mfa_verification_failed" }), true);
      }
    } finally {
      if (guideMfaUiCurrent(run)) { run.verifying = false; button.disabled = false; }
    }
  });
  $("cancelMfaBtn").addEventListener("click", () => finishMfaDialog(false, run));
  $("mfaEnrollmentCode").focus();
}

function ensureAal2() {
  if (guideMfaRun && guideMfaUiCurrent(guideMfaRun)) return guideMfaRun.promise;
  const run = { owner: guideObservedUserId, epoch: guideMfaEpoch, scope: null,
    closed: false, verifying: false, verificationAttempted: false, pendingFactor: null };
  run.promise = new Promise(resolve => { run.resolve = resolve; });
  guideMfaRun = run;
  void (async () => {
    try {
      if (!guideMfaUiCurrent(run)) return void finishMfaDialog(false, run, false);
      const scope = await createAccountMfaScope(supabase, guideSessionSnapshot,
        { isCurrent: () => guideMfaOwnerCurrent(run) });
      run.scope = scope;
      if (!guideMfaUiCurrent(run)) { scope.dispose(); return; }
      const state = await scope.state();
      if (!guideMfaUiCurrent(run)) return;
      if (state.aal?.currentLevel === "aal2") { markAal2(); return void finishMfaDialog(true, run); }
      const allFactors = [...(state.factors?.totp ?? []), ...(state.factors?.phone ?? [])];
      const verified = allFactors.filter(factor => factor.status === "verified");
      if (verified.length) await challengeVerifiedFactor(verified, run);
      else await enrollTotpFactor(allFactors, run);
    } catch (error) {
      if (guideMfaUiCurrent(run) && error?.message !== "account_session_changed") {
        setMessage((rateLimitMessage(error) ?? messageFor(error)), true);
      }
      await finishMfaDialog(false, run, false);
    }
  })();
  return run.promise;
}

async function configureMfa() {
  const epoch = guideMfaEpoch;
  try {
    const completed = await ensureAal2();
    if (completed && epoch === guideMfaEpoch) setMessage(uiText('contentGuides.content-guides.configureMfa.215', undefined, contentGuidesTextHy));
  } catch (error) {
    if (epoch === guideMfaEpoch) setMessage((rateLimitMessage(error) ?? (messageFor(error))), true);
  }
}

async function runWorkflow(action) {
  const check = sessionCheck;
  workflowsInFlight.set(check, (workflowsInFlight.get(check) || 0) + 1);
  try {
    const rationaleInput = $("changeRationale");
    const rationale = rationaleInput?.value.trim() || "";
    const rationaleRequired = ["save_draft", "archive"].includes(action);
    if (rationaleRequired && rationale.length < 3) {
      const state = $("editorSaveState");
      if (state) {
        state.textContent = uiText('contentGuides.content-guides.runWorkflow.216', undefined, contentGuidesTextHy);
        state.classList.add("needs-rationale");
      }
      rationaleInput?.focus();
      return;
    }
    if (["publish", "archive"].includes(action) && !(await ensureAal2())) return;
    if (check !== sessionCheck) return;
    setMessage(uiText('contentGuides.content-guides.runWorkflow.217', undefined, contentGuidesTextHy));
    const guide = detail.guide;
    await invoke({
      action,
      guideScope: guide.guideScope,
      guideSourceId: guide.guideSourceId,
      expectedAuthoringVersion: guide.authoringVersion,
      variantId: $("previewVariant").value,
      content: contentFromEditor(),
      referenceMetadata: referencesFromEditor(),
      changeRationale: rationale,
    });
    if (check !== sessionCheck) return;
    editorDirty = false;
    await refreshCatalog(selectedId);
    if (check !== sessionCheck) return;
    setMessage(uiText('contentGuides.content-guides.runWorkflow.218', undefined, contentGuidesTextHy));
  } catch (error) {
    if (check !== sessionCheck) return;
    if (error.validation && $("validationPanel")) renderValidation(error.validation);
    setMessage((rateLimitMessage(error) ?? (messageFor(error))), true);
  } finally {
    const remaining = workflowsInFlight.get(check) - 1;
    if (remaining) workflowsInFlight.set(check, remaining); else workflowsInFlight.delete(check);
  }
}

async function refreshCatalog(reselect = selectedId, { preserveDirtyEditor = false } = {}) {
  const check = sessionCheck;
  const token = ++catalogLoadToken;
  const selectionToken = loadToken;
  const editorWasDirty = editorDirty;
  let response;
  try {
    response = await invoke({ action: "list" });
  } catch (error) {
    if (check !== sessionCheck || token !== catalogLoadToken) return;
    throw error;
  }
  if (check !== sessionCheck || token !== catalogLoadToken) return;
  catalog = response.guides ?? [];
  renderStats(response.actor);
  populateFilters();
  renderRows();
  // A catalogue response must not undo navigation or edits made while it loaded.
  if (selectionToken !== loadToken || (editorDirty && !editorWasDirty)) return;
  const requested = reselect || guideIdFromUrl();
  if (requested && catalog.some((g) => `${g.guideScope}:${g.guideSourceId}` === requested)) {
    if (preserveDirtyEditor && (editorDirty || workflowsInFlight.get(check) || guideMfaRun)
      && requested === selectedId && detail) return;
    setWorkspaceMode("editor");
    updateGuideUrl(requested, true);
    await selectGuide(requested, true);
  } else if (!catalog.length) {
    selectedId = null;
    setWorkspaceMode("catalog");
    $("guideEditor").innerHTML = `<h2>${escapeCopy(uiText('contentGuides.content-guides.refreshCatalog.219', undefined, contentGuidesTextHy))}</h2><p class="subtle">${escapeCopy(uiText('contentGuides.content-guides.refreshCatalog.220', undefined, contentGuidesTextHy))}</p>`;
  } else {
    selectedId = null;
    detail = null;
    editorDirty = false;
    updateGuideUrl(null, true);
    setWorkspaceMode("catalog");
    renderRows();
  }
}

let sessionCheck = 0;
let guideSessionUserId = null;
let guideSessionLoading = false;
function prepareGuideSession(session) {
  const nextUserId = session?.user?.id ?? null;
  const sameUser = nextUserId !== null && nextUserId === guideSessionUserId;
  const check = sameUser ? sessionCheck : ++sessionCheck;
  guideSessionUserId = nextUserId;
  if (!sameUser) {
    guideSessionLoading = false;
    $("guideConsole").classList.add("hidden");
    loadToken += 1;
    previewToken += 1;
    catalog = [];
    selectedId = null;
    detail = null;
    editorDirty = false;
    currentActor = null;
    $("guideEditor").innerHTML = "";
    $("guideRows").innerHTML = "";
    $("guideMessage").textContent = "";
  }
  return { nextUserId, sameUser, check };
}

async function showForSession(session) {
  observeGuideSession(session);
  const { nextUserId, sameUser, check } = prepareGuideSession(session);
  if (sameUser && guideSessionLoading) return;
  if (!nextUserId) {
    guideSessionLoading = false;
    $("authPanel").classList.remove("hidden");
    $("signOutBtn").classList.add("hidden");
    return;
  }
  guideSessionLoading = true;
  $("authPanel").classList.add("hidden");
  $("signOutBtn").classList.remove("hidden");
  try {
    await refreshCatalog(selectedId, { preserveDirtyEditor: sameUser });
    if (check !== sessionCheck) return;
    $("authMessage").textContent = "";
    $("guideConsole").classList.remove("hidden");
  } catch (error) {
    if (check !== sessionCheck) return;
    $("guideConsole").classList.add("hidden");
    $("authMessage").textContent = (rateLimitMessage(error) ?? (messageFor(error)));
    $("authPanel").classList.remove("hidden");
  } finally {
    if (check === sessionCheck) guideSessionLoading = false;
  }
}

$("signOutBtn").addEventListener("click", () => signOutAccount(supabase, { canLeave: () => !workflowsInFlight.get(sessionCheck) && (!editorDirty || confirm(uiText('contentGuides.content-guides.view.221', undefined, contentGuidesTextHy))) }));
$("refreshGuidesBtn").addEventListener("click", () => {
  if (editorDirty && !confirm(uiText('contentGuides.content-guides.view.222', undefined, contentGuidesTextHy))) return;
  editorDirty = false;
  refreshCatalog().catch((error) => setMessage(messageFor(error), true));
});
$("guideSearch").addEventListener("input", renderRows);
academicFilterIds.forEach((id) => $(id).addEventListener("change", () => {
  populateFilters();
  renderRows();
}));
["scopeFilter", "statusFilter"].forEach((id) => $(id).addEventListener("change", renderRows));
$("clearGuideFiltersBtn").addEventListener("click", () => {
  $("guideSearch").value = "";
  [...academicFilterIds, "scopeFilter", "statusFilter"].forEach((id) => { $(id).value = ""; });
  populateFilters();
  renderRows();
});

$("closeMfaDialogBtn").addEventListener("click", () => finishMfaDialog(false));
$("mfaDialog").addEventListener("cancel", (event) => {
  event.preventDefault();
  finishMfaDialog(false);
});

window.addEventListener("popstate", () => {
  if (editorDirty) {
    updateGuideUrl(selectedId, true);
    setMessage(uiText('contentGuides.content-guides.view.223', undefined, contentGuidesTextHy), true);
    return;
  }
  const requested = guideIdFromUrl();
  if (requested && catalog.some((guide) => `${guide.guideScope}:${guide.guideSourceId}` === requested)) {
    openGuide(requested, { replace: true, force: true });
  } else {
    returnToGuideList({ replace: true, force: true });
  }
});

window.addEventListener("beforeunload", (event) => {
  if (!editorDirty) return;
  event.preventDefault();
  event.returnValue = "";
});

supabase.auth.onAuthStateChange((event, session) => {
  const replaced = observeGuideSession(event === "SIGNED_OUT" ? null : session, event);
  if (event === "SIGNED_OUT") return void showForSession(null);
  // Invalidate the old workspace synchronously. Defer its protected read so
  // Auth callbacks never wait for another SDK operation while holding a lock.
  const needsEntry = session?.user?.id && session.user.id !== guideSessionUserId;
  if (needsEntry) prepareGuideSession(session);
  if (event === "SIGNED_IN" || needsEntry || (replaced && session?.user?.id)) {
    const check = sessionCheck;
    setTimeout(() => { if (check === sessionCheck) void showForSession(session); }, 0);
  }
  if (event === "MFA_CHALLENGE_VERIFIED" && session?.user?.id === guideSessionUserId) markAal2();
});
const initialSessionCheck = sessionCheck;
const { data: { session } } = await supabase.auth.getSession();
if (initialSessionCheck === sessionCheck) await showForSession(session);
