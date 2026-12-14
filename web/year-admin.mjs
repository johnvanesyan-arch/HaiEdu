import {uiText} from './interface-locale.mjs';
import {yearAdminTextHy} from './year-admin-copy.hy.mjs';

const outcomes = new Map([
  ['promote', uiText('yearAdmin.promote', undefined, yearAdminTextHy)], ['repeat', uiText('yearAdmin.repeat', undefined, yearAdminTextHy)], ['transfer', uiText('yearAdmin.transfer', undefined, yearAdminTextHy)],
  ['leave', uiText('yearAdmin.leave', undefined, yearAdminTextHy)], ['graduate', uiText('yearAdmin.graduate', undefined, yearAdminTextHy)], ['pending', uiText('yearAdmin.pending', undefined, yearAdminTextHy)]
]);
const hasDestination = outcome => ['promote', 'repeat', 'transfer'].includes(outcome);
const groupName = group => String(group.grade) + group.designation;
const pair = (source, target) => uiText('yearAdmin.classPair', {source, target}, yearAdminTextHy);
const element = (tag, text, style = '') => {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (style) e.className = style;
  return e;
};
function block(style, ...children) {
  const box = element('div', null, style);
  box.append(...children);
  return box;
}
const note = text => element('p', text, 'year-muted');
function control(tag, testId) {
  const field = element(tag);
  field.dataset.testid = 'year-' + testId;
  return field;
}
function input(type, testId) {
  const field = control('input', testId);
  field.type = type;
  return field;
}
function label(text, field) {
  const box = element('label');
  if (field.type === 'checkbox') box.append(field, ' ', text);
  else box.append(text, field);
  return box;
}
function select(testId, options, value) {
  const field = control('select', testId);
  for (const [id, name] of options) {
    const option = element('option', name);
    option.value = id;
    field.append(option);
  }
  if (value != null) field.value = value;
  return field;
}
function button(testId, text, onClick, ghost = false) {
  const field = control('button', testId);
  field.textContent = text;
  field.type = onClick ? 'button' : 'submit';
  if (onClick) field.addEventListener('click', onClick);
  if (ghost) field.className = 'ghost';
  return field;
}
function form(title, submit, ...children) {
  const box = element('form', null, 'year-panel');
  box.append(element('h3', title), ...children);
  box.addEventListener('submit', event => {
    event.preventDefault();
    submit();
  });
  return box;
}
function requireCheck(box, action) {
  action.disabled = true;
  box.addEventListener('change', () => { action.disabled = !box.checked; });
}
function paginate(list, rows, paint, first = 0) {
  const size = 20;
  function show(offset) {
    const page = rows.slice(offset, offset + size);
    list.replaceChildren();
    if (!page.length) return list.append(note(uiText('yearAdmin.emptySearch', undefined, yearAdminTextHy)));
    if (rows.length > size) {
      const prev = button('prev', uiText('yearAdmin.prev', undefined, yearAdminTextHy), () => show(offset - size), true);
      const next = button('next', uiText('yearAdmin.next', undefined, yearAdminTextHy), () => show(offset + size), true);
      prev.disabled = offset === 0;
      next.disabled = offset + size >= rows.length;
      list.append(block('year-actions', prev, note(uiText('yearAdmin.range', {
        first: offset + 1, last: offset + page.length, total: rows.length
      }, yearAdminTextHy)), next));
    }
    paint(page);
  }
  show(first - first % size);
}

