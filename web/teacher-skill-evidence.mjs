import {unitName} from './unit-names.mjs';
import { escapeHtml as esc } from './learning-navigation.mjs';
import { teacherDate } from './teacher-dates.mjs';
import { sentPracticeNote, sentPracticeStatus } from './teacher-pupil-practice.mjs';
import { skillEvidenceState, skillEstimates, currentSkillResult, skillBand, weakSkillResults, SKILL_BANDS } from './teacher-skill-status.mjs';
import { contractMarkup, evidencePurposeGroups, evidenceSeparationMarkup, evidenceVersionsMarkup } from './analytics-provenance.mjs';

// One table cell: the result that speaks for the pupil now, with its kind of work; the other results are named for screen readers.
export function skillMatrixCell(row, studentId) {
  const current = currentSkillResult(row);
  const estimates = skillEstimates(row);
  const state = current ? skillEvidenceState(current)
    : estimates.map(skillEvidenceState).find(item => item.kind === 'insufficient') ?? skillEvidenceState(estimates.length === 1 ? estimates[0] : { ...row, estimates: [], status: estimates.length ? 'provenance_unavailable' : row.status });
  const kind = current ? workKindLabel(current) : null;
  const others = current ? estimates.filter(item => item !== current).map(item => [workKindLabel(item), skillEvidenceState(item).label].filter(Boolean).join('՝ ')) : [];
  const label = [row.nameHy, state.label, kind, ...others].filter(Boolean).join(' · ');
  const content = current ? `${current.percent}%` : state.label;
  return `<td class="matrix-cell ${state.band}" title="${esc(label)}">${state.kind === 'none'
    ? `<span aria-label="${esc(label)}">${esc(content)}</span>`
    : `<button type="button" class="skill-evidence-link" data-student="${esc(studentId)}" data-skill="${esc(row.skillId ?? row.id)}" aria-label="${esc(label)}">${esc(content)}${kind ? `<small class="evidence-purpose-caption">${esc(kind)}</small>` : ''}</button>`}</td>`;
}

export function skillEvidenceMarkup(rows = [], unitCode = '', context = {}) {
  const prefix = unitCode ? `${unitCode}-` : '';
  const scope = [context.subjectNameHy, context.gradeLabelHy, unitName(context)].filter(Boolean);
  return `<section class="teacher-skill-evidence" aria-label="Հմտությունների տվյալներ"><h3>Հմտությունների տվյալներ</h3>
    ${scope.length ? `<p class="evidence-context-label">${scope.map(esc).join(' · ')}</p>` : ''}
    <p class="subtle small">Ցուցադրվում են ընտրված դասարանի տվյալները։ Տարբեր աշխատանքների կամ կանոնների արդյունքները ներկայացված են առանձին։ Գույները ուսումնական ցուցանիշներ են, ոչ ստուգման գնահատական։</p>
    ${rows.map(row => {
      const state = skillEvidenceState(currentSkillResult(row) ?? row);
      const code = prefix && String(row.code).startsWith(prefix) ? String(row.code).slice(prefix.length) : row.code;
      return `<details data-skill-evidence="${esc(row.skillId ?? row.id)}"><summary><strong>${esc(code)}</strong> ${esc(row.nameHy)}<span>${esc(state.label)}</span></summary>
        ${skillEvidenceBody(row)}</details>`;
    }).join('')}</section>`;
}

