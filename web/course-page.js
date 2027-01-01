import {unitName} from './unit-names.mjs';
import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {learnerAccess,publishLearnerAccess} from './learner-access.mjs';
import {courseHero,modeIcon,readinessSummary,skillStatus,unaidedNote} from './student-course-presentation.mjs';
import {studentIcon} from './student-visuals.mjs';
import {answersNeededText,courseSteps,missingStepNotes,nextStepText,questionSummary,stepStatus} from './course-steps.mjs';
import {bindPastWork,checkAttemptsMarkup,checkRulesMarkup,hasPassMark,passMarkText,pastWorkMarkup,weakSkillNames,workDay,workScore} from './course-results.mjs';
import {assessmentRules,assessmentSkillRules,assessmentResultMarkup,assessmentScopeMarkup} from './assessment-reporting.mjs';
import {baselinePresentation,recognizedBaselineCopy,unavailableBaselineCopy} from './baseline-recognition-presentation.mjs';
import {mountStudentHistory} from './student-history.mjs';
import {mountCurriculumWork,readExpectedSessionId,readExpectedWritingWork} from './curriculum-work.mjs';
import { createClient } from './supabase-browser.bundle.mjs';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';
import { readLearningSelection, sameContext, sameCourse, contextHref, studentHomeHref, courseLabel, rememberLearningSelection, escapeHtml as esc } from './learning-navigation.mjs';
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
function collectionNavigation(tab, context = null) {
  const writing = tab === 'writing';
  const link = document.getElementById('courseCollectionLink');
  if (link) {
    link.href = studentHomeHref(writing ? 'work' : 'courses', context);
    link.textContent = writing ? uiText("learn.workspace.course-page.collectionNavigation.001",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-page.collectionNavigation.002",undefined,learnerWorkspaceTextHy);
  }
  const label = document.getElementById('courseCollectionLabel');
  if (label) label.textContent = writing ? uiText("learn.workspace.course-page.collectionNavigation.003",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-page.collectionNavigation.004",undefined,learnerWorkspaceTextHy);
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
// The unit names the page until a written task opens; then the task does, and the course's other
// sections step aside so the student meets one heading and the work itself.
function courseHeading(context) {
  const title = document.getElementById('courseTitle');
  title.textContent = unitName(context);
  title.removeAttribute('lang');
  document.getElementById('courseSubtitle').textContent = [courseLabel(context), context.className, context.schoolName, context.academicYearLabel].filter(Boolean).join(' · ');
}
function showWritingTask(context, task) {
  const wasList = !document.body.hasAttribute('data-student-writing-task');
  document.body.toggleAttribute('data-student-writing-task', Boolean(task));
  if (task && wasList) window.scrollTo(0, 0);
  courseHeading(context);
  if (!task?.title) return;
  const title = document.getElementById('courseTitle');
  title.textContent = task.title;
  title.lang = task.locale;
  document.getElementById('courseSubtitle').textContent = [courseLabel(context), unitName(context)].filter(Boolean).join(' · ');
}
function clear() { document.body.removeAttribute('data-student-writing-task'); historyView?.dispose();historyView=null;curriculumView?.dispose();curriculumView=null;disposeGuides(); disposeGuides = () => {}; disposeWriting(); disposeWriting = () => {}; disposePlayer(); disposePlayer = () => {}; root.replaceChildren(); document.body.removeAttribute('data-student-player'); document.getElementById('playerExitLink')?.remove(); document.getElementById('courseUnitPicker')?.remove(); document.getElementById('courseTitle').textContent = uiText("learn.workspace.course-page.clear.006",undefined,learnerWorkspaceTextHy); document.getElementById('courseSubtitle').textContent = ''; collectionNavigation(new URLSearchParams(location.search).get('tab')); }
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
    collectionNavigation(tab, context);
    const { data, error } = await invokeRateAware(supabase,'get-student-dashboard',{body:selection});
    if (!valid()) return;
    if (error || !data?.dashboardVersion) throw (rateLimitMessage(error) ? error : (new Error(uiText("learn.workspace.course-page.load.012",undefined,learnerWorkspaceTextHy))));
    // The unit is the title; retain the authorized school alongside course, class and year.
    courseHeading(context);
    const modes = { diagnostic:uiText("learn.workspace.course-page.load.013",undefined,learnerWorkspaceTextHy), practice:uiText("learn.workspace.course-page.load.014",undefined,learnerWorkspaceTextHy), mastery_check:uiText("learn.workspace.course-page.load.015",undefined,learnerWorkspaceTextHy), chapter_review:uiText("learn.workspace.course-page.load.016",undefined,learnerWorkspaceTextHy) };
    const baselineView = baselinePresentation(context, data);
    const action = (mode, spec, skillId) => {
      const legacy = registeredExtensionHref(spec.extensionKey,mode,context);
      if (legacy && skillId) { const url=new URL(legacy,location.href);url.searchParams.set('skill',skillId);return url.href; }
      return legacy || contextHref(context,tab,{action:mode,skill:skillId});
    };
    const active = data.activeSession;
    const activeSpec = active?.policyBindingId ? {status:'configured'} : data.modes[active?.mode];
    const answeredShare = Number.isFinite(active?.answered) && Number.isFinite(active?.planned) && active.planned > 0 ? Math.min(100, Math.max(0, Math.round(active.answered / active.planned * 100))) : null;
    // The bar repeats the answered/planned text visually, so it is hidden from assistive technology.
    const resume = active ? `<section class="card course-active-session" aria-label="${uiText("learn.workspace.course-page.load.017",undefined,learnerWorkspaceTextHy)}"><div><h2>${uiText("learn.workspace.course-page.load.018",undefined,learnerWorkspaceTextHy)}</h2><p>${esc(modes[active.mode])}${uiText("learn.workspace.course-page.load.019",undefined,learnerWorkspaceTextHy)}${active.answered}/${active.planned}${uiText("learn.workspace.course-page.load.020",undefined,learnerWorkspaceTextHy)}</p>${answeredShare == null ? '' : `<span class="course-session-bar" aria-hidden="true"><span style="width:${answeredShare}%"></span></span>`}</div><a class="button-link course-resume" href="${esc(action(active.mode,activeSpec ?? {}))}">${uiText("learn.workspace.course-page.load.021",undefined,learnerWorkspaceTextHy)}${esc(modes[active.mode])}</a></section>` : '';
    const view = courseSteps(data, baselineView.kind);
    const chapters = navigation.contexts.filter(c=>sameCourse(c,context)).sort((a,b)=>a.unitSequence-b.unitSequence);
    // Only units this learner may already open are in the list, so the button never leads to a closed one.
    const nextUnit = chapters.find(c=>c.unitSequence>context.unitSequence) ?? null;
    // A registered older unit with a versioned rule sends that rule's own wording.
    const stepRules = spec => assessmentRules(spec,data.skills,{includeScope:false}) || `${spec?.ruleTextHy ? `<p data-testid="check-rule-text">${esc(spec.ruleTextHy)}</p>` : ''}${assessmentSkillRules(spec,data.skills)}`;
    // Every page state offers a given kind of work through one link only.
    const openLink = (step, className = 'button-link') => `<a class="${className}" data-testid="open-${step.mode}" aria-label="${uiText("learn.workspace.course-page.load.033",undefined,learnerWorkspaceTextHy)}${modes[step.mode]}" href="${esc(action(step.mode,step.spec))}">${uiText("learn.workspace.course-page.load.034",undefined,learnerWorkspaceTextHy)}</a>`;
    const notes = missingStepNotes(view, modes).map(note => `<p class="course-missing-step" data-testid="missing-step">${esc(note)}</p>`).join('');
    // Course: the one next step, then the unit's other steps as a short list.
    const next = view.next && nextStepText(view, data, {nextUnit});
    const nextHref = (view, step) => !step.action ? '' : view.next === 'finished' ? contextHref(nextUnit) : action(view.next, view.steps[view.next].spec, step.skillId);
    const nextStep = next ? `<section class="card course-next" data-testid="course-next-step" data-next-step="${view.next}" aria-labelledby="courseNextTitle">${next.action ? `<p class="student-context">${uiText("learn.workspace.course-page.load.070",undefined,learnerWorkspaceTextHy)}</p>` : ''}<h2 id="courseNextTitle">${esc(next.title)}</h2>${next.description ? `<p>${esc(next.description)}</p>` : ''}${next.action ? `<a class="button-link course-next-action" data-testid="open-${view.next === 'finished' ? 'next-unit' : view.next}" href="${esc(nextHref(view,next))}">${esc(next.action)}</a>` : ''}</section>` : '';
    const baselineNote = () => baselineView.kind === 'unavailable' ? esc(unavailableBaselineCopy)
      : `${esc(data.baseline.correct)}/${esc(data.baseline.answered)} · ${esc(data.baseline.percent)}%<br>${esc(recognizedBaselineCopy.detail)} ${esc(recognizedBaselineCopy.explanation)}`;
    // The same markers as «your path» on Home: done, locked, or the kind of work.
    const stepState = step => step.done || step.mode === 'mastery_check' && view.finished ? 'done' : step.locked || step.blocked ? 'locked' : 'open';
    const stepMarker = (mode, state) => `<span class="student-path-marker" aria-hidden="true">${state === 'done' ? studentIcon('check') : state === 'open' ? modeIcon(mode) : studentIcon('lock')}</span>`;
    const baselineDay = tab === 'assessment' && workDay(data.baseline?.completedAt ?? data.history.find(s=>s.mode==='diagnostic')?.completedAt);
    const stepRowsFor = wanted => Object.values(view.steps).filter(step => !step.missing && wanted(step)).map(step => step.attributed
      ? `<li data-testid="unit-step-${step.mode}" data-path-state="${baselineView.kind === 'recognized' ? 'done' : 'unavailable'}" data-baseline-origin="${baselineView.kind}">${stepMarker(step.mode, baselineView.kind === 'recognized' ? 'done' : 'unavailable')}<div><h3>${esc(baselineView.kind === 'recognized' ? recognizedBaselineCopy.title : modes[step.mode])}</h3><p>${baselineNote()}</p></div></li>`
      : `<li data-testid="unit-step-${step.mode}" data-path-state="${stepState(step)}" data-question-count="${esc(step.spec?.questions ?? '')}"${step.done ? ' data-step-done' : ''}>${stepMarker(step.mode, stepState(step))}<div><h3>${modes[step.mode]}</h3><p>${esc(stepStatus(step,view,data))}${step.done && baselineDay ? ` · ${esc(baselineDay)}` : ''}${step.done && baselineView.kind === 'previous' ? `<br>${uiText("learn.workspace.course-page.load.060",undefined,learnerWorkspaceTextHy)}` : ''}</p></div>${step.available ? openLink(step,'button-link ghost') : ''}</li>`).join('');
    const stepRows = stepRowsFor(step => step.mode !== view.next);
    const ruleBlocks = Object.values(view.steps).map(step => ({step,rules:step.missing || step.attributed ? '' : stepRules(step.spec)})).filter(({rules}) => rules)
      .map(({step,rules}) => `<section><h3>${modes[step.mode]}</h3>${step.spec.minimumPercent != null ? `<p>${uiText("learn.workspace.course-page.load.028",undefined,learnerWorkspaceTextHy)}${step.spec.minimumPercent}%</p>` : ''}${rules}</section>`).join('') + (Object.values(view.steps).some(step => !step.missing && !step.attributed && assessmentRules(step.spec,data.skills)) ? assessmentScopeMarkup() : '');
    const unitSteps = stepRows || notes || ruleBlocks ? `<section class="card course-steps" data-testid="unit-steps" aria-labelledby="courseStepsTitle"><h2 id="courseStepsTitle">${uiText("learn.workspace.course-page.load.071",undefined,learnerWorkspaceTextHy)}</h2>${stepRows ? `<ol>${stepRows}</ol>` : ''}${notes}${ruleBlocks ? `<details class="student-rule-details"><summary>${uiText("learn.workspace.course-page.load.029",undefined,learnerWorkspaceTextHy)}</summary>${ruleBlocks}</details>` : ''}</section>` : '';
    // Assessments: the final check's attempts, the unit's other work, then the check's rules once.
    const check = view.steps.mastery_check, attempts = checkAttemptsMarkup(data.history,data.skills);
    const passMark = check.spec?.minimumPercent;
    const checkCard = check.missing ? '' : `<section class="card course-check" data-testid="unit-step-mastery_check" data-path-state="${stepState(check)}" data-question-count="${esc(check.spec?.questions ?? '')}" aria-labelledby="courseCheckTitle"><div class="course-check-heading"><h2 id="courseCheckTitle">${modes.mastery_check}</h2>${check.available ? openLink(check) : ''}</div>${view.passed ? '' : `<p>${esc(stepStatus(check,view,data))}</p>`}${passMark == null ? '' : `<p class="subtle">${esc(passMarkText(passMark))}${hasPassMark(data.history) ? uiText("learn.workspace.course-page.load.088",undefined,learnerWorkspaceTextHy) : ''}</p>`}${attempts}</section>`;
    const otherRows = stepRowsFor(step => step.mode !== 'mastery_check');
    const otherWork = otherRows || notes ? `<section class="card course-steps" data-testid="unit-steps" aria-labelledby="courseWorkTitle"><h2 id="courseWorkTitle">${uiText("learn.workspace.course-page.load.086",undefined,learnerWorkspaceTextHy)}</h2>${otherRows ? `<ol>${otherRows}</ol>` : ''}${notes}</section>` : '';
    const checkRules = check.missing || !check.enabled ? '' : `<section class="card course-check-rules" data-testid="check-rules" aria-labelledby="courseRulesTitle"><h2 id="courseRulesTitle">${uiText("learn.workspace.course-page.load.087",undefined,learnerWorkspaceTextHy)}</h2>${checkRulesMarkup(check.spec,{maximumAttempts:data.maximumAttempts,reviewPrepared:view.steps.chapter_review.enabled})}${ruleBlocks ? `<details class="student-rule-details"><summary>${uiText("learn.workspace.course-page.load.085",undefined,learnerWorkspaceTextHy)}</summary>${ruleBlocks}</details>` : ''}</section>`;
    // 16.5B review, Phase 4 (R6): students see the skill name; the internal code appears only
    // when two skills in this list share a name.
    const skillLabel = s => !s.nameHy ? esc(s.code) : data.skills.filter(other => other.nameHy === s.nameHy).length > 1 ? `${esc(s.nameHy)} <small class="student-skill-code">${esc(s.code)}</small>` : esc(s.nameHy);
    const withheld = ['diagnostic','mastery_check'].includes(active?.mode);
    const canPractise = data.practiceAccess.unlocked && view.steps.practice.enabled;
    const neededNote = s => view.needed.includes(s) && answersNeededText(s);
    // «Not required» is said once by the fold that holds those skills, or beside the skill where there is no fold.
    const skillRow = (s,status,folded) => `<tr role="row"${status.started ? '' : ' data-skill-unstarted'}><td role="cell">${skillLabel(s)}${s.requiredForReadiness === false && !folded ? `<small class="student-skill-note">${uiText("learn.workspace.course-page.load.035",undefined,learnerWorkspaceTextHy)}</small>` : ''}${withheld ? '' : neededNote(s) ? `<small class="student-skill-note" data-testid="answers-needed">${esc(neededNote(s))}</small>` : unaidedNote(s)}</td><td role="cell">${status.evidence}</td><td role="cell">${status.badge}</td>${tab === 'progress' ? '' : `<td role="cell">${canPractise ? `<a href="${esc(action('practice',data.modes.practice,s.id))}">${uiText("learn.workspace.course-page.load.036",undefined,learnerWorkspaceTextHy)}</a>` : ''}</td>`}</tr>`;
    const skillRows = data.skills.map(skill => ({skill,status:skillStatus(skill,withheld)}));
    const legacyCourse = registeredExtensionHref(context.extensionKey,'course',context);
    const skillHeader = `<thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader" class="course-skill-name">${uiText("learn.workspace.course-page.load.038",undefined,learnerWorkspaceTextHy)}</th><th scope="col" role="columnheader">${uiText("learn.workspace.course-page.load.039",undefined,learnerWorkspaceTextHy)}</th><th scope="col" role="columnheader">${uiText("learn.workspace.course-page.load.040",undefined,learnerWorkspaceTextHy)}</th>${tab === 'progress' ? '' : `<th scope="col" role="columnheader">${uiText("learn.workspace.course-page.load.041",undefined,learnerWorkspaceTextHy)}</th>`}</tr></thead>`;
    const skillTable = (rows, label = uiText("learn.workspace.course-page.load.042",undefined,learnerWorkspaceTextHy), folded = false) => `<div class="matrix-wrap" tabindex="0" role="region" aria-label="${esc(label)}"><table class="course-table" role="table">${skillHeader}<tbody role="rowgroup">${rows.map(({skill,status}) => skillRow(skill,status,folded)).join('') || `<tr role="row"><td role="cell" colspan="${tab === 'progress' ? 3 : 4}">${uiText("learn.workspace.course-page.load.043",undefined,learnerWorkspaceTextHy)}</td></tr>`}</tbody></table></div>`;
    // Course groups the skills by what to do with them: those to practise stay visible, those
    // the final check counts and those needing strengthening first; ready and unstarted ones fold. Progress keeps the unit's own order.
    const skillGroups = () => {
      if (withheld || !skillRows.length) return skillTable(skillRows);
      const group = name => skillRows.filter(row => row.status.group === name);
      const moreLabel = uiText("learn.workspace.course-page.load.081",undefined,learnerWorkspaceTextHy);
      const foldRows = (rows, name, label, summary = `${label} · ${rows.length}`) => rows.length ? `<details class="course-skill-group" data-testid="skills-${name}"><summary>${summary}</summary>${skillTable(rows,label,name === 'optional')}</details>` : '';
      // While the final check waits for skills, those come first, nearest to ready on top, and the rest fold.
      if (view.needed.length) {
        const rows = view.needed.map(skill => skillRows.find(row => row.skill === skill));
        const label = uiText("learn.workspace.course-page.load.082",undefined,learnerWorkspaceTextHy);
        const shown = rows.length > 4 ? rows.slice(0,3) : rows;
        const optional = skillRows.filter(row => row.skill.requiredForReadiness === false && row.status.group !== 'ready');
        return `<section data-testid="skills-needed"><h3 class="course-skill-heading">${label} · ${rows.length}</h3>${skillTable(shown,label)}${foldRows(rows.slice(shown.length),'needed-more',label,`${uiText("learn.workspace.course-page.load.084",undefined,learnerWorkspaceTextHy)} · ${rows.length-shown.length}`)}</section>${foldRows(group('ready'),'ready',uiText("learn.workspace.course-page.load.076",undefined,learnerWorkspaceTextHy))}${foldRows(optional,'optional',moreLabel,`${moreLabel} · ${optional.length} · ${uiText("learn.workspace.course-page.load.083",undefined,learnerWorkspaceTextHy)}`)}`;
      }
      const order = {developing:0,insufficient:1,unknown:2};
      const practise = group('practise').sort((a,b) => (a.skill.requiredForReadiness === false) - (b.skill.requiredForReadiness === false) || order[a.status.state] - order[b.status.state]);
      const practiseLabel = data.skills.some(s => typeof s.ready === 'boolean') ? uiText("learn.workspace.course-page.load.074",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-page.load.075",undefined,learnerWorkspaceTextHy);
      // Three rows are enough to choose from; a single leftover row is not worth a fold.
      const shown = practise.length > 4 ? practise.slice(0,Math.max(3,Math.min(4,practise.filter(row => row.skill.requiredForReadiness !== false).length))) : practise, rest = practise.slice(shown.length);
      const fold = (name, label) => foldRows(group(name), name, label);
      return `${practise.length ? `<section data-testid="skills-practise"><h3 class="course-skill-heading">${practiseLabel} · ${practise.length}</h3>${skillTable(shown,practiseLabel)}${foldRows(rest,'more',moreLabel)}</section>` : ''}${fold('ready',uiText("learn.workspace.course-page.load.076",undefined,learnerWorkspaceTextHy))}${fold('unstarted',uiText("learn.workspace.course-page.load.077",undefined,learnerWorkspaceTextHy))}`;
    };
    const evidenceScope = `<p class="subtle" data-learner-evidence-scope>${uiText("learn.workspace.course-page.load.044",undefined,learnerWorkspaceTextHy)}</p>`;
    // The scope notes fold away so the skills come first.
    const evidenceNotes = extra => `<details class="assessment-scope student-evidence-notes"><summary>${uiText("learn.workspace.course-page.load.046",undefined,learnerWorkspaceTextHy)}</summary>${evidenceScope}${extra}</details>`;
    const withheldNote = withheld ? `<p class="subtle" data-testid="skills-withheld">${uiText("learn.workspace.course-page.load.072",undefined,learnerWorkspaceTextHy)}</p>` : '';
    const learningContent = tab === 'progress'
      ? `<section class="card course-data-section"><h2>${uiText("learn.workspace.course-page.load.045",undefined,learnerWorkspaceTextHy)}</h2>${evidenceNotes(`<p class="subtle">${uiText("learn.workspace.course-page.load.047",undefined,learnerWorkspaceTextHy)}</p>`)}${withheldNote}${skillTable(skillRows)}</section>`
      : tab === 'course' ? `<section class="card course-data-section" id="courseSkills"><h2>${uiText("learn.workspace.course-page.load.048",undefined,learnerWorkspaceTextHy)}</h2>${readinessSummary(data)}${withheldNote}${skillGroups()}${evidenceNotes('')}</section>`
      : active ? '' : `${checkCard}${otherWork}${checkRules}`;
    // The unit title is the page title, so the course's units open from one link under it.
    const unitPicker = chapters.length>1 ? `<details class="course-unit-picker" id="courseUnitPicker" data-testid="unit-picker"><summary>${uiText("learn.workspace.course-page.load.073",undefined,learnerWorkspaceTextHy)}</summary><nav class="course-chapters" aria-label="${uiText("learn.workspace.course-page.load.049",undefined,learnerWorkspaceTextHy)}">${chapters.map(c=>`<a href="${esc(contextHref(c,tab))}"${sameContext(c,context)?' aria-current="page"':''}>${esc(unitName(c))}</a>`).join('')}</nav></details>` : '';
    // Three primary sections first; guides and written work close the page as secondary links
    // (the library is already in the main menu).
    const sectionLink = ([t,l]) => `<a class="button-link ghost" href="${esc(contextHref(context,t))}"${t===tab?' aria-current="page"':''}>${l}</a>`;
    const sections = `<nav class="row course-tabs" aria-label="${uiText("learn.workspace.course-page.load.050",undefined,learnerWorkspaceTextHy)}"><div class="course-tabs-primary">${[['course',uiText("learn.workspace.course-page.load.052",undefined,learnerWorkspaceTextHy)],['assessment',uiText("learn.workspace.course-page.load.051",undefined,learnerWorkspaceTextHy)],['progress',uiText("learn.workspace.course-page.load.053",undefined,learnerWorkspaceTextHy)]].map(sectionLink).join('')}</div></nav>`;
    const moreSections = `<nav class="row course-tabs course-tabs-more" aria-label="${uiText("learn.workspace.course-page.load.054",undefined,learnerWorkspaceTextHy)}"><div class="course-tabs-secondary">${[['guides',uiText("learn.workspace.course-page.load.055",undefined,learnerWorkspaceTextHy)],['writing',uiText("learn.workspace.course-page.load.056",undefined,learnerWorkspaceTextHy)]].map(sectionLink).join('')}</div></nav>`;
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
    const readingTab = ['guides','writing'].includes(tab);
    const currentWork = tab === 'progress' ? '' : resume || (tab === 'course' ? nextStep : '');
    const historyList = pastWorkMarkup(data.history,modes,data.skills) + (data.history.length ? assessmentScopeMarkup({disclosure:true}) : '');
    // One past-work section. The two archives keep reading their records only when chosen.
    const pastFilters = [['finished',uiText("learn.workspace.course-page.load.078",undefined,learnerWorkspaceTextHy)],['unfinished',uiText("learn.workspace.course-page.load.079",undefined,learnerWorkspaceTextHy)],['versions',uiText("learn.workspace.course-page.load.080",undefined,learnerWorkspaceTextHy)]]
      .map(([name,label],n) => `<button type="button" data-past-filter="${name}" data-testid="past-work-${name}" aria-pressed="${n === 0}">${label}</button>`).join('');
    const pastTitle = uiText("learn.workspace.course-page.load.064",undefined,learnerWorkspaceTextHy);
    const pastBody = `<div class="course-past-filters" role="group" aria-labelledby="courseHistoryTitle">${pastFilters}</div><div data-past-panel="finished">${historyList}</div><div id="courseCurriculumWork" data-past-panel="unfinished" hidden></div><div id="coursePreviousHistory" data-past-panel="versions" hidden></div>`;
    // It stays open on Progress, whose subject it is, and folds elsewhere.
    const pastWork = `<section class="card course-data-section course-history-section" data-testid="past-work" aria-labelledby="courseHistoryTitle">${tab === 'progress' ? `<h2 id="courseHistoryTitle">${pastTitle}</h2>${pastBody}` : `<details class="course-history-fold"><summary id="courseHistoryTitle">${pastTitle}</summary>${pastBody}</details>`}</section>`;
    if (unitPicker) document.getElementById('courseSubtitle').insertAdjacentHTML('afterend', unitPicker);
    root.innerHTML = `${sections}${['course','guides','writing'].includes(tab) ? '' : courseHero(tab,data,tab === 'progress' ? overview : '')}
      ${currentWork}${readingTab ? moreSections : ''}
      <div id="learningPlayer"></div>${tab === 'course' && !active ? unitSteps : ''}${learningContent}
      ${pastWork}
      ${legacyCourse ? `<div><a class="button-link ghost" href="${esc(legacyCourse)}">${uiText("learn.workspace.course-page.load.063",undefined,learnerWorkspaceTextHy)}</a></div>` : ''}${readingTab ? '' : moreSections}`;
    if(['course','assessment','progress'].includes(tab)){
      bindPastWork(root);
      curriculumView=mountCurriculumWork({root:root.querySelector('#courseCurriculumWork'),client:supabase,actorId:accountId,filter:{enrollmentId:context.enrollmentId,unitId:context.unitId},isCurrent:valid});
      historyView=mountStudentHistory({root:root.querySelector('#coursePreviousHistory'),client:supabase,actorId:accountId,filter:{enrollmentId:context.enrollmentId,unitId:context.unitId},isCurrent:valid});
      // Choosing an archive opens it, which is what makes it read its records.
      const past = root.querySelector('[data-testid=past-work]');
      past.querySelector('.course-past-filters').addEventListener('click', event => {
        const name = event.target.closest('[data-past-filter]')?.dataset.pastFilter;
        if (!name) return;
        past.querySelectorAll('[data-past-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.pastFilter === name)));
        past.querySelectorAll('[data-past-panel]').forEach(panel => { panel.hidden = panel.dataset.pastPanel !== name; });
        const archive = past.querySelector(`[data-past-panel="${name}"] :is([data-curriculum-work],[data-history-archive])`);
        if (archive) archive.open = true;
      });
    }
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
      disposeWriting = mountWrittenWork({root:writingRoot,supabase,context:selection,actorId:auth.session.user.id,isCurrent:valid,expectedWork,initialTaskId:/^[0-9a-f-]{36}$/i.test(new URLSearchParams(location.search).get("writingTask")??"")?new URLSearchParams(location.search).get("writingTask"):null,onTaskView:task=>showWritingTask(context,task)});
      return;
    }
    const requestedMode = new URLSearchParams(location.search).get('action');
    if (requestedMode && Object.hasOwn(modes,requestedMode) && (data.modes[requestedMode]?.status==='configured' || active?.policyBindingId || expectedSessionId!==undefined)) {
      document.body.dataset.studentPlayer = 'active';
      showPlayerExit(contextHref(context, tab));
      // After the last answer: the same next step the Course tab would show, from a fresh reply.
      const nextStep = async finishedId => {
        const {data:latest,error:latestError} = await invokeRateAware(supabase,'get-student-dashboard',{body:selection});
        if (!valid() || latestError || !latest?.dashboardVersion) return null;
        const latestView = courseSteps(latest, baselinePresentation(context, latest).kind);
        const step = latestView.next && nextStepText(latestView, latest, {nextUnit});
        // The next session opens on its own rules, so the check's «read the rules below» stays on the Course tab.
        const description = latestView.next === 'mastery_check' ? questionSummary(latestView.steps.mastery_check.spec) : step?.description;
        // A check that was not passed says what was needed and which skills held it back.
        const finished = (latest.history ?? []).find(work => work.id === finishedId), score = finished && workScore(finished);
        const report = score?.passed === false ? {checkNote:score.mark == null ? '' : passMarkText(score.mark),weakSkills:weakSkillNames(finished,latest.skills)} : {};
        return step || report.checkNote || report.weakSkills?.length ? {...report, ...step, description, href:step ? nextHref(latestView, step) : ''} : null;
      };
      disposePlayer = mountLearningPlayer({root:document.getElementById('learningPlayer'),supabase,context,skills:data.skills,mode:requestedMode,targetSkillId:new URLSearchParams(location.search).get('skill'),expectedSessionId,isCurrent:valid,nextStep,onComplete:()=>{ const url=new URL(location.href);url.searchParams.delete('action');url.searchParams.delete('skill');url.searchParams.delete('expectedSessionId');window.history.replaceState({},'',url);load(); }});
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
