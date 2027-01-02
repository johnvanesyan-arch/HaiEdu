import {unitName} from './unit-names.mjs';
import {uiText} from './interface-locale.mjs';
import {adminTextHy} from './admin-copy.hy.mjs';
import {analyticsClassLabel} from './class-history.mjs';
import {meter} from './learning-meter.mjs';

// One line per class and chapter. Results from different test versions are never added
// together: the newest result of each kind leads, and every other version keeps its own line.
const columns = ['diagnostic', 'practice', 'mastery_check'];
const time = value => Date.parse(value ?? '') || 0;
const byActivity = (a, b) => time(b.lastActivityAt) - time(a.lastActivityAt);

export function schoolResultsModel(payload = {}, {participation = false} = {}) {
  const options = payload.options ?? {}, programmes = new Map();
  for (const group of payload.analytics?.evidenceGroups ?? []) {
    const mode = group.contract?.mode ?? group.mode;
    if (!columns.includes(mode) || !(Number(group.sessions) > 0)) continue;
    const context = {...payload.scope, ...group.context}, releaseId = group.contract?.releaseId;
    const release = (options.releases ?? []).find(row => row.id === releaseId);
    const programmeId = context.subjectProgramId ?? release?.subjectProgramId ?? '';
    const units = (options.units ?? []).filter(row => row.curriculumReleaseId === releaseId
      && (group.contract?.unitId ? row.id === group.contract.unitId : context.unitCode && row.unitCode === context.unitCode));
    const unit = units.length === 1 ? units[0] : null;
    // The same chapter can appear in two releases; its code keeps the lines together.
    const chapterId = context.unitCode ?? unit?.unitCode ?? group.contract?.unitId ?? '';
    const programme = programmes.get(programmeId) ?? {id: programmeId, classes: new Map(),
      label: (options.programmes ?? []).find(row => row.id === programmeId)?.label ?? release?.label ?? ''};
    programmes.set(programmeId, programme);
    const classId = context.classId ?? '', known = (options.classes ?? []).find(row => row.id === classId);
    const klass = programme.classes.get(classId) ?? {id: classId, label: known ? analyticsClassLabel(known) : '', chapters: new Map()};
    programme.classes.set(classId, klass);
    const chapter = klass.chapters.get(chapterId) ?? {id: chapterId, label: '', lastActivityAt: null, results: {}};
    klass.chapters.set(chapterId, chapter);
    if (unit?.label && !chapter.label) chapter.label = unitName(unit.id, unit.label);
    if (time(group.lastActivityAt) > time(chapter.lastActivityAt)) chapter.lastActivityAt = group.lastActivityAt;
    (chapter.results[mode] ??= []).push(group);
  }
  // With participation, a class whose pupils have not finished anything yet is listed too. An archived class is
  // listed only for its results or when it was chosen.
  if (participation) for (const counted of payload.analytics?.classes ?? []) {
    const programmeId = counted.subjectProgramId ?? '', known = (options.classes ?? []).find(row => row.id === counted.classId);
    let klass = programmes.get(programmeId)?.classes.get(counted.classId);
    if (!klass) {
      if (!known || known.isActive === false && payload.scope?.classId !== counted.classId) continue;
      const programme = programmes.get(programmeId) ?? {id: programmeId, classes: new Map(), label: (options.programmes ?? []).find(row => row.id === programmeId)?.label ?? ''};
      programmes.set(programmeId, programme);
      klass = {id: counted.classId, label: analyticsClassLabel(known), chapters: new Map()};
      programme.classes.set(klass.id, klass);
    }
    klass.participation = {students: counted.students, participating: counted.participating};
  }
  const order = new Map((options.programmes ?? []).map((row, index) => [row.id, index]));
  const lines = chapter => {
    for (const list of Object.values(chapter.results)) list.sort(byActivity);
    const first = {label: chapter.label, version: false,
      cells: Object.fromEntries(columns.map(mode => [mode, chapter.results[mode]?.[0] ?? null]))};
    const versions = columns.flatMap(mode => (chapter.results[mode] ?? []).slice(1)
      .map(group => ({label: chapter.label, version: true, cells: {[mode]: group}})));
    return [first, ...versions];
  };
  return [...programmes.values()]
    .sort((a, b) => (order.get(a.id) ?? order.size) - (order.get(b.id) ?? order.size) || a.label.localeCompare(b.label, 'hy'))
    .map(programme => ({id: programme.id, label: programme.label,
      classes: [...programme.classes.values()]
        .sort((a, b) => a.label.localeCompare(b.label, 'hy', {numeric: true}))
        .map(klass => {
          if (!klass.chapters.size) return {id: klass.id, label: klass.label, participation: klass.participation, lead: null, others: []};
          const [latest, ...earlier] = [...klass.chapters.values()].sort(byActivity).map(lines);
          const [lead, ...versions] = latest;
          return {id: klass.id, label: klass.label, ...(klass.participation ? {participation: klass.participation} : {}), lead, others: [...versions, ...earlier.flat()]};
        })}));
}