// One skill's evidence, every estimate separate with its own contract. Shared by both teacher views.
function skillEvidenceBody(row) {
      const estimates = row.estimates?.length ? row.estimates : Number(row.evidenceCount) > 0 ? [row] : [];
      return `${Number(row.excludedEvidenceCount) > 0 ? `<p class="subtle small" data-evidence-coverage>Գրանցված պատասխաններ՝ ${esc(row.observedEvidenceCount)}։ Ցուցանիշի հաշվարկին մասնակցող պատասխաններ՝ ${esc(row.evidenceCount)}։ Պատասխանները պահպանված են, սակայն հարցերի նախկին տարբերակների տվյալները բավարար չեն բոլոր պատասխաններով ցուցանիշ հաշվարկելու համար։</p>` : ''}
        ${estimates.length ? evidencePurposeGroups(estimates).map(purpose=>`<section class="evidence-purpose" data-evidence-purpose="${esc(purpose.mode)}"><h4>${esc(purpose.label)}</h4><p class="subtle small">${esc(purpose.description)}${purpose.entries.length>1?` ${purpose.entries.length} առանձին ցուցանիշ։`:''}</p>${evidenceSeparationMarkup(purpose.entries)}${evidenceVersionsMarkup(purpose.entries,(estimate,index)=>{
          const presentation = skillEvidenceState(estimate);
          return `<article class="skill-estimate ${presentation.band}"><h5>${esc(purpose.label)}${purpose.entries.length > 1 ? ` · արդյունք ${index + 1}` : ''}</h5>
            <p>${esc(presentation.label)} · ${esc(estimate.evidenceCount)} պատասխան${Number.isInteger(estimate.sessionCount)?` · ${estimate.sessionCount} աշխատանք`:''}</p>
            ${presentation.kind !== 'classified' && Number.isFinite(estimate.percent) ? `<p class="subtle small">Նախնական ցուցանիշ՝ ${estimate.percent}%․ դասակարգման համար դիտարկումները դեռ բավարար չեն։</p>` : ''}
            ${estimate.contract ? contractMarkup(estimate.contract) : ''}</article>`;
        })}</section>`).join('') : Number(row.excludedEvidenceCount) > 0 ? '<p>Ցուցանիշը հասանելի չէ։</p>' : '<p>Այս հմտության համար ուսումնական տվյալ դեռ չկա։</p>'}`;
}

// ---- School teacher roster and panel (V12/V13, provisionally accepted 20–21 Nov 2026) ----
// Presentation only: every class, score and date below is the server's. Nothing is recalculated,
// merged across evidence contracts or inferred from a pass decision. The personal-account view
// does not use these helpers.

const time = value => { const t = Date.parse(value ?? ''); return Number.isFinite(t) ? t : null; };

// Kind-of-work label from the estimate's own contract, using the existing purpose labels.
export function workKindLabel(estimate = {}) {
  const mode = estimate.contract?.mode;
  return mode ? evidencePurposeGroups([{ contract: { mode } }])[0]?.label ?? null : null;
}

// Every skill whose current result asks for support, weakest first.
export function supportEvidence(student = {}) {
  return weakSkillResults(student).filter(item => item.estimate.band === 'needs_support')
    .map(item => ({ ...item, kind: workKindLabel(item.estimate), lastAttemptAt: item.estimate.lastAttemptAt ?? null }));
}

// «ստուգման ավարտից առաջ» only when both timestamps are valid and the estimate's latest included answer
// is strictly earlier than the recorded check's completion.
export function answeredBeforeCheck(lastAttemptAt, check = null) {
  const a = time(lastAttemptAt), c = time(check?.completedAt);
  return a !== null && c !== null && a < c;
}

// School-only wording for class-based actions; every other action keeps the server text.
const SCHOOL_NEXT_STEP = Object.freeze({
  mastery_check_retry: 'Այս դասարանում ավարտվել է գլխի պարտադիր կրկնություն։',
  review_chapter: 'Առաջարկվում է կրկնել գլուխը։',
  required_chapter_review: 'Նախ պետք է ավարտի գլխի կրկնությունը։',
  take_diagnostic: 'Նախ պետք է անցնի ախտորոշիչը։',
  unit_complete: 'Ստուգումը հանձնված է։',
});
export const schoolNextStep = (intervention = null) => SCHOOL_NEXT_STEP[intervention?.action] ?? intervention?.messageHy ?? null;

// The pupil's next step. Course steps (unfinished work, a required review, a retry) are the server's and come
// first. When the server only suggests a skill, the skill is the weakest one shown on this page, by name.
export function pupilNextStep(student = {}) {
  const intervention = student.intervention ?? student.recommendation ?? null;
  const weakest = weakSkillResults(student)[0] ?? null;
  if (intervention && !['practice_skill', 'monitor'].includes(intervention.action)) {
    return { kind: 'course', action: intervention.action, text: schoolNextStep(intervention), weakest };
  }
  if (weakest) return { kind: 'practice', text: `Աշխատել «${weakest.row.nameHy ?? weakest.row.code}» հմտության վրա`, weakest };
  const known = (student.matrix ?? []).some(row => currentSkillResult(row));
  return { kind: 'none', text: known ? 'Աջակցության կարիք չի երևում։' : 'Տվյալները դեռ քիչ են։', weakest: null };
}

