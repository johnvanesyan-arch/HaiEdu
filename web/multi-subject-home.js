import {unitName} from './unit-names.mjs';
import {uiText} from './interface-locale.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {mountStudentTeacherTasks} from './student-teacher-tasks.mjs';
import {mountStudentWritingAssignments} from './writing-assignments.mjs';
import { createClient } from './supabase-browser.bundle.mjs';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';
import { groupLearningContexts, courseLabel, courseKey, contextHref, sameContext, readLearningSelection, studentHomeHref, rememberLearningSelection, recallLearningSelection, forgetLearningSelection, escapeHtml as esc } from './learning-navigation.mjs';
import { subjectArtwork } from './subject-visuals.mjs';
import { studentIcon } from './student-visuals.mjs';
import { homeLearningSummary, homeLearningPath } from './student-home-model.mjs';
import { mountStudentResourceAssignments } from './resource-assignments.mjs';
import { mountWorkHub, workToolbarMarkup } from './student-work-hub.mjs';
import { mountStudentWorkList } from './student-work-list.mjs';
import {mountAssignmentActivity} from './assignment-activity.mjs';
import {mountStudentHistory} from './student-history.mjs';
import {mountCurriculumWork} from './curriculum-work.mjs';
const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const panel = document.getElementById('modePanel');
const requestedView = new URLSearchParams(location.search).get('view');
const view = ['courses', 'work'].includes(requestedView) ? requestedView : 'home';
let root, contexts = [], courses = [], selected = null, requestedCourse = '';
let assignmentView = null,writingAssignmentView=null,customTaskView=null,deferredTaskAccess=null,workHub=null;
let activityView=null,activityTicket=0;
let historyView=null,curriculumView=null,historyTicket=0;
function clearAssignments() { historyTicket++;historyView?.dispose();historyView=null;curriculumView?.dispose();curriculumView=null;activityTicket++;activityView?.dispose();activityView=null;workHub?.dispose();workHub=null; customTaskView?.dispose();customTaskView=null; writingAssignmentView?.dispose();writingAssignmentView=null; assignmentView?.dispose(); assignmentView = null; }
let epoch = 0, accessSignature = null, actorId = null;