export function mountYearAdmin({root, workspace, api, current, refresh, notice, openClaims, state = {}}) {
  const {context, drafts, grades, groups, students, subjects, activePlan} = workspace;
  const currentGroups = groups.filter(group => group.yearId === context.yearId);
  const groupById = new Map(groups.map(group => [group.id, group]));
  const subjectById = new Map(subjects.map(subject => [subject.id, subject.name]));
  const byPlacement = new Map(students.map((student, i) => [student.placementId, {...student, number: i + 1}]));
  const destinations = () => groups.filter(group => group.yearId === state.targetId);
  const selectedYear = () => drafts.find(year => year.id === state.targetId);
  const names = student => uiText('yearAdmin.student', {
    number: student.number, name: student.name || uiText('yearAdmin.noName', undefined, yearAdminTextHy), group: groupName(groupById.get(student.groupId))
  }, yearAdminTextHy);
  if (activePlan) {
    state.targetId = activePlan.yearId;
    state.page = 'progress';
  } else if (!selectedYear()) state.targetId = drafts[0]?.id;
  const body = block('year-list');
  let disposed = false;
  let busy = false;
  const live = () => !disposed && current();
  const changed = () => Object.assign(new Error(uiText('yearAdmin.stale', undefined, yearAdminTextHy)), {code: 'preview_stale'});
  const reload = () => button('refresh', uiText('yearAdmin.refresh', undefined, yearAdminTextHy), () => run(refresh), true);

  // Keep only navigation and a batch receipt key between mounts. Student
  // names, choices and reviewed pages stay in this view's memory.
  async function run(operation) {
    if (busy || !live()) return;
    busy = true;
    const controls = [...root.querySelectorAll('button:enabled,input:enabled,select:enabled')];
    for (const field of controls) field.disabled = true;
    root.setAttribute('aria-busy', 'true');
    try {
      await operation();
    } catch (error) {
      if (!live()) return;
      notice(error?.code && error.message ? error.message : uiText('yearAdmin.error', undefined, yearAdminTextHy), 'error');
      if (['preview_stale', 'confirmation_conflict', 'plan_not_ready', 'unfinished_work_unresolved',
        'staging_mismatch', 'setup_already_confirmed'].includes(error?.code)) {
        if (!activePlan) body.replaceChildren(block('year-panel', note(uiText('yearAdmin.stale', undefined, yearAdminTextHy)), reload()));
        else body.firstElementChild.replaceWith(block('year-note', note(uiText('yearAdmin.stale', undefined, yearAdminTextHy)), reload()));
      }
    } finally {
      if (live()) {
        for (const field of controls) field.disabled = false;
        root.removeAttribute('aria-busy');
      }
      busy = false;
    }
  }
  function mutate(action, args, success) {
    return run(async () => {
      const data = await api(action, args);
      if (!live()) return;
      notice(success(data), 'success');
      await refresh();
    });
  }

  function render(page) {
    state.page = page;
    const setup = button('setup', uiText('yearAdmin.setup', undefined, yearAdminTextHy), () => { if (page !== 'setup') render('setup'); }, page !== 'setup');
    const progress = button('progress', uiText('yearAdmin.progress', undefined, yearAdminTextHy), () => { if (page !== 'progress') render('progress'); }, page !== 'progress');
    setup.disabled = Boolean(activePlan);
    // The selected tab is a heading as well as a navigation target. A second
    // click should never clear an in-progress review.
    (page === 'setup' ? setup : progress).setAttribute('aria-current', 'page');
    setup.setAttribute('aria-pressed', String(page === 'setup'));
    progress.setAttribute('aria-pressed', String(page === 'progress'));
    root.replaceChildren(block('year-actions', setup, progress, button('claims', uiText('yearAdmin.claims', undefined, yearAdminTextHy), openClaims, true)), body);
    body.replaceChildren();
    if (activePlan) return resume(activePlan);
    if (page === 'setup') body.append(yearForm());
    if (!drafts.length) {
      if (page === 'progress') body.append(block('year-panel', note(uiText('yearAdmin.needYear', undefined, yearAdminTextHy))));
      return;
    }
    const target = select('target', drafts.map(year => [year.id, year.label]), state.targetId);
    target.addEventListener('change', () => {
      state.targetId = target.value;
      render(page);
    });
    const year = selectedYear();
    body.append(block('year-actions', label(uiText('yearAdmin.year', undefined, yearAdminTextHy), target), note(pair(year.startsOn, year.endsOn))));
    if (page === 'setup') body.append(classForm());
    else edit();
  }

  function yearForm() {
    const name = input('text', 'label');
    const start = input('date', 'start');
    const end = input('date', 'end');
    name.minLength = 4;
    name.maxLength = 32;
    for (const field of [name, start, end]) field.required = true;
    start.addEventListener('change', () => {
      if (!start.value) return;
      end.min = new Date(start.valueAsNumber + 86400000).toISOString().slice(0, 10);
      end.max = new Date(start.valueAsNumber + 400 * 86400000).toISOString().slice(0, 10);
    });
    return form(uiText('yearAdmin.yearTitle', undefined, yearAdminTextHy), () => mutate('setupYear', {
      label: name.value.trim(), startsOn: start.value, endsOn: end.value
    }, year => {
      state.targetId = year.yearId;
      return uiText('yearAdmin.created', undefined, yearAdminTextHy);
    }), note(uiText('yearAdmin.yearHint', undefined, yearAdminTextHy)), block('year-grid', label(uiText('yearAdmin.label', undefined, yearAdminTextHy), name),
      label(uiText('yearAdmin.startsOn', undefined, yearAdminTextHy), start), label(uiText('yearAdmin.endsOn', undefined, yearAdminTextHy), end)), block('year-actions', button('create', uiText('yearAdmin.create', undefined, yearAdminTextHy))));
  }

  function classForm() {
    const grade = select('grade', grades.map(item => [item.id, item.grade]));
    if (grades.some(item => item.id === state.gradeId)) grade.value = state.gradeId;
    const designation = select('designation', ['A','B','C','D','E'].map(letter => [letter, letter]));
    const existing = destinations();
    const sources = block('year-actions');
    const add = button('add-class', uiText('yearAdmin.addClass', undefined, yearAdminTextHy));
    let source;
    function updateSources() {
      state.gradeId = grade.value;
      const target = existing.find(group => group.gradeId === grade.value && group.designation === designation.value);
      const number = grades.find(item => item.id === grade.value)?.grade;
      const eligible = currentGroups.filter(group => group.grade + 1 === number &&
        !existing.some(item => item.sourceClassId === group.id && item.id !== target?.id));
      source = select('source', [['', uiText('yearAdmin.noSource', undefined, yearAdminTextHy)], ...eligible.map(group => [group.id, groupName(group)])],
        target?.sourceClassId || '');
      source.disabled = Boolean(target?.sourceClassId);
      const check = () => { add.disabled = !grade.value || Boolean(target && (!source.value || target.sourceClassId)); };
      source.addEventListener('change', check);
      check();
      sources.replaceChildren(label(uiText('yearAdmin.source', undefined, yearAdminTextHy), source));
    }
    grade.addEventListener('change', updateSources);
    designation.addEventListener('change', updateSources);
    updateSources();
    const display = existing.map(group => element('span', group.sourceClassId
      ? pair(groupName(groupById.get(group.sourceClassId)), groupName(group)) : groupName(group), 'year-tag'));
    return form(uiText('yearAdmin.classTitle', undefined, yearAdminTextHy), () => mutate('setupClass', {
      yearId: state.targetId, gradeId: grade.value, designation: designation.value, sourceClassId: source.value || null
    }, () => uiText('yearAdmin.classSaved', undefined, yearAdminTextHy)), note(uiText('yearAdmin.classHint', undefined, yearAdminTextHy)), display.length
      ? block('year-actions', ...display) : note(uiText('yearAdmin.emptyClasses', undefined, yearAdminTextHy)),
    block('year-grid', label(uiText('yearAdmin.grade', undefined, yearAdminTextHy), grade), label(uiText('yearAdmin.letter', undefined, yearAdminTextHy), designation), sources),
    block('year-actions', add, button('continue', uiText('yearAdmin.progress', undefined, yearAdminTextHy), () => render('progress'), true)));
  }

  function edit() {
    if (!students.length) return body.append(note(uiText('yearAdmin.noRoster', undefined, yearAdminTextHy)));
    if (byPlacement.size !== students.length || new Set(students.map(s => s.id)).size !== students.length ||
        students.some(s => groupById.get(s.groupId)?.yearId !== context.yearId)) {
      return body.append(block('year-panel', note(uiText('yearAdmin.stale', undefined, yearAdminTextHy)), reload()));
    }
    const targets = destinations();
    const continuation = new Map(targets.filter(group => group.sourceClassId).map(group => [group.sourceClassId, group]));
    const roster = [...byPlacement.values()];
    const choices = new Map(roster.map(({placementId, groupId}) => {
      const next = continuation.get(groupId);
      return [placementId, next ? {placementId, outcome: 'promote', targetClassId: next.id, subjectIds: []}
        : {placementId, outcome: 'pending'}];
    }));
    const search = input('search', 'search');
    const all = ['', uiText('yearAdmin.all', undefined, yearAdminTextHy)];
    const grade = select('grade-filter', [all, ...grades.map(item => [item.id, item.grade])]);
    const group = select('group-filter', [all, ...currentGroups.map(item => [item.id, groupName(item)])]);
    const status = select('status-filter', [all, ...outcomes]);
    const list = block('year-list');
    const editor = block('year-panel', element('h3', uiText('yearAdmin.progress', undefined, yearAdminTextHy)), note(uiText('yearAdmin.editHint', undefined, yearAdminTextHy)),
      note(uiText('yearAdmin.deliveryHint', undefined, yearAdminTextHy)), block('year-grid', label(uiText('yearAdmin.search', undefined, yearAdminTextHy), search), label(uiText('yearAdmin.grade', undefined, yearAdminTextHy), grade),
        label(uiText('yearAdmin.group', undefined, yearAdminTextHy), group), label(uiText('yearAdmin.status', undefined, yearAdminTextHy), status)), list);
    const preview = button('preview', uiText('yearAdmin.preview', undefined, yearAdminTextHy), () => {
      const decisions = [...choices.values()];
      const missing = decisions.find(choice => hasDestination(choice.outcome) && !choice.targetClassId);
      if (missing) {
        notice(uiText('yearAdmin.missing', undefined, yearAdminTextHy), 'error');
        search.value = grade.value = group.value = status.value = '';
        paginate(list, roster, paint, roster.indexOf(byPlacement.get(missing.placementId)));
        list.querySelector('select:invalid')?.focus();
        return;
      }
      run(async () => {
        const plan = await api('preview', {yearId: state.targetId, choices: decisions});
        if (!live()) return;
        const rows = await readPlan(plan, choices);
        if (!live()) return;
        review(plan, rows, () => body.replaceChildren(...editorNodes));
      });
    });
    if (!targets.length) editor.prepend(note(uiText('yearAdmin.emptyClasses', undefined, yearAdminTextHy)));
    body.append(editor, block('year-actions', preview));
    const editorNodes = [...body.childNodes];

    function paint(page) {
      const bulk = input('checkbox', 'bulk');
      const boxes = new Map();
      const apply = button('bulk-apply', uiText('yearAdmin.bulkApply', undefined, yearAdminTextHy), () => {
        for (const [student, box] of boxes) {
          if (!box.checked) continue;
          const choice = choices.get(student.placementId);
          choice.outcome = 'promote';
          choice.targetClassId = continuation.get(student.groupId).id;
          choice.subjectIds ??= [];
        }
        filter();
      }, true);
      function update() {
        const count = [...boxes.values()].filter(box => box.checked).length;
        apply.disabled = !count;
        bulk.checked = count > 0 && count === boxes.size;
        bulk.indeterminate = count > 0 && count < boxes.size;
      }
      bulk.addEventListener('change', () => {
        for (const box of boxes.values()) box.checked = bulk.checked;
        update();
      });
      const toolbar = block('year-actions', label(uiText('yearAdmin.bulk', undefined, yearAdminTextHy), bulk), apply);
      list.append(toolbar);
      for (const student of page) {
        const row = element('fieldset');
        row.append(element('legend', names(student)));
        if (continuation.has(student.groupId)) {
          const box = input('checkbox', 'bulk-student');
          box.addEventListener('change', update);
          boxes.set(student, box);
          row.append(label(uiText('yearAdmin.selectStudent', undefined, yearAdminTextHy), box));
        }
        const choice = choices.get(student.placementId);
        const outcome = select('outcome', outcomes, choice.outcome);
        const assignment = block('year-list');
        function renderChoice() {
          assignment.replaceChildren();
          if (!hasDestination(choice.outcome)) return;
          const from = groupById.get(student.groupId);
          const possible = targets.filter(group => choice.outcome === 'transfer' ||
            (choice.outcome === 'repeat' ? group.gradeId === from.gradeId : group.grade === from.grade + 1));
          const destination = select('destination', [['', uiText('yearAdmin.choose', undefined, yearAdminTextHy)], ...possible.map(g => [g.id, groupName(g)])],
            choice.targetClassId || '');
          destination.required = true;
          destination.addEventListener('change', () => { choice.targetClassId = destination.value; });
          assignment.append(label(uiText('yearAdmin.destination', undefined, yearAdminTextHy), destination));
          if (!possible.length) assignment.append(note(uiText('yearAdmin.unavailable', undefined, yearAdminTextHy)));
          const details = element('details');
          const summary = element('summary');
          const count = () => { summary.textContent = uiText('yearAdmin.subjects', {count: choice.subjectIds.length}, yearAdminTextHy); };
          count();
          details.append(summary);
          const options = block('year-grid');
          for (const subject of subjects) {
            const box = input('checkbox', 'subject');
            box.value = subject.id;
            box.checked = choice.subjectIds.includes(subject.id);
            box.addEventListener('change', () => {
              if (box.checked) choice.subjectIds.push(subject.id);
              else choice.subjectIds = choice.subjectIds.filter(id => id !== subject.id);
              count();
            });
            options.append(label(subject.name, box));
          }
          details.append(subjects.length ? options : note(uiText('yearAdmin.noSubjects', undefined, yearAdminTextHy)));
          assignment.append(details);
        }
        outcome.addEventListener('change', () => {
          choice.outcome = outcome.value;
          if (hasDestination(choice.outcome)) {
            choice.targetClassId = choice.outcome === 'promote' ? continuation.get(student.groupId)?.id : undefined;
            choice.subjectIds ??= [];
          } else {
            delete choice.targetClassId;
            delete choice.subjectIds;
          }
          renderChoice();
        });
        renderChoice();
        row.append(block('year-grid', label(uiText('yearAdmin.status', undefined, yearAdminTextHy), outcome), assignment));
        list.append(row);
      }
      if (!boxes.size) toolbar.remove();
      update();
    }
    function filter() {
      const query = search.value.trim().toLocaleLowerCase('hy');
      const filtered = roster.filter(student =>
        (!query || (student.name || '').toLocaleLowerCase('hy').includes(query)) &&
        (!grade.value || groupById.get(student.groupId).gradeId === grade.value) &&
        (!group.value || student.groupId === group.value) &&
        (!status.value || choices.get(student.placementId).outcome === status.value));
      paginate(list, filtered, paint);
    }
    search.addEventListener('input', filter);
    for (const field of [grade, group, status]) field.addEventListener('change', filter);
    filter();
  }

  // Check every server page against both the roster and the submitted choices.
  // A new placement appearing during preview must be reviewed first.
  async function readPlan(plan, choices) {
    if (plan.total !== byPlacement.size || !plan.revision || !plan.planId ||
        (choices && (plan.sourceYearId !== context.yearId || plan.targetYearId !== state.targetId))) throw changed();
    const seen = new Set();
    const rows = [];
    while (rows.length < plan.total) {
      const page = await api('page', {planId: plan.planId, after: rows.at(-1)?.placementId ?? null});
      if (!live()) return;
      if (!Array.isArray(page) || !page.length || rows.length + page.length > plan.total) throw changed();
      for (const row of page) {
        const student = byPlacement.get(row.placementId);
        if (!student || seen.has(row.placementId) || student.id !== row.studentId ||
            student.groupId !== row.sourceClassId || !outcomes.has(row.outcome) ||
            !Array.isArray(row.subjectIds) || row.subjectIds.some(id => !subjectById.has(id)) ||
            (hasDestination(row.outcome)
              ? groupById.get(row.targetClassId)?.yearId !== state.targetId
              : row.targetClassId !== null || row.subjectIds.length)) throw changed();
        if (choices) {
          const choice = choices.get(row.placementId);
          const ids = choice?.subjectIds || [];
          if (!choice || choice.outcome !== row.outcome || (choice.targetClassId ?? null) !== row.targetClassId ||
              ids.length !== row.subjectIds.length || !ids.every(id => row.subjectIds.includes(id))) throw changed();
        }
        seen.add(row.placementId);
        rows.push(row);
      }
    }
    return rows;
  }

  function snapshot(plan) {
    return uiText('yearAdmin.snapshot', {
      source: context.label, target: selectedYear().label, count: plan.total, revision: plan.revision.slice(0, 10)
    }, yearAdminTextHy);
  }

  function decisionSummary(plan, rows) {
    const totals = new Map();
    let pendingSubjects = 0;
    for (const row of rows) {
      totals.set(row.outcome, (totals.get(row.outcome) || 0) + 1);
      pendingSubjects += row.subjectIds.length;
    }
    const counts = block('year-actions');
    for (const [key, label] of outcomes) {
      const count = totals.get(key) ?? 0;
      if (plan.outcomes && count !== (plan.outcomes[key] ?? 0)) throw changed();
      counts.append(element('span', uiText('yearAdmin.count', {label, count}, yearAdminTextHy), 'year-tag'));
    }
    const box = block('year-panel', element('h3', uiText('yearAdmin.review', undefined, yearAdminTextHy)), note(snapshot(plan)), counts);
    if (plan.pendingSubjects != null && plan.pendingSubjects !== pendingSubjects) throw changed();
    if (totals.has('pending')) box.append(element('p', uiText('yearAdmin.pendingWarning', {count: totals.get('pending')}, yearAdminTextHy), 'year-note'));
    box.append(element('p', uiText('yearAdmin.waiting', {count: pendingSubjects}, yearAdminTextHy)), note(uiText('yearAdmin.deliveryHint', undefined, yearAdminTextHy)));
    const list = block('year-list');
    paginate(list, rows, page => {
      for (const row of page) {
        const student = byPlacement.get(row.placementId);
        const target = groupById.get(row.targetClassId);
        const line = block('year-row', element('strong', names(student)), element('span',
          target ? pair(outcomes.get(row.outcome), groupName(target)) : outcomes.get(row.outcome)));
        if (target) line.append(note(row.subjectIds.length
          ? uiText('yearAdmin.subjectList', {subjects: row.subjectIds.map(id => subjectById.get(id)).join(', ')}, yearAdminTextHy) : uiText('yearAdmin.none', undefined, yearAdminTextHy)));
        list.append(line);
      }
    });
    box.append(list);
    return box;
  }

  function review(plan, rows, revise) {
    const box = decisionSummary(plan, rows);
    const preserve = input('checkbox', 'preserve');
    const confirm = button('confirm', uiText('yearAdmin.confirm', undefined, yearAdminTextHy), () => {
      if (plan.unfinished && !preserve.checked) return;
      mutate('confirm', {planId: plan.planId, revision: plan.revision, preserveUnfinished: preserve.checked},
        () => uiText('yearAdmin.confirmed', undefined, yearAdminTextHy));
    });
    if (plan.unfinished > 0) {
      box.append(block('year-note', element('p', uiText('yearAdmin.unfinished', {count: plan.unfinished}, yearAdminTextHy)), label(uiText('yearAdmin.preserve', undefined, yearAdminTextHy), preserve)));
      requireCheck(preserve, confirm);
    }
    box.append(block('year-actions', button('revise', uiText('yearAdmin.revise', undefined, yearAdminTextHy), revise, true), confirm));
    body.replaceChildren(box);
    box.querySelector('h3').tabIndex = -1;
    box.querySelector('h3').focus();
  }

  function resume(plan) {
    const {planId, revision, total, processed} = plan;
    if (!selectedYear() || !['confirmed', 'staged'].includes(plan.status)) {
      body.append(block('year-panel', note(uiText('yearAdmin.stale', undefined, yearAdminTextHy)), reload()));
      return;
    }
    const progress = block('year-panel', element('h3', uiText('yearAdmin.stageTitle', undefined, yearAdminTextHy)), note(snapshot(plan)),
      element('p', uiText('yearAdmin.done', {processed, total}, yearAdminTextHy)));
    const inspect = button('inspect', uiText('yearAdmin.inspect', undefined, yearAdminTextHy), () => run(async () => {
      const rows = await readPlan(plan);
      if (live()) inspect.replaceWith(decisionSummary(plan, rows));
    }), true);
    progress.append(inspect);
    if (plan.preserveUnfinished) progress.append(note(uiText('yearAdmin.preserved', undefined, yearAdminTextHy)));
    if (plan.status === 'confirmed') {
      // Retain the request id when the response is lost. A replay retrieves
      // the same receipt. Only a successful receipt starts a fresh batch.
      const stage = button('stage', state.batch?.planId === planId ? uiText('yearAdmin.retry', undefined, yearAdminTextHy) : uiText('yearAdmin.stage', undefined, yearAdminTextHy), () => {
        if (state.batch?.planId !== planId) state.batch = {planId, requestId: crypto.randomUUID()};
        stage.textContent = uiText('yearAdmin.retry', undefined, yearAdminTextHy);
        mutate('stage', {...state.batch, limit: 100}, result => {
          delete state.batch;
          return uiText('yearAdmin.staged', {count: result.processed}, yearAdminTextHy);
        });
      });
      progress.append(note(uiText('yearAdmin.stageHint', undefined, yearAdminTextHy)), block('year-actions', stage, reload()));
    } else if (processed === total && total > 0) {
      const agree = input('checkbox', 'activation-check');
      const activate = button('activate', uiText('yearAdmin.activate', undefined, yearAdminTextHy), () => {
        if (!agree.checked) return;
        mutate('activate', {planId, revision}, () => {
          delete state.batch;
          state.page = 'setup';
          return uiText('yearAdmin.activated', undefined, yearAdminTextHy);
        });
      });
      requireCheck(agree, activate);
      progress.append(note(uiText('yearAdmin.ready', undefined, yearAdminTextHy)), label(uiText('yearAdmin.activationCheck', {source: context.label, target: selectedYear().label}, yearAdminTextHy), agree),
        block('year-actions', activate));
    } else progress.append(note(uiText('yearAdmin.stale', undefined, yearAdminTextHy)), reload());

    const acknowledge = input('checkbox', 'withdraw-check');
    const withdraw = button('withdraw', uiText('yearAdmin.withdraw', undefined, yearAdminTextHy), () => {
      if (!acknowledge.checked) return;
      mutate('withdraw', {planId}, () => {
        delete state.batch;
        return uiText('yearAdmin.withdrawn', undefined, yearAdminTextHy);
      });
    }, true);
    requireCheck(acknowledge, withdraw);
    body.append(progress, block('year-panel', note(uiText('yearAdmin.cancelHint', undefined, yearAdminTextHy)), label(uiText('yearAdmin.withdrawCheck', undefined, yearAdminTextHy), acknowledge),
      block('year-actions', withdraw)));
  }

  render(state.page === 'progress' ? 'progress' : 'setup');
  return () => { disposed = true; root.removeAttribute('aria-busy'); };
}
