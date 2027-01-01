import {unitName} from './unit-names.mjs';
import {uiText} from './interface-locale.mjs';
import {adminSharedTextHy} from './admin-shared-copy.hy.mjs';
import { escapeHtml as esc } from './learning-navigation.mjs';
import { assessmentScopeMarkup, assessmentGroupMarkup } from './assessment-reporting.mjs';
const purposes = Object.freeze({
  practice: [uiText('admin.shared.provenance.practice',undefined,adminSharedTextHy), uiText('admin.shared.provenance.practiceDescription',undefined,adminSharedTextHy)],
  diagnostic: [uiText('admin.shared.provenance.diagnostic',undefined,adminSharedTextHy), uiText('admin.shared.provenance.diagnosticDescription',undefined,adminSharedTextHy)],
  mastery_check: [uiText('admin.shared.provenance.mastery',undefined,adminSharedTextHy), uiText('admin.shared.provenance.masteryDescription',undefined,adminSharedTextHy)],
  chapter_review: [uiText('admin.shared.provenance.review',undefined,adminSharedTextHy), uiText('admin.shared.provenance.reviewDescription',undefined,adminSharedTextHy)],
});
export function evidencePurposeGroups(rows = []) {
  const groups = new Map();
  for (const row of rows) {
    const mode = row.contract?.mode ?? row.mode ?? 'unknown';
    if (!groups.has(mode)) groups.set(mode, []);
    groups.get(mode).push(row);
  }
  const order = Object.keys(purposes);
  return [...groups].sort(([a], [b]) => (order.includes(a) ? order.indexOf(a) : order.length) - (order.includes(b) ? order.indexOf(b) : order.length))
    .map(([mode, entries]) => ({ mode, label: Object.hasOwn(purposes, mode) ? purposes[mode][0] : uiText('admin.shared.provenance.unknownPurpose',undefined,adminSharedTextHy),
      description: Object.hasOwn(purposes, mode) ? purposes[mode][1] : uiText('admin.shared.provenance.unknownDescription',undefined,adminSharedTextHy),
      entries: [...entries].sort((a, b) => (Date.parse(b.lastActivityAt ?? b.lastAttemptAt ?? '') || 0) - (Date.parse(a.lastActivityAt ?? a.lastAttemptAt ?? '') || 0)) }));
}
export function evidenceSeparationMarkup(rows = []) {
  if (rows.length < 2) return '';
  if (rows.every(row => JSON.stringify(row.contract ?? {}) === JSON.stringify(rows[0].contract ?? {})))
    return `<p class="subtle small evidence-separation">${uiText('admin.shared.provenance.separateContext',undefined,adminSharedTextHy)}</p>`;
  const fields = [['releaseId',uiText('admin.shared.provenance.releasePlural',undefined,adminSharedTextHy)],['unitId',uiText('admin.shared.provenance.unitPlural',undefined,adminSharedTextHy)],['blueprintId',uiText('admin.shared.provenance.blueprintPlural',undefined,adminSharedTextHy)],['policyBindingId',uiText('admin.shared.provenance.policyPlural',undefined,adminSharedTextHy)],['modelId',uiText('admin.shared.provenance.modelPlural',undefined,adminSharedTextHy)],['academicPolicyId',uiText('admin.shared.provenance.attemptPolicyPlural',undefined,adminSharedTextHy)]];
  const differences = fields.filter(([key]) => new Set(rows.map(r => r.contract?.[key]).filter(value => value != null)).size > 1).map(([, label]) => label);
  return `<p class="subtle small evidence-separation">${differences.length ? `${uiText('admin.shared.provenance.differentPrefix',undefined,adminSharedTextHy)}${esc(differences.join(', '))}${uiText('admin.shared.provenance.sentenceSpace',undefined,adminSharedTextHy)}` : ''}${uiText('admin.shared.provenance.incompatible',undefined,adminSharedTextHy)}</p>`;
}
export function evidenceVersionsMarkup(rows, render) {
  if (!rows.length) return '';
  return render(rows[0], 0) + (rows.length > 1 ? `<details class="evidence-other-versions"><summary>${uiText('admin.shared.provenance.otherResultsPrefix',undefined,adminSharedTextHy)}${rows.length - 1})</summary>${rows.slice(1).map((row, index) => render(row, index + 1)).join('')}</details>` : '');
}
export function evidenceContextMarkup(payload = {}, group = {}) {
  const options = payload.options ?? {}, scope = { ...payload.scope, ...group.context };
  const release = options.releases?.find(r => r.id === group.contract?.releaseId);
  const programme = options.programmes?.find(r => r.id === (scope.subjectProgramId ?? release?.subjectProgramId));
  const klass = options.classes?.find(r => r.id === scope.classId);
  const units = (options.units ?? []).filter(r => r.curriculumReleaseId === group.contract?.releaseId && (group.contract?.unitId != null
    ? r.id === group.contract.unitId : scope.unitCode != null && r.unitCode === scope.unitCode));
  const unit = units.length === 1 ? units[0] : null;
  const labels = [programme?.label ?? programme?.name, klass?.label ?? klass?.name, unitName(unit?.id, unit?.label) ?? uiText('admin.shared.provenance.unknownUnit',undefined,adminSharedTextHy), release?.label].filter(Boolean);
  return labels.length ? `<p class="evidence-context-label">${labels.map(esc).join(' · ')}</p>` : '';
}
export function contractMarkup(contract = {}) {
  return `<details class="evidence-technical-details"><summary>${uiText('admin.shared.provenance.originalVersions',undefined,adminSharedTextHy)}</summary><dl>${[[uiText('admin.shared.provenance.release',undefined,adminSharedTextHy),'releaseId'],[uiText('admin.shared.provenance.unit',undefined,adminSharedTextHy),'unitId'],[uiText('admin.shared.provenance.blueprint',undefined,adminSharedTextHy),'blueprintId'],[uiText('admin.shared.provenance.policyBinding',undefined,adminSharedTextHy),'policyBindingId'],[uiText('admin.shared.provenance.model',undefined,adminSharedTextHy),'modelId'],[uiText('admin.shared.provenance.attemptPolicy',undefined,adminSharedTextHy),'academicPolicyId'],[uiText('admin.shared.provenance.runtime',undefined,adminSharedTextHy),'runtimeBuildId'],[uiText('admin.shared.provenance.source',undefined,adminSharedTextHy),'provenanceStatus'],[uiText('admin.shared.provenance.modelSource',undefined,adminSharedTextHy),'modelProvenanceStatus'],[uiText('admin.shared.provenance.runtimeSource',undefined,adminSharedTextHy),'runtimeProvenanceStatus']].map(([label,key])=>`<dt>${label}</dt><dd>${esc(contract[key] ?? uiText('admin.shared.provenance.unrecorded',undefined,adminSharedTextHy))}</dd>`).join('')}</dl></details>`;
}
export function renderEvidenceGroups(root,payload) {
  const purposes = evidencePurposeGroups(payload.analytics?.evidenceGroups ?? []);
  root.innerHTML=`<p class="subtle">${uiText('admin.shared.provenance.summary',undefined,adminSharedTextHy)}${payload.scope?.history ? uiText('admin.shared.provenance.historySuffix',undefined,adminSharedTextHy) : ''}</p>${assessmentScopeMarkup()}<div class="evidence-purpose-list">${purposes.map(purpose=>`<section class="evidence-purpose" data-evidence-purpose="${esc(purpose.mode)}"><h4>${esc(purpose.label)}</h4><p class="subtle small">${esc(purpose.description)}${purpose.entries.length>1?` ${purpose.entries.length}${uiText('admin.shared.provenance.separateResultSuffix',undefined,adminSharedTextHy)}`:''}</p>${evidenceSeparationMarkup(purpose.entries)}${evidenceVersionsMarkup(purpose.entries,(group,index)=>`<article class="card evidence-version"><h5>${esc(purpose.label)}${purpose.entries.length>1?`${uiText('admin.shared.provenance.resultSuffix',undefined,adminSharedTextHy)}${index+1}`:''}</h5>${evidenceContextMarkup(payload,group)}<p>${esc(group.sessions)}${uiText('admin.shared.provenance.completedSuffix',undefined,adminSharedTextHy)}${esc(group.correct)}/${esc(group.answered)}${uiText('admin.shared.provenance.correctSuffix',undefined,adminSharedTextHy)}${group.reportingGroups?.length ? uiText('admin.shared.provenance.descriptiveSuffix',undefined,adminSharedTextHy) : ""}${group.accuracy==null?'':` · ${esc(group.accuracy)}%`}</p>${(group.reportingGroups ?? []).map(g=>assessmentGroupMarkup(g,{points:g.possible!=null||g.earned!=null,showPercent:false})).join("")}${group.passScore ? `<p>${uiText('admin.shared.provenance.passedPrefix',undefined,adminSharedTextHy)}${esc(group.masteryPassed)}/${esc(group.sessions)}</p>` : ""}${contractMarkup(group.contract)}</article>`)}</section>`).join('')}${purposes.length?'':`<p>${uiText('admin.shared.provenance.empty',undefined,adminSharedTextHy)}</p>`}</div>`;
}