export function resultText(mode, group) {
  if (!group) return '—';
  if (mode === 'mastery_check')
    return uiText('admin.school_results.passed', {passed: String(Number(group.masteryPassed ?? 0)), total: String(group.sessions)}, adminTextHy);
  if (group.accuracy !== null && group.accuracy !== undefined && Number.isFinite(Number(group.accuracy)))
    return `${Number(group.accuracy).toLocaleString('hy-AM', {maximumFractionDigits: 0})}%`;
  return Number(group.answered) > 0 ? `${group.correct}/${group.answered}` : '—';
}

const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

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

// The platform administrator's page also shows how many pupils of a class take part.
export function renderSchoolResults(root, payload, {participation = false} = {}) {
  const names = {
    diagnostic: uiText('admin.school_results.diagnostic', undefined, adminTextHy),
    practice: uiText('admin.school_results.practice', undefined, adminTextHy),
    mastery_check: uiText('admin.school_results.mastery', undefined, adminTextHy),
  };
  const chapterName = line => (line.label || uiText('admin.school_results.unknownChapter', undefined, adminTextHy))
    + (line.version ? uiText('admin.school_results.versionSuffix', undefined, adminTextHy) : '');
  const programmes = schoolResultsModel(payload, {participation});
  const participated = participation ? uiText('admin.school_results.participated', undefined, adminTextHy) : '';
  root.replaceChildren();
  for (const programme of programmes) {
    const card = element('section', 'card sa-card sa-results');
    const title = element('h2', '', programme.label || uiText('admin.school_results.unknownProgramme', undefined, adminTextHy));
    const table = element('table'), head = element('thead'), headRow = element('tr'), body = element('tbody');
    for (const label of [uiText('admin.school_results.class', undefined, adminTextHy), ...(participation ? [participated] : []), ...columns.map(mode => names[mode])]) {
      const cell = element('th', '', label);
      cell.scope = 'col';
      headRow.append(cell);
    }
    head.append(headRow);
    for (const klass of programme.classes) {
      const row = element('tr'), name = element('th');
      row.dataset.testid = 'school-result-row';
      name.scope = 'row';
      name.append(element('strong', '', klass.label || uiText('home.class.kicker')), ...(klass.lead ? [element('span', '', chapterName(klass.lead))] : []));
      const teachers = element('span', 'sa-result-teachers');
      teachers.dataset.classId = klass.id;
      name.append(teachers);
      row.append(name);
      if (participation) {
        const cell = element('td', 'sa-results-part');
        cell.append(element('span', 'sa-cell-label', participated));
        cell.insertAdjacentHTML('beforeend', klass.participation ? meter(klass.participation.participating, klass.participation.students) : '<span class="sa-cell-value">—</span>');
        row.append(cell);
      }
      for (const mode of columns) {
        const cell = element('td');
        cell.append(element('span', 'sa-cell-label', names[mode]), element('span', 'sa-cell-value', resultText(mode, klass.lead?.cells[mode])));
        row.append(cell);
      }
      body.append(row);
      if (!klass.others.length) continue;
      const more = element('tr', 'sa-results-more'), cell = element('td'), fold = element('details'), list = element('ul');
      cell.colSpan = columns.length + (participation ? 2 : 1);
      fold.append(element('summary', '', klass.others.some(line => line.version)
        ? uiText('admin.school_results.otherVersions', {count: String(klass.others.length)}, adminTextHy)
        : uiText('admin.school_results.otherChapters', {count: String(klass.others.length)}, adminTextHy)));
      for (const line of klass.others) {
        const item = element('li');
        item.append(element('strong', '', chapterName(line)), element('span', '', columns
          .filter(mode => line.cells[mode]).map(mode => `${names[mode]} ${resultText(mode, line.cells[mode])}`).join(' · ')));
        list.append(item);
      }
      fold.append(list);
      cell.append(fold);
      more.append(cell);
      body.append(more);
    }
    table.append(head, body);
    card.append(title, table);
    root.append(card);
  }
  if (programmes.length) root.append(element('p', 'sa-muted', uiText('admin.school_results.note', undefined, adminTextHy)));
  return programmes.length;
}