// Active work shown under the next step (approved texts exist for practice and chapter review only).
export function activeWorkProgress(active = null) {
  const answered = Number(active?.answered_count), planned = Number(active?.planned_item_count);
  if (!active || !Number.isInteger(answered) || !Number.isInteger(planned) || planned < 1) return null;
  if (active.mode === 'practice') return `Վարժությունն ընթացքի մեջ է · պատասխանել է ${planned} հարցից ${answered}-ին`;
  if (active.mode === 'chapter_review') return `Գլխի կրկնությունն ընթացքի մեջ է · պատասխանել է ${planned} հարցից ${answered}-ին`;
  return null;
}

// Recent accuracy, from the same returned sample the server used. Null when the server withheld it
// (mixed contracts) or the sample is not one contract. 0% is a valid value.
export function recentAccuracySummary(student = {}) {
  const sample = student.recentAttempts ?? [];
  if (!Number.isFinite(student.recentAccuracy) || !sample.length) return null;
  const keys = new Set(sample.map(row => JSON.stringify(row.contract ?? null)));
  if (keys.size !== 1 || !sample[0].contract?.mode) return null;
  return { percent: student.recentAccuracy, kind: workKindLabel(sample[0]), count: sample.length };
}

// The skill a practice was for, by name. Work without one saved skill, or with one this unit does not list, shows none.
export function workSkillMarkup(work, rows = []) {
  const name = work?.targetSkillId ? rows.find(row => (row.skillId ?? row.id) === work.targetSkillId)?.nameHy : null;
  return name ? `<p data-testid="history-skill">${esc(name)}</p>` : '';
}

// The review, skill by skill, beside where the pupil stands now. The status is the one the skill cards show,
// read from the same rows, so the two places cannot disagree. With `source`, each status also says which kind of
// work it was counted from: one status can hold a failed and a later passed check together.
const REVIEW_COLUMNS = ['Ճիշտ՝ կրկնության ժամանակ', 'Սխալ՝ վերջին ստուգման ժամանակ', 'Վիճակ'];
const nowrap = text => `<span class="nowrap">${esc(text)}</span>`;
function statusSource(estimate) {
  const kind = workKindLabel(estimate), times = Number(estimate.sessionCount);
  const counted = [times > 1 ? `${times} անգամ` : '', `${estimate.evidenceCount} պատասխան`].filter(Boolean);
  return `<span class="review-skill-source" data-testid="review-skill-source">${kind ? `<span>${esc(kind)}</span>` : ''}<span>${counted.map(nowrap).join(' · ')}</span></span>`;
}
export function reviewSkillsMarkup(reviewSkills = [], rows = [], { source = false } = {}) {
  if (!reviewSkills.length) return '<p class="subtle small">Գլխի կրկնության բավարար տվյալ դեռ չկա</p>';
  const idOf = row => row.skillId ?? row.id ?? null;
  const status = row => {
    const current = row ? currentSkillResult(row) : null;
    if (current) { const state = skillEvidenceState(current); const pill = `<span class="school-pill ${esc(state.band)}">${esc(state.label)}</span>`; return source ? `<span class="review-skill-status">${pill}${statusSource(current)}</span>` : pill; }
    const states = row ? skillEstimates(row).map(skillEvidenceState) : [];
    return `<span class="subtle">${esc((states.find(state => state.kind === 'insufficient') ?? skillEvidenceState(row ?? {})).label)}</span>`;
  };
  const line = skill => {
    const row = rows.find(item => idOf(item) !== null && idOf(item) === idOf(skill)) ?? rows.find(item => item.code && item.code === skill.code);
    const helped = Number(skill.hintAssistedResponses) || 0;
    const cells = [`<span class="review-skill-value">${esc(skill.independentCorrect)} / ${esc(skill.independentObservations)}${helped ? `<span class="subtle small">օգնությամբ՝ ${helped}</span>` : ''}</span>`,
      `<span class="review-skill-value">${skill.failedLatestMastery ? 'Այո' : 'Ոչ'}</span>`, status(row)];
    return `<tr role="row" data-testid="review-skill-row"><th role="rowheader" scope="row">${esc(skill.nameHy ?? row?.nameHy ?? skill.code ?? '—')}</th>${cells.map((cell, i) => `<td role="cell"><span class="review-skill-label">${REVIEW_COLUMNS[i]}</span>${cell}</td>`).join('')}</tr>`;
  };
  return `<div class="review-skills" data-testid="review-skills"><table role="table" aria-label="Գլխի կրկնության հմտությունների տվյալներ"><thead role="rowgroup"><tr role="row">${['Հմտություն', ...REVIEW_COLUMNS].map(label => `<th role="columnheader" scope="col">${label}</th>`).join('')}</tr></thead><tbody role="rowgroup">${reviewSkills.map(line).join('')}</tbody></table></div>
    <p class="subtle small" data-testid="review-status-note">${source ? 'Վիճակը հաշվված է նշված աշխատանքի բոլոր պատասխաններով, այդ թվում՝ նախորդ փորձերի։' : 'Վիճակը ցույց է տալիս վերջին այն աշխատանքի արդյունքը, որտեղ բավարար պատասխաններ կան։'}</p>`;
}

