import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {learnerAccess,publishLearnerAccess} from './learner-access.mjs';
import {resourceHref} from './resource-navigation.mjs';
import {courseHero,modeIcon,readinessBadge,readinessSummary,skillEvidence} from './student-course-presentation.mjs';
import {assessmentRules,assessmentSkillRules,assessmentResultMarkup,assessmentScopeMarkup} from './assessment-reporting.mjs';
import {baselinePresentation,recognizedBaselineCopy,unavailableBaselineCopy} from './baseline-recognition-presentation.mjs';
import {mountStudentHistory} from './student-history.mjs';
import {mountCurriculumWork,readExpectedSessionId,readExpectedWritingWork} from './curriculum-work.mjs';
import { createClient } from './supabase-browser.bundle.mjs';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';
import { readLearningSelection, sameContext, sameCourse, contextHref, studentHomeHref, courseLabel, rememberLearningSelection, escapeHtml as esc } from './learning-navigation.mjs';
import {readFocusPlanId,assignmentReturnHref,appendAssignmentReturn} from './assignment-diagnostic.mjs';
import { registeredExtensionHref } from './learning-extensions.mjs';
import { mountLearningPlayer } from './learning-player.mjs';
import { mountWrittenWork } from './written-work.mjs';
import { mountUnitGuides } from './unit-guides.mjs';
const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const access=learnerAccess(supabase);
let loading=false,loadTimer;
function scheduleLoad(){clearTimeout(loadTimer);loadTimer=setTimeout(load,0);}
const root = document.getElementById('courseContent');
let version = 0, accountId = null, lastCourseUrl = location.href, disposePlayer = () => {}, disposeWriting = () => {}, disposeGuides = () => {},historyView=null,curriculumView=null;
function collectionNavigation(tab, context = null, planId = null) {
  const writing = tab === 'writing' || Boolean(planId);
  const link = document.getElementById('courseCollectionLink');
  if (link) {
    link.href = planId ? assignmentReturnHref(planId) : studentHomeHref(writing ? 'work' : 'courses', context);
    link.textContent = writing ? uiText("learn.workspace.course-page.collectionNavigation.001",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-page.collectionNavigation.002",undefined,learnerWorkspaceTextHy);
  }
  const label = document.getElementById('courseCollectionLabel');
  if (label) label.textContent = writing ? uiText("learn.workspace.course-page.collectionNavigation.003",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-page.collectionNavigation.004",undefined,learnerWorkspaceTextHy);
}
function completionDate(value) {
  const date = new Date(value);
  if (!value || !Number.isFinite(date.getTime())) return '—';
  // Numeric parts keep the local date readable even when the browser lacks
  // Armenian locale data and would otherwise substitute English month names.
  const parts = Object.fromEntries(new Intl.DateTimeFormat('hy-AM', {
    year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'
  }).formatToParts(date).map(({type,value}) => [type,value]));
  return `${parts.day}.${parts.month}.${parts.year} · ${parts.hour}:${parts.minute}`;
}
// Focused practice: the course header shrinks to one title line and this link leaves
// the player for the course page. An unfinished session stays resumable there.
function showPlayerExit(href) {
  let link = document.getElementById('playerExitLink');
  if (!link) {
    link = document.createElement('a');
    link.id = 'playerExitLink';
    link.className = 'ghost button-link student-player-exit';
    document.querySelector('.topbar .row')?.prepend(link);
  }
  link.href = href;
  link.textContent = uiText("learn.workspace.course-page.showPlayerExit.005",undefined,learnerWorkspaceTextHy);
}
function clear() { historyView?.dispose();historyView=null;curriculumView?.dispose();curriculumView=null;disposeGuides(); disposeGuides = () => {}; disposeWriting(); disposeWriting = () => {}; disposePlayer(); disposePlayer = () => {}; root.replaceChildren(); document.body.removeAttribute('data-student-player'); document.getElementById('playerExitLink')?.remove(); document.getElementById('courseTitle').textContent = uiText("learn.workspace.course-page.clear.006",undefined,learnerWorkspaceTextHy); document.getElementById('courseSubtitle').textContent = ''; collectionNavigation(new URLSearchParams(location.search).get('tab')); }
async function load() {
  const previousVersion=version,writer=disposeWriting;
  if(writer.flush){const saved=await writer.flush();if(previousVersion!==version||writer!==disposeWriting)return;
    if(!saved){history.replaceState({},'',lastCourseUrl);window.dispatchEvent(new CustomEvent('haiedu-home-selection'));return;}}
  lastCourseUrl = location.href;
  const request = ++version;
  loading=true;
  clear();
  const tab = new URLSearchParams(location.search).get('tab') || 'course';
  root.classList.remove('hidden');
  document.getElementById('courseLoading').classList.remove('hidden');
  const valid = () => request === version;
  try {
    const selection = readLearningSelection(location.search);
    if (!selection) throw new Error(uiText("learn.workspace.course-page.load.007",undefined,learnerWorkspaceTextHy));
    const expectedSessionId=readExpectedSessionId(location.search);
    if(expectedSessionId!==undefined&&(!['course','assessment','progress'].includes(tab)||!['diagnostic','practice','mastery_check','chapter_review'].includes(new URLSearchParams(location.search).get('action'))))throw Error(uiText("learn.workspace.course-page.load.008",undefined,learnerWorkspaceTextHy));
    const expectedWork=readExpectedWritingWork(location.search);
    if(expectedWork!==undefined&&tab!=='writing')throw Error(uiText("learn.workspace.course-page.load.009",undefined,learnerWorkspaceTextHy));
    const { data: auth } = await supabase.auth.getSession();
    if (!valid()) return;
    if (!auth.session) throw new Error(uiText("learn.workspace.course-page.load.010",undefined,learnerWorkspaceTextHy));
    accountId = auth.session.user.id;
    const {data:navigation,error:accessError,stale}=await access.read();
    if(stale)return;
    if (!valid()) return;
    const context = navigation?.contexts?.find(c => sameContext(c,selection));
    if (accessError || !context) throw new Error(uiText("learn.workspace.course-page.load.011",undefined,learnerWorkspaceTextHy));
    publishLearnerAccess(navigation);
    rememberLearningSelection(accountId, context);
    const planId = tab === 'course' ? readFocusPlanId(location.search) : null;
    collectionNavigation(tab, context, planId);
    const { data, error } = await invokeRateAware(supabase,'get-student-dashboard',{body:selection});
    if (!valid()) return;
    if (error || !data?.dashboardVersion) throw (rateLimitMessage(error) ? error : (new Error(uiText("learn.workspace.course-page.load.012",undefined,learnerWorkspaceTextHy))));
    // The unit is the title; retain the authorized school alongside course, class and year.
    document.getElementById('courseTitle').textContent = context.unitTitleHy;
    document.getElementById('courseSubtitle').textContent = [courseLabel(context), context.className, context.schoolName, context.academicYearLabel].filter(Boolean).join(' · ');
    const modes = { diagnostic:uiText("learn.workspace.course-page.load.013",undefined,learnerWorkspaceTextHy), practice:uiText("learn.workspace.course-page.load.014",undefined,learnerWorkspaceTextHy), mastery_check:uiText("learn.workspace.course-page.load.015",undefined,learnerWorkspaceTextHy), chapter_review:uiText("learn.workspace.course-page.load.016",undefined,learnerWorkspaceTextHy) };
    const baselineView = baselinePresentation(context, data);
    const action = (mode, spec, skillId) => {
      const legacy = registeredExtensionHref(spec.extensionKey,mode,context);
      if (legacy && skillId) { const url=new URL(legacy,location.href);url.searchParams.set('skill',skillId);return url.href; }
      const focusPlanId = mode === 'diagnostic' ? planId : null;
      if (legacy && focusPlanId) return legacy+'&focusPlanId='+focusPlanId;
      return legacy || contextHref(context,tab,{action:mode,skill:skillId,focusPlanId});
    };
    const active = data.activeSession;
    const activeSpec = active?.policyBindingId ? {status:'configured'} : data.modes[active?.mode];
    const answeredShare = Number.isFinite(active?.answered) && Number.isFinite(active?.planned) && active.planned > 0 ? Math.min(100, Math.max(0, Math.round(active.answered / active.planned * 100))) : null;
    // The bar repeats the answered/planned text visually, so it is hidden from assistive technology.
    const resume = active ? `<section class="card course-active-session" aria-label="${uiText("learn.workspace.course-page.load.017",undefined,learnerWorkspaceTextHy)}"><div><h2>${uiText("learn.workspace.course-page.load.018",undefined,learnerWorkspaceTextHy)}</h2><p>${esc(modes[active.mode])}${uiText("learn.workspace.course-page.load.019",undefined,learnerWorkspaceTextHy)}${active.answered}/${active.planned}${uiText("learn.workspace.course-page.load.020",undefined,learnerWorkspaceTextHy)}</p>${answeredShare == null ? '' : `<span class="course-session-bar" aria-hidden="true"><span style="width:${answeredShare}%"></span></span>`}</div><a class="button-link course-resume" href="${esc(action(active.mode,activeSpec ?? {}))}">${uiText("learn.workspace.course-page.load.021",undefined,learnerWorkspaceTextHy)}${esc(modes[active.mode])}</a></section>` : '';
    const modeCards = Object.entries(modes).map(([mode,label]) => {
      const spec = data.modes[mode];
      const enabled = spec?.status === 'configured' || spec?.status === 'registered_legacy';
      const locked = enabled && mode !== 'diagnostic' && !data.practiceAccess.unlocked;
      const done = mode === 'diagnostic' && data.baseline;
      const recognized = mode === 'diagnostic' && baselineView.kind === 'recognized';
      const unavailableBaseline = mode === 'diagnostic' && baselineView.kind === 'unavailable';
      const masteryReady = data.skills.some(s => s.requiredForReadiness !== false) && data.skills.filter(s => s.requiredForReadiness !== false).every(s => s.ready === true);
      const state = data.lifecycle?.state;
      const retryReady = /^mastery_retry_\d+_ready$/.test(state ?? '');
      const reviewRequired = /^review_required_attempt_\d+$/.test(state ?? '');
      const masteryBlocked = enabled && mode === 'mastery_check' && !active && (reviewRequired || (!retryReady && !masteryReady));
      const final = ['mastery_passed','mastery_failed_final'].includes(state);
      const disabled = Boolean(active) || !enabled || locked || done || (mode === 'mastery_check' && (masteryBlocked || final));
      const rules = assessmentRules(spec,data.skills) || assessmentSkillRules(spec,data.skills);
      if (recognized || unavailableBaseline) return `<article class="card course-mode-card" data-baseline-origin="${baselineView.kind}">${modeIcon(mode)}<h3>${uiText("learn.workspace.course-page.load.022",undefined,learnerWorkspaceTextHy)}</h3><p>${esc(recognized ? recognizedBaselineCopy.detail : unavailableBaselineCopy)}</p>${recognized ? `<p>${uiText("learn.workspace.course-page.load.023",undefined,learnerWorkspaceTextHy)}</p>` : ''}</article>`;
      return `<article class="card course-mode-card">${modeIcon(mode)}<h3>${label}</h3><p>${enabled ? `${spec.questions}${uiText("learn.workspace.course-page.load.024",undefined,learnerWorkspaceTextHy)}${spec.hintsAllowed ? uiText("learn.workspace.course-page.load.025",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-page.load.026",undefined,learnerWorkspaceTextHy)}` : uiText("learn.workspace.course-page.load.027",undefined,learnerWorkspaceTextHy)}</p>${spec?.minimumPercent != null ? `<p>${uiText("learn.workspace.course-page.load.028",undefined,learnerWorkspaceTextHy)}${spec.minimumPercent}%</p>` : ''}${rules ? `<details class="student-rule-details" open><summary>${uiText("learn.workspace.course-page.load.029",undefined,learnerWorkspaceTextHy)}</summary>${rules}</details>` : ''}${done ? `<p>${uiText("learn.workspace.course-page.load.030",undefined,learnerWorkspaceTextHy)}</p>` : locked ? `<p>${uiText("learn.workspace.course-page.load.031",undefined,learnerWorkspaceTextHy)}</p>` : masteryBlocked && mode==='mastery_check' ? `<p>${uiText("learn.workspace.course-page.load.032",undefined,learnerWorkspaceTextHy)}</p>` : ''}${disabled ? '' : `<a class="button-link" aria-label="${uiText("learn.workspace.course-page.load.033",undefined,learnerWorkspaceTextHy)}${label}" href="${esc(action(mode,spec))}">${uiText("learn.workspace.course-page.load.034",undefined,learnerWorkspaceTextHy)}</a>`}</article>`;
    }).join('');
    // 16.5B review, Phase 4 (R6): students see the skill name; the internal code appears only
    // when two skills in this list share a name.
    const skillLabel = s => !s.nameHy ? esc(s.code) : data.skills.filter(other => other.nameHy === s.nameHy).length > 1 ? `${esc(s.nameHy)} <small class="student-skill-code">${esc(s.code)}</small>` : esc(s.nameHy);
    const skills = data.skills.map(s=>`<tr role="row"><td role="cell">${skillLabel(s)}${s.requiredForReadiness === false ? `<small class="student-skill-note">${uiText("learn.workspace.course-page.load.035",undefined,learnerWorkspaceTextHy)}</small>` : ''}</td><td role="cell">${skillEvidence(s)}</td><td role="cell">${readinessBadge(s)}</td>${tab === 'progress' ? '' : `<td role="cell">${data.practiceAccess.unlocked && ['configured','registered_legacy'].includes(data.modes.practice.status) ? `<a href="${esc(action('practice',data.modes.practice,s.id))}">${uiText("learn.workspace.course-page.load.036",undefined,learnerWorkspaceTextHy)}</a>` : ''}</td>`}</tr>`).join('');
    const legacyCourse = registeredExtensionHref(context.extensionKey,'course',context);
    const history = data.history.map(s=>`<li><div class="assessment-record-heading"><h3>${esc(modes[s.mode])}</h3><time datetime="${esc(s.completedAt)}" title="${uiText("learn.workspace.course-page.load.037",undefined,learnerWorkspaceTextHy)}">${esc(completionDate(s.completedAt))}</time></div><div>${assessmentResultMarkup(s.assessmentResult,{includeScope:false,hideUnassessed:true}) || `${s.correct}/${s.answered}${s.percent==null?'':` · ${s.percent}%`}`}</div></li>`).join('');
    const skillHeader = `<thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader" class="course-skill-name">${uiText("learn.workspace.course-page.load.038",undefined,learnerWorkspaceTextHy)}</th><th scope="col" role="columnheader">${uiText("learn.workspace.course-page.load.039",undefined,learnerWorkspaceTextHy)}</th><th scope="col" role="columnheader">${uiText("learn.workspace.course-page.load.040",undefined,learnerWorkspaceTextHy)}</th>${tab === 'progress' ? '' : `<th scope="col" role="columnheader">${uiText("learn.workspace.course-page.load.041",undefined,learnerWorkspaceTextHy)}</th>`}</tr></thead>`;
    const skillTable = `<div class="matrix-wrap" tabindex="0" role="region" aria-label="${uiText("learn.workspace.course-page.load.042",undefined,learnerWorkspaceTextHy)}"><table class="course-table" role="table">${skillHeader}<tbody role="rowgroup">${skills || `<tr role="row"><td role="cell" colspan="${tab === 'progress' ? 3 : 4}">${uiText("learn.workspace.course-page.load.043",undefined,learnerWorkspaceTextHy)}</td></tr>`}</tbody></table></div>`;
    const evidenceScope = `<p class="subtle" data-learner-evidence-scope>${uiText("learn.workspace.course-page.load.044",undefined,learnerWorkspaceTextHy)}</p>`;
    // Phase 4 (R5): on Progress the scope notes fold away so the skills come first.
    const learningContent = tab === 'progress'
      ? `<section class="card course-data-section"><h2>${uiText("learn.workspace.course-page.load.045",undefined,learnerWorkspaceTextHy)}</h2><details class="assessment-scope student-evidence-notes"><summary>${uiText("learn.workspace.course-page.load.046",undefined,learnerWorkspaceTextHy)}</summary>${evidenceScope}<p class="subtle">${uiText("learn.workspace.course-page.load.047",undefined,learnerWorkspaceTextHy)}</p></details>${skillTable}</section>`
      : `${active ? '' : `<div class="amp-subject-grid">${modeCards}</div>`}${tab === 'course' ? `<section class="card course-data-section" id="courseSkills"><h2>${uiText("learn.workspace.course-page.load.048",undefined,learnerWorkspaceTextHy)}</h2>${readinessSummary(data)}${evidenceScope}${skillTable}</section>` : ''}`;
    const chapters = navigation.contexts.filter(c=>sameCourse(c,context)).sort((a,b)=>a.unitSequence-b.unitSequence);
    const chapterLinks = chapters.length>1 ? `<nav class="row course-chapters" aria-label="${uiText("learn.workspace.course-page.load.049",undefined,learnerWorkspaceTextHy)}">${chapters.map(c=>`<a class="button-link ghost" href="${esc(contextHref(c,tab))}"${sameContext(c,context)?' aria-current="page"':''}>${esc(c.unitTitleHy)}</a>`).join('')}</nav>` : '';
    // Three primary sections first; guides, written work and materials follow the current work as secondary links.
    const sectionLink = ([t,l]) => `<a class="button-link ghost" href="${esc(contextHref(context,t))}"${t===tab?' aria-current="page"':''}>${l}</a>`;
    const sections = `<nav class="row course-tabs" aria-label="${uiText("learn.workspace.course-page.load.050",undefined,learnerWorkspaceTextHy)}"><div class="course-tabs-primary">${[['assessment',uiText("learn.workspace.course-page.load.051",undefined,learnerWorkspaceTextHy)],['course',uiText("learn.workspace.course-page.load.052",undefined,learnerWorkspaceTextHy)],['progress',uiText("learn.workspace.course-page.load.053",undefined,learnerWorkspaceTextHy)]].map(sectionLink).join('')}</div></nav>`;
    const moreSections = `<nav class="row course-tabs course-tabs-more" aria-label="${uiText("learn.workspace.course-page.load.054",undefined,learnerWorkspaceTextHy)}"><div class="course-tabs-secondary">${[['guides',uiText("learn.workspace.course-page.load.055",undefined,learnerWorkspaceTextHy)],['writing',uiText("learn.workspace.course-page.load.056",undefined,learnerWorkspaceTextHy)]].map(sectionLink).join('')}<a class="button-link ghost" href="${esc(resourceHref(context))}">${uiText("learn.workspace.course-page.load.057",undefined,learnerWorkspaceTextHy)}</a></div></nav>`;
    // The course tab leads with the learner's current work; its decorative banner is omitted.
    const resultMarkup = baselineView.kind === 'unavailable' ? '' : data.baseline?.assessmentResult
      ? assessmentResultMarkup(data.baseline.assessmentResult,{hideUnassessed:true,includeScope:baselineView.kind === 'native'})
      : data.baseline ? `<p>${uiText("learn.workspace.course-page.load.058",undefined,learnerWorkspaceTextHy)}${esc(data.baseline.correct)}/${esc(data.baseline.answered)} · ${esc(data.baseline.percent)}%</p>` : `<p>${uiText("learn.workspace.course-page.load.059",undefined,learnerWorkspaceTextHy)}</p>`;
    const baselineOverview = baselineView.kind === 'unavailable' ? `<p data-baseline-unavailable>${esc(unavailableBaselineCopy)}</p>`
      : baselineView.kind === 'recognized' || baselineView.kind === 'previous'
        ? `<div data-baseline-origin="${baselineView.kind}"><p><strong>${esc(baselineView.kind === 'recognized' ? recognizedBaselineCopy.title : uiText("learn.workspace.course-page.load.060",undefined,learnerWorkspaceTextHy))}</strong></p>${resultMarkup}${baselineView.kind === 'recognized' ? `<p data-baseline-recognition>${esc(recognizedBaselineCopy.detail)} ${esc(recognizedBaselineCopy.explanation)}</p>` : ''}</div>`
        : resultMarkup;
    const overview = `${baselineOverview}${data.lifecycle ? `<p>${uiText("learn.workspace.course-page.load.061",undefined,learnerWorkspaceTextHy)}${data.lifecycle.attemptsUsed}/${data.maximumAttempts ?? '—'}</p>` : ''}`;
    // Phase 4 (R5): Progress shows the baseline result inside its banner instead of a separate card.
    root.innerHTML = `${chapterLinks}${sections}${tab === 'course' ? '' : courseHero(tab,data,tab === 'progress' ? overview : '')}
      ${tab === 'progress' ? '' : resume}${moreSections}${tab === 'progress' ? '' : `<section class="card course-overview" aria-label="${uiText("learn.workspace.course-page.load.062",undefined,learnerWorkspaceTextHy)}">${overview}</section>`}
      ${legacyCourse ? `<div><a class="button-link ghost" href="${esc(legacyCourse)}">${uiText("learn.workspace.course-page.load.063",undefined,learnerWorkspaceTextHy)}</a></div>` : ''}<div id="learningPlayer"></div>${learningContent}
      <section class="card course-data-section course-history-section" aria-labelledby="courseHistoryTitle"><h2 id="courseHistoryTitle">${uiText("learn.workspace.course-page.load.064",undefined,learnerWorkspaceTextHy)}</h2>${history?assessmentScopeMarkup({disclosure:true}):''}<ol class="assessment-history-list" aria-label="${uiText("learn.workspace.course-page.load.065",undefined,learnerWorkspaceTextHy)}">${history || `<li>${uiText("learn.workspace.course-page.load.066",undefined,learnerWorkspaceTextHy)}</li>`}</ol></section><div id="courseCurriculumWork"></div><div id="coursePreviousHistory"></div>`;
    if(['course','assessment','progress'].includes(tab)){
      curriculumView=mountCurriculumWork({root:root.querySelector('#courseCurriculumWork'),client:supabase,actorId:accountId,filter:{enrollmentId:context.enrollmentId,unitId:context.unitId},isCurrent:valid});
      historyView=mountStudentHistory({root:root.querySelector('#coursePreviousHistory'),client:supabase,actorId:accountId,filter:{enrollmentId:context.enrollmentId,unitId:context.unitId},isCurrent:valid});
    }
    // Keep the selected chapter visible in the phone's scrollable chapter row (horizontal only).
    const chapterRow = root.querySelector('.course-chapters'), currentChapter = chapterRow?.querySelector('[aria-current=page]');
    // 16.5B review D2: a fade marks chips scrolled out of view in the phone's chapter row.
    if (chapterRow) {
      const edges = () => { chapterRow.toggleAttribute('data-more-before', chapterRow.scrollLeft > 2); chapterRow.toggleAttribute('data-more-after', chapterRow.scrollLeft + chapterRow.clientWidth < chapterRow.scrollWidth - 2); };
      chapterRow.addEventListener('scroll', edges, { passive: true });
      requestAnimationFrame(edges);
    }
    if (chapterRow && currentChapter && chapterRow.scrollWidth > chapterRow.clientWidth) chapterRow.scrollLeft += currentChapter.getBoundingClientRect().left - chapterRow.getBoundingClientRect().left - 8;
    if (tab === 'guides') {
      root.querySelectorAll(':scope > :not(nav):not(.student-course-hero)').forEach(node => node.remove());
      const guidesRoot = document.createElement('div');
      root.append(guidesRoot);
      disposeGuides = mountUnitGuides({root:guidesRoot,supabase,context:selection,isCurrent:valid});
      return;
    }
    if (tab === 'writing') {
      root.querySelectorAll(':scope > :not(nav):not(.student-course-hero)').forEach(node => node.remove());
      const writingRoot = document.createElement('div');
      root.append(writingRoot);
      disposeWriting = mountWrittenWork({root:writingRoot,supabase,context:selection,actorId:auth.session.user.id,isCurrent:valid,expectedWork,initialTaskId:/^[0-9a-f-]{36}$/i.test(new URLSearchParams(location.search).get("writingTask")??"")?new URLSearchParams(location.search).get("writingTask"):null});
      return;
    }
    const requestedMode = new URLSearchParams(location.search).get('action');
    // Show the ordinary diagnostic action, including its existing availability
    // rules. Arriving from an assignment never starts a session on its own.
    if (planId && !requestedMode) {
      const start=root.querySelector('a[href*="focusPlanId="]');
      if(start)start.focus();
    }
    if (requestedMode && Object.hasOwn(modes,requestedMode) && (data.modes[requestedMode]?.status==='configured' || active?.policyBindingId || expectedSessionId!==undefined)) {
      document.body.dataset.studentPlayer = 'active';
      showPlayerExit(contextHref(context, tab, {focusPlanId:planId}));
      disposePlayer = mountLearningPlayer({root:document.getElementById('learningPlayer'),supabase,context,skills:data.skills,mode:requestedMode,targetSkillId:new URLSearchParams(location.search).get('skill'),expectedSessionId,isCurrent:valid,
        onResult:requestedMode==='diagnostic'&&planId?target=>appendAssignmentReturn(target,planId):undefined,onComplete:()=>{ const url=new URL(location.href);url.searchParams.delete('action');url.searchParams.delete('skill');url.searchParams.delete('expectedSessionId');window.history.replaceState({},'',url);load(); }});
    }
  } catch(error) {
    if(valid())publishLearnerAccess({contexts:[],accessStatus:'unavailable'});
    if (valid()) root.textContent = error.message === 'invalid_context_selection'
      ? uiText("learn.workspace.course-page.load.067",undefined,learnerWorkspaceTextHy)
      : /[\u0531-\u0587]/.test(error.message ?? '') ? error.message
      : uiText("learn.workspace.course-page.load.068",undefined,learnerWorkspaceTextHy);
  }
  finally { if (valid()) {loading=false;document.getElementById('courseLoading').classList.add('hidden');} }
}
access.subscribe(({reason,session})=>{
 if(reason==='TOKEN_REFRESHED'&&!loading){
  // Keep an active answer/focus intact. Every action still authorizes on the
  // server; recheck navigation without restarting a learning session.
  const request=version;
  setTimeout(async()=>{const {data,error,stale}=await access.read();if(stale||request!==version)return;
   let selection;try{selection=readLearningSelection(location.search);}catch{selection=null;}
   if(!selection||error||!data?.contexts?.some(c=>sameContext(c,selection))){++version;clear();root.textContent=uiText("learn.workspace.course-page._top_.069",undefined,learnerWorkspaceTextHy);publishLearnerAccess({contexts:[]});}
   else publishLearnerAccess(data);
  },0);return;
 }
 clearTimeout(loadTimer);++version;accountId=session?.user?.id??null;clear();publishLearnerAccess({contexts:[],accessStatus:accountId?'loading':'signed_out'});
 if(reason==='pagehide'||!session){loading=false;document.getElementById('courseLoading').classList.add('hidden');return;}
 scheduleLoad();
});
window.addEventListener('popstate',scheduleLoad);
scheduleLoad();
