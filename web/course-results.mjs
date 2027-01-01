import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {assessmentResultMarkup} from './assessment-reporting.mjs';

// How finished work is shown on the course page. Every score, pass mark, pass and weak skill is the
// server's saved one; nothing is scored or inferred here.
const valid = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const months = uiText("learn.workspace.course-results.months",undefined,learnerWorkspaceTextHy).split(' ');
function moment(value) {
  const date = new Date(value);
  if (!value || !Number.isFinite(date.getTime())) return null;
  const two = number => String(number).padStart(2, '0');
  const day = `${date.getDate()} ${months[date.getMonth()]}`;
  return {day, fullDay: `${day} ${date.getFullYear()}`, time: `${two(date.getHours())}:${two(date.getMinutes())}`};
}
export const workDay = value => moment(value)?.day ?? '';
const workTime = (work, format) => {
  const when = moment(work.completedAt);
  return when ? `<time datetime="${esc(work.completedAt)}" title="${uiText("learn.workspace.course-page.load.037",undefined,learnerWorkspaceTextHy)}">${esc(format(when))}</time>` : '<span>—</span>';
};

// The saved score as the page shows it: the deciding score first, then the whole work's own counts.
export function workScore(work) {
  const report = work.assessmentResult, points = report?.schemaVersion === 'haiedu-assessment-result-v3';
  const assessed = (report?.groups ?? []).filter(group => valid(group.possible ?? group.answered) && (group.possible ?? group.answered) > 0);
  const saved = report?.score ?? report?.overallScore ?? (assessed.length === 1 ? assessed[0] : null);
  const own = saved && valid(points ? saved.earned : saved.correct) && valid(points ? saved.possible : saved.answered);
  const [right, total] = own ? points ? [Number(Number(saved.earned).toFixed(2)), saved.possible] : [saved.correct, saved.answered] : [work.correct, work.answered];
  const percent = own ? saved.percent : work.percent;
  const unit = own && points ? uiText("learn.workspace.student-history.originalResult.202",undefined,learnerWorkspaceTextHy) : '';
  const passed = work.mode !== 'mastery_check' ? null : typeof report?.passed === 'boolean' ? report.passed : ({passed: true, failed: false})[work.result] ?? null;
  const mark = report?.passCriteria?.minimumPercent;
  return {text: `${right}/${total}${unit}${percent == null ? '' : ` · ${percent}%`}`, percent: valid(percent) ? Math.min(100, percent) : null, passed,
    mark: work.mode === 'mastery_check' && valid(mark) && mark <= 100 ? mark : null};
}
// The bar repeats the written score, so it is hidden from assistive technology.
const scoreBar = ({percent, mark, passed}) => percent == null ? '<span></span>'
  : `<span class="course-work-bar" aria-hidden="true"${passed === false ? ' data-failed' : ''}><span style="width:${percent}%"></span>${mark == null ? '' : `<i style="left:${mark}%"></i>`}</span>`;
const passBadge = passed => passed == null ? '' : `<span class="course-work-badge" data-passed="${passed}">${passed ? uiText("learn.workspace.student-history.results.passed",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.student-history.results.failed",undefined,learnerWorkspaceTextHy)}</span>`;
const attemptName = work => Number.isInteger(work.attemptNumber) && work.attemptNumber > 0
  ? `${work.attemptNumber}${work.attemptNumber === 1 ? uiText("learn.workspace.course-results.attempt.first",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-results.attempt.later",undefined,learnerWorkspaceTextHy)}` : '';

// The skills the server saved as weak in a failed final check, by name.
export function weakSkillNames(work, skills = []) {
  if (work?.mode !== 'mastery_check' || workScore(work).passed !== false || !Array.isArray(work.weakSkillIds)) return [];
  return skills.filter(skill => skill.nameHy && work.weakSkillIds.includes(skill.id)).map(skill => skill.nameHy);
}
const weakSkills = names => names.length ? `<p class="course-work-weak">${uiText("learn.workspace.course-results.weak",undefined,learnerWorkspaceTextHy)}${names.map(esc).join(' · ')}</p>` : '';

// Assessments: every attempt at the final check, the newest first, against the mark it had to reach.
export function checkAttemptsMarkup(history = [], skills = []) {
  const rows = history.filter(work => work.mode === 'mastery_check').map(work => {
    const score = workScore(work), name = attemptName(work);
    return `<li data-testid="check-attempt"><div>${name ? `<h3>${esc(name)}</h3>` : ''}<p>${workTime(work, when => `${when.day}, ${when.time}`)}</p></div>${scoreBar(score)}<strong>${esc(score.text)}</strong>${passBadge(score.passed)}${weakSkills(weakSkillNames(work, skills))}</li>`;
  });
  return rows.length ? `<ol class="course-check-attempts">${rows.join('')}</ol>` : '';
}
export const hasPassMark = (history = []) => history.some(work => workScore(work).mark != null);

