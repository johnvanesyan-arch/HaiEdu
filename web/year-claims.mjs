import {uiText} from './interface-locale.mjs';
import {yearClaimsTextHy} from './year-claims-copy.hy.mjs';

const states = {
  open: uiText('yearClaims.open',undefined,yearClaimsTextHy),
  retain: uiText('yearClaims.retain',undefined,yearClaimsTextHy),
  correction: uiText('yearClaims.correction',undefined,yearClaimsTextHy),
  handover: uiText('yearClaims.handover',undefined,yearClaimsTextHy),
  superseded: uiText('yearClaims.superseded',undefined,yearClaimsTextHy)
};
const decisions = {
  retain: uiText('yearClaims.keep',undefined,yearClaimsTextHy),
  correction: uiText('yearClaims.correct',undefined,yearClaimsTextHy),
  handover: uiText('yearClaims.transfer',undefined,yearClaimsTextHy)
};
const events = {
  teaching_claim_opened: uiText('yearClaims.opened',undefined,yearClaimsTextHy),
  teaching_claim_resolved: uiText('yearClaims.resolved',undefined,yearClaimsTextHy),
  teaching_claim_superseded: states.superseded
};
const unavailable = uiText('yearClaims.unavailable',undefined,yearClaimsTextHy);
const dateFormat = new Intl.DateTimeFormat('hy-AM', {year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const labels = {
  emptyHistory: uiText('yearClaims.emptyHistory',undefined,yearClaimsTextHy),
  choice: uiText('yearClaims.choice',undefined,yearClaimsTextHy),
  reason: uiText('yearClaims.reason',undefined,yearClaimsTextHy),
  related: uiText('yearClaims.related',undefined,yearClaimsTextHy),
  history: uiText('yearClaims.history',undefined,yearClaimsTextHy),
  list: uiText('yearClaims.list',undefined,yearClaimsTextHy),
  retry: uiText('yearClaims.retry',undefined,yearClaimsTextHy),
  recheck: uiText('yearClaims.recheck',undefined,yearClaimsTextHy),
  searchHint: uiText('yearClaims.searchHint',undefined,yearClaimsTextHy),
  title: uiText('yearClaims.title',undefined,yearClaimsTextHy),
  intro: uiText('yearClaims.intro',undefined,yearClaimsTextHy),
  status: uiText('yearClaims.status',undefined,yearClaimsTextHy),
  search: uiText('yearClaims.search',undefined,yearClaimsTextHy),
  back: uiText('yearClaims.back',undefined,yearClaimsTextHy),
  view: uiText('yearClaims.view',undefined,yearClaimsTextHy),
  noMatch: uiText('yearClaims.noMatch',undefined,yearClaimsTextHy),
  none: uiText('yearClaims.none',undefined,yearClaimsTextHy),
  more: uiText('yearClaims.more',undefined,yearClaimsTextHy),
  loading: uiText('yearClaims.loading',undefined,yearClaimsTextHy),
  reference: uiText('yearClaims.reference',undefined,yearClaimsTextHy),
  year: uiText('yearClaims.year',undefined,yearClaimsTextHy),
  subject: uiText('yearClaims.subject',undefined,yearClaimsTextHy),
  group: uiText('yearClaims.group',undefined,yearClaimsTextHy),
  previousTeacher: uiText('yearClaims.previousTeacher',undefined,yearClaimsTextHy),
  requester: uiText('yearClaims.requester',undefined,yearClaimsTextHy),
  created: uiText('yearClaims.created',undefined,yearClaimsTextHy),
  decided: uiText('yearClaims.decided',undefined,yearClaimsTextHy),
  occupied: uiText('yearClaims.occupied',undefined,yearClaimsTextHy),
  choose: uiText('yearClaims.choose',undefined,yearClaimsTextHy),
  reasonHint: uiText('yearClaims.reasonHint',undefined,yearClaimsTextHy),
  preview: uiText('yearClaims.preview',undefined,yearClaimsTextHy),
  previewTitle: uiText('yearClaims.previewTitle',undefined,yearClaimsTextHy),
  before: uiText('yearClaims.before',undefined,yearClaimsTextHy),
  after: uiText('yearClaims.after',undefined,yearClaimsTextHy),
  enrollments: uiText('yearClaims.enrollments',undefined,yearClaimsTextHy),
  invitations: uiText('yearClaims.invitations',undefined,yearClaimsTextHy),
  codes: uiText('yearClaims.codes',undefined,yearClaimsTextHy),
  others: uiText('yearClaims.others',undefined,yearClaimsTextHy),
  transferEffect: uiText('yearClaims.transferEffect',undefined,yearClaimsTextHy),
  unchanged: uiText('yearClaims.unchanged',undefined,yearClaimsTextHy),
  edit: uiText('yearClaims.edit',undefined,yearClaimsTextHy),
  confirm: uiText('yearClaims.confirm',undefined,yearClaimsTextHy),
  saving: uiText('yearClaims.saving',undefined,yearClaimsTextHy),
  saved: uiText('yearClaims.saved',undefined,yearClaimsTextHy)
};

function date(value) {
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return unavailable;
  // Keep the same day-first display as student history even with limited ICU data.
  const parts = Object.fromEntries(dateFormat.formatToParts(time).map(({type,value})=>[type,value]));
  return [parts.day,parts.month,parts.year].join('.') + ' · ' + parts.hour + ':' + parts.minute;
}
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
function box(style, ...children) {
  const node = element('div', style);
  node.append(...children);
  return node;
}
const actions = (...children) => box('year-actions', ...children);
const muted = text => element('p', 'year-muted', text);
const fact = (label, value) => box('', muted(label), element('p', '', value ?? unavailable));
function button(id, text, click, style = 'ghost') {
  const node = element('button', style, text);
  node.type = click ? 'button' : 'submit';
  node.dataset.testid = 'claim-' + id;
  if (click) node.addEventListener('click', click);
  return node;
}
function field(id, label, input) {
  const wrapper = element('label', '', label);
  input.dataset.testid = 'claim-' + id;
  wrapper.append(input);
  return wrapper;
}
function select(options, value) {
  const node = element('select');
  for (const [key, label] of Object.entries(options)) {
    const option = element('option', '', label);
    option.value = key;
    node.append(option);
  }
  node.value = value;
  return node;
}
function journal(history) {
  const list = box('year-list');
  if (!history.length) list.append(muted(labels.emptyHistory));
  for (const {event, actorName, actorId, time, details} of history) {
    const entry = box('', element('strong', '', events[event] ?? unavailable),
      element('span', 'year-muted', [date(time), actorName || actorId].filter(Boolean).join(' · ')));
    if (details?.decision) entry.append(fact(labels.choice, decisions[details.decision]));
    if (details?.reason) entry.append(fact(labels.reason, details.reason));
    if (details?.byCaseId) entry.append(fact(labels.related, details.byCaseId));
    list.append(box('year-row', entry));
  }
  return box('year-panel', element('h4', '', labels.history), list);
}

export function mountYearClaims({root, workspace, api, current, refresh, notice, back}) {
  const subject = id => workspace.subjects.find(item => item.id === id)?.name;
  const group = (id, letter) => [workspace.grades.find(item => item.id === id)?.grade, letter].join('');
  const caseList = () => button('list', labels.list, showList);
  const retry = click => button('retry', labels.retry, click);
  // A newer filter, navigation or unmount invalidates outstanding reads.
  let generation = 0, disposed = false;
  const active = token => !disposed && token === generation && current();
  function show(...nodes) {
    root.replaceChildren(...nodes);
    const heading = root.querySelector('h3');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }
  function errorPanel(error, again, recheck = false) {
    const alert = element('p', 'year-danger', error?.message || unavailable);
    alert.setAttribute('role','alert');
    return box('year-panel', alert, ...(recheck ? [muted(labels.recheck)] : []), actions(retry(again)));
  }

  let filter = 'open', query = '', rows = [], more = false, loaded = false;
  function showList() {
    ++generation;
    const status = select(states, filter);
    const search = element('input');
    search.type = 'search';
    search.value = query;
    search.placeholder = labels.searchHint;
    const results = box('year-list');
    const footer = box('year-actions');
    footer.setAttribute('aria-live','polite');
    show(box('year-panel', element('h3','', labels.title), muted(labels.intro),
      box('year-grid', field('status', labels.status, status), field('search', labels.search, search)),
      results, footer, actions(button('back', labels.back, back))));

    function draw() {
      const needle = query.trim().toLocaleLowerCase('hy-AM');
      results.replaceChildren();
      for (const row of rows) {
        const title = row.generated_title;
        const year = row.academic_year_id === workspace.context.yearId ? workspace.context.label
          : workspace.history?.find(item => item.id === row.academic_year_id)?.label;
        const caption = [subject(row.subject_id), group(row.grade_id, row.designation)].filter(Boolean).join(' · ');
        if (![title, caption, year, row.id].join(' ').toLocaleLowerCase('hy-AM').includes(needle)) continue;
        const open = button('review', labels.view, () => review(row.id));
        open.setAttribute('aria-label', [open.textContent, title, row.id].join(' · '));
        results.append(box('year-row', box('', element('strong', '', title || caption),
          element('span', 'year-muted', [year, date(row.created_at), row.id].filter(Boolean).join(' · '))), actions(open)));
      }
      if (loaded && !results.childElementCount) results.append(muted(rows.length ? labels.noMatch : labels.none));
    }
    function pageControl() {
      footer.replaceChildren();
      if (more) footer.append(button('more', labels.more, load));
    }
    async function load() {
      const token = ++generation;
      footer.replaceChildren(muted(labels.loading));
      try {
        const batch = await api('claims', {status:filter, after:rows.at(-1)?.id ?? null});
        if (!active(token)) return;
        rows.push(...batch);
        more = batch.length === 50;
        loaded = true;
        draw();
        pageControl();
      } catch (error) {
        if (active(token)) footer.replaceChildren(errorPanel(error, load));
      }
    }
    search.addEventListener('input', () => { query = search.value; draw(); });
    status.addEventListener('change', () => {
      filter = status.value;
      rows = [];
      loaded = false;
      draw();
      load();
    });
    if (loaded) { draw(); pageControl(); }
    else load();
  }

  async function review(caseId) {
    const token = ++generation;
    show(box('year-panel', element('h3', '', labels.loading), actions(caseList())));
    try {
      const claim = await api('reviewClaim', {caseId});
      if (!active(token)) return;
      if (claim?.caseId !== caseId) throw new Error(unavailable);
      // Another administrator could have closed the case since this page loaded.
      if (claim.status !== filter) { rows = []; loaded = false; }
      const teacher = (name, id) => name && claim.incumbentName !== claim.requesterName
        ? name : [name,id].filter(Boolean).join(' · ') || unavailable;
      const before = teacher(claim.incumbentName, claim.incumbentId);
      const requester = teacher(claim.requesterName, claim.requesterId);
      const details = box('year-grid', fact(labels.reference, caseId), fact(labels.year, claim.year),
        fact(labels.subject, subject(claim.subjectId)), fact(labels.group, group(claim.gradeId, claim.designation)),
        fact(labels.previousTeacher, before), fact(labels.requester, requester), fact(labels.created, date(claim.createdAt)));
      if (claim.decidedAt) details.append(fact(labels.decided, date(claim.decidedAt)));
      const summary = box('year-panel', element('h3', '', claim.title), element('span','year-tag', states[claim.status]),
        element('p', 'year-note', claim.reason === 'occupied_subject' ? labels.occupied : unavailable), details);
      const panels = [summary, journal(claim.history || [])];
      if (claim.status === 'open') {
        if (claim.revision && claim.impact && claim.yearId === workspace.context.yearId) {
          return editor(claim, before, requester, panels);
        } else panels.push(errorPanel(null, () => review(caseId)));
      }
      show(...panels, actions(caseList()));
    } catch (error) {
      if (active(token)) show(errorPanel(error, () => review(caseId)), actions(caseList()));
    }
  }

  function editor(claim, before, requester, panels) {
    let token;
    const form = element('form','year-panel');
    const choice = select({'': labels.choose, ...decisions}, '');
    choice.required = true;
    const reason = element('textarea');
    reason.required = true;
    reason.maxLength = 500;
    reason.rows = 3;
    reason.placeholder = labels.reasonHint;
    reason.addEventListener('input', () => reason.setCustomValidity(''));
    form.append(field('decision', labels.choice, choice), field('reason', labels.reason, reason),
      actions(button('preview', labels.preview, null, '')));
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!active(token) || !Object.hasOwn(decisions, choice.value)) return;
      if (!reason.value.trim() || reason.value.length > 500) {
        reason.setCustomValidity(labels.reasonHint);
        reason.reportValidity();
        return;
      }
      const fields = {caseId:claim.caseId, revision:claim.revision, decision:choice.value, reason:reason.value.trim()};
      preview(claim, fields, before, requester, () => { display(); choice.focus(); });
    });
    function display() {
      token = ++generation;
      show(...panels, form, actions(caseList()));
    }
    display();
  }

  function preview(claim, fields, before, requester, edit) {
    const token = ++generation;
    const transfer = fields.decision === 'handover';
    const impact = claim.impact;
    const panel = box('year-panel', element('h3', '', labels.previewTitle), element('h4', '', claim.title),
      muted([claim.year, claim.caseId].join(' · ')), fact(labels.choice, decisions[fields.decision]),
      fact(labels.reason, fields.reason), box('year-grid', fact(labels.before, before), fact(labels.after, transfer ? requester : before),
        fact(labels.enrollments, impact.activeEnrollments), fact(labels.invitations, impact.pendingInvitations),
        fact(labels.codes, impact.pendingJoinCodes), fact(labels.others, impact.otherOpenClaims)),
      element('p', transfer ? 'year-danger' : 'year-note', transfer ? labels.transferEffect : labels.unchanged));
    const controls = actions(button('edit', labels.edit, () => { if (active(token)) edit(); }),
      button('confirm', labels.confirm, save, ''));
    panel.append(controls);
    show(panel);
    async function save() {
      if (!active(token)) return;
      const request = ++generation;
      controls.replaceChildren(muted(labels.saving));
      // An interrupted write may have committed. Never replay a stale preview.
      loaded = false;
      rows = [];
      try {
        const result = await api('resolveClaim', fields);
        if (!active(request)) return;
        if (result?.caseId !== fields.caseId || result.status !== fields.decision) throw new Error(unavailable);
      } catch (error) {
        if (active(request)) show(errorPanel(error, () => review(fields.caseId), true), actions(caseList()));
        return;
      }
      notice(labels.saved, 'success');
      try {
        await refresh();
      } catch (error) {
        if (active(request)) notice(error?.message || unavailable, 'error');
      }
      if (active(request)) showList();
    }
  }

  showList();
  return () => { disposed = true; };
}
