import {unitName, unitNumber} from './unit-names.mjs';
import {numericDate} from './local-dates.mjs';
import {uiText} from './interface-locale.mjs';
import {adminTextHy} from './admin-copy.hy.mjs';
import {analyticsClassLabel} from './class-history.mjs';

// Every figure here counts different pupils of a class, never attempts, so a repeated check
// neither adds a pupil nor changes the total. Percentages of different test versions are not
// part of it: they stay apart in the detailed record.
const count = value => Number(value ?? 0);
const time = value => Date.parse(value ?? '') || 0;

export const classAddress = item => `#class=${encodeURIComponent(item.classId)}/${encodeURIComponent(item.programmeId)}`;
export function classFromAddress(hash) {
  const [classId, programmeId = ''] = hash.startsWith('#class=') ? hash.slice(7).split('/') : [];
  try { return classId ? {classId: decodeURIComponent(classId), programmeId: decodeURIComponent(programmeId)} : null; } catch { return null; }
}

// Well below the usual of the four weeks before. Small classes and quiet weeks say nothing.
function hasDropped(weeks, size) {
  const before = weeks.slice(-5, -1), usual = before.reduce((sum, value) => sum + value, 0) / (before.length || 1);
  return size >= 5 && usual >= 3 && weeks.at(-1) < usual * .6;
}

// null when the service has not sent class figures: the page then says so instead of showing zeros.
export function classResults(payload) {
  const analytics = payload?.analytics, options = payload?.options ?? {};
  if (!Array.isArray(analytics?.classes)) return null;
  const weeksOf = row => (row.weeks ?? []).map(count);
  // When the whole school works less, as in the holidays, no single class is singled out.
  const quiet = hasDropped((analytics.activity?.weeks ?? []).map(week => count(week.students)), count(analytics.activity?.currentStudents));
  const programmeOrder = new Map((options.programmes ?? []).map((row, index) => [row.id, index]));
  return analytics.classes.map(row => {
    const known = (options.classes ?? []).find(item => item.id === row.classId), programmeId = row.subjectProgramId ?? '';
    const releases = new Set((options.releases ?? []).filter(item => item.subjectProgramId === programmeId).map(item => item.id));
    const units = (options.units ?? []).filter(item => releases.has(item.curriculumReleaseId));
    const weeks = weeksOf(row), size = count(row.currentStudents);
    const chapters = (row.units ?? []).map(item => {
      const unit = units.find(other => other.unitCode === item.unitCode);
      const label = unit?.label ? unitName(unit.id, unit.label) : uiText('admin.school_results.unknownChapter', undefined, adminTextHy);
      return {...item, label, short: unitNumber(unit?.id) || label, order: unit?.sequenceOrder ?? Number.MAX_SAFE_INTEGER};
    }).sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, 'hy', {numeric: true}));
    // The chapter most pupils worked on lately, not the one a single pupil went back to.
    const lately = [...chapters].sort((a, b) => count(b.recent) - count(a.recent) || (count(a.recent) ? b.order - a.order : 0)
      || time(b.lastActivityAt) - time(a.lastActivityAt))[0] ?? null;
    return {classId: row.classId, programmeId, label: known ? analyticsClassLabel(known) : uiText('home.class.kicker'), active: known?.isActive !== false,
      programme: (options.programmes ?? []).find(item => item.id === programmeId)?.label || uiText('admin.school_results.unknownProgramme', undefined, adminTextHy),
      order: programmeOrder.get(programmeId) ?? programmeOrder.size, students: count(row.students), participating: row.participating === undefined ? null : count(row.participating), size, weeks,
      last: weeks.at(-1) ?? 0, previous: weeks.at(-2) ?? 0, dropped: !quiet && hasDropped(weeks, size), chapters, lately};
  }).sort((a, b) => a.order - b.order || Number(b.active) - Number(a.active) || a.label.localeCompare(b.label, 'hy', {numeric: true}));
}

// Passes of every class and chapter together: exactly what the grid adds up to.
export const passTotals = classes => classes.flatMap(item => item.chapters)
  .reduce((sum, row) => ({passed: sum.passed + count(row.checkPassed), attempted: sum.attempted + count(row.checkAttempted)}), {passed: 0, attempted: 0});

export const partOf = (value, total) => count(total) > 0 ? `${count(value)} / ${count(total)}` : '—';

export const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const width = (value, total) => `${total > 0 ? Math.min(100, Math.round(100 * value / total)) : 0}%`;
export function setBar(track, value, total) {
  track.replaceChildren();
  if (!(total > 0)) return;
  const fill = element('i');
  fill.style.width = width(value, total);
  track.append(fill);
}
// A bar always stands next to its own two numbers; the picture alone says nothing to a screen reader.
export function shareBar(value, total, low = false) {
  const box = element('span', `sa-bar${low ? ' is-low' : ''}`), track = element('span', 'sa-track');
  track.setAttribute('aria-hidden', 'true');
  setBar(track, value, total);
  box.append(track, element('b', '', partOf(value, total)));
  return box;
}