// One row per finished work under its day. The saved parts of a score open on request.
function workRow(work, modes, skills) {
  const score = workScore(work);
  const note = work.mode === 'mastery_check' ? attemptName(work) : skills.find(skill => skill.id === work.targetSkillId)?.nameHy ?? '';
  const groups = assessmentResultMarkup(work.assessmentResult, {includeScope: false, hideUnassessed: true, includeScore: false});
  const parts = groups.split('class="assessment-group"').length > 2 ? groups : '';
  const details = parts + weakSkills(weakSkillNames(work, skills));
  const row = `${workTime(work, when => when.time)}<div><h4>${esc(modes[work.mode] ?? '')}</h4>${note ? `<p>${esc(note)}</p>` : ''}</div>${scoreBar(score)}<span class="course-work-score">${passBadge(score.passed)}<strong>${esc(score.text)}</strong></span>`;
  return `<li data-testid="past-work-row"><div class="course-work-row">${row}</div>${details ? `<details class="assessment-scope"><summary>${uiText("learn.workspace.course-results.details",undefined,learnerWorkspaceTextHy)}</summary>${details}</details>` : ''}</li>`;
}
function workDays(works, modes, skills, shownDay = null) {
  const days = [];
  for (const work of works) {
    const day = moment(work.completedAt)?.fullDay ?? uiText("learn.workspace.student-history.date.197",undefined,learnerWorkspaceTextHy);
    if (days.at(-1)?.day !== day) days.push({day, works: []});
    days.at(-1).works.push(work);
  }
  // A day that began above the button keeps its one heading.
  return {last: days.at(-1)?.day, markup: days.map(({day, works: list}) => `<section>${day === shownDay ? '' : `<h3>${esc(day)}</h3>`}<ol class="course-work-list">${list.map(work => workRow(work, modes, skills)).join('')}</ol></section>`).join('')};
}
const firstRows = 8;
export function pastWorkMarkup(history = [], modes = {}, skills = []) {
  const label = uiText("learn.workspace.course-page.load.065",undefined,learnerWorkspaceTextHy);
  if (!history.length) return `<p class="subtle" data-testid="past-work-empty">${uiText("learn.workspace.course-page.load.066",undefined,learnerWorkspaceTextHy)}</p>`;
  // One leftover row is not worth a button.
  const shown = history.length > firstRows + 1 ? history.slice(0, firstRows) : history, rest = history.slice(shown.length);
  const top = workDays(shown, modes, skills);
  return `<div class="course-work-days" role="group" aria-label="${label}">${top.markup}${rest.length ? `<button type="button" class="ghost" data-testid="past-work-more">${uiText("learn.workspace.course-results.more.before",undefined,learnerWorkspaceTextHy)}${rest.length}${uiText("learn.workspace.course-results.more.after",undefined,learnerWorkspaceTextHy)}</button><div data-past-rest tabindex="-1" hidden>${workDays(rest, modes, skills, top.last).markup}</div>` : ''}</div>`;
}
export function bindPastWork(root) {
  const more = root.querySelector('[data-testid=past-work-more]');
  more?.addEventListener('click', () => {
    const rest = root.querySelector('[data-past-rest]');
    rest.hidden = false;
    rest.focus({preventScroll: true});
    more.remove();
  });
}

// The final check's rules in a few short lines, read from its saved policy.
export function checkRulesMarkup(spec, {maximumAttempts, reviewPrepared = false} = {}) {
  const counts = spec.questionCountBySkill, scored = spec.scoredSkillIds, mark = spec.minimumPercent;
  const total = spec.schemaVersion === 'haiedu-assessment-policy-v2' && counts && Array.isArray(scored)
    ? scored.reduce((sum, id) => sum + (counts[id] ?? 0), 0) : 0;
  const lines = [`${spec.questions}${uiText("learn.workspace.course-page.load.024",undefined,learnerWorkspaceTextHy)}${spec.hintsAllowed ? uiText("learn.workspace.course-page.load.025",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-page.load.026",undefined,learnerWorkspaceTextHy)}։${total && total < spec.questions ? `${uiText("learn.workspace.course-results.rules.counted.before",undefined,learnerWorkspaceTextHy)}${total}${uiText("learn.workspace.course-results.rules.counted.after",undefined,learnerWorkspaceTextHy)}` : ''}`];
  if (valid(mark)) lines.push(total ? `${uiText("learn.workspace.course-results.rules.needed.before",undefined,learnerWorkspaceTextHy)}${total < spec.questions ? uiText("learn.workspace.course-results.rules.needed.ofThese",undefined,learnerWorkspaceTextHy) : ''}${uiText("learn.workspace.course-results.rules.needed.least",undefined,learnerWorkspaceTextHy)}${Math.ceil(total * mark / 100)}${uiText("learn.workspace.course-results.rules.needed.after",undefined,learnerWorkspaceTextHy)}` : passMarkText(mark));
  const minima = Object.values(spec.minimumCorrectBySkill ?? {});
  if (minima.length) lines.push(new Set(minima).size === 1 && minima.length === scored?.length
    ? `${uiText("learn.workspace.course-results.rules.each.before",undefined,learnerWorkspaceTextHy)}${minima[0]}${uiText("learn.workspace.course-results.rules.each.after",undefined,learnerWorkspaceTextHy)}`
    : uiText("learn.workspace.course-results.rules.eachOwn",undefined,learnerWorkspaceTextHy));
  if (Number.isInteger(maximumAttempts)) lines.push(`${uiText("learn.workspace.course-results.rules.attempts.before",undefined,learnerWorkspaceTextHy)}${maximumAttempts}${uiText("learn.workspace.course-results.rules.attempts.after",undefined,learnerWorkspaceTextHy)}${maximumAttempts > 1 && reviewPrepared ? uiText("learn.workspace.course-results.rules.review",undefined,learnerWorkspaceTextHy) : ''}`);
  return `<ul>${lines.map(line => `<li>${esc(line)}</li>`).join('')}</ul>`;
}
export const passMarkText = mark => `${uiText("learn.workspace.course-results.mark.before",undefined,learnerWorkspaceTextHy)}${mark}${uiText("learn.workspace.course-results.mark.after",undefined,learnerWorkspaceTextHy)}`;
