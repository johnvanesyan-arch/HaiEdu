import {numericDate} from './local-dates.mjs';
import {uiText} from './interface-locale.mjs';
import {adminTextHy} from './admin-copy.hy.mjs';
import {escapeHtml as esc} from './text-safety.mjs';
import {columnChart, meter} from './learning-meter.mjs';

// Participation across the platform: totals only, never a comparison of results between schools.
const $ = (id) => document.getElementById(id);
export const schoolAddress = (id) => `#school=${encodeURIComponent(id)}`;
const firstSchools = 8;

// A week is named by its Monday. The month is written only where it changes.
function weekLabels(weeks) {
  const months = [uiText('admin.learning.month.1', undefined, adminTextHy), uiText('admin.learning.month.2', undefined, adminTextHy), uiText('admin.learning.month.3', undefined, adminTextHy), uiText('admin.learning.month.4', undefined, adminTextHy),
    uiText('admin.learning.month.5', undefined, adminTextHy), uiText('admin.learning.month.6', undefined, adminTextHy), uiText('admin.learning.month.7', undefined, adminTextHy), uiText('admin.learning.month.8', undefined, adminTextHy),
    uiText('admin.learning.month.9', undefined, adminTextHy), uiText('admin.learning.month.10', undefined, adminTextHy), uiText('admin.learning.month.11', undefined, adminTextHy), uiText('admin.learning.month.12', undefined, adminTextHy)];
  let before = 0;
  return weeks.map(({startsOn}) => {
    const [, month, day] = startsOn.split('-').map(Number), named = month !== before;
    before = month;
    return named ? `${day} ${months[month - 1]}` : String(day);
  });
}

// Schools whose year is running, but where nobody has worked for seven days.
export const quietSchools = (learning) => (learning?.schools ?? []).filter((school) => school.quiet);

const unavailable = () => `<p class="sa-muted">${esc(uiText('admin.learning.unavailable', undefined, adminTextHy))}</p>`;
export function renderLearning(learning) {
  const weeks = learning?.weeks, labels = weeks ? weekLabels(weeks) : [];
  $('weeksChart').innerHTML = weeks ? columnChart(weeks.map((week, index) => ({label: labels[index], value: week.pupils})), {
    name: uiText('admin.learning.weeks', undefined, adminTextHy), labelHead: uiText('admin.learning.week', undefined, adminTextHy), valueHead: uiText('admin.learning.pupils', undefined, adminTextHy)}) : unavailable();
  const schools = learning?.schools ?? [];
  $('participationTotal').textContent = learning ? uiText('admin.learning.total', {active: String(learning.total.active), pupils: String(learning.total.pupils)}, adminTextHy) : '';
  $('participationRows').innerHTML = learning ? `<ul class="admin-meters">${schools.slice(0, firstSchools).map((school) => `<li data-testid="admin-participation-row"><a href="${esc(schoolAddress(school.id))}">${esc(school.name)}</a>${participation(school)}</li>`).join('')}</ul>` : unavailable();
  $('participationMore').hidden = schools.length <= firstSchools;
}

// The bar, or the plain reason why there is none.
function participation(school) {
  if (!school || school.pupils === null) return `<span class="sa-muted">${esc(uiText('admin.learning.noYear', undefined, adminTextHy))}</span>`;
  return school.pupils > 0 ? meter(school.active, school.pupils) : `<span class="sa-muted">${esc(uiText('admin.learning.noPupils', undefined, adminTextHy))}</span>`;
}

function lastWork(value, now = new Date()) {
  const then = new Date(value ?? NaN);
  if (Number.isNaN(then.getTime())) return uiText('admin.learning.never', undefined, adminTextHy);
  const day = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const days = Math.round((day(now) - day(then)) / 864e5);
  return days <= 0 ? uiText('admin.learning.today', undefined, adminTextHy) : days === 1 ? uiText('admin.learning.yesterday', undefined, adminTextHy)
    : days <= 60 ? uiText('admin.learning.daysAgo', {count: String(days)}, adminTextHy) : numericDate(value);
}

export function schoolTable(schools, available) {
  const heads = {school: uiText('admin.platform.school.title', undefined, adminTextHy), admin: uiText('admin.platform.school.admin', undefined, adminTextHy), teacher: uiText('admin.platform.school.teacher', undefined, adminTextHy),
    klass: uiText('admin.platform.school.class', undefined, adminTextHy), active: uiText('admin.learning.participated', undefined, adminTextHy), last: uiText('admin.learning.lastWork', undefined, adminTextHy)};
  const head = (key, look = '') => `<th scope="col"${look ? ` class="${look}"` : ''}>${esc(heads[key])}</th>`;
  const number = (key, value) => `<td class="is-number" data-label="${esc(heads[key])}">${value}</td>`;
  return `<table class="admin-table admin-schools"><thead><tr>${head('school')}${head('admin', 'is-number')}${head('teacher', 'is-number')}${head('klass', 'is-number')}${head('active')}${head('last')}</tr></thead><tbody>${schools.map((school) => {
    const learning = school.learning, last = learning?.pupils > 0 ? esc(lastWork(learning.lastActivityAt)) : '—';
    return `<tr><th scope="row"><a data-testid="admin-school-row" href="${esc(schoolAddress(school.id))}">${esc(school.name)}</a><small>${esc(school.schoolCode || '')}</small></th>
      ${number('admin', school.adminCount ? esc(school.adminCount) : `<span class="admin-tag is-bad">${esc(uiText('admin.platform.schools.noAdmin', undefined, adminTextHy))}</span>`)}${number('teacher', esc(school.teacherCount))}${number('klass', esc(school.classCount))}
      <td class="is-wide" data-label="${esc(heads.active)}">${available ? participation(learning) : esc(uiText('admin.learning.pupilCount', {count: String(school.studentCount)}, adminTextHy))}</td>
      <td data-label="${esc(heads.last)}">${learning?.quiet ? `<span class="admin-tag">${last}</span>` : last}</td></tr>`;
  }).join('')}</tbody></table>`;
}