const shortDate = value => (numericDate(value) ?? '').slice(0, 5);
export function weekChart(list, weeks, values, total) {
  list.replaceChildren(...values.map((value, index) => {
    const item = element('li'), from = shortDate(weeks[index]?.from), to = shortDate(weeks[index]?.to);
    const column = element('i');
    column.style.height = width(value, total);
    column.setAttribute('aria-hidden', 'true');
    const label = element('small', '', from);
    label.setAttribute('aria-hidden', 'true');
    const number = element('b', '', String(value)), space = element('span', 'sa-week-space');
    number.setAttribute('aria-hidden', 'true');
    const text = uiText('admin.school_results.week', {from: String(from), to: String(to), count: String(value)}, adminTextHy);
    item.title = text;
    space.append(number, column);
    item.append(element('span', 'sr-only', text), space, label);
    return item;
  }));
}

// Names who teaches each class now, with a link to that teacher's page.
export function showResultTeachers(root, teachersOf) {
  for (const place of root.querySelectorAll('.sa-result-teachers')) {
    place.replaceChildren(...teachersOf(place.dataset.classId).map(({name, href}) => {
      const link = element('a', '', name);
      link.href = href;
      return link;
    }));
  }
}
export function teacherPlace(classId) {
  const place = element('span', 'sa-result-teachers');
  place.dataset.classId = classId;
  return place;
}
export function className(item, linked) {
  const name = element(linked ? 'a' : 'strong', linked ? 'sa-class-link' : '', item.label);
  if (linked) name.href = classAddress(item);
  return name;
}

function legend() {
  const list = element('ul', 'sa-legend');
  list.append(...['0–24%', '25–49%', '50–74%', '75–100%'].map((text, index) => {
    const item = element('li', '', text), sample = element('i');
    sample.dataset.step = String(index);
    sample.setAttribute('aria-hidden', 'true');
    item.prepend(sample);
    return item;
  }));
  return list;
}

function passCell(chapter, students, name) {
  const cell = element('td'), box = element('span', 'sa-heat');
  if (!count(chapter?.started) || !students) {
    box.textContent = '—';
    cell.title = uiText('admin.school_results.notStarted', undefined, adminTextHy);
  } else {
    const passed = count(chapter.checkPassed);
    box.textContent = partOf(passed, students);
    box.dataset.step = String(Math.min(3, Math.floor(4 * passed / students)));
    cell.title = uiText('admin.school_results.attempted', {count: String(count(chapter.checkAttempted))}, adminTextHy);
  }
  // With enlarged text on a phone there is no heading row, so each number names its chapter.
  cell.append(element('span', 'sa-cell-label', name), box);
  return cell;
}

function partCell(item, name) {
  const cell = element('td', 'sa-results-part');
  // An older service does not send this number: unknown is not zero.
  cell.append(element('span', 'sa-cell-label', name), item.participating === null ? element('b', '', '—') : shareBar(item.participating, item.students));
  return cell;
}

// One grid per subject: a row for each class, a column for each chapter anyone has worked on.
// The platform administrator's page also shows how many pupils of each class take part, so it lists a class before any work.
export function renderSchoolResults(root, payload, {linked = false, participation = false} = {}) {
  const classes = classResults(payload);
  root.replaceChildren();
  if (!classes) {
    root.append(element('p', 'sa-muted', uiText('admin.school_results.unavailable', undefined, adminTextHy)));
    return 0;
  }
  const programmes = new Map(), participated = participation ? uiText('admin.school_results.participated', undefined, adminTextHy) : '';
  for (const item of classes) programmes.set(item.programmeId, [...(programmes.get(item.programmeId) ?? []), item]);
  const grids = element('div', 'sa-grids');
  for (const rows of programmes.values()) {
    const chapters = [...new Map(rows.flatMap(item => item.chapters).map(chapter => [chapter.unitCode, chapter])).values()].sort((a, b) => a.order - b.order);
    if (!chapters.length && !participation) continue;
    const card = element('section', `card sa-card sa-results${chapters.length > 4 ? ' is-wide' : ''}`), scroll = element('div', 'sa-scroll'), table = element('table');
    const head = element('thead'), headRow = element('tr'), body = element('tbody'), title = element('h2', '', rows[0].programme);
    for (const [label, full] of [[uiText('admin.school_results.class', undefined, adminTextHy)], ...(participation ? [[participated]] : []), ...chapters.map(chapter => [chapter.short, chapter.label])]) {
      const cell = element('th', '', label);
      cell.scope = 'col';
      if (full && full !== label) cell.title = full;
      headRow.append(cell);
    }
    head.append(headRow);
    for (const item of rows) {
      const row = element('tr'), name = element('th');
      row.dataset.testid = 'school-result-row';
      name.scope = 'row';
      name.append(className(item, linked), teacherPlace(item.classId));
      row.append(name, ...(participation ? [partCell(item, participated)] : []), ...chapters.map(chapter => passCell(item.chapters.find(other => other.unitCode === chapter.unitCode), item.students, chapter.short)));
      body.append(row);
    }
    table.append(head, body);
    table.style.setProperty('--chapters', String(chapters.length + (participation ? 2 : 0)));
    // Many chapters move inside their own frame, which the keyboard can reach; the page itself never moves sideways.
    scroll.tabIndex = 0;
    scroll.setAttribute('role', 'region');
    scroll.setAttribute('aria-label', rows[0].programme);
    scroll.append(table);
    card.append(title, scroll);
    grids.append(card);
  }
  if (grids.childElementCount) root.append(element('p', 'sa-muted', uiText('admin.school_results.heading', undefined, adminTextHy)), legend(), grids,
    element('p', 'sa-muted', uiText('admin.school_results.note', undefined, adminTextHy)));
  return grids.childElementCount;
}
