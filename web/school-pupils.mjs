import {numericDate} from './local-dates.mjs';
import {uiText} from './interface-locale.mjs';
import {adminTextHy} from './admin-copy.hy.mjs';

// The Pupils page: where each pupil is this year, where each goes next year, and moves between schools.
// The server decides who may do any of this; the page only asks and explains.
const $ = (id) => document.getElementById(id);
function make(tag, {dataset, ...props} = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  Object.assign(node.dataset, dataset);
  node.append(...children.filter(Boolean));
  return node;
}
// Refusals of the service, in the reader's words.
const refusalText = {
  school_place_changed: uiText('admin.school_pupils.refused.changed', undefined, adminTextHy), school_year_still_open: uiText('admin.school_pupils.refused.stillOpen', undefined, adminTextHy), school_change_busy: uiText('admin.school_pupils.refused.busy', undefined, adminTextHy),
  school_transfer_school_unknown: uiText('admin.school_pupils.refused.schoolUnknown', undefined, adminTextHy), school_transfer_already_offered: uiText('admin.school_pupils.refused.alreadyOffered', undefined, adminTextHy),
  school_transfer_second_admin_required: uiText('admin.school_pupils.refused.secondAdmin', undefined, adminTextHy), school_place_work_started: uiText('admin.school_pupils.refused.workStarted', undefined, adminTextHy),
  school_transfer_unavailable: uiText('admin.school_pupils.refused.offerGone', undefined, adminTextHy),
};

const closedOffer = {accepted: uiText('admin.school_pupils.outgoing.accepted', undefined, adminTextHy), declined: uiText('admin.school_pupils.outgoing.declined', undefined, adminTextHy), cancelled: uiText('admin.school_pupils.outgoing.cancelled', undefined, adminTextHy), expired: uiText('admin.school_pupils.outgoing.expired', undefined, adminTextHy)};