function ensureRoot() {
  if (!panel) return false;
  document.getElementById('dashboardContent')?.classList.add('hidden');
  document.getElementById('dashboardLoading')?.classList.add('hidden');
  root = document.getElementById('multiSubjectHome');
  if (!root) { root = document.createElement('div'); root.id = 'multiSubjectHome'; panel.appendChild(root); }
  root.className = 'amp-multisubject-home student-home-main';
  document.body.classList.add('amp-multisubject-ready');
  return true;
}
function state(title, message, retry = false) {
  return `<section class="card student-state${retry ? ' student-error' : ''}" role="status"><h3>${esc(title)}</h3><p>${esc(message)}</p>${retry ? `<button type="button" data-retry-access>${esc(uiText('home.retry'))}</button>` : ''}</section>`;
}
function courseCards() {
  const writing = view === 'work';
  return `<section id="mySubjects" aria-labelledby="mySubjectsTitle"><div class="amp-subjects-heading${writing ? ' student-visually-hidden' : ''}"><div><h2 id="mySubjectsTitle">${writing ? esc(uiText('home.writingByCourse')) : esc(uiText('home.myCourses'))}</h2></div></div><div class="amp-subject-grid${writing ? ' student-writing-grid' : ''}">${courses.map(course => {
    const unit = selected && courseKey(selected) === course.key ? selected : course.units[0];
    const tab = writing ? 'writing' : 'course';
    // Home uses the compact card from the refinement mockup; the card, its links and the
    // unit list keep their hooks for every other view and for production acceptance.
    // My work (16.5B review, Phase 2d): a compact card whose writing link and unit list span
    // the card under a small illustration and the course name; same hooks as before.
    if (writing) return `<article class="card amp-subject-card student-writing-card" data-course-key="${esc(course.key)}"><div class="student-writing-head"><span class="student-course-mark" aria-hidden="true">${subjectArtwork(course.subjectCode)}</span><div class="student-course-body"><h3>${esc(courseLabel(course))}</h3><p>${esc(course.className)} · ${esc(course.schoolName)} · ${esc(course.academicYearLabel)}</p></div></div><a class="button-link ghost" href="${esc(contextHref(unit, tab))}">${esc(uiText('home.openWriting'))}</a><details class="student-unit-links"><summary>${esc(uiText('home.unitListCount', {count: course.units.length}))}</summary><div class="amp-subject-class-list">${course.units.map(unit => `<a href="${esc(contextHref(unit, tab))}">${esc(unitName(unit))} <small>· ${esc(uiText('home.releaseNumber', {number: String(unit.releaseNumber ?? '')}))}</small></a>`).join('')}</div></details></article>`;
    if (view === 'home') return `<article class="card amp-subject-card student-course-compact" data-course-key="${esc(course.key)}"><span class="student-course-mark" aria-hidden="true">${subjectArtwork(course.subjectCode)}</span><div class="student-course-body"><h3>${esc(courseLabel(course))}</h3><p>${esc(course.className)} · ${esc(course.schoolName)} · ${esc(course.academicYearLabel)}</p><div class="student-course-readiness-slot"></div><a class="button-link ghost" href="${esc(contextHref(unit, tab))}">${esc(uiText('home.openCourse'))}</a><details class="student-unit-links"${!selected && course.key === requestedCourse ? ' open' : ''}><summary>${esc(uiText('home.unitListCount', {count: course.units.length}))}</summary><div class="amp-subject-class-list">${course.units.map(unit => `<a href="${esc(contextHref(unit, tab))}">${esc(unitName(unit))} <small>· ${esc(uiText('home.releaseNumber', {number: String(unit.releaseNumber ?? '')}))}</small></a>`).join('')}</div></details></div></article>`;
    return `<article class="card amp-subject-card"><div class="student-card-art" aria-hidden="true">${subjectArtwork(course.subjectCode)}</div><h3>${esc(courseLabel(course))}</h3><p>${esc(course.className)} · ${esc(course.schoolName)}<br>${esc(course.academicYearLabel)}</p><a class="button-link ghost" href="${esc(contextHref(unit, tab))}">${writing ? esc(uiText('home.openWriting')) : esc(uiText('home.openCourse'))}</a><details class="student-unit-links"><summary>${esc(uiText('home.unitListCount', {count: course.units.length}))}</summary><div class="amp-subject-class-list">${course.units.map(unit => `<a href="${esc(contextHref(unit, tab))}">${esc(unitName(unit))} <small>· ${esc(uiText('home.releaseNumber', {number: String(unit.releaseNumber ?? '')}))}</small></a>`).join('')}</div></details></article>`;
  }).join('')}</div>${writing ? '' : `<p class="student-join-hint">${esc(uiText('home.joinHint'))} <a class="student-help-link" href="./join.html">${esc(uiText('home.joinClass'))}</a></p>`}</section>`;
}
function render() {
  clearAssignments();
  // Home leads with the one continuation action, then teacher news in one line. Courses are
  // chosen only from their cards: Home follows the unit the student last opened.
  // My work leads with one status filter; Courses opens directly on the course list.
  const activity = '<div data-student-assignment-activity></div>';
  root.innerHTML = view === 'home'
    ? `<section class="student-next-section" aria-labelledby="studentNextTitle"><h2 id="studentNextTitle">${esc(uiText('home.nextStep'))}</h2><div id="studentNextStep" aria-live="polite" aria-atomic="true"></div></section>${activity}<div id="studentPath"></div>${courseCards()}`
    : activity + (view === 'work' ? `<div id="studentWork"></div>${earlierWork()}` : courseCards());
  delete root.dataset.taskOpenAlone;
  root.classList.toggle('student-home-grid', view === 'home');
  root.classList.toggle('student-work-home', view === 'work');
  if (view === 'home') void loadSelected();
  if(view==='work'){mountWork(root.querySelector('#studentWork'));void mountGlobalHistory();}
  void mountStudentActivity(root.querySelector('[data-student-assignment-activity]'));
}
// Everything that is not current work waits, folded, under it.
function earlierWork(){
 return `<section class="card student-work-earlier" data-testid="work-earlier"><details data-testid="work-past"><summary>${esc(uiText('home.pastWork'))}</summary>${globalHistorySlot()}<div id="studentCancelledWork"></div></details><details data-testid="work-writing"><summary>${esc(uiText('home.writingByCourse'))}</summary>${courseCards()}</details></section>`;
}
// Self-history does not depend on a currently active class or selected course.
// Keep its root outside the replaceable combined-work list/fallback.
function globalHistorySlot(){return view==='work'?'<div id="studentHistoryArchive"></div><div id="studentCurriculumWork"></div>':'';}
async function mountGlobalHistory(){
 if(view!=='work')return;
 const target=root.querySelector('#studentHistoryArchive'),ticket=++historyTicket,request=epoch;
 if(!target)return;
 const {data,error}=await supabase.auth.getSession();const actor=data?.session?.user?.id;
 if(error||!actor||ticket!==historyTicket||request!==epoch||!target.isConnected||actorId&&actorId!==actor)return;
 actorId=actor;historyView=mountStudentHistory({root:target,client:supabase,actorId:actor,fold:target.closest('details'),
  isCurrent:()=>ticket===historyTicket&&request===epoch&&actorId===actor});
 const workTarget=root.querySelector('#studentCurriculumWork');
 if(workTarget)curriculumView=mountCurriculumWork({root:workTarget,client:supabase,actorId:actor,
  isCurrent:()=>ticket===historyTicket&&request===epoch&&actorId===actor});
}
async function mountStudentActivity(target){
 const ticket=++activityTicket;
 const {data,error}=await supabase.auth.getSession();
 const actor=data?.session?.user?.id;
 if(error||!actor||ticket!==activityTicket||!target?.isConnected||actorId&&actorId!==actor)return;
 actorId=actor;let previous=null;
 activityView=mountAssignmentActivity({root:target,client:supabase,actorId:actor,role:'student',surface:view==='work'?'full':'line',isCurrent:()=>ticket===activityTicket&&actorId===actor,
  onUpdate:data=>{
   const signature=JSON.stringify([data.counts,data.items.map(i=>i.eventId)]);
   if(previous!==null&&previous!==signature&&!customTaskView?.hasUnsaved()){
    customTaskView?.refresh();writingAssignmentView?.refresh();assignmentView?.refresh();
   }
   previous=signature;
  }});
}
// Re-check access only after an open teacher task has no unsaved work.
const taskClean=()=>queueMicrotask(()=>{if(deferredTaskAccess&&!customTaskView?.hasUnsaved()){const latest=deferredTaskAccess;deferredTaskAccess=null;updateAccess(latest);}});
// My work: one combined list; the three source sections remain the fallback.
function mountWork(target){
  customTaskView=mountStudentWorkList({root:target,client:supabase,actorId,onClean:taskClean,historyRoot:root.querySelector('#studentCancelledWork'),onFocus:open=>{if(open)root.dataset.taskOpenAlone='';else delete root.dataset.taskOpenAlone;},onFallback:()=>{customTaskView=null;mountWorkSections(target);}});
}
function mountWorkSections(target){
  target.innerHTML=workToolbarMarkup()+`<section class="student-work-sources" aria-label="${esc(uiText('home.fromTeacher'))}"><h2>${esc(uiText('home.fromTeacher'))}</h2><div id="studentCustomTasks"></div><div id="studentWritingAssignments"></div><div id="studentResourceAssignments"></div></section>`;
  workHub=mountWorkHub({toolbar:target.querySelector('.student-work-toolbar'),scope:target.querySelector('.student-work-sources'),sources:3,refresh:()=>{customTaskView?.refresh();writingAssignmentView?.refresh();assignmentView?.refresh();}});
  customTaskView=mountStudentTeacherTasks({root:target.querySelector('#studentCustomTasks'),client:supabase,actorId,hubRefresh:true,onRender:state=>workHub?.report('task',state),onClean:taskClean});
  writingAssignmentView=mountStudentWritingAssignments({root:target.querySelector('#studentWritingAssignments'),client:supabase,hubRefresh:true,onRender:state=>workHub?.report('writing',state)});
  assignmentView=mountStudentResourceAssignments({root:target.querySelector('#studentResourceAssignments'),client:supabase,hubRefresh:true,onRender:state=>workHub?.report('material',state)});
}
function readSelectionSafely() { try { return readLearningSelection(location.search); } catch { return {}; } }
// Presence blocks remembered/default selection even when a hint is invalid or
// unavailable. A join must never quietly continue a different course.
function joinedCourse() {
  const params = new URLSearchParams(location.search);
  if (!['joinedClass','joinedActor'].some(key => params.has(key))) return undefined;
  const uuid = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value ?? '');
  if (['joinedClass','joinedActor'].some(key => params.getAll(key).length !== 1 || !uuid(params.get(key))) || params.get('joinedActor') !== actorId) return null;
  const matches = courses.filter(course => course.units.some(unit => unit.classId === params.get('joinedClass')));
  return matches.length === 1 ? matches[0] : null;
}
function syncSelectionUrl() {
  const url = new URL(studentHomeHref(view, selected), location.href);
  url.hash = location.hash;
  history.replaceState({}, '', url);
  window.dispatchEvent(new CustomEvent('haiedu-home-selection'));
}
// «Your path in this unit»: the three learning steps of the selected unit (same reply as the next step).
const pathMarker = (step, n) => step.state === 'done' ? studentIcon('check') : step.state === 'locked' || step.state === 'unavailable' ? studentIcon('lock') : String(n);
// Only the selected course has a dashboard reply, so only its card shows readiness
// (no extra request per course, by the owner's decision of 6 November 2026).
function markSelectedCourse(context, data) {
  for (const card of root.querySelectorAll('.student-course-compact')) {
    const chosen = Boolean(context) && card.dataset.courseKey === courseKey(context);
    card.classList.toggle('is-selected', chosen);
    const slot = card.querySelector('.student-course-readiness-slot');
    const summary = chosen && data ? homeLearningSummary(context, data).readiness : null;
    slot.innerHTML = summary ? `<p class="student-course-readiness-line"><span>${esc(uiText('home.readyForCheck'))}</span><span>${summary.ready} / ${summary.required}</span></p><meter min="0" max="${summary.required}" value="${summary.ready}" aria-label="${esc(uiText('home.requiredSkillsAria'))}">${summary.ready}/${summary.required}</meter>${summary.ready === summary.required ? `<span class="student-evidence-badge" data-readiness="ready">${esc(uiText('home.readyBadge'))}</span>` : ''}` : '';
  }
}
function pathMarkup(data, context) {
  return `<section class="card student-path" aria-labelledby="studentPathTitle"><h2 id="studentPathTitle">${esc(uiText('home.unitPath'))}</h2><ol>${homeLearningPath(data, context).map((step, i) => `<li data-path-state="${step.state}"><span class="student-path-marker" aria-hidden="true">${pathMarker(step, i + 1)}</span><span><strong>${esc(step.label)}</strong><span class="student-path-detail">${esc(step.detail)}</span></span></li>`).join('')}</ol></section>`;
}
async function loadSelected() {
  const request = ++epoch;
  const target = root.querySelector('#studentNextStep'), path = root.querySelector('#studentPath');
  if (!target) return;
  if (path) path.replaceChildren();
  const context = selected;
  markSelectedCourse(context, null);
  if (!context) { target.innerHTML = state(uiText('home.chooseUnitTitle'), uiText('home.chooseUnitBody')); return; }
  target.innerHTML = state(uiText('home.workLoadingTitle'), uiText('home.workLoadingBody'));
  const current = () => request === epoch && sameContext(context, selected) && contexts.some(item => sameContext(item, context));
  try {
    const { data: auth } = await supabase.auth.getSession();
    if (!current()) return;
    if (!auth.session) throw Error('signed_out');
    const account = auth.session.user.id;
    if (!actorId) actorId = account;
    const { data, error } = await invokeRateAware(supabase,'get-student-dashboard', { body: {
      enrollmentId: context.enrollmentId, curriculumReleaseId: context.curriculumReleaseId, unitId: context.unitId,
    } });
    if (!current() || (actorId && actorId !== account)) return;
    if (error || !data?.dashboardVersion || (data.context && !sameContext(data.context, context))) throw (rateLimitMessage(error) ? error : (Error('unavailable')));
    const summary = homeLearningSummary(context, data);
    if (path) path.innerHTML = pathMarkup(data, context);
    markSelectedCourse(context, data);
    target.innerHTML = `<section class="card student-next"><div><p class="student-context">${esc(courseLabel(context))} · ${esc(unitName(context))}</p><h3>${esc(summary.title)}</h3><p>${esc([summary.description, summary.count].filter(Boolean).join(' · '))}</p>${summary.count && data.activeSession.planned > 0 ? `<span class="course-session-bar" aria-hidden="true"><span style="width:${Math.min(100, Math.max(0, Math.round(data.activeSession.answered / data.activeSession.planned * 100)))}%"></span></span>` : ''}<a class="button-link student-continue" href="${esc(summary.href)}">${esc(summary.action)}${studentIcon('arrow')}</a></div></section>`;
  } catch {
    if (current()) {
      target.innerHTML = state(uiText('home.workLoadFailedTitle'), uiText('home.workLoadFailedBody'));
      const button = document.createElement('button'); button.type = 'button'; button.dataset.retrySelected = 'true'; button.textContent = uiText('home.retry');
      target.firstElementChild.append(button);
    }
  }
}
function updateAccess(detail = {}) {
  if (!ensureRoot()) return;
  const signature = JSON.stringify([detail.accessStatus ?? '', detail.contexts ?? null, detail.schoolPlace ?? null]);
  if (signature === accessSignature) return;
  if(customTaskView?.hasUnsaved()){deferredTaskAccess=detail;return;}
  accessSignature = signature; ++epoch; clearAssignments();
  contexts = Array.isArray(detail.contexts) ? detail.contexts : [];
  courses = groupLearningContexts(contexts);
  contexts = courses.flatMap(course => course.units);
  if (detail.accessStatus === 'unavailable') {
    selected = null; root.innerHTML = state(uiText('home.coursesUnavailableTitle'), uiText('home.coursesUnavailableBody'), true)+globalHistorySlot();void mountGlobalHistory(); return;
  }
  if (!Array.isArray(detail.contexts) || detail.accessStatus === 'loading') {
    selected = null; root.innerHTML = state(uiText('home.coursesLoadingTitle'), uiText('home.coursesLoadingBody'))+globalHistorySlot();void mountGlobalHistory(); return;
  }
  if (!courses.length) {
    selected = null; requestedCourse = '';
    // The school may have moved this pupil to a grade before any teacher added them. Say so instead of "join a class".
    const place = detail.schoolPlace;
    const waiting = !place?.gradeLabelHy ? '' : state(uiText('home.placeTitle', {place: [place.schoolName, place.classLabel ? `${place.gradeNumber}${place.classLabel}` : place.gradeLabelHy].filter(Boolean).join(' · ')}),
      place.gradeReady ? uiText('home.placeWaiting') : uiText('home.placeNotReady'));
    root.innerHTML = (waiting || state(uiText('home.emptyCoursesTitle'), uiText('home.emptyCoursesBody'))) + (waiting && !place.gradeReady ? '' : `<a class="button-link" href="./join.html">${esc(uiText('home.joinClass'))}</a>`)+globalHistorySlot();void mountGlobalHistory();
    return;
  }
  const handoff = view === 'home' ? joinedCourse() : undefined;
  const selection = readSelectionSafely();
  selected = handoff !== undefined ? (handoff?.units.length === 1 ? handoff.units[0] : null) : contexts.find(context => sameContext(context, selection)) ?? null;
  let recalled = false;
  if (handoff === undefined && !selection && contexts.length === 1) selected = contexts[0];
  else if (handoff === undefined && !selection && view === 'home') {
    // B7: reopen the unit this account last opened, if it is still one of its units.
    selected = contexts.find(context => sameContext(context, recallLearningSelection(actorId))) ?? null;
    recalled = Boolean(selected);
  }
  if ((selection || handoff) && selected) rememberLearningSelection(actorId, selected);
  requestedCourse = handoff !== undefined ? (handoff?.key ?? '') : selected ? courseKey(selected) : courses.length === 1 ? courses[0].key : '';
  render();
  if (recalled) syncSelectionUrl();
}
ensureRoot();
root?.addEventListener('click', event => {
  if (event.target.closest('[data-retry-access]')) window.dispatchEvent(new CustomEvent('haiedu-refresh-courses'));
  if (event.target.closest('[data-retry-selected]')) void loadSelected();
  // Opening a unit makes it the current one, so Back returns to a Home that follows it.
  const link = view === 'home' && !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey ? event.target.closest('#mySubjects .amp-subject-card a[href]') : null;
  const opened = link && contexts.find(context => sameContext(context, readLearningSelection(new URL(link.href).search)));
  if (opened) { selected = opened; rememberLearningSelection(actorId, selected); syncSelectionUrl(); }
});
// A page restored by Back still shows its old next step: read the current unit again.
window.addEventListener('pageshow', event => {
  if (event.persisted && view === 'home' && contexts.length) { accessSignature = null; updateAccess(window.HaiEduCourseAccess); }
});
supabase.auth.onAuthStateChange((event, session) => {
  const next = session?.user?.id ?? null;
  if (event === 'INITIAL_SESSION') {
    actorId = next;
    // Course access can arrive before the session event; remember a linked unit, or apply
    // the remembered one, now that the account is known.
    if (view === 'home' && selected && readSelectionSafely()) rememberLearningSelection(actorId, selected);
    if (view === 'home' && !selected && (contexts.length > 1 || joinedCourse() !== undefined) && Array.isArray(window.HaiEduCourseAccess?.contexts)) { accessSignature = null; updateAccess(window.HaiEduCourseAccess); }
    if(view==='work'&&!historyView)void mountGlobalHistory();
    return;
  }
  if (event === 'SIGNED_OUT') forgetLearningSelection();
  if (next === actorId && event !== 'SIGNED_OUT') return;
  actorId = next; deferredTaskAccess=null; ++epoch; clearAssignments(); accessSignature = null; selected = null; contexts = []; courses = [];
  if (root){root.innerHTML = state(uiText('home.coursesLoadingTitle'), uiText('home.accessLoadingBody'))+globalHistorySlot();void mountGlobalHistory();}
});
window.addEventListener('haiedu-course-access', event => updateAccess(event.detail));
window.addEventListener('haiedu-navigation-ready', event => updateAccess(event.detail));
updateAccess(window.HaiEduCourseAccess);