// One line for the unit's reviews: how many were done and how the pupil answered without help.
export function reviewSummaryMarkup(review = null) {
  const required = Number(review?.requiredReviewsCompleted) || 0, optional = Number(review?.optionalReviewsCompleted) || 0;
  if (!required && !optional) return '';
  const sum = key => (review.skills ?? []).reduce((total, skill) => total + (Number(skill[key]) || 0), 0);
  const answered = sum('independentObservations'), helped = sum('hintAssistedResponses');
  const part = (label, value) => `${label}՝ <strong class="nowrap">${value}</strong>`;
  return `<p class="review-summary" data-testid="review-summary">${[part('Պարտադիր կրկնություն', required), optional ? part('լրացուցիչ կրկնություն', optional) : '',
    answered ? part('ինքնուրույն ճիշտ', `${sum('independentCorrect')} / ${answered}`) : '', helped ? part('օգնությամբ պատասխան', helped) : ''].filter(Boolean).join(' · ')}</p>`;
}

// The latest answers, grouped by the work they belong to and named by skill. An answer carries its kind of work but
// not the work itself, so it goes to the newest work of that kind that was open then; without one it is grouped by kind.
export function recentAnswersMarkup(student = {}, rows = []) {
  const answers = student.recentAttempts ?? [];
  if (!answers.length) return '<h4>Վերջին պատասխանները</h4><p class="subtle small">Տվյալ չկա</p>';
  const sessions = [...(student.sessions ?? [])].sort((a, b) => (time(b.startedAt) ?? -Infinity) - (time(a.startedAt) ?? -Infinity));
  const groups = [];
  for (const answer of answers) {
    const mode = answer.contract?.mode ?? null, at = time(answer.createdAt);
    const started = at === null ? [] : sessions.filter(item => item.mode === mode && time(item.startedAt) !== null && time(item.startedAt) <= at);
    const work = started.find(item => time(item.completedAt) === null || time(item.completedAt) >= at) ?? started[0] ?? null;
    let group = groups.find(item => item.mode === mode && item.work === work);
    if (!group) groups.push(group = { mode, work, answers: [] });
    group.answers.push(answer);
  }
  const section = (group, index) => {
    const { work, answers: own } = group, kind = workKindLabel(own[0]) ?? 'Աշխատանք';
    const when = work?.status === 'active' ? 'Ընթացքի մեջ' : teacherDate(work?.completedAt ?? own[0].createdAt);
    const cut = index === groups.length - 1 && Number(work?.answered) > own.length;
    const names = new Map(rows.map(row => [row.skillId ?? row.id, row.nameHy]));
    const order = [...names.keys()], ids = [...new Set(own.map(answer => answer.skillId))].sort((a, b) => (order.indexOf(a) + 1 || Infinity) - (order.indexOf(b) + 1 || Infinity) || 0);
    const line = id => {
      const list = own.filter(answer => answer.skillId === id), right = list.filter(answer => answer.correct).length, helped = list.filter(answer => answer.hintUsed).length;
      return `<li data-testid="recent-answer-skill"><span>${esc(names.get(id) ?? 'Հմտության անունը հասանելի չէ')}</span><span class="recent-answer-result${right < list.length ? ' has-mistake' : ''}"><span class="nowrap">${right} / ${list.length} ճիշտ</span>${helped ? `<span class="subtle small">օգնությամբ՝ ${helped}</span>` : ''}</span></li>`;
    };
    return `<section class="recent-answers" data-testid="recent-answers"><div class="recent-answers-heading"><h5>${esc(kind)}</h5><span class="subtle small">${[when ? nowrap(when) : '', cut ? `վերջին ${own.length} պատասխանը ${work.answered}-ից` : `${own.length} պատասխան`].filter(Boolean).join(' · ')}</span></div><ul>${ids.map(line).join('')}</ul></section>`;
  };
  return `<h4>${answers.length > 1 ? `Վերջին ${answers.length} պատասխանները` : 'Վերջին պատասխանը'}</h4>${groups.map(section).join('')}`;
}