export function createSchoolPupils({invoke, act, message, busy, refusal, waitMessage, onYears, onMoved, onOffers}) {
  let school = '', years = [], yearId = '', data = null, offers = null, query = '', chosenClass = '', shown = 30, version = 0, offerVersion = 0, editing = '', known = false, plan = null;
  const edits = new Map(), opened = new Set();

  const running = () => years.find((year) => year.status === 'active' && year.starts_on <= day() && day() <= year.ends_on);
  const draft = () => years.find((year) => year.status === 'draft');
  const day = () => new Date().toISOString().slice(0, 10);
  const grade = (id) => data?.grades.find((item) => item.id === id);
  const className = (gradeId, label) => {
    const found = grade(gradeId);
    return !found ? '' : label ? `${found.number}${label}` : found.label;
  };
  // A grade the pupil was in last year, or has already worked in, needs a decision: start the course again, or carry on.
  const mayStartAgain = (pupil, value) => Boolean(value) && (value === pupil.fromGradeId || (pupil.earlierGradeIds ?? []).includes(value));
  // What is saved stays as it is. A newly chosen repeat of last year starts again unless the school says otherwise.
  const startsAgain = (pupil, value) => mayStartAgain(pupil, value) && (value === pupil.gradeId ? pupil.startAgain === true : value === pupil.fromGradeId);
  const saved = (pupil) => {
    const value = pupil.outcome === 'leaving' ? 'leaving' : pupil.outcome ? pupil.gradeId : '';
    return {value, classLabel: pupil.outcome ? pupil.classLabel : '', startAgain: startsAgain(pupil, value)};
  };
  const chosen = (pupil) => edits.get(pupil.membershipId) ?? saved(pupil);
  const changed = (pupil) => {
    const now = chosen(pupil), before = saved(pupil);
    return now.value !== before.value || now.startAgain !== before.startAgain || (now.value && now.value !== 'leaving' && now.classLabel.trim().toUpperCase() !== before.classLabel);
  };
  const undecided = () => data.pupils.filter((pupil) => !pupil.outcome).length;
  function reset() { ++version; data = null; editing = ''; edits.clear(); opened.clear(); chosenClass = ''; shown = 30; $('pupilsList').replaceChildren(); $('pupilsClasses').replaceChildren(); $('pupilsClasses').hidden = true; }
  function forget() {
    reset(); ++offerVersion;
    school = ''; years = []; yearId = ''; offers = null; query = ''; known = false; plan = null;
    $('pupilsYears').replaceChildren(); $('pupilsSearch').value = ''; $('pupilsSearchField').hidden = true;
    renderOffers();
  }
  const explain = async (error, fallback) => {
    const known = refusalText[await refusal(error)];
    return waitMessage(error) ?? known ?? fallback;
  };

  async function load({keep = false} = {}) {
    const mine = ++version, wanted = yearId, asked = school;
    if (!keep) { edits.clear(); editing = ''; data = null; }
    renderTabs();
    if (!wanted) { $('pupilsList').replaceChildren(); message('pupilsMessage', known ? uiText('admin.school_pupils.noYear', undefined, adminTextHy) : ''); return; }
    if (!data) { $('pupilsList').replaceChildren(); message('pupilsMessage', uiText('admin.school_pupils.loading', undefined, adminTextHy)); }
    $('refreshPupilsBtn').hidden = true;
    const {data: reply, error} = await invoke({action: 'pupils', schoolId: asked, yearId: wanted});
    if (mine !== version) return;
    if (error || !Array.isArray(reply?.list?.pupils)) {
      $('refreshPupilsBtn').hidden = false;
      return message('pupilsMessage', waitMessage(error) ?? uiText('admin.school_pupils.loadFailed', undefined, adminTextHy), true);
    }
    const before = new Map((data?.pupils ?? []).map((pupil) => [pupil.membershipId, pupil.version]));
    data = reply.list;
    if (data.year.status === 'draft') plan = {id: wanted, total: data.pupils.length, done: data.pupils.length - undecided()};
    // Unsaved choices survive a reload, except where someone else has decided meanwhile.
    for (const pupil of data.pupils) if (before.get(pupil.membershipId) !== pupil.version) edits.delete(pupil.membershipId);
    if (!keep) message('pupilsMessage', '');
    render();
    onYears();
  }

  async function loadOffers() {
    const mine = ++offerVersion, asked = school;
    if (!asked) return;
    const {data: reply, error} = await invoke({action: 'transfers', schoolId: asked});
    if (mine !== offerVersion) return;
    offers = error || !reply?.transfers ? null : reply.transfers;
    renderOffers();
    onOffers();
  }

  function renderTabs() {
    const now = running(), next = draft(), tabs = $('pupilsYears');
    tabs.hidden = !next || !now;
    if (tabs.hidden) return tabs.replaceChildren();
    tabs.replaceChildren(...[[now, uiText('admin.school_pupils.thisYear', undefined, adminTextHy)], [next, uiText('admin.school_pupils.nextYear', undefined, adminTextHy)]].map(([year, name]) => {
      const button = make('button', {type: 'button', className: 'ghost', textContent: `${name} · ${year.label}`});
      button.setAttribute('aria-pressed', String(year.id === yearId));
      button.addEventListener('click', () => show(year.id));
      return button;
    }));
  }

  const dirty = () => Boolean(data) && data.pupils.some(changed);
  function show(id) {
    if (id === yearId) return;
    if (dirty()) return message('pupilsMessage', uiText('admin.school_pupils.saveFirst', undefined, adminTextHy), true);
    reset(); yearId = id;
    return load();
  }

  // A year that has started can still have pupils nobody decided about: they keep the same choice.
  const planned = (pupil) => data.year.status === 'draft' || (!pupil.outcome && !pupil.gradeId && Boolean(pupil.fromGradeId));
  function groups() {
    const found = new Map(), wanted = query.trim().toLocaleLowerCase();
    for (const pupil of data.pupils) {
      if (wanted && !pupil.name.toLocaleLowerCase().includes(wanted)) continue;
      const plan = planned(pupil), gradeId = plan ? pupil.fromGradeId : pupil.gradeId, label = plan ? pupil.fromLabel : pupil.classLabel;
      const key = `${plan ? 'plan' : 'now'}:${gradeId ?? ''}:${gradeId ? label : ''}`;
      if (!found.has(key)) found.set(key, {key, plan, gradeId, label, number: grade(gradeId)?.number ?? 0, pupils: []});
      found.get(key).pupils.push(pupil);
    }
    // Pupils without a class come first: they are the ones that need a decision.
    return [...found.values()].sort((a, b) => Number(b.plan) - Number(a.plan) || a.number - b.number || a.label.localeCompare(b.label));
  }

  // This year's pupils stand in one list. A class, or a name, makes it shorter.
  const classKey = (group) => group.gradeId ? group.key : 'none';
  function renderClassFilter(all) {
    const box = $('pupilsClasses'), total = all.reduce((sum, group) => sum + group.pupils.length, 0);
    const choices = [['', uiText('admin.school_pupils.allClasses', {count: String(total)}, adminTextHy)],
      ...all.map((group) => [classKey(group), `${groupName(group)} · ${group.pupils.length}`])];
    box.hidden = all.length < 2 && !chosenClass;
    const choose = (key) => { chosenClass = key; shown = 30; render(); };
    if (box.hidden) return box.replaceChildren();
    if (choices.length > 9) {
      const select = make('select', {}, ...choices.map(([key, text]) => new Option(text, key)));
      select.setAttribute('aria-label', uiText('admin.school_pupils.classFilter', undefined, adminTextHy));
      select.value = chosenClass;
      select.addEventListener('change', () => { choose(select.value); box.querySelector('select')?.focus(); });
      return box.replaceChildren(select);
    }
    box.replaceChildren(...choices.map(([key, text], index) => {
      const button = make('button', {type: 'button', className: 'ghost', textContent: text});
      button.setAttribute('aria-pressed', String(key === chosenClass));
      button.addEventListener('click', () => { choose(key); box.children[index]?.focus(); });
      return button;
    }));
  }
  const groupName = (group) => group.gradeId ? className(group.gradeId, group.label) : uiText('admin.school_pupils.noClass', undefined, adminTextHy);
  function currentCard(all) {
    const open = all.filter((group) => !chosenClass || classKey(group) === chosenClass);
    const rows = open.flatMap((group) => group.pupils.map((pupil) => [pupil, groupName(group)]));
    if (!rows.length) return null;
    const list = make('ul', {className: 'sa-rows sa-pupils'}, ...rows.slice(0, shown).map(([pupil, place]) => currentRow(pupil, place)));
    const card = make('section', {className: 'card sa-card', dataset: {testid: 'pupils-list'}}, list);
    card.setAttribute('aria-labelledby', 'pupilsTitle');
    card.append(make('p', {className: 'sa-muted', textContent: uiText('admin.school_pupils.shown', {shown: String(Math.min(shown, rows.length)), total: String(rows.length)}, adminTextHy)}));
    if (rows.length > shown) {
      const from = shown, more = make('button', {type: 'button', className: 'ghost', textContent: uiText('admin.school_pupils.more', {count: String(Math.min(30, rows.length - shown))}, adminTextHy)});
      more.addEventListener('click', () => { shown += 30; render(); document.querySelectorAll('.sa-pupils > li')[from]?.querySelector('button')?.focus(); });
      card.append(more);
    }
    return card;
  }

  function render() {
    const planning = data.year.status === 'draft', every = groups(), all = every.filter((group) => group.plan), now = every.filter((group) => !group.plan);
    // A chosen class that has just lost its last pupil would leave an empty page.
    if (chosenClass && !query && !now.some((group) => classKey(group) === chosenClass)) chosenClass = '';
    renderClassFilter(now);
    $('pupilsSearchField').hidden = data.pupils.length < 9;
    if (!data.pupils.length) { $('pupilsList').replaceChildren(); return message('pupilsMessage', uiText('admin.school_pupils.none', undefined, adminTextHy)); }
    const intro = planning ? make('p', {className: 'sa-muted', textContent: uiText('admin.school_pupils.planIntro', {total: String(data.pupils.length), done: String(data.pupils.length - undecided())}, adminTextHy), dataset: {testid: 'pupils-progress'}}) : null;
    const gap = planning ? missingProgramme() : null;
    $('pupilsList').replaceChildren(...[intro, gap, ...all.map((group, index) => groupCard(group, all.length === 1 || Boolean(query) || (!opened.size && index === 0))), now.length ? currentCard(now) : null].filter(Boolean));
    if (query && !$('pupilsList').querySelector('[data-testid=pupils-list],[data-testid=pupils-group]')) message('pupilsMessage', uiText('admin.school_pupils.noMatch', undefined, adminTextHy));
    else if ($('pupilsMessage').textContent === uiText('admin.school_pupils.noMatch', undefined, adminTextHy)) message('pupilsMessage', '');
  }

  // Said once and before the year starts: moving up works, but there is nothing to open in that grade yet.
  function missingProgramme() {
    const names = [...new Set(data.pupils.map((pupil) => chosen(pupil).value).filter((value) => value && value !== 'leaving' && !grade(value)?.ready))]
      .map(grade).filter(Boolean).sort((a, b) => a.number - b.number).map((item) => item.label);
    if (!names.length) return null;
    const box = make('section', {className: 'card sa-card sa-attention', dataset: {testid: 'pupils-no-programme'}});
    box.append(make('h2', {textContent: uiText('admin.school_pupils.noProgrammeTitle', {grades: String(names.join(', '))}, adminTextHy)}), make('p', {textContent: uiText('admin.school_pupils.noProgramme', undefined, adminTextHy)}));
    return box;
  }

  function groupCard(group, open) {
    const title = groupName(group);
    const done = group.pupils.filter((pupil) => pupil.outcome).length;
    const fold = make('details', {className: 'sa-fold', open: open || opened.has(group.key), dataset: {testid: 'pupils-group'}});
    fold.append(make('summary', {textContent: uiText('admin.school_pupils.groupPlan', {name: String(title), count: String(group.pupils.length), done: String(done)}, adminTextHy)}));
    fold.addEventListener('toggle', () => { opened[fold.open ? 'add' : 'delete'](group.key); });
    if (fold.open) opened.add(group.key);
    const body = make('div', {className: 'sa-fold-body'}), list = make('ul', {className: 'sa-rows'});
    const status = make('p', {className: 'message'}); status.setAttribute('role', 'status');
    const save = make('button', {type: 'button', textContent: uiText('admin.school_pupils.save', undefined, adminTextHy)});
    const refresh = () => { save.disabled = !group.pupils.some(changed); };
    const rows = group.pupils.map((pupil) => planRow(pupil, refresh));
    const up = data.grades.find((item) => item.number === group.number + 1);
    if (group.gradeId && up && group.pupils.some((pupil) => !chosen(pupil).value)) {
      const all = make('button', {type: 'button', className: 'ghost', textContent: uiText('admin.school_pupils.moveAll', {grade: String(up.label)}, adminTextHy)});
      all.addEventListener('click', () => {
        for (const pupil of group.pupils) if (!chosen(pupil).value) edits.set(pupil.membershipId, {value: up.id, classLabel: group.label, startAgain: startsAgain(pupil, up.id)});
        render();
        [...document.querySelectorAll('[data-pupil-group]')].find((node) => node.dataset.pupilGroup === group.key)?.focus();
      });
      body.append(make('div', {className: 'sa-actions'}, all));
    }
    save.dataset.pupilGroup = group.key;
    save.addEventListener('click', () => act(async (signedIn) => {
      const list = group.pupils.filter(changed);
      busy(save, true, uiText('admin.school_pupils.saving', undefined, adminTextHy));
      const {error} = await invoke({action: 'place', schoolId: school, yearId, changes: list.map((pupil) => change(pupil, chosen(pupil)))});
      if (!signedIn()) return;
      busy(save, false, '');
      if (!error) for (const pupil of list) edits.delete(pupil.membershipId);
      const text = error ? await explain(error, uiText('admin.school_pupils.saveFailed', undefined, adminTextHy)) : uiText('admin.school_pupils.saved', {count: String(list.length)}, adminTextHy);
      if (!error || await refusal(error) === 'school_place_changed') await load({keep: true});
      if (signedIn()) message('pupilsMessage', text, Boolean(error));
      if (error) { status.textContent = text; status.classList.add('is-error'); }
    }));
    refresh();
    list.append(...rows);
    body.append(list, make('div', {className: 'sa-actions'}, save), status);
    fold.append(body);
    return fold;
  }

  const change = (pupil, now) => ({membershipId: pupil.membershipId, version: pupil.version,
    outcome: !now.value ? null : now.value === 'leaving' ? 'leaving' : 'grade',
    ...(now.value && now.value !== 'leaving' ? {gradeId: now.value, classLabel: now.classLabel.trim(), startAgain: now.startAgain} : {})});

  const letterInput = (pupil, value) => {
    const input = make('input', {type: 'text', maxLength: 12, value, autocomplete: 'off', placeholder: uiText('admin.school_pupils.letterExample', undefined, adminTextHy)});
    input.setAttribute('aria-label', uiText('admin.school_pupils.letterFor', {name: String(pupil.name)}, adminTextHy));
    return input;
  };

  // The question appears under the grade it belongs to, and says what each answer does to the pupil's work.
  function repeatChoice(pupil, select, startAgain, changedChoice) {
    const group = `repeat-${pupil.membershipId}`;
    const box = make('fieldset', {className: 'sa-repeat', dataset: {testid: 'pupil-repeat-choice'}},
      make('legend', {id: group, textContent: uiText('admin.school_pupils.repeat.question', undefined, adminTextHy)}));
    const option = (again, title, effect) => {
      const input = make('input', {type: 'radio', name: group, checked: again === startAgain});
      input.addEventListener('change', changedChoice);
      box.append(make('label', {}, input, make('span', {}, make('strong', {textContent: title}), make('span', {textContent: effect}))));
      return input;
    };
    const again = option(true, uiText('admin.school_pupils.repeat.again', undefined, adminTextHy), uiText('admin.school_pupils.repeat.againEffect', undefined, adminTextHy));
    const carryOn = option(false, uiText('admin.school_pupils.repeat.carryOn', undefined, adminTextHy), uiText('admin.school_pupils.repeat.carryOnEffect', undefined, adminTextHy));
    const show = () => {
      box.hidden = !mayStartAgain(pupil, select.value);
      select[box.hidden ? 'removeAttribute' : 'setAttribute']('aria-describedby', group);
    };
    select.addEventListener('change', () => {
      again.checked = startsAgain(pupil, select.value); carryOn.checked = !again.checked;
      show();
    });
    show();
    return {box, startAgain: () => !box.hidden && again.checked};
  }

  function planRow(pupil, refresh) {
    const now = chosen(pupil), select = document.createElement('select'), from = grade(pupil.fromGradeId);
    select.setAttribute('aria-label', uiText('admin.school_pupils.nextFor', {name: String(pupil.name)}, adminTextHy));
    select.add(new Option(uiText('admin.school_pupils.undecided', undefined, adminTextHy), ''));
    const usual = from ? data.grades.filter((item) => item.number === from.number + 1 || item.number === from.number).sort((a, b) => b.number - a.number) : [];
    for (const item of usual) select.add(new Option(item.number === from.number ? uiText('admin.school_pupils.stays', {grade: String(item.label)}, adminTextHy) : uiText('admin.school_pupils.goesUp', {grade: String(item.label)}, adminTextHy), item.id));
    const mayLeave = data.year.status === 'draft';
    if (from && mayLeave) select.add(new Option(uiText('admin.school_pupils.leaving', undefined, adminTextHy), 'leaving'));
    const rest = document.createElement('optgroup'); rest.label = uiText('admin.school_pupils.otherGrades', undefined, adminTextHy);
    for (const item of data.grades) if (!usual.includes(item)) rest.append(new Option(item.label, item.id));
    select.append(rest);
    if (!from && mayLeave) select.add(new Option(uiText('admin.school_pupils.leaving', undefined, adminTextHy), 'leaving'));
    select.value = now.value;
    const letter = letterInput(pupil, now.classLabel);
    const update = () => {
      letter.hidden = !select.value || select.value === 'leaving';
      edits.set(pupil.membershipId, {value: select.value, classLabel: letter.hidden ? '' : letter.value, startAgain: repeat.startAgain()});
      if (!changed(pupil)) edits.delete(pupil.membershipId);
      refresh();
    };
    letter.hidden = !now.value || now.value === 'leaving';
    const repeat = repeatChoice(pupil, select, now.startAgain, update);
    select.addEventListener('change', () => {
      if (select.value && select.value !== 'leaving' && !letter.value) letter.value = pupil.fromLabel;
      update();
    });
    letter.addEventListener('input', update);
    return make('li', {className: 'sa-plan', dataset: {testid: 'pupil-plan'}}, make('strong', {textContent: pupil.name}), select, letter, repeat.box);
  }

  function currentRow(pupil, place) {
    const item = make('li', {dataset: {testid: 'pupil-row'}}), open = editing === pupil.membershipId;
    const button = make('button', {type: 'button', className: 'ghost', textContent: open ? uiText('admin.school_pupils.close', undefined, adminTextHy) : uiText('admin.school_pupils.change', undefined, adminTextHy)});
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? uiText('admin.school_pupils.closeFor', {name: String(pupil.name)}, adminTextHy) : uiText('admin.school_pupils.changeFor', {name: String(pupil.name)}, adminTextHy));
    button.dataset.pupil = pupil.membershipId;
    button.addEventListener('click', () => {
      editing = open ? '' : pupil.membershipId;
      render();
      document.querySelector(`[data-pupil="${pupil.membershipId}"]`)?.focus();
    });
    const notes = [startsAgain(pupil, pupil.gradeId) && uiText('admin.school_pupils.repeat.noted', undefined, adminTextHy), !pupil.active && uiText('admin.school_pupils.suspended', undefined, adminTextHy), pupil.transferOffered && uiText('admin.school_pupils.offered', undefined, adminTextHy)].filter(Boolean).join(' · ');
    item.append(make('div', {className: 'sa-row'}, make('div', {}, make('strong', {textContent: pupil.name}), notes && make('span', {textContent: notes})), make('span', {className: 'sa-place', textContent: place}), button));
    if (open) item.append(editor(pupil));
    return item;
  }

  function editor(pupil) {
    const box = make('div', {className: 'sa-edit', dataset: {testid: 'pupil-editor'}}), status = make('p', {className: 'message'});
    status.setAttribute('role', 'status');
    const fail = async (error, fallback) => { status.textContent = await explain(error, fallback); status.classList.add('is-error'); };
    const form = make('form', {className: 'sa-form'}), select = document.createElement('select'), letter = letterInput(pupil, pupil.classLabel);
    select.required = true;
    select.add(new Option(uiText('admin.school_pupils.chooseGrade', undefined, adminTextHy), ''));
    for (const item of data.grades) select.add(new Option(item.label, item.id));
    select.value = pupil.gradeId ?? '';
    letter.removeAttribute('aria-label');
    const repeat = repeatChoice(pupil, select, startsAgain(pupil, select.value));
    const save = make('button', {type: 'submit', textContent: uiText('admin.school_pupils.save', undefined, adminTextHy)});
    form.append(make('label', {className: 'form-field'}, make('span', {textContent: uiText('admin.school_pupils.grade', undefined, adminTextHy)}), select),
      make('label', {className: 'form-field'}, make('span', {textContent: uiText('admin.school_pupils.letter', undefined, adminTextHy)}), letter), repeat.box, make('div', {className: 'sa-actions sa-form-wide'}, save));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void act(async (signedIn) => {
        busy(save, true, uiText('admin.school_pupils.saving', undefined, adminTextHy));
        const {error} = await invoke({action: 'place', schoolId: school, yearId,
          changes: [change(pupil, {value: select.value, classLabel: letter.value, startAgain: repeat.startAgain()})]});
        if (!signedIn()) return;
        busy(save, false, '');
        if (error) return fail(error, uiText('admin.school_pupils.saveFailed', undefined, adminTextHy));
        editing = '';
        await load({keep: true});
        if (signedIn()) message('pupilsMessage', uiText('admin.school_pupils.savedOne', {name: String(pupil.name)}, adminTextHy));
      });
    });

    const leave = make('button', {type: 'button', className: 'ghost sa-link', textContent: uiText('admin.school_pupils.endAccess', undefined, adminTextHy)});
    const send = make('button', {type: 'button', className: 'ghost sa-link', textContent: uiText('admin.school_pupils.sendAway', undefined, adminTextHy)});
    const extra = make('div', {});
    leave.addEventListener('click', () => {
      const confirm = make('button', {type: 'button', className: 'ghost danger-ghost', textContent: uiText('admin.school_pupils.endAccessConfirm', undefined, adminTextHy)});
      confirm.addEventListener('click', () => act(async (signedIn) => {
        busy(confirm, true, uiText('admin.school_pupils.saving', undefined, adminTextHy));
        const {error} = await invoke({action: 'end_membership', membershipId: pupil.membershipId, reason: 'withdrawn'}, 'manage-institutional-membership');
        if (!signedIn()) return;
        busy(confirm, false, '');
        if (error) return fail(error, uiText('admin.school_pupils.saveFailed', undefined, adminTextHy));
        editing = '';
        await load({keep: true});
        if (!signedIn()) return;
        message('pupilsMessage', uiText('admin.school_pupils.ended', {name: String(pupil.name)}, adminTextHy));
        onMoved();
      }));
      extra.replaceChildren(make('p', {textContent: uiText('admin.school_pupils.endAccessNote', {name: String(pupil.name)}, adminTextHy)}), make('div', {className: 'sa-actions'}, confirm));
      confirm.focus();
    });
    send.addEventListener('click', () => {
      const offer = make('form', {className: 'sa-form'}), code = make('input', {type: 'text', required: true, maxLength: 64, autocomplete: 'off'});
      const submit = make('button', {type: 'submit', textContent: uiText('admin.school_pupils.offer', undefined, adminTextHy)});
      offer.append(make('p', {className: 'sa-form-wide', textContent: uiText('admin.school_pupils.offerNote', undefined, adminTextHy)}),
        make('label', {className: 'form-field sa-form-wide'}, make('span', {textContent: uiText('admin.school_pupils.schoolCode', undefined, adminTextHy)}), code), make('div', {className: 'sa-actions sa-form-wide'}, submit));
      offer.addEventListener('submit', (event) => {
        event.preventDefault();
        void act(async (signedIn) => {
          busy(submit, true, uiText('admin.school_pupils.saving', undefined, adminTextHy));
          const {data: reply, error} = await invoke({action: 'offer_transfer', schoolId: school, membershipId: pupil.membershipId, schoolCode: code.value.trim()});
          if (!signedIn()) return;
          busy(submit, false, '');
          if (error || !reply?.transfer) return fail(error, uiText('admin.school_pupils.saveFailed', undefined, adminTextHy));
          editing = '';
          await Promise.all([load({keep: true}), loadOffers()]);
          if (!signedIn()) return;
          message('pupilsMessage', uiText('admin.school_pupils.offerMade', {name: String(pupil.name), school: String(reply.transfer.schoolName)}, adminTextHy));
          $('transfersPanel').querySelector('h2')?.focus();
        });
      });
      extra.replaceChildren(offer);
      code.focus();
    });
    box.append(form, make('div', {className: 'sa-actions'}, !pupil.transferOffered && send, leave), extra, status);
    return box;
  }

  function spacedCode(value) { return `${value.slice(0, 5)}-${value.slice(5)}`; }
  function renderOffers() {
    const panel = $('transfersPanel'), incoming = offers?.incoming ?? [], outgoing = offers?.outgoing ?? [];
    panel.hidden = !incoming.length && !outgoing.length;
    const closeOffer = (offer, label) => {
      const button = make('button', {type: 'button', className: 'ghost sa-link', textContent: label});
      button.addEventListener('click', () => act(async (signedIn) => {
        busy(button, true, uiText('admin.school_pupils.saving', undefined, adminTextHy));
        const {error} = await invoke({action: 'close_transfer', schoolId: school, transferId: offer.id});
        if (!signedIn()) return;
        const text = error ? await explain(error, uiText('admin.school_pupils.saveFailed', undefined, adminTextHy)) : uiText('admin.school_pupils.offerClosed', undefined, adminTextHy);
        await Promise.all([loadOffers(), data ? load({keep: true}) : null]);
        if (signedIn()) message('transfersMessage', text, Boolean(error));
      }));
      return button;
    };
    $('transfersIn').replaceChildren(...incoming.map((offer) => {
      const code = make('input', {type: 'text', required: true, maxLength: 32, autocomplete: 'off'});
      const accept = make('button', {type: 'submit', textContent: uiText('admin.school_pupils.accept', undefined, adminTextHy)}), status = make('p', {className: 'message sa-form-wide'});
      status.setAttribute('role', 'status');
      const form = make('form', {className: 'sa-form'}, make('label', {className: 'form-field sa-form-wide'}, make('span', {textContent: uiText('admin.school_pupils.offerCode', undefined, adminTextHy)}), code),
        make('div', {className: 'sa-actions sa-form-wide'}, accept, closeOffer(offer, uiText('admin.school_pupils.decline', undefined, adminTextHy))), status);
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        void act(async (signedIn) => {
          busy(accept, true, uiText('admin.school_pupils.saving', undefined, adminTextHy));
          const {data: reply, error} = await invoke({action: 'accept_transfer', schoolId: school, transferId: offer.id, reference: code.value});
          if (!signedIn()) return;
          busy(accept, false, '');
          if (reply?.transfer?.accepted) {
            await Promise.all([loadOffers(), load()]);
            if (!signedIn()) return;
            message('pupilsMessage', uiText('admin.school_pupils.arrived', {name: String(reply.transfer.pupilName)}, adminTextHy));
            $('pupilsTitle').focus();
            return onMoved();
          }
          const open = reply?.transfer?.open, text = reply?.transfer ? (open ? uiText('admin.school_pupils.wrongCode', undefined, adminTextHy) : uiText('admin.school_pupils.offerStopped', undefined, adminTextHy)) : await explain(error, uiText('admin.school_pupils.saveFailed', undefined, adminTextHy));
          if (reply?.transfer && !open) { await loadOffers(); if (signedIn()) message('pupilsMessage', text, true); return; }
          status.textContent = text; status.classList.add('is-error');
        });
      });
      return make('li', {dataset: {testid: 'transfer-in'}}, make('strong', {textContent: uiText('admin.school_pupils.incoming', {school: String(offer.schoolName)}, adminTextHy)}),
        make('p', {className: 'sa-muted', textContent: uiText('admin.school_pupils.incomingNote', {date: String(numericDate(offer.expiresAt) ?? '—')}, adminTextHy)}), form);
    }));
    $('transfersOut').replaceChildren(...outgoing.map((offer) => {
      const waiting = offer.status === 'offered', item = make('li', {dataset: {testid: 'transfer-out'}});
      item.append(make('strong', {textContent: `${offer.pupilName} → ${offer.schoolName}`}));
      if (waiting) item.append(make('p', {}, uiText('admin.school_pupils.offerCodeLine', undefined, adminTextHy), ' ', make('code', {textContent: spacedCode(offer.reference)})),
        make('p', {className: 'sa-muted', textContent: uiText('admin.school_pupils.outgoingNote', {date: String(numericDate(offer.expiresAt) ?? '—')}, adminTextHy)}), closeOffer(offer, uiText('admin.school_pupils.cancelOffer', undefined, adminTextHy)));
      else item.append(make('p', {className: 'sa-muted', textContent: closedOffer[offer.status] ?? ''}));
      return item;
    }));
    $('transfersIn').hidden = !incoming.length;
    $('transfersOut').hidden = !outgoing.length;
  }

  // The prepared year's card on the School year page.
  function draftCard(year, {edit, start}) {
    const card = make('section', {className: 'card sa-card sa-year', dataset: {testid: 'school-year-draft'}});
    const now = running(), counted = plan?.id === year.id;
    card.append(make('h2', {textContent: year.label}),
      make('p', {textContent: `${numericDate(year.starts_on) ?? '—'} – ${numericDate(year.ends_on) ?? '—'} · ${uiText('admin.school_pupils.prepared', undefined, adminTextHy)}`}));
    if (counted) card.append(make('p', {textContent: uiText('admin.school_pupils.planIntro', {total: String(plan.total), done: String(plan.done)}, adminTextHy)}));
    const link = make('a', {className: 'button-link', href: '#pupilsPanel', textContent: uiText('admin.school_pupils.decide', undefined, adminTextHy)});
    link.addEventListener('click', () => { void show(year.id); });
    const change = make('button', {type: 'button', className: 'ghost', textContent: uiText('admin.school_pupils.changeDates', undefined, adminTextHy)});
    change.addEventListener('click', () => edit(year));
    const actions = make('div', {className: 'sa-actions'}, link, change), area = make('div', {dataset: {testid: 'school-year-start'}});
    card.append(actions);
    if (now) card.append(make('p', {className: 'sa-muted', textContent: uiText('admin.school_pupils.startLater', {date: String(numericDate(nextDay(now.ends_on)) ?? '—')}, adminTextHy)}));
    else {
      const begin = make('button', {type: 'button', textContent: uiText('admin.school_pupils.start', undefined, adminTextHy)});
      begin.addEventListener('click', async () => {
        if (yearId !== year.id || !data) {
          if (dirty()) return message('yearMessage', uiText('admin.school_pupils.saveFirst', undefined, adminTextHy), true);
          yearId = year.id;
          busy(begin, true, uiText('admin.school_pupils.loadingShort', undefined, adminTextHy));
          await load();
          if (!data) return message('yearMessage', uiText('admin.school_pupils.loadFailed', undefined, adminTextHy), true);
          // The card was drawn again with the numbers; continue on the new one.
          return document.querySelector('[data-year-begin]')?.click();
        }
        const leaving = data.pupils.filter((pupil) => pupil.outcome === 'leaving').length, open = undecided();
        const confirm = make('button', {type: 'button', textContent: uiText('admin.school_pupils.start', undefined, adminTextHy)}), cancel = make('button', {type: 'button', className: 'ghost', textContent: uiText('admin.school_pupils.cancel', undefined, adminTextHy)});
        area.replaceChildren(make('p', {textContent: uiText('admin.school_pupils.startEffects', undefined, adminTextHy)}), make('ul', {className: 'sa-effects'},
          make('li', {textContent: uiText('admin.school_pupils.effectOld', undefined, adminTextHy)}), leaving > 0 && make('li', {textContent: uiText('admin.school_pupils.effectLeaving', {count: String(leaving)}, adminTextHy)}),
          open > 0 && make('li', {textContent: uiText('admin.school_pupils.effectOpen', {count: String(open)}, adminTextHy)})), make('div', {className: 'sa-actions'}, confirm, cancel));
        begin.hidden = true;
        cancel.addEventListener('click', () => { area.replaceChildren(); begin.hidden = false; begin.focus(); });
        confirm.addEventListener('click', () => start(year, open, confirm));
        confirm.focus();
      });
      begin.dataset.yearBegin = '';
      actions.prepend(begin);
      link.classList.add('ghost');
    }
    card.append(area);
    return card;
  }
  const nextDay = (value) => new Date(Date.parse(`${value}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);

  $('refreshPupilsBtn').addEventListener('click', () => load());
  $('pupilsSearch').addEventListener('input', () => { query = $('pupilsSearch').value; if (data) render(); });
  window.addEventListener('beforeunload', (event) => { if (dirty()) event.preventDefault(); });

  return {
    explain, dirty, draftCard, loadOffers,
    waitingOffers: () => offers?.incoming.length ?? 0,
    // The list is read when its page is opened, not for every visit to Home.
    // "null" means the years are still being read, which is not the same as having none.
    setYears(nextSchool, nextYears) {
      if (nextSchool !== school) { forget(); school = nextSchool; }
      const had = draft()?.id;
      years = nextYears ?? []; known = Boolean(nextYears);
      // Next year is what the school works on once it is prepared, so it comes first.
      const kept = years.find((year) => year.id === yearId && (year.status === 'draft' || year.id === running()?.id));
      if (!kept || (data && data.year.status !== kept.status) || (draft() && draft().id !== had && !dirty())) {
        reset();
        yearId = (draft() ?? running())?.id ?? '';
      }
      renderTabs();
    },
    open() { if (school && !data) return load(); },
    reload: () => load(),
    clear() { forget(); renderOffers(); message('pupilsMessage', ''); message('transfersMessage', ''); },
  };
}
