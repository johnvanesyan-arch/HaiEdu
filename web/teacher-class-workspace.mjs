import {unitName} from './unit-names.mjs';
import { escapeHtml as esc } from './text-safety.mjs';

const WEEK = 7 * 24 * 60 * 60 * 1000;
// The supplied date describes this class/release/unit, never platform sign-in.
export function isClassInactive(student, now = Date.now()) {
  if (typeof student?.latestActivityAt !== 'string' || !student.latestActivityAt.trim()) return false;
  const timestamp = Date.parse(student.latestActivityAt);
  return Number.isFinite(timestamp) && Number.isFinite(now) && timestamp <= now - WEEK;
}
export function matchesClassRosterFilter(student, filter, isSupport, now = Date.now()) {
  if (filter === 'support') return isSupport(student);
  if (filter === 'not_started') return !student?.latestActivityAt;
  if (filter === 'inactive') return isClassInactive(student, now);
  return true;
}

// Existing school readers and action handlers remain authoritative. Reversible
// moves preserve their IDs/listeners and leave the personal-account DOM intact.
export function mountTeacherClassWorkspace({ document: doc, klass, client, actorId,
  isCurrent, isSupport, canLeave = () => true, onFilterChange = () => {}, onPracticeSkills = () => {}, onSentPractice = () => {},
  onRoute = () => {}, libraryHref = null, onBeforeTab = () => {}, onInvites = () => {} }) {
  const byId = id => doc.getElementById(id);
  const host = byId('teacherClassDetailView');
  const header = byId('institutionalClassView');
  const students = Array.isArray(klass.students) ? klass.students : [];
  const available = klass.analyticsAvailable === true;
  const moves = [], cleanups = [];
  const originalTitle = byId('teacherClassDetailTitle').textContent;
  const clock = Date.now();
  let alive = true, active = students.length ? 'students' : 'invites', filter = 'all';
  let sent = null, sentEpoch = 0, confirmation = null, practice = null, practiceEpoch = 0;
  const current = () => alive && host.isConnected && isCurrent();
  function move(node, target) {
    if (!node) return;
    const marker = doc.createComment('school workspace placement');
    node.before(marker); target.append(node); moves.push(() => { marker.replaceWith(node); });
  }
  function listen(node, event, callback) {
    node.addEventListener(event, callback); cleanups.push(() => node.removeEventListener(event, callback));
  }
  host.classList.add('teacher-class-workspace-active');
  byId('teacherClassDetailTitle').textContent = klass.name;
  const root = doc.createElement('div'); root.className = 'teacher-class-workspace';
  const tabs = [['students', 'Աշակերտներ'], ['skills', 'Հմտություններ'], ['assignments', 'Հանձնարարություններ'], ['invites', 'Հրավերներ']];
  const inactive = () => students.filter(s => isClassInactive(s, clock)).length;
  const total = students.length, support = students.filter(isSupport).length,
    notStarted = students.filter(s => !s.latestActivityAt).length;
  const filterButtons = () => [['all', 'Բոլորը', total], ...(available ? [['support', 'Աջակցություն է պետք', support], ['not_started', 'Չի սկսել', notStarted], ['inactive', 'Վերջին 7 օրում չի աշխատել', inactive()]] : [])]
    .map(([key, label, count]) => `<button type="button" class="ghost" data-class-roster-filter="${key}" aria-pressed="${key === filter}">${label} · ${count}</button>`).join('');
  root.innerHTML = `<div class="teacher-class-tabs" role="tablist" aria-label="Դասարանի բաժիններ" data-testid="teacher-class-tabs">${tabs.map(([key, label]) => `<button type="button" role="tab" id="teacherClassTab-${key}" data-class-tab="${key}" aria-controls="teacherClassPanel-${key}" aria-selected="${key === active}" tabindex="${key === active ? '0' : '-1'}"${!total && ['students', 'skills'].includes(key) ? ' hidden' : ''}${key === 'skills' && !available ? ' disabled aria-disabled="true"' : ''}>${label}</button>`).join('')}</div>
    ${tabs.map(([key]) => `<section id="teacherClassPanel-${key}" role="tabpanel" aria-labelledby="teacherClassTab-${key}" data-testid="teacher-class-panel-${key}"${key === active ? '' : ' hidden'}></section>`).join('')}`;
  header.after(root);
  const panel = key => root.querySelector(`#teacherClassPanel-${key}`);
  move(byId('rosterAnalyticsCard'), panel('students'));
  move(byId('matrixAnalyticsCard'), panel('skills'));
  move(byId('teacherAnalyticsUnavailable'), panel('students'));
  // Sent practice belongs beside the weak skills; its open sending takes the table's place.
  const practiceRoot = doc.createElement('div'), practiceList = doc.createElement('div');
  practiceRoot.hidden = true; panel('skills').append(practiceRoot);
  practiceList.className = 'sent-practice-list'; byId('matrixAttentionSummary').after(practiceList);
  cleanups.push(() => practiceList.remove());
  const invitationBox = header.querySelector('.institutional-invite-box');
  move(invitationBox, panel('invites'));
  move(byId('institutionalInvitationHistory'), panel('invites'));
  if (!total) panel('invites').insertAdjacentHTML('afterbegin', '<p class="subtle">Դասարանում դեռ աշակերտ չկա։</p>');
  if (!available && total) {
    const list = doc.createElement('section'); list.className = 'card';
    list.innerHTML = `<h3>Դասարանի ցուցակ</h3><ul>${students.map(s => `<li>${esc(s.displayName || 'Աշակերտ')}</li>`).join('')}</ul>`;
    panel('students').append(list);
  }
  if (available) {
    const chips = doc.createElement('div'); chips.className = 'teacher-class-roster-filters';
    chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Ֆիլտր'); chips.innerHTML = filterButtons();
    byId('rosterCount').before(chips); cleanups.push(() => chips.remove());
    const lead = doc.createElement('div'); lead.className = 'teacher-class-lead'; lead.dataset.testid = 'class-lead';
    lead.innerHTML = `<p class="class-data-headline">${support ? `${total} աշակերտից ${support}-ին աջակցություն է պետք` : notStarted === total ? 'Այս գլուխը դեռ ոչ ոք չի սկսել' : 'Աջակցության կարիք չի երևում'}</p>${notStarted && notStarted < total ? `<p class="subtle small">${notStarted} աշակերտ դեռ չի սկսել այս գլուխը։</p>` : ''}`;
    chips.before(lead); cleanups.push(() => lead.remove());
    if (total && klass.assignmentId && klass.selectedUnit) {
      // Offer sending only for a skill that has a question, and say where practice already sent stands.
      // Until that is known, the buttons stay.
      void (async () => {
        try {
          const {readSentPractice} = await import('./teacher-sent-practice.mjs');
          if (!current()) return;
          const sentNow = await readSentPractice({client, actorId, klass, isCurrent: current});
          if (!sentNow || !current()) return;
          if (sentNow.skillIds) onPracticeSkills(sentNow.skillIds);
          if (sentNow.pupils) showSentPractice(sentNow.pupils);
        } catch { /* The skills tab loads the same module and reports its own failure. */ }
      })();
    }
  }
  const sentRoot = doc.createElement('div'); sentRoot.dataset.testid = 'teacher-class-sent'; panel('assignments').append(sentRoot);
  const legacy = doc.createElement('details'); legacy.dataset.testid = 'teacher-class-legacy-workflows';
  legacy.innerHTML = '<summary>Լրացուցիչ մանրամասներ</summary>'; panel('assignments').append(legacy);
  move(byId('teacherWorkflowEntries'), legacy);
  if (!klass.selectedUnit) { sentRoot.innerHTML = '<p role="status">Ընտրեք հասանելի դասարանն ու բաժինը։</p>'; legacy.hidden = true; }

  const tools = doc.createElement('div'); tools.className = 'teacher-class-tools';
  tools.innerHTML = `<div class="teacher-class-unit"></div><div class="teacher-class-actions"><a id="teacherClassAssignLink" class="button-link" data-testid="teacher-class-assign">Հանձնարարել</a><a id="teacherClassLibraryLink" class="button-link ghost" data-testid="teacher-class-library">Նյութերի գրադարան</a><div class="teacher-class-more"><button type="button" class="ghost" id="teacherClassMore" data-testid="teacher-class-more" aria-expanded="false" aria-controls="teacherClassMoreMenu">Ավելին</button><div id="teacherClassMoreMenu" hidden><button type="button" class="ghost" data-class-invites>Հրավիրել աշակերտներ</button></div></div></div><p data-class-operation-status role="status" aria-live="polite"></p><div data-class-confirm-host></div>`;
  header.querySelector('.class-header-main').append(tools);
  move(byId('teacherUnitFilterLabel'), tools.querySelector('.teacher-class-unit'));
  const menu = byId('teacherClassMoreMenu'), more = byId('teacherClassMore');
  move(byId('institutionalRenameClassBtn'), menu); move(byId('institutionalClassToggle'), menu);
  const originalActions = header.querySelector('.class-management-actions'); originalActions.hidden = true;
  cleanups.push(() => { originalActions.hidden = false; });
  const assign = byId('teacherClassAssignLink'), library = byId('teacherClassLibraryLink');
  const context = { classId: klass.id, className: klass.name, assignmentId: klass.assignmentId,
    curriculumReleaseId: klass.selectedUnit?.curriculumReleaseId, unitId: klass.selectedUnit?.unitId,
    subjectName: klass.subjectName, unitTitle: unitName(klass.selectedUnit) };
  const routeUrl = view => {
    const url = new URL('./teacher.html', doc.location.href);
    url.search = new URLSearchParams({view, class: klass.id, assignment: klass.assignmentId,
      release: context.curriculumReleaseId, unit: context.unitId, source: klass.isActive ? 'classes' : 'archive'});
    return url;
  };
  if (klass.selectedUnit) {
    assign.href = routeUrl('assign'); assign.hidden = !klass.isActive;
    if (libraryHref) library.href = libraryHref; else library.hidden = true;
  } else { assign.hidden = true; library.hidden = true; }
  const closeMenu = (restore = false) => { menu.hidden = true; more.setAttribute('aria-expanded', 'false'); if (restore) more.focus(); };
  listen(more, 'click', () => { if (!current()) return; const open = menu.hidden; menu.hidden = !open; more.setAttribute('aria-expanded', String(open)); if (open) menu.querySelector('button')?.focus(); });
  listen(menu, 'keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); closeMenu(true); return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const buttons = [...menu.querySelectorAll('button:not(:disabled)')];
    const index = buttons.indexOf(doc.activeElement); event.preventDefault();
    buttons[event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
  });
  listen(doc, 'click', event => { if (!tools.querySelector('.teacher-class-more').contains(event.target)) closeMenu(); });
  listen(menu, 'click', event => { const button = event.target.closest('button'); if (!button) return; closeMenu(); if (button.hasAttribute('data-class-invites')) { activate('invites'); byId('institutionalStudentEmail')?.focus(); } });
  function stopSent() { sentEpoch++; sent?.dispose(); sent = null; sentRoot.replaceChildren(); }
  async function loadSent() {
    if (!current()) return;
    if (!klass.selectedUnit) { sentRoot.innerHTML = '<p role="status">Ընտրեք հասանելի դասարանն ու բաժինը։</p>'; return; }
    const version = ++sentEpoch;
    sentRoot.innerHTML = '<p role="status">Ուղարկված առաջադրանքները բեռնվում են…</p>';
    try {
      const {mountTeacherSentWork} = await import('./teacher-sent-work.mjs');
      if (!current() || active !== 'assignments' || version !== sentEpoch) return;
      sent = mountTeacherSentWork({root: sentRoot, client, actorId, context,
        isCurrent: () => current() && active === 'assignments' && version === sentEpoch,
        onRoute: ({view, taskKind}) => { const url = routeUrl(view); if (taskKind) url.searchParams.set('taskKind', taskKind); onRoute(url); }});
    } catch { if (current() && version === sentEpoch) sentRoot.innerHTML = '<p role="status">Ցանկը չբեռնվեց։ Փորձեք կրկին։</p>'; }
  }
  // Sent practice counts as recent work, so the last filter's number follows it.
  function showSentPractice(rows) {
    if (!current()) return;
    onSentPractice(rows);
    const chip = host.querySelector('[data-class-roster-filter="inactive"]');
    if (chip) chip.textContent = `Վերջին 7 օրում չի աշխատել · ${inactive()}`;
  }
  function stopPractice() { practiceEpoch++; practice?.dispose(); practice = null; }
  async function openPractice(button) {
    if (!current() || !klass.selectedUnit || !klass.assignmentId) return;
    const version = practiceEpoch;
    if (!practice) {
      try {
        const {mountTeacherSentPractice} = await import('./teacher-sent-practice.mjs');
        if (!current() || active !== 'skills' || version !== practiceEpoch) return;
        practice ??= mountTeacherSentPractice({root: practiceRoot, listRoot: practiceList, content: byId('matrixAnalyticsCard'), client, actorId, klass, isCurrent: current, onSkills: onPracticeSkills, onPupils: showSentPractice});
      } catch { if (current() && version === practiceEpoch) practiceList.innerHTML = '<p role="status">Վարժանքի բաժինը չբացվեց։ Թարմացրեք էջը։</p>'; return; }
    }
    if (button?.dataset.sentPracticeOpen) void practice.results(button.dataset.sentPracticeOpen);
    else if (button) void practice.compose(button.dataset.sendPractice, button.dataset.sendPracticeName, button.dataset.sendPracticeStudent || null);
  }
  // From the pupil list or a pupil's panel the form opens on the skills tab, for that pupil alone.
  function sendFor(dataset) {
    if (!current() || active !== 'skills' && !activate('skills')) return;
    void openPractice({ dataset });
  }
  function activate(key) {
    const button = root.querySelector(`[data-class-tab="${key}"]`);
    if (!current() || !button || button.hidden || button.disabled || key === active || !canLeave()) return false;
    onBeforeTab(); closeMenu(); settleConfirmation(false, false); stopSent(); stopPractice(); active = key;
    for (const [tab] of tabs) {
      const control = root.querySelector(`[data-class-tab="${tab}"]`);
      control.setAttribute('aria-selected', String(tab === key)); control.tabIndex = tab === key ? 0 : -1;
      panel(tab).hidden = tab !== key;
    }
    if (key === 'assignments') void loadSent();
    if (key === 'skills' && available) void openPractice();
    if (key === 'invites') onInvites();
    return true;
  }
  listen(root, 'click', event => {
    const send = event.target.closest('[data-send-practice],[data-sent-practice-open]');
    if (send) { sendFor(send.dataset); return; }
    const tab = event.target.closest('[data-class-tab]');
    if (tab) { activate(tab.dataset.classTab); return; }
    const chip = event.target.closest('[data-class-roster-filter]');
    if (!chip || !current() || !canLeave()) return;
    filter = chip.dataset.classRosterFilter;
    host.querySelectorAll('[data-class-roster-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.classRosterFilter === filter)));
    onFilterChange(filter);
  });
  listen(root.querySelector('[role="tablist"]'), 'keydown', event => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    const buttons = [...root.querySelectorAll('[data-class-tab]')].filter(button => !button.hidden && !button.disabled);
    const index = buttons.indexOf(doc.activeElement); if (index < 0) return;
    event.preventDefault(); buttons[event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
  });
  function settleConfirmation(value, restore = true) {
    if (!confirmation) return;
    const prior = confirmation; confirmation = null; tools.querySelector('[data-class-confirm-host]').replaceChildren();
    prior.resolve(value);
    if (restore && prior.trigger?.isConnected && !prior.trigger.closest('[hidden]')) prior.trigger.focus();
    else if (restore && current()) more.focus();
  }
  listen(tools, 'keydown', event => { if (event.key === 'Escape' && confirmation) { event.preventDefault(); settleConfirmation(false); } });
  listen(tools, 'click', event => { const choice = event.target.closest('[data-class-confirm]'); if (choice) settleConfirmation(choice.dataset.classConfirm === 'accept'); });
  // A class without pupils opens on this tab.
  if (active === 'invites') onInvites();
  return {
    get filter() { return filter; },
    matches: student => matchesClassRosterFilter(student, filter, isSupport, clock),
    canLeave: () => (practice?.canLeave() ?? true) && (sent?.canLeave?.() ?? true),
    hasUnsaved: () => Boolean(practice?.hasUnsaved() || sent?.hasUnsaved?.()),
    updateClassName(name) {
      if (!current()) return;
      byId('teacherClassDetailTitle').textContent = name;
      context.className = name;
      sent?.updateClassName(name);
    },
    openSentPractice(id) { sendFor({ sentPracticeOpen: id }); },
    sendPractice(skillId, name, studentId) { sendFor({ sendPractice: skillId, sendPracticeName: name, sendPracticeStudent: studentId }); },
    status(message) { if (current()) tools.querySelector('[data-class-operation-status]').textContent = message; },
    confirm(message, trigger) {
      if (!current()) return Promise.resolve(false);
      settleConfirmation(false, false); closeMenu();
      tools.querySelector('[data-class-confirm-host]').innerHTML = `<section class="teacher-class-confirmation" role="alertdialog" aria-labelledby="teacherClassConfirmTitle" data-testid="teacher-class-confirmation"><strong id="teacherClassConfirmTitle">${esc(message)}</strong><div class="teacher-class-actions"><button type="button" data-class-confirm="accept" data-testid="teacher-class-confirm-accept">Հաստատել</button><button type="button" class="ghost" data-class-confirm="cancel" data-testid="teacher-class-confirm-cancel">Չեղարկել</button></div></section>`;
      const result = new Promise(resolve => { confirmation = {resolve, trigger}; });
      tools.querySelector('[data-class-confirm="cancel"]').focus(); return result;
    },
    dispose() {
      if (!alive) return;
      alive = false; settleConfirmation(false, false); stopSent(); stopPractice(); cleanups.forEach(fn => fn());
      moves.reverse().forEach(fn => fn()); root.remove(); tools.remove();
      host.classList.remove('teacher-class-workspace-active'); byId('teacherClassDetailTitle').textContent = originalTitle;
    },
  };
}