// The school panel's skills: one row per skill with its practice and starting-check results side by side.
// Skills that need support stay open to view; the rest are folded by where they stand. An opened row shows
// every separate result with its own contract.
const resultDate = estimate => teacherDate(estimate.lastAttemptAt);
export function schoolSkillCardsMarkup(rows = [], context = {}, check = null, pupil = null) {
  const scope = [context.subjectNameHy, context.gradeLabelHy, unitName(context)].filter(Boolean);
  const cell = (estimate, current, label, note = '') => {
    if (!estimate) return `<span class="school-skill-result"><span class="school-skill-label">${label}</span><span class="subtle">Դեռ չկա</span>${note}</span>`;
    const state = skillEvidenceState(estimate), chosen = estimate === current;
    const value = chosen ? `<span class="school-pill ${esc(state.band)}">${esc(state.label)}</span>`
      : `<span class="subtle">${esc(state.kind === 'classified' ? `${estimate.percent}%` : state.label)}</span>`;
    const meta = [`${estimate.evidenceCount} պատասխան`, resultDate(estimate), chosen && answeredBeforeCheck(estimate.lastAttemptAt, check) ? 'ստուգման ավարտից առաջ' : ''].filter(Boolean).join(' · ');
    return `<span class="school-skill-result"><span class="school-skill-label">${esc(label)}</span>${value}<span class="subtle small">${esc(meta)}</span>${note}</span>`;
  };
  const card = row => {
    const current = currentSkillResult(row), estimates = skillEstimates(row);
    const newest = [...estimates].sort((a, b) => (time(b.lastAttemptAt) ?? -Infinity) - (time(a.lastAttemptAt) ?? -Infinity));
    const starting = newest.find(item => item.contract?.mode === 'diagnostic') ?? null;
    const later = current && current !== starting ? current : newest.find(item => item !== starting) ?? null;
    return `<details class="school-skill-card" data-skill-evidence="${esc(row.skillId ?? row.id)}" data-testid="school-skill-card"><summary><span class="school-skill-name">${esc(row.nameHy)}</span>${cell(later, current, (later && workKindLabel(later)) ?? 'Վարժություն', sentPracticeNote(sentPracticeStatus(pupil, row)))}${cell(starting, current, 'Ախտորոշիչ (սկզբում)')}</summary>
      ${skillEvidenceBody(row)}</details>`;
  };
  const weakOrder = weakSkillResults({ matrix: rows }).map(item => item.row);
  const inBand = band => weakOrder.filter(row => skillBand(row) === band);
  const support = inBand('needs_support');
  const fold = (key, title, list) => list.length ? `<details class="school-skill-group" data-skill-group="${key}"><summary>${esc(title)} · ${list.length} հմտություն</summary><div class="school-skill-cards">${list.map(card).join('')}</div></details>` : '';
  return `<section class="teacher-skill-evidence school-skill-evidence" id="schoolSupportEvidence" tabindex="-1" data-testid="school-support-evidence" aria-labelledby="schoolSkillCardsTitle"><h3 id="schoolSkillCardsTitle">${support.length ? `${support.length} հմտության համար աջակցություն է պետք` : 'Աջակցություն պահանջող հմտություն չի երևում'}</h3>
    ${scope.length ? `<p class="evidence-context-label">${scope.map(esc).join(' · ')}</p>` : ''}
    <p class="subtle small">Գույնը ցույց է տալիս վարժության կամ հետագա աշխատանքի վերջին արդյունքը, իսկ եթե այն դեռ չկա՝ ախտորոշիչինը։ Սա ստուգման գնահատական չէ։</p>
    ${support.length ? `<div class="school-skill-cards">${support.map(card).join('')}</div>` : ''}
    ${fold('developing', SKILL_BANDS.developing, inBand('developing'))}${fold('secure', SKILL_BANDS.secure, rows.filter(row => skillBand(row) === 'secure'))}${fold('unknown', 'Տվյալները քիչ են կամ դեռ չկան', rows.filter(row => !skillBand(row)))}</section>`;
}

export { skillEvidenceState, skillEstimates, currentSkillResult, skillBand, skillAttentionBand, lowestWeakPercent, weakSkillResults, classSkillOverview } from './teacher-skill-status.mjs';
