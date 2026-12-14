import {uiText} from './interface-locale.mjs';
import {teacherHomeTextHy} from './teacher-home-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml} from './text-safety.mjs';
import {classNavigationHandoff} from './teacher-class-handoff.mjs';
import {createModalFocus} from './keyboard-focus.mjs';
import { signOutAccount } from './account-signout.mjs';
import { teacherDate, teacherDateTime } from './teacher-dates.mjs';
import { mountTeacherClassWorkspace } from './teacher-class-workspace.mjs';
import { mountTeacherLibrary } from './teacher-library-workspace.mjs';
import {mountAssignmentActivity} from './assignment-activity.mjs';
import {mountTeacherReview,mountTeacherToday,todayRequest,rememberTeacherClass,clearTeacherRecent,subjectArtwork,renderArchive,mountWrittenWork,assessmentResultMarkup,assessmentScopeMarkup,contractMarkup,skillAttentionBand,skillMatrixCell,skillEvidenceMarkup,schoolCheckResultMarkup,schoolCheckStatus,schoolAttemptMarkup,schoolSkillCardsMarkup,supportEvidence,supportFlag,answeredBeforeCheck,schoolNextStep,activeWorkProgress,recentAccuracySummary,SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,roleDestination,createClient} from "./teacher-dependencies.bundle.mjs";

// A delayed async head entry must not start a second read after SDK startup.
window.__haieduTeacherHomeStartup ||= Object.freeze({claim:()=>null,cancel:()=>{}});
const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
const drawerFocus = createModalFocus({
  container: $("studentDrawer"),
  dialog: $("studentDrawer").querySelector('[role="dialog"]'),
  initialFocus: $("closeDrawerBtn"),
  fallbackFocus: () => $("teacherPageTitle"),
});

let dashboard = null;
let assignmentActivity=null;
let assignmentActivitySignature=null;
let disposeToday=()=>{};
let disposeReview=()=>{};
let disposeAssignments=()=>{};
let disposeLibrary=()=>{};
let classWorkspace = null;
let classMutation = null;
let todayBoot=null;
let lastTeacherUrl=(window.location?.pathname??"")+(window.location?.search??"");
function hasUnsavedWork(){return Boolean(classMutation||classWorkspace?.hasUnsaved?.()||disposeLibrary.hasUnsaved?.()||disposeWriting.hasUnsaved?.()||disposeToday.hasUnsaved?.()||disposeReview.hasUnsaved?.());}
function allowTeacherLeave(){
 if(classMutation){classWorkspace?.status(uiText('teacherHome.teacher.allowTeacherLeave.001', undefined, teacherHomeTextHy));history.replaceState({},"",lastTeacherUrl);return false;}
 if(classWorkspace?.canLeave?.()===false){history.replaceState({},"",lastTeacherUrl);return false;}
 for(const controller of [disposeLibrary,disposeAssignments,disposeReview,disposeToday,disposeWriting]){
  if(controller.canLeave?!controller.canLeave():controller.hasUnsaved?.()&&!window.confirm(uiText('teacherHome.teacher.allowTeacherLeave.002', undefined, teacherHomeTextHy))){history.replaceState({},"",lastTeacherUrl);return false;}
 }
 return true;
}
let actorId = null;
let verifiedTeacherActor = null;
let teacherAuthGeneration = 0;
let directoryPages = {};
let directoryRequestVersion = 0;
let invitationRequestVersion = 0;
let archiveSearchTimer;
let retryClass=()=>{};
const pendingReads = new Map(),classReadGenerations=new WeakMap();
function readOnce(fn,body) {
  const generation=teacherAuthGeneration;
  const key=JSON.stringify([actorId,generation,dashboardLoadVersion,fn,body]);
  if(pendingReads.has(key))return pendingReads.get(key);
  const pending=invokeRateAware(supabase,fn,{body})
    .then(result=>generation===teacherAuthGeneration?result:{error:new Error('stale_session')})
    .catch(()=>({error:new Error("dashboard_read_failed")}))
    .finally(()=>{if(pendingReads.get(key)===pending)pendingReads.delete(key);});
  pendingReads.set(key,pending);return pending;
}
const dashboardRead=async body=>{
 const generation=teacherAuthGeneration,result=await readOnce('get-teacher-dashboard',body);
 if(body.readMode==='class'&&!result.error)for(const klass of result.data?.classes??[])classReadGenerations.set(klass,generation);
 return result;
};
function clearDetail() {
  classWorkspace?.dispose(); classWorkspace = null; classMutation = null;
  disposeLibrary();disposeLibrary=()=>{};
  disposeAssignments();disposeAssignments=()=>{};
  disposeReview();disposeReview=()=>{};
  disposeToday();disposeToday=()=>{};todayBoot=null;
  clearTimeout(archiveSearchTimer);directoryRequestVersion++;
  institutionalUnitLoadVersion++; invitationRequestVersion++;
  disposeWriting(); disposeWriting=()=>{}; closeDrawer({restoreFocus:false});
  $("matrixSkillNameList")?.replaceChildren();
  if ($("matrixSkillNames")) {
    $("matrixSkillNames").open = false;
    $("matrixSkillNames").classList.add("hidden");
  }
  for(const id of ["rosterAnalyticsCard","matrixAnalyticsCard","teacherWrittenWorkCard","teacherWorkflowEntries"]) $(id)?.classList.add("hidden");
  for(const id of ["teacherResourcesLink","teacherAssignResourceLink","teacherAssignWritingLink"]) $(id)?.removeAttribute("href");
}

// A class operation belongs to the captured actor and exact selection. Forced
// sign-out/account changes invalidate it; late replies never repaint a new class.
async function runClassAction(klass, name, options) {
  if (classMutation || !klass || selectedClass() !== klass || !dashboard) return {stale: true};
  const operation = {actor: actorId, dashboard: dashboardLoadVersion,
    detail: institutionalUnitLoadVersion, classId: klass.id, assignmentId: klass.assignmentId};
  const current = () => actorId === operation.actor && dashboardLoadVersion === operation.dashboard
    && institutionalUnitLoadVersion === operation.detail
    && selectedClassId === operation.classId && selectedClass()?.assignmentId === operation.assignmentId
    && Boolean(dashboard) && navigationSelection().view === 'class';
  if (!current()) return {stale: true};
  classMutation = operation;
  try {
    const result = await invokeRateAware(supabase, name, options);
    return current() ? result : {stale: true};
  } catch (error) { return current() ? {error} : {stale: true}; }
  finally { if (classMutation === operation) { classMutation = null; classWorkspace?.status(''); } }
}

function confirmSchoolClassAction(message, trigger) {
  return classWorkspace?.confirm(message, trigger) ?? Promise.resolve(false);
}
function classActionBlocked() {
  if (!classMutation) return false;
  classWorkspace?.status(uiText('teacherHome.teacher.allowTeacherLeave.001', undefined, teacherHomeTextHy));
  return true;
}
function directoryKey(archive) { return archive ? "archive" : "active"; }
async function loadDirectory(archive=false,{more=false,search=""}={}) {
  if (!dashboard?.directoryMode) return;
  const key=directoryKey(archive),previous=directoryPages[key];
  const request=++directoryRequestVersion, version=dashboardLoadVersion;
  const offset=more ? previous?.nextOffset??0 : 0;
  const message=$(archive?"archiveLoadMessage":"classesLoadMessage");
  message.textContent=uiText('teacherHome.teacher.loadDirectory.003', undefined, teacherHomeTextHy);
  const {data,error}=await dashboardRead({readMode:"directory",archive,offset,search});
  if(request!==directoryRequestVersion || version!==dashboardLoadVersion || !dashboard)return;
  if(error||!data?.directory) {message.textContent=(rateLimitMessage(error) ?? (uiText('teacherHome.teacher.loadDirectory.004', undefined, teacherHomeTextHy)));return;}
  const prior=more ? previous?.items??[] : [];
  directoryPages[key]={...data.directory,items:[...prior,...data.classes],nextOffset:offset+data.classes.length};
  dashboard.classes=[...dashboard.classes.filter(c=>c.isActive===archive),...directoryPages[key].items];
  dashboard.institutionalOptions=data.institutionalOptions;
  dashboard.directory=data.directory;
  message.textContent="";
  renderClassList();
}

let disposeWriting = () => {};
let selectedClassId = null;
let selectedAssignmentId=null;
let rosterQuery = "";
let matrixStudentFilter = "all";
let dashboardLoadVersion = 0;
let institutionalUnitLoadVersion = 0;
let dashboardBootstrapPromise = null;
let latestInstitutionalJoinCode = "";
const MAX_STUDENT_INVITE_BATCH = 20;
const institutionalStudentEmailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TEACHER_VIEWS = new Set(["home", "profile", "classes", "archive", "create", "class", "review", "assign-writing", "assign", "tasks", "sent", "assignments", "library"]);
const TEACHER_VIEW_META = {
  home: [uiText('teacherHome.teacher.TEACHER_VIEW_META.005', undefined, teacherHomeTextHy), ""],
  library: [uiText('teacherHome.teacher.TEACHER_VIEW_META.006', undefined, teacherHomeTextHy), uiText('teacherHome.teacher.TEACHER_VIEW_META.007', undefined, teacherHomeTextHy)],
  assignments: [uiText('teacherHome.teacher.TEACHER_VIEW_META.008', undefined, teacherHomeTextHy), uiText('teacherHome.teacher.TEACHER_VIEW_META.009', undefined, teacherHomeTextHy)],
  assign: [uiText('teacherHome.teacher.TEACHER_VIEW_META.008', undefined, teacherHomeTextHy), uiText('teacherHome.teacher.TEACHER_VIEW_META.010', undefined, teacherHomeTextHy)],
  tasks: [uiText('teacherHome.teacher.TEACHER_VIEW_META.008', undefined, teacherHomeTextHy), uiText('teacherHome.teacher.TEACHER_VIEW_META.011', undefined, teacherHomeTextHy)],
  sent: [uiText('teacherHome.teacher.TEACHER_VIEW_META.008', undefined, teacherHomeTextHy), uiText('teacherHome.teacher.TEACHER_VIEW_META.012', undefined, teacherHomeTextHy)],
  "assign-writing": [uiText('teacherHome.teacher.TEACHER_VIEW_META.013', undefined, teacherHomeTextHy), uiText('teacherHome.teacher.TEACHER_VIEW_META.014', undefined, teacherHomeTextHy)],
  review: [uiText('teacherHome.teacher.TEACHER_VIEW_META.015', undefined, teacherHomeTextHy), uiText('teacherHome.teacher.TEACHER_VIEW_META.016', undefined, teacherHomeTextHy)],
  profile: [uiText('teacherHome.teacher.TEACHER_VIEW_META.017', undefined, teacherHomeTextHy), uiText('teacherHome.teacher.TEACHER_VIEW_META.018', undefined, teacherHomeTextHy)],
  classes: [uiText('teacherHome.teacher.TEACHER_VIEW_META.019', undefined, teacherHomeTextHy), uiText('teacherHome.teacher.TEACHER_VIEW_META.020', undefined, teacherHomeTextHy)],
  archive: [uiText('teacherHome.teacher.TEACHER_VIEW_META.021', undefined, teacherHomeTextHy), uiText('teacherHome.teacher.TEACHER_VIEW_META.022', undefined, teacherHomeTextHy)],
  create: [uiText('teacherHome.teacher.TEACHER_VIEW_META.023', undefined, teacherHomeTextHy), uiText('teacherHome.teacher.TEACHER_VIEW_META.024', undefined, teacherHomeTextHy)],
  class: [uiText('teacherHome.teacher.TEACHER_VIEW_META.025', undefined, teacherHomeTextHy), uiText('teacherHome.teacher.TEACHER_VIEW_META.026', undefined, teacherHomeTextHy)],
};

function navigationSelection() {
  if (typeof window.location?.search !== "string") {
    return { view: "home", source: "classes", classId: null, selection: null };
  }
  const params = new URLSearchParams(window.location.search);
  const assignmentId = params.get("assignment");
  const curriculumReleaseId = params.get("release");
  const unitId = params.get("unit");
  const requested = params.get("view");
  const classId = params.get("class");
  return {
    view: ["review","assign-writing","assign","tasks","sent","assignments","library"].includes(requested) ? requested : requested === "class" || classId
      ? "class"
      : (TEACHER_VIEWS.has(requested) ? requested : "home"),
    source: params.get("source") === "archive" ? "archive" : "classes",
    classId,
    selection: assignmentId && curriculumReleaseId && unitId
      ? { assignmentId, curriculumReleaseId, unitId }
      : null,
  };
}

function teacherViewUrl(view,clearToday=false) {
  const url = new URL(window.location.href);
  url.searchParams.set("view", TEACHER_VIEWS.has(view) ? view : "home");
  if (view !== "class" && !(["review","assign-writing","assign","tasks","sent","assignments","library"].includes(view) && ["class","review","assign-writing","assign","tasks","sent","assignments","library"].includes(navigationSelection().view))) {
    ["class", "assignment", "release", "unit", "source", "state"].forEach((key) => url.searchParams.delete(key));
  }
  if(clearToday||!["home","review"].includes(view))["todayWork","queueAssignment"].forEach(k=>url.searchParams.delete(k));
  if(view!=="review")["queue","taskKind","taskSubmission","state"].forEach(k=>url.searchParams.delete(k));
  if(view!=="assignments")url.searchParams.delete("tab");
  if(!["assign","assign-writing","assignments"].includes(view))url.searchParams.delete("workKind");
  if(view!=="library")url.searchParams.delete("intent");
  url.hash = "";
  return `${url.pathname}${url.search}`;
}

let releaseTeacherYear,teacherYearVersion=0;
function clearTeacherYear(){
  ++teacherYearVersion;
  releaseTeacherYear?.();
  releaseTeacherYear=null;
}
async function showTeacherYear(view){
  clearTeacherYear();
  const access=dashboard?.yearAccess;
  const slot={home:'teacherYearHome',create:'teacherYearCreate',archive:'teacherYearArchive'}[view];
  if(!slot||!dashboard?.institutionalTeacher||!actorId||access?.actorId!==actorId||!access.schoolId)return;
  const root=$(slot);
  const version=teacherYearVersion;
  const current=()=>version===teacherYearVersion&&actorId===access.actorId&&dashboard?.yearAccess===access;
  try{
    const {attachYearWorkspace}=await import('./year-workspace.mjs');
    if(!current())return;
    releaseTeacherYear=attachYearWorkspace({
      root,access,role:'teacher',client:supabase,isCurrent:current,
      initial:view==='archive'?'history':view==='create'?'create':'current',
      openClass:room=>{
        if(current())location.assign('./teacher.html?view=class&class='+encodeURIComponent(room.classId));
      },
      onChange:()=>{if(current())void loadDashboard();}
    });
  }catch{if(current())root.textContent=uiText('teacherHome.teacher.loadDashboard.045',undefined,teacherHomeTextHy);}
}

function renderTeacherView(view = navigationSelection().view,initialClass=null) {
  const selected = TEACHER_VIEWS.has(view) ? view : "home";
  if(document.body?.dataset)document.body.dataset.teacherView=selected;
  document.querySelectorAll("#dashboardPanel [data-teacher-view]").forEach((section) => {
    section.classList.toggle("hidden", section.dataset.teacherView !== selected);
  });
  void showTeacherYear(selected);
  const [title, subtitle] = TEACHER_VIEW_META[selected];
  if ($("teacherPageTitle")) $("teacherPageTitle").textContent = title;
  if ($("teacherPageSubtitle")) $("teacherPageSubtitle").textContent = subtitle;
  document.title = `${title} · HaiEdu`;
  window.dispatchEvent(new CustomEvent("haiedu:teacher-view", { detail: { view: selected } }));
  window.scrollTo({ top: 0, behavior: "auto" });
  lastTeacherUrl=window.location.pathname+window.location.search;
  if(selected==='library'&&dashboard){
    disposeLibrary();
    const version=dashboardLoadVersion,owner=actorId;
    disposeLibrary=mountTeacherLibrary({root:$("teacherLibraryRoot"),client:supabase,
      // A popstate changes the URL before the leave guard runs. The mounted
      // view stays current until that guard permits disposal/navigation.
      isCurrent:()=>Boolean(dashboard)&&version===dashboardLoadVersion&&owner===actorId&&document.body.dataset.teacherView==='library',
      onRoute:()=>{lastTeacherUrl=window.location.pathname+window.location.search;}});
  }
  if(["assign-writing","assign","tasks","sent","assignments","review"].includes(selected)&&dashboard){
   const version=dashboardLoadVersion,page=directoryPages[directoryKey(navigationSelection().source==="archive")];
   const roots={"assign-writing":"teacherAssignWritingRoot",assign:"teacherAssignRoot",tasks:"teacherTasksRoot",sent:"teacherSentRoot",assignments:"teacherAssignmentsRoot",review:"teacherReviewRoot"};
   if(selected==='review'){disposeReview();disposeReview=()=>{};}else{disposeAssignments();disposeAssignments=()=>{};}
   const controller=mountTeacherReview({root:$(roots[selected]),supabase,actorId,readDashboard:dashboardRead,initialClass,initialWorkspace:todayBoot,
    assignmentMode:selected==='assign-writing',workspaceMode:selected==='assign-writing'?null:selected==='assignments'?({sent:'sent',assign:'assign'}[new URLSearchParams(location.search).get('tab')]??'tasks'):selected,institutionalTeacher:dashboard.institutionalTeacher===true,
    initialDirectory:page?{classes:page.items,directory:page}:null,isCurrent:()=>Boolean(dashboard)&&version===dashboardLoadVersion,
    onNavigate:url=>navigateTeacherView(url.searchParams.get('view'),true,url),onRoute:()=>{lastTeacherUrl=window.location.pathname+window.location.search;}});
   if(selected==='review'){disposeReview=controller;todayBoot=null;}else disposeAssignments=controller;
  }
  if(selected==="home"&&dashboard){disposeToday();const version=dashboardLoadVersion;disposeToday=mountTeacherToday({root:$("teacherToday"),supabase,actorId,surface:'home',institutionalTeacher:dashboard.institutionalTeacher===true,isCurrent:()=>Boolean(dashboard)&&version===dashboardLoadVersion,initialResponse:todayBoot,onNavigate:url=>navigateTeacherView('review',true,new URL(url,location.href)),onRoute:()=>{lastTeacherUrl=window.location.pathname+window.location.search;}});todayBoot=null;void assignmentActivity?.refresh();}
}

function navigateTeacherView(view, push = true, destination = null) {
  if (!allowTeacherLeave()) return;
  const navigation=navigationSelection(),klass=selectedClass(),generation=teacherAuthGeneration,version=dashboardLoadVersion,actor=actorId;
  const initialClass=push&&navigation.view==='class'&&['review','assign-writing','assign','tasks','sent','assignments'].includes(view)&&classReadGenerations.get(klass)===generation
   ? classNavigationHandoff({actorId:actor,klass,institutionalTeacher:dashboard?.institutionalTeacher,isCurrent:()=>actor===actorId&&generation===teacherAuthGeneration&&version===dashboardLoadVersion}) : null;
  clearDetail();
  const next = destination ? destination.pathname+destination.search : push ? teacherViewUrl(view,true) : window.location.pathname+window.location.search;
  const current = `${window.location.pathname}${window.location.search}`;
  if (next !== current) window.history[push ? "pushState" : "replaceState"]({}, "", next);
  renderTeacherView(view,initialClass);
  if(dashboard?.directoryMode && ["classes","archive"].includes(view) && !directoryPages[directoryKey(view==="archive")]) void loadDirectory(view==="archive");
}

function syncNavigation(klass, push = false) {
  if (!klass) return;
  rememberTeacherClass(actorId,klass.id);
  const url = new URL(window.location.href);
  url.searchParams.set("view", "class");
  url.searchParams.set("class", klass.id);
  url.searchParams.set("source", klass.isActive ? "classes" : "archive");
  url.hash = "";
  if (dashboard?.institutionalTeacher && klass.selectedUnit) {
    url.searchParams.set("assignment", klass.assignmentId);
    url.searchParams.set("release", klass.selectedUnit.curriculumReleaseId);
    url.searchParams.set("unit", klass.selectedUnit.unitId);
  } else {
    url.searchParams.delete("assignment");
    url.searchParams.delete("release");
    url.searchParams.delete("unit");
  }
  ["todayWork","queueAssignment","queue","taskKind","taskSubmission","state","workKind","tab"].forEach(k=>url.searchParams.delete(k));
  const next = `${url.pathname}${url.search}`;
  const current = `${window.location.pathname}${window.location.search}`;
  if (next !== current) window.history[push ? "pushState" : "replaceState"]({}, "", next);
  lastTeacherUrl=window.location.pathname+window.location.search;
  if ($("classDetailBackLink")) {
    $("classDetailBackLink").href = klass.isActive ? "?view=classes" : "?view=archive";
    $("classDetailBackLink").textContent = klass.isActive
      ? uiText('teacherHome.teacher.syncNavigation.027', undefined, teacherHomeTextHy)
      : uiText('teacherHome.teacher.syncNavigation.028', undefined, teacherHomeTextHy);
  }
}

function showTeacherClassAfterMutation(classId) {
  const url = new URL(window.location.href);
  url.searchParams.set("view", "class");
  url.searchParams.set("class", classId);
  url.searchParams.set("source", "classes");
  ["assignment", "release", "unit"].forEach((key) => url.searchParams.delete(key));
  url.hash = "";
  window.history.replaceState({}, "", `${url.pathname}${url.search}`);
}


function setMessage(id, text, bad = false) {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.style.color = bad ? "#8a3342" : "#356246";
}

function friendlyError(error, fallback) {if(rateLimitMessage(error))return rateLimitMessage(error);
  const message = String(error?.message ?? "");
  if (message.includes("teacher_role_required")) return uiText('teacherHome.teacher.friendlyError.029', undefined, teacherHomeTextHy);
  if (message.includes("display_name_too_short")) return uiText('teacherHome.teacher.friendlyError.030', undefined, teacherHomeTextHy);
  if (message.includes("display_name_too_long")) return uiText('teacherHome.teacher.friendlyError.031', undefined, teacherHomeTextHy);
  if (message.includes("class_name_required")) return uiText('teacherHome.teacher.friendlyError.032', undefined, teacherHomeTextHy);
  if (message.includes("class_name_too_short")) return uiText('teacherHome.teacher.friendlyError.033', undefined, teacherHomeTextHy);
  if (message.includes("class_name_too_long")) return uiText('teacherHome.teacher.friendlyError.034', undefined, teacherHomeTextHy);
  if (message.includes("school_year_unavailable")) return uiText('teacherHome.teacher.friendlyError.035', undefined, teacherHomeTextHy);
  if (message.includes("subject_program_unavailable")) return uiText('teacherHome.teacher.friendlyError.036', undefined, teacherHomeTextHy);
  if (message.includes("teacher_subject_unavailable")) return uiText('teacherHome.teacher.friendlyError.037', undefined, teacherHomeTextHy);
  if (message.includes("teacher_class_unavailable")) return uiText('teacherHome.teacher.friendlyError.038', undefined, teacherHomeTextHy);
  return fallback || message || uiText('teacherHome.teacher.friendlyError.039', undefined, teacherHomeTextHy);
}

function institutionalOptionKey(option) {
  return [
    option?.teacherMembershipId,
    option?.academicYearId,
    option?.subjectProgramId,
  ].filter(Boolean).join(":");
}

function renderInstitutionalClassCreator(data, institutional) {
  const hasClasses=(data.directory?.activeCount??data.classes?.filter(klass=>klass.isActive).length??0)>0;
  $("teacherLegacyOnboarding").classList.toggle("hidden", institutional||hasClasses);
  $("createClassCard").classList.toggle("hidden", institutional);
  $("institutionalTeacherNotice").classList.toggle("hidden", Boolean(data.yearAccess)||!institutional||hasClasses);
  $("institutionalCreateCard").classList.toggle("hidden", Boolean(data.yearAccess)||!institutional);

  const shortcut = $("createClassShortcut");
  shortcut.classList.remove("hidden");
  shortcut.href = "?view=create";

  $("teacherWelcomeText").textContent = !hasClasses && institutional
    ? uiText('teacherHome.teacher.renderInstitutionalClassCreator.040', undefined, teacherHomeTextHy)
    : !hasClasses ? uiText('teacherHome.teacher.renderInstitutionalClassCreator.041', undefined, teacherHomeTextHy) : "";
  if(data.yearAccess){ $('teacherWelcomeText').textContent='';return; }
  if (!institutional) return;
  const options = Array.isArray(data.institutionalOptions) ? data.institutionalOptions : [];
  const select = $("institutionalClassOption");
  select.replaceChildren();
  for (const option of options) {
    const item = document.createElement("option");
    item.value = institutionalOptionKey(option);
    item.textContent = [
      option.schoolName,
      option.academicYearLabel,
      option.gradeNumber ? uiText('teacherHome.teacher.renderInstitutionalClassCreator.042', {gradeNumber: String(option.gradeNumber)}, teacherHomeTextHy) : "",
      option.subjectName,
    ].filter(Boolean).join(" · ");
    select.appendChild(item);
  }
  if (!options.length) {
    const item = document.createElement("option");
    item.value = "";
    item.textContent = uiText('teacherHome.teacher.renderInstitutionalClassCreator.043', undefined, teacherHomeTextHy);
    item.disabled = true;
    item.selected = true;
    select.appendChild(item);
  }
  select.disabled = !options.length;
  $("institutionalCreateBtn").disabled = !options.length;
  setMessage("institutionalCreateMessage", options.length
    ? ""
    : uiText('teacherHome.teacher.renderInstitutionalClassCreator.044', undefined, teacherHomeTextHy),
    !options.length);
}

async function signOut() {
  await signOutAccount(supabase, { canLeave: allowTeacherLeave, redirect: "./account-access" });
}

function showDashboardReadFailure(message) {
  assignmentActivity?.dispose();assignmentActivity=null;assignmentActivitySignature=null;
  clearTeacherYear();
  clearDetail(); dashboard=null;
  $("teacherLoading")?.classList.add("hidden");
  const verified=Boolean(verifiedTeacherActor&&verifiedTeacherActor===actorId);
  $("dashboardPanel").classList.toggle("hidden",!verified);
  $("authPanel").classList.toggle("hidden",verified);
  $("signOutBtn").classList.toggle("hidden",!verified);
  $("teacherReadError").classList.toggle("hidden",!verified);
  if(verified){
    document.querySelectorAll('#dashboardPanel [data-teacher-view]').forEach(section=>section.classList.add('hidden'));
    setMessage("teacherReadErrorMessage",message,true);
  }else{
    $("teacherSignInLink").classList.add("hidden");
    setMessage("authMessage",message,true);
    $("teacherDashboardRetry").classList.remove("hidden");
  }
}
async function loadDashboard(sessionOverride = null) {
  if (!sessionOverride && !allowTeacherLeave()) return;
  const request=dashboardLoadVersion+1;
  try { await readTeacherDashboard(sessionOverride); }
  catch {
    // An old failure cannot replace the next account/context's workspace.
    if(request!==dashboardLoadVersion)return;
    window.__haieduTeacherHomeStartup?.cancel();
    showDashboardReadFailure(uiText('teacherHome.teacher.loadDashboard.045', undefined, teacherHomeTextHy));
  }
}
async function readTeacherDashboard(sessionOverride = null) {
  const version = ++dashboardLoadVersion;
  verifiedTeacherActor=null;
  clearDetail();
  directoryRequestVersion++;
  directoryPages={};
  $("dashboardPanel").classList.add("hidden");
  $("teacherLoading")?.classList.remove("hidden");
  $("teacherDashboardRetry")?.classList.add("hidden");
  $("teacherReadError").classList.add("hidden");
  setMessage("authMessage", "");
  let sessionData;
  let startup=null;
  try {
    let sessionError = null;
    if (sessionOverride?.user) sessionData = { session: sessionOverride };
    else ({ data: sessionData, error: sessionError } = await supabase.auth.getSession());
    if (version !== dashboardLoadVersion) return;
    if (sessionError || !sessionData?.session?.user) {
      $("teacherLoading")?.classList.add("hidden");
      $("authPanel").classList.remove("hidden");
      $("teacherSignInLink").classList.toggle("hidden",Boolean(sessionError));
      if(sessionError){setMessage("authMessage",uiText('teacherHome.teacher.readTeacherDashboard.046', undefined, teacherHomeTextHy),true);$("teacherDashboardRetry").classList.remove("hidden");}
      return;
    }
    startup=window.__haieduTeacherHomeStartup?.claim(sessionData.session)??null;
    const { data: profile, error: profileError } = (await startup?.profile)??await supabase
      .from("profiles").select("role, account_status")
      .eq("id", sessionData.session.user.id).maybeSingle();
    if (version !== dashboardLoadVersion) return;
    if (profileError || !profile) throw new Error("profile_lookup_failed");
    if (profile.account_status !== "active") {
      window.location.replace("./privacy.html");
      return;
    }
    if (profile.role !== "teacher") {
      $("teacherLoading")?.classList.add("hidden");
      const destination = roleDestination(profile.role);
      if (destination) window.location.replace(destination);
      else {
        $("authPanel").classList.remove("hidden");
        setMessage("authMessage", uiText('teacherHome.teacher.friendlyError.029', undefined, teacherHomeTextHy), true);
      }
      return;
    }
  } catch(rateError) {
    if (version !== dashboardLoadVersion) return;
    $("teacherLoading")?.classList.add("hidden");
    $("authPanel").classList.remove("hidden");
    $("teacherSignInLink").classList.add("hidden");
    setMessage("authMessage", (rateLimitMessage(rateError) ?? (uiText('teacherHome.teacher.readTeacherDashboard.047', undefined, teacherHomeTextHy))), true);
    $("teacherDashboardRetry")?.classList.remove("hidden");
    return;
  }
  actorId=sessionData.session.user.id;
  verifiedTeacherActor=actorId;
  setMessage("classMessage", "");
  const navigation = navigationSelection();
  if (navigation.classId) selectedClassId = navigation.classId;
  selectedAssignmentId=navigation.selection?.assignmentId??null;
  const body=navigation.view==="class" && (navigation.classId||navigation.selection)
    ? {readMode:"class",...(navigation.classId?{classId:navigation.classId}:{}),...(navigation.selection?{selection:navigation.selection}:{})}
    : {readMode:"directory",archive:navigation.view==="archive" || (["review","assign-writing","assign","tasks","sent","assignments"].includes(navigation.view)&&navigation.source==="archive")};
  const home=(navigation.view==="home"&&Boolean($("teacherToday")))||(navigation.view==="review"&&new URLSearchParams(location.search).get('queue')==='course');
  if(home)body.workspace=todayRequest(actorId);
  const {data:loaded,error}=(await startup?.dashboard(body))??await dashboardRead(body);
  if (version !== dashboardLoadVersion) return;
  if (error) {
    return showDashboardReadFailure(rateLimitMessage(error) ?? friendlyError(error,uiText('teacherHome.teacher.readTeacherDashboard.048', undefined, teacherHomeTextHy)));
  }

  const {workspace,workspaceError,...data}=loaded;
  if(home)todayBoot=workspace!==undefined||workspaceError
   ? Promise.resolve({data:workspaceError?{error:workspaceError}:workspace})
   : readOnce("get-teacher-workspace",todayRequest(actorId));
  dashboard = data;
  dashboard.directoryMode=data.progressive===true||data.institutionalTeacher===true||Boolean(data.directory);
  $("teacherLoading")?.classList.add("hidden");
  if(data.directory)directoryPages[directoryKey(data.directory.archive)]={...data.directory,items:data.classes,nextOffset:data.classes.length};
  $("authPanel").classList.add("hidden");
  $("dashboardPanel").classList.remove("hidden");
  $("signOutBtn").classList.remove("hidden");
  const institutional = data.institutionalTeacher === true;
  if(assignmentActivity&&(!institutional||!assignmentActivity.active)){assignmentActivity.dispose();assignmentActivity=null;assignmentActivitySignature=null;}
  if(institutional&&!assignmentActivity){
    const activityActor=actorId;
    assignmentActivity=mountAssignmentActivity({root:$("teacherAssignmentActivity"),client:supabase,actorId:activityActor,role:'teacher',
      isCurrent:()=>actorId===activityActor&&dashboard?.institutionalTeacher===true&&!$("dashboardPanel").classList.contains('hidden'),
      onUpdate:activity=>{
        const signature=JSON.stringify([activity.counts,activity.items.map(i=>i.eventId)]);
        const changed=assignmentActivitySignature!==null&&assignmentActivitySignature!==signature;
        assignmentActivitySignature=signature;
        if(changed)window.dispatchEvent(new CustomEvent('haiedu-assignment-activity',{detail:{actorId:activityActor,role:'teacher'}}));
      }});
  }
  renderInstitutionalClassCreator(data, institutional);

  const displayName = data.teacher?.displayName || uiText('teacherHome.teacher.displayName.049', undefined, teacherHomeTextHy);
  $("teacherName").textContent = displayName;
  $("teacherDisplayNameInput").value = displayName === uiText('teacherHome.teacher.displayName.049', undefined, teacherHomeTextHy) ? "" : displayName;
  $("teacherEmail").value = sessionData.session?.user?.email ?? "";

  const classes = Array.isArray(data.classes) ? data.classes : [];
  renderClassList();
  const selected = classes.find((klass) => klass.id === selectedClassId)
    ?? classes.find((klass) => klass.isActive)
    ?? classes[0]
    ?? null;
  if (selected) {
    if(navigation.view==="class") selectClass(selected.id, {navigate:true,detailReady:true});
    else selectedClassId=selected.id;
  } else {
    selectedClassId = null;
    $("emptyClass").classList.toggle("hidden", institutional);
    $("institutionalEmpty").classList.toggle("hidden", !institutional);
    $("institutionalClassView").classList.add("hidden");
    $("classView").classList.add("hidden");
  }
  renderTeacherView(navigation.view === "class" && !selected
    ? (navigation.source === "archive" ? "archive" : "classes")
    : navigation.view);
}

function createClassListButton(klass) {
  const btn = document.createElement("button");
  btn.className = `teacher-class-button${klass.id === selectedClassId ? " active" : ""}${klass.isActive ? "" : " archived"}`;
  btn.type = "button";
  btn.innerHTML = `
    ${subjectArtwork(klass.subjectCode)}
    <strong>${escapeHtml(klass.name)}</strong>
    <span>${escapeHtml([klass.subjectName, klass.schoolName, klass.academicYear].filter(Boolean).join(" · "))}</span>
    <span class="class-list-meta"><span>${klass.studentCount==null?uiText('teacherHome.teacher.createClassListButton.050', undefined, teacherHomeTextHy):klass.studentCount+uiText('teacherHome.teacher.createClassListButton.051', undefined, teacherHomeTextHy)}</span><span class="class-list-status">${klass.isActive ? uiText('teacherHome.teacher.createClassListButton.052', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.createClassListButton.053', undefined, teacherHomeTextHy)}</span></span>`;
  btn.addEventListener("click", () => selectClass(klass.id, { pushNavigation: true, navigate: true, assignmentId:klass.assignmentId }));
  return btn;
}

function renderClassList() {
  const activeList = $("classList");
  const archivedList = $("archivedClassList");
  activeList.innerHTML = "";
  archivedList.innerHTML = "";
  const classes = Array.isArray(dashboard?.classes) ? dashboard.classes : [];
  const activeClasses = classes.filter((klass) => klass.isActive);
  const archivedClasses = classes.filter((klass) => !klass.isActive);

  activeClasses.forEach((klass) => activeList.appendChild(createClassListButton(klass)));
  if (archivedClasses.length) renderArchive(archivedList, {
    items: archivedClasses,
    groupLabel: klass => klass.academicYear || uiText('teacherHome.teacher.renderClassList.054', undefined, teacherHomeTextHy),
    searchText: klass => [klass.name, klass.academicYear, klass.subjectName, klass.schoolName].filter(Boolean).join(" "),
    renderItem: createClassListButton,
  });
  if(dashboard.directoryMode)archivedList.querySelector(".archive-search")?.remove();
  $("activeClassCount").textContent = dashboard.directory?.activeCount ?? activeClasses.length;
  $("archivedClassCount").textContent = dashboard.directory?.archiveCount ?? archivedClasses.length;
  for(const [key,id] of [["active","classesLoadMore"],["archive","archiveLoadMore"]]) $(id).classList.toggle("hidden",!directoryPages[key]?.hasMore);
  $("serverArchiveSearch").classList.toggle("hidden",!dashboard.directoryMode);

  if (!activeClasses.length) {
    activeList.innerHTML = dashboard?.institutionalTeacher
      ? `<div class="teacher-empty-state"><strong>${escapeCopy(uiText('teacherHome.teacher.renderClassList.055', undefined, teacherHomeTextHy))}</strong><p class="subtle small">${escapeCopy(uiText('teacherHome.teacher.renderInstitutionalClassCreator.040', undefined, teacherHomeTextHy))}</p><a class="button-link" href="?view=create">${escapeCopy(uiText('teacherHome.teacher.renderClassList.056', undefined, teacherHomeTextHy))}</a></div>`
      : `<div class="teacher-empty-state"><strong>${escapeCopy(uiText('teacherHome.teacher.renderClassList.055', undefined, teacherHomeTextHy))}</strong><p class="subtle small">${escapeCopy(uiText('teacherHome.teacher.renderClassList.057', undefined, teacherHomeTextHy))}</p><a class="button-link" href="?view=create">${escapeCopy(uiText('teacherHome.teacher.renderClassList.056', undefined, teacherHomeTextHy))}</a></div>`;
  }
  if (!archivedClasses.length) {
    archivedList.innerHTML = `<div class="teacher-empty-state"><strong>${escapeCopy(uiText('teacherHome.teacher.renderClassList.058', undefined, teacherHomeTextHy))}</strong><p class="subtle small">${escapeCopy(uiText('teacherHome.teacher.renderClassList.059', undefined, teacherHomeTextHy))}</p></div>`;
  }
}

function selectedClass() {
  return dashboard?.classes?.find((c) => c.id === selectedClassId && (!selectedAssignmentId || c.assignmentId===selectedAssignmentId)) ?? null;
}

function setClassRenameEditor(kind, open) {
  const institutional = kind === "institutional";
  const form = $(institutional ? "institutionalRenameClassForm" : "renameClassForm");
  const button = $(institutional ? "institutionalRenameClassBtn" : "renameClassBtn");
  const input = $(institutional ? "institutionalRenameClassNameInput" : "renameClassNameInput");
  const messageId = institutional ? "institutionalRenameClassMessage" : "renameClassMessage";
  form.classList.toggle("hidden", !open);
  button.setAttribute("aria-expanded", String(open));
  if (!open) return;
  input.value = selectedClass()?.name ?? "";
  setMessage(messageId, "");
  requestAnimationFrame(() => {
    input.focus();
    input.select();
  });
}

function closeClassRenameEditors() {
  setClassRenameEditor("legacy", false);
  setClassRenameEditor("institutional", false);
}

async function renameSelectedClass(event, institutional) {
  event.preventDefault();
  if (classActionBlocked()) return;
  const klass = selectedClass();
  if (!klass || Boolean(dashboard?.institutionalTeacher) !== institutional) return;
  const inputId = institutional ? "institutionalRenameClassNameInput" : "renameClassNameInput";
  const saveId = institutional ? "institutionalRenameClassSaveBtn" : "renameClassSaveBtn";
  const messageId = institutional ? "institutionalRenameClassMessage" : "renameClassMessage";
  const name = $(inputId).value.trim();
  if (name.length < 2) return setMessage(messageId, uiText('teacherHome.teacher.friendlyError.033', undefined, teacherHomeTextHy), true);
  if (name.length > 120) return setMessage(messageId, uiText('teacherHome.teacher.friendlyError.034', undefined, teacherHomeTextHy), true);
  if (name === klass.name) {
    setClassRenameEditor(institutional ? "institutional" : "legacy", false);
    return setMessage(messageId, uiText('teacherHome.teacher.renameSelectedClass.060', undefined, teacherHomeTextHy));
  }

  const button = $(saveId);
  button.disabled = true;
  setMessage(messageId, uiText('teacherHome.teacher.renameSelectedClass.061', undefined, teacherHomeTextHy));
  const functionName = institutional ? "manage-institutional-teacher-class" : "manage-teacher-class";
  const { data, error, stale } = await runClassAction(klass,functionName, {
    body: { action: "rename", classId: klass.id, name },
  });
  if (stale) return;
  button.disabled = false;
  if (error) {
    return setMessage(messageId, (rateLimitMessage(error) ?? (friendlyError(error, uiText('teacherHome.teacher.renameSelectedClass.062', undefined, teacherHomeTextHy)))), true);
  }
  const savedName = data?.class?.name ?? data?.name;
  if (typeof savedName !== "string" || !savedName.trim()) {
    return setMessage(messageId, uiText('teacherHome.teacher.renameSelectedClass.062', undefined, teacherHomeTextHy), true);
  }

  klass.name = savedName;
  if (institutional) {
    $("institutionalSelectedName").textContent = savedName;
    classWorkspace?.updateClassName(savedName);
  }
  else $("selectedClassName").textContent = savedName;
  renderClassList();
  setClassRenameEditor(institutional ? "institutional" : "legacy", false);
  setMessage(messageId, uiText('teacherHome.teacher.renameSelectedClass.063', undefined, teacherHomeTextHy));
}

async function selectClass(id, { pushNavigation = false, navigate = true, detailReady=false, selection=null, assignmentId=null } = {}) {
  if (!allowTeacherLeave()) return;
  disposeLibrary();disposeLibrary=()=>{};
  disposeAssignments();disposeAssignments=()=>{};
  classWorkspace?.dispose(); classWorkspace = null;
  disposeReview();disposeReview=()=>{};
  disposeToday();disposeToday=()=>{};todayBoot=null;
  clearTimeout(archiveSearchTimer);directoryRequestVersion++;
  disposeWriting(); disposeWriting = () => {};
  $("teacherWrittenWorkCard")?.classList.add("hidden");
  $("teacherWorkflowEntries")?.classList.add("hidden");
  for(const id of ["teacherResourcesLink","teacherAssignResourceLink","teacherAssignWritingLink"]) $(id)?.removeAttribute("href");
  institutionalUnitLoadVersion++;
  closeDrawer({restoreFocus:false});
  selectedAssignmentId=selection?.assignmentId??assignmentId??(selectedClassId===id?selectedAssignmentId:null);
  selectedClassId = id;
  rosterQuery = "";
  closeClassRenameEditors();
  setMessage("renameClassMessage", "");
  setMessage("institutionalRenameClassMessage", "");
  if ($("studentSearchInput")) $("studentSearchInput").value = "";
  renderClassList();
  const klass = selectedClass();
  if (!klass) return;
  if (navigate) {
    syncNavigation(selection ? {...klass,selectedUnit:selection} : klass, pushNavigation);
    renderTeacherView("class");
  } else if ($("classDetailBackLink")) {
    $("classDetailBackLink").href = klass.isActive ? "?view=classes" : "?view=archive";
  }

  if (dashboard?.directoryMode && navigate && !detailReady) {
    const request=institutionalUnitLoadVersion,version=dashboardLoadVersion;
    directoryRequestVersion++;
    invitationRequestVersion++;
    const selectedAssignment=selectedAssignmentId;
    retryClass=()=>selectClass(id,{selection,assignmentId:selectedAssignment});
    $("institutionalClassView").classList.add("hidden");
    $("emptyClass").classList.add("hidden");
    $("institutionalEmpty").classList.add("hidden");
    $("classView").classList.add("hidden");
    $("classLoading").classList.remove("hidden");
    $("classLoadingMessage").textContent=uiText('teacherHome.teacher.selectClass.064', undefined, teacherHomeTextHy);
    $("teacherClassRetry").classList.add("hidden");
    const {data,error}=await dashboardRead({readMode:"class",classId:id,...(selectedAssignment?{assignmentId:selectedAssignment}:{}),...(selection?{selection}:{})});
    if(request!==institutionalUnitLoadVersion || version!==dashboardLoadVersion || selectedClassId!==id || !dashboard)return;
    const detail=data?.classes?.find(c=>c.id===id && (!selectedAssignment || c.assignmentId===selectedAssignment));
    if(error || !detail) {
      $("classLoadingMessage").textContent=(rateLimitMessage(error) ?? (uiText('teacherHome.teacher.selectClass.065', undefined, teacherHomeTextHy)));
      $("teacherClassRetry").classList.remove("hidden");
      return;
    }
    dashboard.classes=dashboard.classes.map(c=>c.id===id && (!selectedAssignment || c.assignmentId===selectedAssignment)?detail:c);
    if(!dashboard.institutionalTeacher)dashboard.skills=data.skills??[];
    return selectClass(id,{navigate:true,detailReady:true});
  }
  $("classLoading")?.classList.add("hidden");
  if (dashboard?.institutionalTeacher) {
    $("emptyClass").classList.add("hidden");
    $("institutionalEmpty").classList.add("hidden");
    $("classView").classList.remove("hidden");
    $("legacyClassHeader").classList.add("hidden");
    $("institutionalClassView").classList.remove("hidden");
    $("institutionalSelectedName").textContent = klass.name;
    $("institutionalRenameClassNameInput").value = klass.name;
    $("institutionalRenameClassSaveBtn").disabled = false;
    $("institutionalClassToggle").disabled = false;
    $("institutionalSelectedMeta").textContent = [
      klass.schoolName,
      klass.academicYear,
      klass.gradeNumber ? uiText('teacherHome.teacher.renderInstitutionalClassCreator.042', {gradeNumber: String(klass.gradeNumber)}, teacherHomeTextHy) : "",
      klass.subjectName,
    ].filter(Boolean).join(" · ");
    $("institutionalClassBadge").textContent = klass.isActive ? uiText('teacherHome.teacher.createClassListButton.052', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.createClassListButton.053', undefined, teacherHomeTextHy);
    $("institutionalClassBadge").className = `status-badge ${klass.isActive ? "success" : "neutral"}`;
    $("institutionalClassToggle").textContent = klass.isActive ? uiText('teacherHome.teacher.selectClass.066', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.selectClass.067', undefined, teacherHomeTextHy);
    $("institutionalStudentInviteBtn").disabled = !klass.isActive;
    $("institutionalStudentEmail").disabled = !klass.isActive;
    $("institutionalStudentEmail").value = "";
    $("institutionalGenerateJoinCodeBtn").disabled = !klass.isActive;
    latestInstitutionalJoinCode = "";
    $("institutionalJoinCodeValue").textContent = "—";
    $("institutionalGeneratedJoinCode").classList.add("hidden");
    setMessage("institutionalJoinCodeMessage", klass.isActive
      ? ""
      : uiText('teacherHome.teacher.selectClass.068', undefined, teacherHomeTextHy), !klass.isActive);
    updateInstitutionalStudentEmailCount();
    renderInstitutionalStudentInviteResults([]);
    setMessage("institutionalStudentInviteMessage", klass.isActive
      ? ""
      : uiText('teacherHome.teacher.selectClass.069', undefined, teacherHomeTextHy), !klass.isActive);
    $("rosterDescription").textContent = uiText('teacherHome.teacher.selectClass.070', undefined, teacherHomeTextHy);
    const unitFilter = $("teacherUnitFilter");
    unitFilter.replaceChildren(...(klass.unitOptions ?? []).map((unit) => {
      const option = document.createElement("option");
      option.value = `${unit.curriculumReleaseId}:${unit.unitId}`;
      option.textContent = uiText('teacherHome.teacher.selectClass.071', {unitSequence: String(unit.unitSequence), unitTitleHy: String(unit.unitTitleHy), releaseNumber: String(unit.releaseNumber)}, teacherHomeTextHy);
      option.selected = unit.unitId === klass.selectedUnit?.unitId
        && unit.curriculumReleaseId === klass.selectedUnit?.curriculumReleaseId;
      return option;
    }));
    $("teacherUnitFilterLabel").classList.toggle("hidden", !(klass.unitOptions?.length));
    unitFilter.disabled = (klass.unitOptions?.length ?? 0) < 2;
    const analyticsAvailable = klass.analyticsAvailable === true;
    $("teacherAnalyticsUnavailable").classList.toggle("hidden", analyticsAvailable);
    $("rosterAnalyticsCard").classList.toggle("hidden", !analyticsAvailable);
    $("matrixAnalyticsCard").classList.toggle("hidden", !analyticsAvailable);
    if (analyticsAvailable) {
      $("matrixContextKicker").textContent = [klass.subjectName, klass.gradeNumber ? uiText('teacherHome.teacher.renderInstitutionalClassCreator.042', {gradeNumber: String(klass.gradeNumber)}, teacherHomeTextHy) : "", klass.selectedUnit?.unitSequence ? uiText('teacherHome.teacher.selectClass.072', {unitSequence: String(klass.selectedUnit.unitSequence)}, teacherHomeTextHy) : ""].filter(Boolean).join(" · ");
      $("matrixUnitTitle").textContent = klass.selectedUnit?.unitTitleHy ?? "—";
      renderMatrix(klass);
      renderRoster(klass);
    }
    if ($("teacherWrittenWorkCard") && klass.selectedUnit) {
      $("teacherWrittenWorkCard").classList.remove("hidden");
      $("teacherWorkflowEntries").classList.remove("hidden");
      const resourceParams = new URLSearchParams({assignment:klass.assignmentId,release:klass.selectedUnit.curriculumReleaseId,unit:klass.selectedUnit.unitId});
      $("teacherResourcesLink").href='./teacher.html?view=library&'+resourceParams;
      $("teacherAssignResourceLink").href='./teacher.html?view=library&'+resourceParams+'&intent=assign';
      $("teacherAssignWritingLink").href='./teacher.html?view=assign-writing&class='+encodeURIComponent(klass.id)+'&'+resourceParams+(klass.isActive?'':'&source=archive');
      $("teacherAssignWritingLink").textContent=klass.isActive?uiText('teacherHome.teacher.selectClass.073', undefined, teacherHomeTextHy):uiText('teacherHome.teacher.selectClass.074', undefined, teacherHomeTextHy);
      $("teacherWorkflowContext").textContent=[klass.name,klass.subjectName,klass.selectedUnit.unitTitleHy,klass.schoolName,klass.academicYear].filter(Boolean).join(' · ');
      $("teacherOpenWrittenWork").onclick = () => {
        if (!allowTeacherLeave()) return;
        disposeWriting();
        const selected = klass.selectedUnit;
        const request = institutionalUnitLoadVersion;
        disposeWriting = mountWrittenWork({root:$("teacherWrittenWork"),supabase,teacher:true,actorId:dashboard.teacher.id,
          context:{assignmentId:klass.assignmentId,curriculumReleaseId:selected.curriculumReleaseId,unitId:selected.unitId},
          isCurrent:()=>request===institutionalUnitLoadVersion && selectedClassId===klass.id && Boolean(dashboard)});
      };
    }
    $("institutionalPendingInvites").replaceChildren();
    $("institutionalJoinCodeList").replaceChildren();
    $("institutionalInvitationHistory").open=false;
    $("institutionalCodeOption").open=false;
    const classVersion = institutionalUnitLoadVersion, viewVersion = dashboardLoadVersion, owner = actorId;
    classWorkspace = mountTeacherClassWorkspace({document,klass,client:supabase,actorId:owner,
      isCurrent:()=>Boolean(dashboard?.institutionalTeacher) && owner===actorId && viewVersion===dashboardLoadVersion
        && classVersion===institutionalUnitLoadVersion && selectedClassId===klass.id
        && selectedClass()?.assignmentId===klass.assignmentId,
      isSupport:studentHasNeedsSupport,canLeave:allowTeacherLeave,
      onBeforeTab:()=>{closeDrawer({restoreFocus:false});disposeWriting();disposeWriting=()=>{};$("teacherWrittenWork").replaceChildren();},
      onFilterChange:()=>renderSchoolRoster(klass),
      onRoute:url=>navigateTeacherView(url.searchParams.get('view'),true,url),
      libraryHref:$("teacherResourcesLink").getAttribute('href')});
    return;
  }

  $("emptyClass").classList.add("hidden");
  $("institutionalEmpty").classList.add("hidden");
  $("institutionalClassView").classList.add("hidden");
  $("classView").classList.remove("hidden");
  $("legacyClassHeader").classList.remove("hidden");
  $("teacherAnalyticsUnavailable").classList.add("hidden");
  $("rosterAnalyticsCard").classList.remove("hidden");
  $("matrixAnalyticsCard").classList.remove("hidden");
  $("teacherUnitFilterLabel").classList.add("hidden");
  $("rosterDescription").textContent = uiText('teacherHome.teacher.selectClass.075', undefined, teacherHomeTextHy);
  $("matrixContextKicker").textContent = uiText('teacherHome.teacher.selectClass.076', undefined, teacherHomeTextHy);
  $("matrixUnitTitle").textContent = uiText('teacherHome.teacher.selectClass.077', undefined, teacherHomeTextHy);
  $("selectedClassName").textContent = klass.name;
  $("renameClassNameInput").value = klass.name;
  $("renameClassSaveBtn").disabled = false;
  $("selectedClassMeta").textContent = `${klass.academicYear ?? ""} · ${klass.studentCount} ${uiText('teacherHome.teacher.selectClass.078', undefined, teacherHomeTextHy)} ${klass.needingSupport} ${uiText('teacherHome.teacher.selectClass.079', undefined, teacherHomeTextHy)}`;
  $("joinCode").textContent = klass.joinCode ?? "—";
  $("copyCodeStatus").textContent = "";

  const badge = $("classStatusBadge");
  badge.textContent = klass.isActive ? uiText('teacherHome.teacher.createClassListButton.052', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.createClassListButton.053', undefined, teacherHomeTextHy);
  badge.className = `status-badge ${klass.isActive ? "success" : "neutral"}`;
  $("toggleClassBtn").textContent = klass.isActive ? uiText('teacherHome.teacher.selectClass.066', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.selectClass.067', undefined, teacherHomeTextHy);

  const invite = buildInviteUrl(klass.joinCode);
  if ($("openJoinBtn")) $("openJoinBtn").href = invite || "./join.html";
  $("copyCodeBtn").disabled = !klass.isActive || !klass.joinCode;
  $("copyInviteBtn").disabled = !klass.isActive || !klass.joinCode;
  $("rotateCodeBtn").disabled = !klass.isActive;

  renderMatrix(klass);
  renderRoster(klass);
}

async function changeInstitutionalUnit(event) {
  const klass = selectedClass();
  if (!dashboard?.institutionalTeacher || !klass) return;
  const option = (klass.unitOptions ?? []).find((unit) =>
    `${unit.curriculumReleaseId}:${unit.unitId}` === event.target.value);
  if (!option || (option.unitId === klass.selectedUnit?.unitId
    && option.curriculumReleaseId === klass.selectedUnit?.curriculumReleaseId)) return;
  // Decide before invalidating the current writer or changing dashboard data.
  if (!allowTeacherLeave()) {
    event.target.value = `${klass.selectedUnit.curriculumReleaseId}:${klass.selectedUnit.unitId}`;
    return;
  }
  return selectClass(klass.id,{pushNavigation:true,selection:{assignmentId:klass.assignmentId,curriculumReleaseId:option.curriculumReleaseId,unitId:option.unitId}});
}

function renderInstitutionalRoster(klass) {
  const students = Array.isArray(klass.students) ? klass.students : [];
  $("institutionalRosterCount").textContent = uiText('teacherHome.teacher.renderInstitutionalRoster.080', {length: String(students.length)}, teacherHomeTextHy);
  const list = $("institutionalRoster");
  list.replaceChildren();
  if (!students.length) {
    const empty = document.createElement("li");
    empty.className = "institutional-student-empty";
    empty.textContent = uiText('teacherHome.teacher.renderInstitutionalRoster.081', undefined, teacherHomeTextHy);
    list.append(empty);
    return;
  }
  for (const student of students) {
    const item = document.createElement("li");
    const name = document.createElement("strong");
    name.textContent = student.displayName || uiText('teacherHome.teacher.renderInstitutionalRoster.082', undefined, teacherHomeTextHy);
    item.append(name);
    list.append(item);
  }
}

function renderInstitutionalStudentInvitations(invitations) {
  const list = $("institutionalPendingInvites");
  list.replaceChildren();
  if (!invitations.length) {
    const empty = document.createElement("li");
    empty.className = "institutional-invitation-empty";
    empty.textContent = uiText('teacherHome.teacher.renderInstitutionalStudentInvitations.083', undefined, teacherHomeTextHy);
    list.append(empty);
    return;
  }
  for (const invitation of invitations) {
    const item = document.createElement("li");
    const copy = document.createElement("div");
    copy.className = "institutional-invitation-copy";
    const email = document.createElement("strong");
    email.textContent = invitation.email || uiText('teacherHome.teacher.renderInstitutionalStudentInvitations.084', undefined, teacherHomeTextHy);
    const expiry = document.createElement("span");
    expiry.className = "subtle small";
    expiry.textContent = `${uiText('teacherHome.teacher.renderInstitutionalStudentInvitations.085', undefined, teacherHomeTextHy)} ${teacherDateTime(invitation.expiresAt) ?? "—"}`;
    const revoke = document.createElement("button");
    revoke.type = "button";
    revoke.className = "ghost small-button";
    revoke.textContent = uiText('teacherHome.teacher.renderInstitutionalStudentInvitations.086', undefined, teacherHomeTextHy);
    revoke.dataset.revokeInstitutionalInvite = invitation.id;
    copy.append(email, expiry);
    item.append(copy, revoke);
    list.append(item);
  }
  list.querySelectorAll("[data-revoke-institutional-invite]").forEach((button) => {
    button.addEventListener("click", () => revokeInstitutionalStudentInvitation(button));
  });
}

async function loadInstitutionalStudentInvitations(klass = selectedClass()) {
  if (!klass || !dashboard?.institutionalTeacher) return;
  const requestedClassId = klass.id;
  const request=++invitationRequestVersion,version=dashboardLoadVersion;
  const list = $("institutionalPendingInvites");
  const codeList = $("institutionalJoinCodeList");
  list.innerHTML = `<li class="institutional-invitation-empty">${escapeCopy(uiText('teacherHome.teacher.loadInstitutionalStudentInvitations.087', undefined, teacherHomeTextHy))}</li>`;
  codeList.innerHTML = `<li class="institutional-invitation-empty">${escapeCopy(uiText('teacherHome.teacher.loadInstitutionalStudentInvitations.087', undefined, teacherHomeTextHy))}</li>`;
  const {data,error}=await readOnce("manage-student-invitation",{
    action:"list",schoolId:klass.schoolId,classId:klass.id,assignmentId:klass.assignmentId,
  });
  if (selectedClassId !== requestedClassId || request!==invitationRequestVersion || version!==dashboardLoadVersion || !dashboard) return;
  if (error || !Array.isArray(data?.invitations) || !Array.isArray(data?.joinCodes)) {
    list.innerHTML = `<li class="institutional-invitation-empty">${escapeCopy(uiText('teacherHome.teacher.loadInstitutionalStudentInvitations.088', undefined, teacherHomeTextHy))}</li>`;
    codeList.innerHTML = `<li class="institutional-invitation-empty">${escapeCopy(uiText('teacherHome.teacher.loadInstitutionalStudentInvitations.089', undefined, teacherHomeTextHy))}</li>`;
    return;
  }
  renderInstitutionalStudentInvitations(data.invitations);
  renderInstitutionalJoinCodes(data.joinCodes);
}

function parseInstitutionalStudentEmails(value) {
  const seen = new Set();
  return String(value ?? "")
    .split(/[\s,;]+/)
    .map((email) => email.trim().toLowerCase())
    .filter((email) => {
      if (!email || seen.has(email)) return false;
      seen.add(email);
      return true;
    });
}

function updateInstitutionalStudentEmailCount() {
  const emails = parseInstitutionalStudentEmails($("institutionalStudentEmail")?.value);
  const counter = $("institutionalStudentEmailCount");
  if (!counter) return emails;
  counter.textContent = `${emails.length} / ${MAX_STUDENT_INVITE_BATCH}`;
  counter.classList.toggle("is-over-limit", emails.length > MAX_STUDENT_INVITE_BATCH);
  return emails;
}

function renderInstitutionalStudentInviteResults(results) {
  const list = $("institutionalStudentInviteResults");
  if (!list) return;
  list.replaceChildren();
  list.classList.toggle("hidden", !Array.isArray(results) || results.length === 0);
  for (const result of results ?? []) {
    const item = document.createElement("li");
    item.className = String(result.status ?? "failed").replaceAll("_", "-");
    const email = document.createElement("span");
    email.textContent = result.email || "—";
    const status = document.createElement("span");
    status.textContent = result.status === "sent"
      ? uiText('teacherHome.teacher.renderInstitutionalStudentInviteResults.090', undefined, teacherHomeTextHy)
      : result.status === "not_attempted" ? uiText('teacherHome.teacher.renderInstitutionalStudentInviteResults.091', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.renderInstitutionalStudentInviteResults.092', undefined, teacherHomeTextHy);
    item.append(email, status);
    list.append(item);
  }
}

async function submitInstitutionalStudentInvitation(event) {
  event.preventDefault();
  if (classActionBlocked()) return;
  const klass = selectedClass();
  if (!klass || !dashboard?.institutionalTeacher || !klass.isActive) return;
  const button = $("institutionalStudentInviteBtn");
  const emailInput = $("institutionalStudentEmail");
  const emails = updateInstitutionalStudentEmailCount();
  renderInstitutionalStudentInviteResults([]);
  if (!emails.length) {
    return setMessage("institutionalStudentInviteMessage", uiText('teacherHome.teacher.submitInstitutionalStudentInvitation.093', undefined, teacherHomeTextHy), true);
  }
  if (emails.length > MAX_STUDENT_INVITE_BATCH) {
    return setMessage("institutionalStudentInviteMessage", uiText('teacherHome.teacher.submitInstitutionalStudentInvitation.094', undefined, teacherHomeTextHy), true);
  }
  const invalidEmails = emails.filter((email) => email.length > 320
    || !institutionalStudentEmailPattern.test(email));
  if (invalidEmails.length) {
    return setMessage("institutionalStudentInviteMessage",
      `${uiText('teacherHome.teacher.submitInstitutionalStudentInvitation.095', undefined, teacherHomeTextHy)} ${invalidEmails.join(", ")}${uiText('teacherHome.teacher.submitInstitutionalStudentInvitation.096', undefined, teacherHomeTextHy)}`, true);
  }
  button.disabled = true;
  setMessage("institutionalStudentInviteMessage", uiText('teacherHome.teacher.submitInstitutionalStudentInvitation.097', {length: String(emails.length)}, teacherHomeTextHy));
  const { data, error, stale } = await runClassAction(klass,"provision-student-account", {
    body: {
      schoolId: klass.schoolId, classId: klass.id,
      assignmentId: klass.assignmentId, emails,
    },
  });
  if (stale) return;
  button.disabled = false;
  if (error) {
    return setMessage("institutionalStudentInviteMessage",
      (rateLimitMessage(error) ?? (uiText('teacherHome.teacher.submitInstitutionalStudentInvitation.098', undefined, teacherHomeTextHy))), true);
  }
  const results = Array.isArray(data?.results) ? data.results : [];
  renderInstitutionalStudentInviteResults(results);
  const retryEmails = results
    .filter((result) => result.status !== "sent")
    .map((result) => result.email)
    .filter(Boolean);
  emailInput.value = retryEmails.join("\n");
  updateInstitutionalStudentEmailCount();
  const succeeded = Number(data?.succeeded ?? 0);
  const failed = Number(data?.failed ?? 0);
  const notAttempted = Number(data?.notAttempted ?? 0);
  if (failed || notAttempted) {
    const quotaNote = data?.rateLimited
      ? uiText('teacherHome.teacher.quotaNote.099', undefined, teacherHomeTextHy)
      : uiText('teacherHome.teacher.quotaNote.100', undefined, teacherHomeTextHy);
    setMessage("institutionalStudentInviteMessage",
      uiText('teacherHome.teacher.submitInstitutionalStudentInvitation.101', {succeeded: String(succeeded), failed: String(failed), notAttempted: String(notAttempted), quotaNote: String(quotaNote)}, teacherHomeTextHy), true);
  } else {
    const duplicateNote = Number(data?.duplicatesRemoved ?? 0) > 0
      ? uiText('teacherHome.teacher.duplicateNote.102', {duplicatesRemoved: String(data.duplicatesRemoved)}, teacherHomeTextHy) : "";
    setMessage("institutionalStudentInviteMessage", uiText('teacherHome.teacher.submitInstitutionalStudentInvitation.103', {succeeded: String(succeeded), duplicateNote: String(duplicateNote)}, teacherHomeTextHy));
  }
  if (succeeded > 0) await loadInstitutionalStudentInvitations(klass);
}

async function revokeInstitutionalStudentInvitation(button) {
  if (classActionBlocked()) return;
  const klass = selectedClass();
  const invitationId = button?.dataset?.revokeInstitutionalInvite;
  if (!klass || !invitationId || !klass.isActive) return;
  if (!await confirmSchoolClassAction(uiText('teacherHome.teacher.revokeInstitutionalStudentInvitation.104', undefined, teacherHomeTextHy), button)) return;
  button.disabled = true;
  const { data, error, stale } = await runClassAction(klass,"manage-student-invitation", {
    body: {
      action: "revoke", invitationId, schoolId: klass.schoolId,
      classId: klass.id, assignmentId: klass.assignmentId,
    },
  });
  if (stale) return;
  if (error || data?.revoked !== true) {
    button.disabled = false;
    return setMessage("institutionalStudentInviteMessage", (rateLimitMessage(error) ?? (uiText('teacherHome.teacher.revokeInstitutionalStudentInvitation.105', undefined, teacherHomeTextHy))), true);
  }
  setMessage("institutionalStudentInviteMessage", uiText('teacherHome.teacher.revokeInstitutionalStudentInvitation.106', undefined, teacherHomeTextHy));
  await loadInstitutionalStudentInvitations(klass);
}

function renderInstitutionalJoinCodes(codes) {
  const list = $("institutionalJoinCodeList");
  list.replaceChildren();
  if (!codes.length) {
    const empty = document.createElement("li");
    empty.className = "institutional-invitation-empty";
    empty.textContent = uiText('teacherHome.teacher.renderInstitutionalJoinCodes.107', undefined, teacherHomeTextHy);
    list.append(empty);
    return;
  }
  for (const code of codes) {
    const item = document.createElement("li");
    const copy = document.createElement("div");
    copy.className = "institutional-invitation-copy";
    const title = document.createElement("strong");
    title.textContent = uiText('teacherHome.teacher.renderInstitutionalJoinCodes.108', undefined, teacherHomeTextHy);
    const expiry = document.createElement("span");
    expiry.className = "subtle small";
    expiry.textContent = `${uiText('teacherHome.teacher.renderInstitutionalJoinCodes.109', undefined, teacherHomeTextHy)} ${teacherDateTime(code.createdAt) ?? "—"} ${uiText('teacherHome.teacher.renderInstitutionalJoinCodes.110', undefined, teacherHomeTextHy)} ${teacherDateTime(code.expiresAt) ?? "—"}`;
    const revoke = document.createElement("button");
    revoke.type = "button";
    revoke.className = "ghost small-button";
    revoke.textContent = uiText('teacherHome.teacher.renderInstitutionalStudentInvitations.086', undefined, teacherHomeTextHy);
    revoke.dataset.revokeInstitutionalCode = code.id;
    copy.append(title, expiry);
    item.append(copy, revoke);
    list.append(item);
  }
  list.querySelectorAll("[data-revoke-institutional-code]").forEach((button) => {
    button.addEventListener("click", () => revokeInstitutionalJoinCode(button));
  });
}

async function generateInstitutionalJoinCode() {
  if (classActionBlocked()) return;
  const klass = selectedClass();
  if (!klass || !dashboard?.institutionalTeacher || !klass.isActive) return;
  const button = $("institutionalGenerateJoinCodeBtn");
  button.disabled = true;
  setMessage("institutionalJoinCodeMessage", uiText('teacherHome.teacher.generateInstitutionalJoinCode.111', undefined, teacherHomeTextHy));
  const { data, error, stale } = await runClassAction(klass,"manage-student-invitation", {
    body: {
      action: "create_code", schoolId: klass.schoolId, classId: klass.id,
      assignmentId: klass.assignmentId,
    },
  });
  if (stale) return;
  button.disabled = false;
  if (error || typeof data?.joinCode !== "string") {
    return setMessage("institutionalJoinCodeMessage",
      (rateLimitMessage(error) ?? (uiText('teacherHome.teacher.generateInstitutionalJoinCode.112', undefined, teacherHomeTextHy))), true);
  }
  latestInstitutionalJoinCode = data.joinCode;
  $("institutionalJoinCodeValue").textContent = latestInstitutionalJoinCode;
  $("institutionalGeneratedJoinCode").classList.remove("hidden");
  setMessage("institutionalJoinCodeMessage",
    uiText('teacherHome.teacher.generateInstitutionalJoinCode.113', undefined, teacherHomeTextHy));
  await loadInstitutionalStudentInvitations(klass);
}

async function copyInstitutionalJoinCode() {
  if (!latestInstitutionalJoinCode) return;
  await copyText(latestInstitutionalJoinCode, uiText('teacherHome.teacher.copyInstitutionalJoinCode.114', undefined, teacherHomeTextHy), "institutionalJoinCodeMessage");
}

async function copyInstitutionalJoinLink() {
  const invite = buildInviteUrl(latestInstitutionalJoinCode);
  if (!invite) return;
  await copyText(invite, uiText('teacherHome.teacher.copyInstitutionalJoinLink.115', undefined, teacherHomeTextHy), "institutionalJoinCodeMessage");
}

async function revokeInstitutionalJoinCode(button) {
  if (classActionBlocked()) return;
  const klass = selectedClass();
  const codeId = button?.dataset?.revokeInstitutionalCode;
  if (!klass || !codeId || !klass.isActive) return;
  if (!await confirmSchoolClassAction(uiText('teacherHome.teacher.revokeInstitutionalJoinCode.116', undefined, teacherHomeTextHy), button)) return;
  button.disabled = true;
  const { data, error, stale } = await runClassAction(klass,"manage-student-invitation", {
    body: {
      action: "revoke_code", codeId, schoolId: klass.schoolId,
      classId: klass.id, assignmentId: klass.assignmentId,
    },
  });
  if (stale) return;
  if (error || data?.revoked !== true) {
    button.disabled = false;
    return setMessage("institutionalJoinCodeMessage", (rateLimitMessage(error) ?? (uiText('teacherHome.teacher.revokeInstitutionalJoinCode.117', undefined, teacherHomeTextHy))), true);
  }
  setMessage("institutionalJoinCodeMessage", uiText('teacherHome.teacher.revokeInstitutionalJoinCode.118', undefined, teacherHomeTextHy));
  await loadInstitutionalStudentInvitations(klass);
}


function shortSkillCode(code, unitCode = selectedClass()?.selectedUnit?.unitCode || dashboard?.unitCode || "") {
  const prefix = unitCode ? `${unitCode}-` : "";
  return prefix && String(code).startsWith(prefix) ? String(code).slice(prefix.length) : String(code);
}

function studentHasNeedsSupport(student) {
  return (student.matrix ?? []).some((skill) => skillAttentionBand(skill) === "needs_support");
}

function studentHasRequiredReview(student) {
  return ["review_required_attempt_2", "review_required_attempt_3"].includes(student.chapterReview?.lifecycleState);
}

function studentMasteryConfirmed(student) {
  return student.chapterReview?.masteryStatus === "confirmed" || student.masteryCheck?.passed === true;
}

function matchesMatrixFilter(student) {
  if (matrixStudentFilter === "needs_support") return studentHasNeedsSupport(student);
  if (matrixStudentFilter === "required_review") return studentHasRequiredReview(student);
  if (matrixStudentFilter === "mastery_confirmed") return studentMasteryConfirmed(student);
  if (matrixStudentFilter === "no_activity") return !student.latestActivityAt;
  return true;
}

function renderMatrixSummary(klass) {
  const students = klass.students ?? [];
  $("matrixStudentTotal").textContent = String(students.length);
  $("matrixMasteredTotal").textContent = String(students.filter(studentMasteryConfirmed).length);
  $("matrixNeedsSupportTotal").textContent = String(students.filter(studentHasNeedsSupport).length);
  $("matrixRequiredReviewTotal").textContent = String(students.filter(studentHasRequiredReview).length);
  $("matrixNoActivityTotal").textContent = String(students.filter((student) => !student.latestActivityAt).length);

  const skills = klass.skills ?? dashboard.skills ?? [];
  const attention = skills.map((skill, index) => {
    let needsSupport = 0;
    let developing = 0;
    for (const student of students) {
      const cell = student.matrix?.[index];
      if (skillAttentionBand(cell) === "needs_support") needsSupport += 1;
      if (skillAttentionBand(cell) === "developing") developing += 1;
    }
    return {
      code: shortSkillCode(skill.code, klass.selectedUnit?.unitCode),
      nameHy: skill.nameHy,
      needsSupport,
      developing,
      total: needsSupport + developing,
    };
  }).filter((row) => row.total > 0)
    .sort((a, b) => b.needsSupport - a.needsSupport || b.total - a.total || a.code.localeCompare(b.code))
    .slice(0, 3);

  $("matrixAttentionSummary").innerHTML = attention.length
    ? attention.map((row) => `
        <span class="matrix-attention-chip" title="${escapeHtml(row.nameHy)}">
          <strong>${escapeHtml(row.code)}</strong>
          <span>${row.needsSupport} ${uiText('teacherHome.teacher.renderMatrixSummary.119', undefined, teacherHomeTextHy)} ${row.developing} ${escapeCopy(uiText('teacherHome.teacher.renderMatrixSummary.120', undefined, teacherHomeTextHy))}</span>
        </span>`).join("")
    : `<span class="subtle small">${escapeCopy(uiText('teacherHome.teacher.renderMatrixSummary.121', undefined, teacherHomeTextHy))}</span>`;
}

function renderMatrix(klass) {
  const skills = klass.skills ?? dashboard.skills ?? [];
  const allStudents = klass.students ?? [];
  const students = allStudents.filter(matchesMatrixFilter);
  renderMatrixSummary(klass);

  $("matrixSkillNameList").innerHTML = skills.map((skill) => `
    <div><dt>${escapeHtml(shortSkillCode(skill.code, klass.selectedUnit?.unitCode))}</dt><dd>${escapeHtml(skill.nameHy)}</dd></div>`).join("");
  $("matrixSkillNames").classList.toggle("hidden", skills.length === 0);

  const header = skills.map((skill) => {
    const code = shortSkillCode(skill.code, klass.selectedUnit?.unitCode);
    return `<th scope="col" title="${escapeHtml(skill.nameHy)}" aria-label="${escapeHtml(`${code} — ${skill.nameHy}`)}">${escapeHtml(code)}</th>`;
  }).join("");
  const rows = students.map((student) => `
    <tr>
      <th class="student-matrix-name"><button class="link-button" data-student="${student.id}">${escapeHtml(student.displayName)}</button></th>
      ${student.matrix.map(skill => skillMatrixCell(skill, student.id)).join("")}
    </tr>`).join("");

  $("matrixVisibleCount").textContent = matrixStudentFilter === "all"
    ? uiText('teacherHome.teacher.renderInstitutionalRoster.080', {length: String(students.length)}, teacherHomeTextHy)
    : uiText('teacherHome.teacher.renderMatrix.122', {length: String(students.length), value2: String(allStudents.length)}, teacherHomeTextHy);

  if (!allStudents.length) {
    $("matrixWrap").innerHTML = dashboard?.institutionalTeacher
      ? `<div class="teacher-empty-state"><strong>${escapeCopy(uiText('teacherHome.teacher.renderMatrix.123', undefined, teacherHomeTextHy))}</strong><p class="subtle small">${escapeCopy(uiText('teacherHome.teacher.renderMatrix.124', undefined, teacherHomeTextHy))}</p></div>`
      : `<div class="teacher-empty-state"><strong>${escapeCopy(uiText('teacherHome.teacher.renderMatrix.123', undefined, teacherHomeTextHy))}</strong><p class="subtle small">${escapeCopy(uiText('teacherHome.teacher.renderMatrix.125', undefined, teacherHomeTextHy))}</p></div>`;
  } else if (!students.length) {
    $("matrixWrap").innerHTML = `<div class="matrix-empty-filter">${escapeCopy(uiText('teacherHome.teacher.renderMatrix.126', undefined, teacherHomeTextHy))}</div>`;
  } else {
    $("matrixWrap").innerHTML = `<table class="skill-matrix"><thead><tr><th>${escapeCopy(uiText('teacherHome.teacher.renderInstitutionalRoster.082', undefined, teacherHomeTextHy))}</th>${header}</tr></thead><tbody>${rows}</tbody></table>`;
  }

  $("matrixWrap").querySelectorAll("[data-student]").forEach((el) => el.addEventListener("click", () => openStudent(el.dataset.student, el.dataset.skill, el)));
}

function renderRoster(klass) {
  if (dashboard?.institutionalTeacher) return renderSchoolRoster(klass);
  const roster = $("roster");
  roster.innerHTML = "";
  const query = rosterQuery.trim().toLocaleLowerCase("hy-AM");
  const students = (klass.students ?? []).filter((student) => !query || String(student.displayName).toLocaleLowerCase("hy-AM").includes(query));
  $("rosterCount").textContent = query
    ? uiText('teacherHome.teacher.renderMatrix.122', {length: String(students.length), value2: String(klass.students.length)}, teacherHomeTextHy)
    : uiText('teacherHome.teacher.renderInstitutionalRoster.080', {length: String(klass.students.length)}, teacherHomeTextHy);

  for (const student of students) {
    const card = document.createElement("article");
    card.className = "roster-row";
    const attentionSkills = student.matrix?.filter(skill => skillAttentionBand(skill)) ?? student.weakSkills ?? [];
    const weak = attentionSkills.map((s) => shortSkillCode(s.code, klass.selectedUnit?.unitCode)).join(", ") || "—";
    const review = student.chapterReview;
    const reviewSummary = review
      ? uiText('teacherHome.teacher.reviewSummary.127', {totalReviewsCompleted: String(review.totalReviewsCompleted), requiredReviewsCompleted: String(review.requiredReviewsCompleted), optionalReviewsCompleted: String(review.optionalReviewsCompleted)}, teacherHomeTextHy)
      : uiText('teacherHome.teacher.reviewSummary.128', undefined, teacherHomeTextHy);
    card.innerHTML = `
      <div><button class="link-button roster-name" data-open-student="${student.id}">${escapeHtml(student.displayName)}</button><span class="subtle small">${student.latestActivityAt ? `${uiText('teacherHome.teacher.renderRoster.129', undefined, teacherHomeTextHy)} ${teacherDateTime(student.latestActivityAt) ?? "—"}` : uiText('teacherHome.teacher.renderRoster.130', undefined, teacherHomeTextHy)}</span></div>
      <div><span class="stat-label">${escapeCopy(uiText('teacherHome.teacher.renderRoster.131', undefined, teacherHomeTextHy))}</span><strong>${student.recentAccuracy === null ? "—" : `${student.recentAccuracy}%`}</strong></div>
      <div><span class="stat-label">${escapeCopy(uiText('teacherHome.teacher.renderRoster.132', undefined, teacherHomeTextHy))}</span><strong>${escapeHtml(weak)}</strong></div>
      <div><span class="stat-label">${escapeCopy(uiText('teacherHome.teacher.renderRoster.133', undefined, teacherHomeTextHy))}</span><strong>${escapeHtml(reviewSummary)}</strong></div>
      <div class="intervention-cell"><span class="stat-label">${escapeCopy(uiText('teacherHome.teacher.renderRoster.134', undefined, teacherHomeTextHy))}</span><strong>${escapeHtml(student.intervention?.messageHy ?? "—")}</strong></div>
      <div class="roster-actions"><button class="secondary small-button" type="button" data-open-student="${student.id}">${escapeCopy(uiText('teacherHome.teacher.renderRoster.135', undefined, teacherHomeTextHy))}</button>${dashboard?.institutionalTeacher ? "" : `<button class="ghost small-button roster-remove" type="button" data-remove-student="${student.id}" data-student-name="${escapeHtml(student.displayName)}">${escapeCopy(uiText('teacherHome.teacher.renderRoster.136', undefined, teacherHomeTextHy))}</button>`}</div>`;
    roster.appendChild(card);
  }

  roster.querySelectorAll("[data-open-student]").forEach((el) => el.addEventListener("click", () => openStudent(el.dataset.openStudent, null, el)));
  roster.querySelectorAll("[data-remove-student]").forEach((el) => el.addEventListener("click", () => removeStudent(el.dataset.removeStudent, el.dataset.studentName)));

  if (!students.length) {
    roster.innerHTML = query
      ? `<div class="teacher-empty-state"><strong>${escapeCopy(uiText('teacherHome.teacher.renderRoster.137', undefined, teacherHomeTextHy))}</strong><p class="subtle small">${escapeCopy(uiText('teacherHome.teacher.renderRoster.138', undefined, teacherHomeTextHy))}</p></div>`
      : `<div class="teacher-empty-state"><strong>${escapeCopy(uiText('teacherHome.teacher.renderRoster.139', undefined, teacherHomeTextHy))}</strong><p class="subtle small">${escapeCopy(uiText('teacherHome.teacher.renderRoster.140', undefined, teacherHomeTextHy))}</p></div>`;
  }
}

// ---- School teacher roster row and student panel (V12/V13; provisionally accepted 20–21 Nov 2026) ----
// Presentation of the class read's saved results and server classifications. The personal-account
// teacher keeps renderRoster/openStudent's original rendering above and below.
const SCHOOL_MODE_LABELS = { diagnostic: uiText('teacherHome.teacher.SCHOOL_MODE_LABELS.141', undefined, teacherHomeTextHy), practice: uiText('teacherHome.teacher.SCHOOL_MODE_LABELS.142', undefined, teacherHomeTextHy), chapter_review: uiText('teacherHome.teacher.SCHOOL_MODE_LABELS.143', undefined, teacherHomeTextHy), mastery_check: uiText('teacherHome.teacher.SCHOOL_MODE_LABELS.144', undefined, teacherHomeTextHy) };
const schoolDate = teacherDate;
const schoolCheckPassed = (check) => schoolCheckStatus(check) === true;
function schoolSupportMeta(item, check) {
  return [item.kind, `${uiText('teacherHome.teacher.schoolSupportMeta.145', undefined, teacherHomeTextHy)} ${schoolDate(item.lastAttemptAt) ?? "—"}`].filter(Boolean).join(" · ")
    + (answeredBeforeCheck(item.lastAttemptAt, check) ? uiText('teacherHome.teacher.schoolSupportMeta.146', undefined, teacherHomeTextHy) : "");
}

function renderSchoolRoster(klass) {
  const roster = $("roster");
  const query = rosterQuery.trim().toLocaleLowerCase("hy-AM");
  const students = (klass.students ?? []).filter((student) => (!classWorkspace || classWorkspace.matches(student))
    && (!query || String(student.displayName).toLocaleLowerCase("hy-AM").includes(query)));
  $("rosterCount").textContent = query || classWorkspace?.filter !== 'all' && classWorkspace
    ? uiText('teacherHome.teacher.renderMatrix.122', {length: String(students.length), value2: String(klass.students.length)}, teacherHomeTextHy) : uiText('teacherHome.teacher.renderInstitutionalRoster.080', {length: String(klass.students.length)}, teacherHomeTextHy);
  roster.innerHTML = students.map((student) => {
    const check = student.latestMasteryCheck ?? null;
    const checkStatus = schoolCheckStatus(check);
    const flag = supportFlag(student);
    const progress = activeWorkProgress(student.activeSession);
    const next = schoolNextStep(student.intervention);
    const checkCell = check
      ? `<span><span class="school-pill ${checkStatus === null ? "neutral" : checkStatus ? "passed" : "not-passed"}">${checkStatus === null ? uiText('teacherHome.teacher.checkCell.147', undefined, teacherHomeTextHy) : checkStatus ? uiText('teacherHome.teacher.checkCell.148', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.checkCell.149', undefined, teacherHomeTextHy)}</span></span>${schoolDate(check.completedAt) ? `<span class="subtle small">${escapeCopy(uiText('teacherHome.teacher.checkCell.150', undefined, teacherHomeTextHy))} ${escapeHtml(schoolDate(check.completedAt))}</span>` : ""}`
      : `<span>${escapeCopy(uiText('teacherHome.teacher.checkCell.151', undefined, teacherHomeTextHy))}</span>`;
    const supportCell = flag
      ? `<span><span class="school-pill needs_support">${escapeHtml(flag.row.nameHy ?? flag.row.code)}</span></span><span class="subtle small">${escapeHtml(schoolSupportMeta(flag, check))}</span>${flag.moreSkills ? `<button class="link-button school-more-support" type="button" data-open-student="${escapeHtml(student.id)}" data-focus-support="true">${escapeCopy(uiText('teacherHome.teacher.supportCell.152', undefined, teacherHomeTextHy))} ${flag.moreSkills} ${escapeCopy(uiText('teacherHome.teacher.supportCell.153', undefined, teacherHomeTextHy))}</button>` : ""}`
      : '<span class="subtle small">—</span>';
    return `<article class="roster-row school-roster-row" data-testid="school-roster-row" aria-label="${escapeHtml(student.displayName)}">
      <div><button class="link-button roster-name" type="button" data-open-student="${escapeHtml(student.id)}">${escapeHtml(student.displayName)}</button><span class="subtle small">${student.latestActivityAt ? `${uiText('teacherHome.teacher.renderRoster.129', undefined, teacherHomeTextHy)} ${teacherDateTime(student.latestActivityAt) ?? "—"}` : uiText('teacherHome.teacher.renderRoster.130', undefined, teacherHomeTextHy)}</span></div>
      <div data-testid="school-check-cell"><span class="stat-label">${escapeCopy(uiText('teacherHome.teacher.renderSchoolRoster.154', undefined, teacherHomeTextHy))}</span>${checkCell}</div>
      <div data-testid="school-support-cell"><span class="stat-label">${escapeCopy(uiText('teacherHome.teacher.renderSchoolRoster.155', undefined, teacherHomeTextHy))}</span>${supportCell}</div>
      <div class="intervention-cell" data-testid="school-next-cell"><span class="stat-label">${escapeCopy(uiText('teacherHome.teacher.renderSchoolRoster.156', undefined, teacherHomeTextHy))}</span>${progress ? `<span>${escapeHtml(progress)}</span>` : ""}<span>${escapeHtml(next ?? "—")}</span></div>
      <div class="roster-actions"><button class="secondary small-button" type="button" data-open-student="${escapeHtml(student.id)}">${escapeCopy(uiText('teacherHome.teacher.renderRoster.135', undefined, teacherHomeTextHy))}</button></div>
    </article>`;
  }).join("");
  roster.querySelectorAll("[data-open-student]").forEach((el) => el.addEventListener("click", () => openStudent(el.dataset.openStudent, null, el, el.dataset.focusSupport ? "support" : null)));
  if (!students.length) {
    roster.innerHTML = query
      ? `<div class="teacher-empty-state"><strong>${escapeCopy(uiText('teacherHome.teacher.renderRoster.137', undefined, teacherHomeTextHy))}</strong><p class="subtle small">${escapeCopy(uiText('teacherHome.teacher.renderRoster.138', undefined, teacherHomeTextHy))}</p></div>`
      : `<div class="teacher-empty-state"><strong>${escapeCopy(uiText('teacherHome.teacher.renderRoster.139', undefined, teacherHomeTextHy))}</strong><p class="subtle small">${escapeCopy(uiText('teacherHome.teacher.renderRoster.140', undefined, teacherHomeTextHy))}</p></div>`;
  }
}

function renderSchoolStudentPanel(data, klass, skillId, focusTarget) {
  const check = data.latestMasteryCheck ?? null;
  const review = data.chapterReview ?? null;
  const sessions = data.sessions ?? [];
  const evidence = supportEvidence(data);
  const onlyPractice = evidence.length > 0 && evidence.every((item) => item.estimate.contract?.mode === "practice");
  const progress = activeWorkProgress(data.activeSession);
  const accuracy = recentAccuracySummary(data);
  const unitTitle = data.selectedUnit?.unitTitleHy ?? klass?.selectedUnit?.unitTitleHy ?? null;
  const box1 = `<section class="school-fact" aria-labelledby="schoolCheckTitle"><h3 id="schoolCheckTitle">${escapeCopy(uiText('teacherHome.teacher.SCHOOL_MODE_LABELS.144', undefined, teacherHomeTextHy))}</h3>${schoolCheckResultMarkup(check, sessions)}</section>`;
  const box2 = `<section class="school-fact" aria-labelledby="schoolNextTitle"><h3 id="schoolNextTitle">${escapeCopy(uiText('teacherHome.teacher.renderSchoolRoster.156', undefined, teacherHomeTextHy))}</h3>${progress ? `<p>${escapeHtml(progress)}</p>` : ""}<p>${escapeHtml(schoolNextStep(data.intervention ?? data.recommendation) ?? "—")}</p>${check && schoolCheckPassed(check) ? `<p>${escapeCopy(uiText('teacherHome.teacher.box2.157', undefined, teacherHomeTextHy))}</p>` : ""}<p class="subtle small">${escapeCopy(uiText('teacherHome.teacher.box2.158', undefined, teacherHomeTextHy))} ${Number(review?.requiredReviewsCompleted ?? 0) + Number(review?.optionalReviewsCompleted ?? 0)}</p><button class="link-button" type="button" data-school-jump="schoolReviewHistory">${escapeCopy(uiText('teacherHome.teacher.box2.159', undefined, teacherHomeTextHy))}</button></section>`;
  const box3 = evidence.length ? `<section class="school-fact" id="schoolSupportEvidence" tabindex="-1" aria-labelledby="schoolSupportTitle" data-testid="school-support-evidence"><h3 id="schoolSupportTitle">${onlyPractice ? uiText('teacherHome.teacher.box3.160', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.box3.161', undefined, teacherHomeTextHy)}</h3>${evidence.map((item) => `<div class="school-flagged"><span><span class="school-pill needs_support">${escapeHtml(item.estimate.percent == null ? uiText('teacherHome.teacher.box3.162', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.box3.163', {percent: String(item.estimate.percent)}, teacherHomeTextHy))}</span></span><span>${escapeHtml(item.row.nameHy ?? item.row.code)}</span><span class="subtle small">${escapeHtml([item.kind, uiText('teacherHome.teacher.box3.164', {evidenceCount: String(item.estimate.evidenceCount)}, teacherHomeTextHy), `${uiText('teacherHome.teacher.schoolSupportMeta.145', undefined, teacherHomeTextHy)} ${schoolDate(item.lastAttemptAt) ?? "—"}`].filter(Boolean).join(" · ") + (answeredBeforeCheck(item.lastAttemptAt, check) ? uiText('teacherHome.teacher.schoolSupportMeta.146', undefined, teacherHomeTextHy) : ""))}</span></div>`).join("")}${evidence.some((item) => item.estimate.contract?.mode === "practice") ? `<p class="subtle small">${escapeCopy(uiText('teacherHome.teacher.box3.165', undefined, teacherHomeTextHy))}</p>` : ""}</section>` : "";
  const accuracyLine = accuracy ? `<p class="school-recent-accuracy" data-testid="school-recent-accuracy"><span class="stat-label">${escapeCopy(uiText('teacherHome.teacher.renderRoster.131', undefined, teacherHomeTextHy))}</span><span>${escapeHtml(uiText('teacherHome.teacher.accuracyLine.166', {kind: String(accuracy.kind), count: String(accuracy.count), percent: String(accuracy.percent)}, teacherHomeTextHy))}</span></p>` : "";
  const reviewRows = (review?.history ?? []).map((row) => `<li><span>${row.qualifying ? uiText('teacherHome.teacher.reviewRows.167', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.reviewRows.168', undefined, teacherHomeTextHy)}</span><span class="subtle small">${row.completedAt ? `${uiText('teacherHome.teacher.reviewRows.169', undefined, teacherHomeTextHy)} ${escapeHtml(schoolDate(row.completedAt) ?? "—")}` : uiText('teacherHome.teacher.reviewRows.170', undefined, teacherHomeTextHy)}</span></li>`).join("");
  const reviewTableRows = (review?.history ?? []).map((row) => `<tr><td>${row.qualifying ? uiText('teacherHome.teacher.reviewRows.167', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.reviewRows.168', undefined, teacherHomeTextHy)}</td><td>${escapeHtml(row.cycleNumber ?? "—")} / ${escapeHtml(row.sessionNumber ?? "—")}</td><td>${escapeHtml(row.targetQuestions ?? "—")}</td><td>${row.completedAt ? teacherDateTime(row.completedAt) ?? "—" : uiText('teacherHome.teacher.reviewRows.170', undefined, teacherHomeTextHy)}</td></tr>`).join("");
  const sessionRows = sessions.map((session) => {
    const status = ({ completed: uiText('teacherHome.teacher.status.171', undefined, teacherHomeTextHy), active: uiText('teacherHome.teacher.reviewRows.170', undefined, teacherHomeTextHy), abandoned: uiText('teacherHome.teacher.status.172', undefined, teacherHomeTextHy) })[session.status] ?? uiText('teacherHome.teacher.status.173', undefined, teacherHomeTextHy);
    const result = session.mode === "mastery_check" && session.status === "completed" ? schoolAttemptMarkup(session)
      : `<p>${assessmentResultMarkup(session.reporting, { includeScope: false }) || escapeHtml(`${session.correct ?? "—"} / ${session.answered}`)}</p>`;
    return `<li><div class="assessment-record-heading"><h4>${escapeHtml(SCHOOL_MODE_LABELS[session.mode] ?? session.mode)} · ${escapeHtml(status)}</h4><span>${session.completedAt ? escapeHtml(schoolDate(session.completedAt) ?? "—") : uiText('teacherHome.teacher.reviewRows.170', undefined, teacherHomeTextHy)}</span></div>${result}${contractMarkup(session.contract)}</li>`;
  }).join("");
  const coverage = review?.currentCycleEligiblePoolSize ? `${review.currentCycleUniqueSeen ?? 0} / ${review.currentCycleEligiblePoolSize}` : "—";
  const mini = (label, value) => `<div class="mini-card"><span>${label}</span><strong>${escapeHtml(String(value))}</strong></div>`;
  const reviewSkills = (review?.skills ?? []).map((s) => `<tr><td>${escapeHtml(shortSkillCode(s.code, data.unitCode))}</td><td>${s.reviewObservations}</td><td>${s.independentCorrect} / ${s.independentObservations}</td><td>${s.hintAssistedResponses}</td><td>${s.failedLatestMastery ? uiText('teacherHome.teacher.reviewSkills.174', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.reviewSkills.175', undefined, teacherHomeTextHy)}</td><td>${escapeCopy(uiText('teacherHome.teacher.reviewSkills.176', undefined, teacherHomeTextHy))}</td></tr>`).join("");
  const attempts = (data.recentAttempts ?? []).map((a) => `<tr><td>${escapeHtml(a.itemCode ?? "—")}</td><td>${a.correct ? "✓" : "✗"}</td><td>${a.hintUsed ? uiText('teacherHome.teacher.attempts.177', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.attempts.178', undefined, teacherHomeTextHy)}</td><td>${teacherDateTime(a.createdAt) ?? "—"}</td></tr>`).join("");
  $("studentDrawerContent").innerHTML = `
    <div class="school-panel" data-teacher-view="school">
    <p class="subtle small">${escapeHtml([uiText('teacherHome.teacher.renderSchoolStudentPanel.179', undefined, teacherHomeTextHy), klass?.name, unitTitle].filter(Boolean).join(" · "))}</p>
    <div class="school-facts">${box1}${box2}${box3}</div>
    ${check?.assessmentResult ? assessmentScopeMarkup({ disclosure: true }) : ""}
    ${accuracyLine}
    ${schoolSkillCardsMarkup(data.matrix ?? data.skills ?? [], data.academicContext ?? {})}
    <section class="school-section" id="schoolReviewHistory" tabindex="-1" aria-labelledby="schoolReviewHistoryTitle"><h3 id="schoolReviewHistoryTitle">${escapeCopy(uiText('teacherHome.teacher.box2.159', undefined, teacherHomeTextHy))}</h3>${reviewRows ? `<ul class="school-list">${reviewRows}</ul>` : `<p class="subtle small">${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.180', undefined, teacherHomeTextHy))}</p>`}</section>
    <section class="school-section teacher-assessment-history" aria-labelledby="schoolWorkHistoryTitle"><h3 id="schoolWorkHistoryTitle">${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.181', undefined, teacherHomeTextHy))}</h3>
      ${sessionRows ? `<p class="subtle small" data-testid="history-recent-notice">${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.182', undefined, teacherHomeTextHy))}</p>${assessmentScopeMarkup({ disclosure: true })}<ol class="assessment-history-list">${sessionRows}</ol>` : `<p>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.183', undefined, teacherHomeTextHy))}</p>`}</section>
    <p class="subtle small" data-testid="review-thresholds-note">${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.184', undefined, teacherHomeTextHy))}</p>
    <details class="school-more-details" data-testid="more-details"><summary>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.185', undefined, teacherHomeTextHy))}</summary>
      <h4>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.186', undefined, teacherHomeTextHy))}</h4>
      <section class="drawer-summary-grid">${mini(uiText('teacherHome.teacher.renderSchoolStudentPanel.187', undefined, teacherHomeTextHy), review?.requiredReviewsCompleted ?? 0)}${mini(uiText('teacherHome.teacher.renderSchoolStudentPanel.188', undefined, teacherHomeTextHy), review?.optionalReviewsCompleted ?? 0)}${mini(uiText('teacherHome.teacher.renderSchoolStudentPanel.189', undefined, teacherHomeTextHy), coverage)}${mini(uiText('teacherHome.teacher.renderSchoolStudentPanel.190', undefined, teacherHomeTextHy), review?.currentCycleCoveragePercent == null ? "—" : `${review.currentCycleCoveragePercent}%`)}${mini(uiText('teacherHome.teacher.renderSchoolStudentPanel.191', undefined, teacherHomeTextHy), review?.lifetimeUniqueItemsSeen ?? 0)}${mini(uiText('teacherHome.teacher.renderSchoolStudentPanel.192', undefined, teacherHomeTextHy), review?.exactRepeatCount ?? 0)}${mini(uiText('teacherHome.teacher.renderSchoolStudentPanel.193', undefined, teacherHomeTextHy), review?.poolExhaustionEventCount ?? "—")}${mini(uiText('teacherHome.teacher.renderSchoolStudentPanel.194', undefined, teacherHomeTextHy), review?.independentAccuracyPercent == null ? "—" : `${review.independentAccuracyPercent}%`)}${mini(uiText('teacherHome.teacher.renderSchoolStudentPanel.195', undefined, teacherHomeTextHy), review?.hintAssistedResponses ?? 0)}</section>
      <h4>${escapeCopy(uiText('teacherHome.teacher.box2.159', undefined, teacherHomeTextHy))}</h4>
      <div class="matrix-wrap" tabindex="0" role="region" aria-label="${escapeCopy(uiText('teacherHome.teacher.box2.159', undefined, teacherHomeTextHy))}"><table class="attempt-table" data-testid="school-review-history-details"><thead><tr><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.196', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.197', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.198', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.199', undefined, teacherHomeTextHy))}</th></tr></thead><tbody>${reviewTableRows || `<tr><td colspan="4">${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.200', undefined, teacherHomeTextHy))}</td></tr>`}</tbody></table></div>
      <h4>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.201', undefined, teacherHomeTextHy))}</h4>
      <div class="matrix-wrap"><table class="attempt-table"><thead><tr><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.202', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.203', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.204', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.205', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.206', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.207', undefined, teacherHomeTextHy))}</th></tr></thead><tbody>${reviewSkills || `<tr><td colspan="6">${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.208', undefined, teacherHomeTextHy))}</td></tr>`}</tbody></table></div>
      <h4>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.209', undefined, teacherHomeTextHy))}</h4>
      <div class="matrix-wrap"><table class="attempt-table"><thead><tr><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.210', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.211', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.212', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.213', undefined, teacherHomeTextHy))}</th></tr></thead><tbody>${attempts || `<tr><td colspan="4">${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.200', undefined, teacherHomeTextHy))}</td></tr>`}</tbody></table></div>
    </details>
    </div>`;
  $("studentDrawerContent").querySelectorAll("[data-school-jump]").forEach((button) => button.addEventListener("click", () => $(button.dataset.schoolJump)?.focus()));
  if (skillId) {
    const card = [...$("studentDrawerContent").querySelectorAll("[data-skill-evidence]")].find((node) => node.dataset.skillEvidence === skillId);
    if (card) { card.open = true; card.querySelector("summary").focus(); }
  } else if (focusTarget === "support") $("schoolSupportEvidence")?.focus();
}

let drawerLoadVersion=0;
async function openStudent(studentId, skillId = null, opener = document.activeElement, focusTarget = null) {
  const request=++drawerLoadVersion;
  const dashboardVersion=dashboardLoadVersion;
  if (!studentId) return;
  const drawer = $("studentDrawer");
  drawer.classList.remove("hidden");
  drawer.setAttribute("aria-hidden", "false");
  $("studentDrawerName").textContent = uiText('teacherHome.teacher.loadInstitutionalStudentInvitations.087', undefined, teacherHomeTextHy);
  $("studentDrawerContent").innerHTML = `<p class="subtle">${escapeCopy(uiText('teacherHome.teacher.openStudent.214', undefined, teacherHomeTextHy))}</p>`;
  drawerFocus.open(opener);

  const klass = selectedClass();
  const institutionalContext = dashboard?.institutionalTeacher ? {
    assignmentId: klass?.assignmentId,
    curriculumReleaseId: klass?.selectedUnit?.curriculumReleaseId,
    unitId: klass?.selectedUnit?.unitId,
  } : {};
  const { data, error } = await invokeRateAware(supabase,"get-teacher-student", {
    body: { studentId, classId: selectedClassId, ...institutionalContext },
  });
  if (request!==drawerLoadVersion || dashboardVersion!==dashboardLoadVersion || $("studentDrawer").classList.contains("hidden"))return;
  if (error) {
    $("studentDrawerContent").innerHTML = `<p class="message bad">${escapeHtml(friendlyError(error, uiText('teacherHome.teacher.openStudent.215', undefined, teacherHomeTextHy)))}</p>`;
    return;
  }

  const rosterName=dashboard?.institutionalTeacher ? klass.students?.find(s=>s.id===studentId)?.displayName : null;
  $("studentDrawerName").textContent = rosterName || data.student.displayName;
  if (dashboard?.institutionalTeacher) { renderSchoolStudentPanel(data, klass, skillId, focusTarget); return; }
  const attempts = data.recentAttempts.map((a) => `
    <tr><td>${escapeHtml(a.itemCode ?? "—")}</td><td>${a.correct ? "✓" : "✗"}</td><td>${a.hintUsed ? uiText('teacherHome.teacher.attempts.177', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.attempts.178', undefined, teacherHomeTextHy)}</td><td>${teacherDateTime(a.createdAt) ?? "—"}</td></tr>`).join("");
  const review = data.chapterReview;
  const reviewHistory = (review?.history ?? []).map((row) => `
    <tr><td>${row.qualifying ? uiText('teacherHome.teacher.reviewRows.167', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.reviewRows.168', undefined, teacherHomeTextHy)}</td><td>${row.cycleNumber ?? "—"} / ${row.sessionNumber ?? "—"}</td><td>${row.targetQuestions}</td><td>${row.completedAt ? teacherDateTime(row.completedAt) ?? "—" : uiText('teacherHome.teacher.reviewRows.170', undefined, teacherHomeTextHy)}</td></tr>`).join("");
  const reviewSkills = (review?.skills ?? []).map((s) => `
    <tr><td>${escapeHtml(shortSkillCode(s.code, data.unitCode))}</td><td>${s.reviewObservations}</td><td>${s.independentCorrect} / ${s.independentObservations}</td><td>${s.hintAssistedResponses}</td><td>${s.failedLatestMastery ? uiText('teacherHome.teacher.reviewSkills.174', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.reviewSkills.175', undefined, teacherHomeTextHy)}</td><td>${escapeCopy(uiText('teacherHome.teacher.reviewSkills.176', undefined, teacherHomeTextHy))}</td></tr>`).join("");
  const masteryStatus = review?.masteryStatus === "confirmed" ? uiText('teacherHome.teacher.masteryStatus.216', undefined, teacherHomeTextHy)
    : review?.masteryStatus === "not_demonstrated" ? uiText('teacherHome.teacher.masteryStatus.217', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.reviewRows.170', undefined, teacherHomeTextHy);
  const masteryResult = data.latestMasteryCheck?.result === "passed" ? uiText('teacherHome.teacher.checkCell.148', undefined, teacherHomeTextHy)
    : data.latestMasteryCheck?.result === "failed" ? uiText('teacherHome.teacher.checkCell.149', undefined, teacherHomeTextHy)
    : data.latestMasteryCheck?.result ?? null;
  const coverage = review?.currentCycleEligiblePoolSize
    ? `${review.currentCycleUniqueSeen ?? 0} / ${review.currentCycleEligiblePoolSize}` : "—";
  const modeSummary = data.modeSummary ?? {};
  const recentSessions = (data.sessions ?? []).map((session) => {
    const labels = { diagnostic: uiText('teacherHome.teacher.SCHOOL_MODE_LABELS.141', undefined, teacherHomeTextHy), practice: uiText('teacherHome.teacher.SCHOOL_MODE_LABELS.142', undefined, teacherHomeTextHy), chapter_review: uiText('teacherHome.teacher.SCHOOL_MODE_LABELS.143', undefined, teacherHomeTextHy), mastery_check: uiText('teacherHome.teacher.SCHOOL_MODE_LABELS.144', undefined, teacherHomeTextHy) };
    return `<li><div class="assessment-record-heading"><h4>${escapeHtml(labels[session.mode] ?? session.mode)} · ${escapeHtml(({completed:uiText('teacherHome.teacher.status.171', undefined, teacherHomeTextHy),active:uiText('teacherHome.teacher.reviewRows.170', undefined, teacherHomeTextHy),abandoned:uiText('teacherHome.teacher.status.172', undefined, teacherHomeTextHy)})[session.status] ?? uiText('teacherHome.teacher.status.173', undefined, teacherHomeTextHy))}</h4><span>${session.completedAt ? teacherDateTime(session.completedAt) ?? "—" : uiText('teacherHome.teacher.reviewRows.170', undefined, teacherHomeTextHy)}</span></div><div>${assessmentResultMarkup(session.reporting,{includeScope:false}) || `${session.correct ?? "—"} / ${session.answered}`}</div>${contractMarkup(session.contract)}</li>`;
  }).join("");
  const unitTitle = data.selectedUnit?.unitTitleHy ?? klass?.selectedUnit?.unitTitleHy ?? "—";
  const contextKicker = dashboard?.institutionalTeacher
    ? [klass?.subjectName, klass?.gradeNumber ? uiText('teacherHome.teacher.renderInstitutionalClassCreator.042', {gradeNumber: String(klass.gradeNumber)}, teacherHomeTextHy) : "", klass?.selectedUnit?.unitSequence ? uiText('teacherHome.teacher.selectClass.072', {unitSequence: String(klass.selectedUnit.unitSequence)}, teacherHomeTextHy) : ""].filter(Boolean).join(" · ")
    : uiText('teacherHome.teacher.contextKicker.218', undefined, teacherHomeTextHy);
  $("studentDrawerContent").innerHTML = `
    <section class="drawer-summary-grid">
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.openStudent.219', undefined, teacherHomeTextHy))}</span><div class="drawer-assessment-result">${data.latestDiagnostic?.assessmentResult ? assessmentResultMarkup(data.latestDiagnostic.assessmentResult,{includeScope:false}) : data.latestDiagnostic ? `${data.latestDiagnostic.percent}%` : "—"}</div></div>
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.SCHOOL_MODE_LABELS.142', undefined, teacherHomeTextHy))}</span><strong>${modeSummary.practice?.completed ?? 0} ${escapeCopy(uiText('teacherHome.teacher.openStudent.220', undefined, teacherHomeTextHy))}</strong></div>
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.SCHOOL_MODE_LABELS.143', undefined, teacherHomeTextHy))}</span><strong>${modeSummary.chapter_review?.completed ?? review?.totalReviewsCompleted ?? 0} ${escapeCopy(uiText('teacherHome.teacher.openStudent.220', undefined, teacherHomeTextHy))}</strong></div>
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.SCHOOL_MODE_LABELS.144', undefined, teacherHomeTextHy))}</span><div class="drawer-assessment-result">${data.latestMasteryCheck?.assessmentResult ? assessmentResultMarkup(data.latestMasteryCheck.assessmentResult,{includeScope:false}) : data.latestMasteryCheck ? `${escapeHtml(masteryResult ?? "—")} · ${data.latestMasteryCheck.percent}%` : "—"}</div></div>
    </section>
    ${data.latestDiagnostic?.assessmentResult||data.latestMasteryCheck?.assessmentResult?assessmentScopeMarkup({disclosure:true}):''}
    <section class="teacher-intervention"><strong>${escapeCopy(uiText('teacherHome.teacher.openStudent.221', undefined, teacherHomeTextHy))}</strong><p>${escapeHtml(data.recommendation?.messageHy ?? "—")}</p></section>
    <p class="mode-kicker">${escapeHtml(contextKicker)}</p>
    <p class="subtle small">${escapeHtml(unitTitle)}</p>
    ${skillEvidenceMarkup(data.matrix ?? data.skills ?? [], data.unitCode, data.academicContext)}
    <h3>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.186', undefined, teacherHomeTextHy))}</h3>
    <section class="drawer-summary-grid">
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.openStudent.222', undefined, teacherHomeTextHy))}</span><strong>${escapeHtml(masteryStatus)}</strong></div>
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.openStudent.223', undefined, teacherHomeTextHy))}</span><strong>${review ? `${review.attemptsUsed} / ${review.maximumAttempts}` : "—"}</strong></div>
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.openStudent.224', undefined, teacherHomeTextHy))}</span><strong>${review?.passedOnAttempt ?? "—"}</strong></div>
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.187', undefined, teacherHomeTextHy))}</span><strong>${review?.requiredReviewsCompleted ?? 0}</strong></div>
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.188', undefined, teacherHomeTextHy))}</span><strong>${review?.optionalReviewsCompleted ?? 0}</strong></div>
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.189', undefined, teacherHomeTextHy))}</span><strong>${escapeHtml(coverage)}</strong></div>
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.190', undefined, teacherHomeTextHy))}</span><strong>${review?.currentCycleCoveragePercent == null ? "—" : `${review.currentCycleCoveragePercent}%`}</strong></div>
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.191', undefined, teacherHomeTextHy))}</span><strong>${review?.lifetimeUniqueItemsSeen ?? 0}</strong></div>
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.192', undefined, teacherHomeTextHy))}</span><strong>${review?.exactRepeatCount ?? 0}</strong></div>
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.193', undefined, teacherHomeTextHy))}</span><strong>${review?.poolExhaustionEventCount ?? "—"}</strong></div>
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.194', undefined, teacherHomeTextHy))}</span><strong>${review?.independentAccuracyPercent == null ? "—" : `${review.independentAccuracyPercent}%`}</strong></div>
      <div class="mini-card"><span>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.195', undefined, teacherHomeTextHy))}</span><strong>${review?.hintAssistedResponses ?? 0}</strong></div>
    </section>
    <p class="subtle small">${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.184', undefined, teacherHomeTextHy))}</p>
    <h3>${escapeCopy(uiText('teacherHome.teacher.box2.159', undefined, teacherHomeTextHy))}</h3>
    <div class="matrix-wrap"><table class="attempt-table"><thead><tr><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.196', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.197', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.198', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.199', undefined, teacherHomeTextHy))}</th></tr></thead><tbody>${reviewHistory || `<tr><td colspan="4">${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.200', undefined, teacherHomeTextHy))}</td></tr>`}</tbody></table></div>
    <h3>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.201', undefined, teacherHomeTextHy))}</h3>
    <div class="matrix-wrap"><table class="attempt-table"><thead><tr><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.202', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.203', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.204', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.205', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.206', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.207', undefined, teacherHomeTextHy))}</th></tr></thead><tbody>${reviewSkills || `<tr><td colspan="6">${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.208', undefined, teacherHomeTextHy))}</td></tr>`}</tbody></table></div>
    <section class="teacher-assessment-history" aria-labelledby="teacherHistoryTitle">
    <h3 id="teacherHistoryTitle">${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.181', undefined, teacherHomeTextHy))}</h3>
    ${recentSessions?assessmentScopeMarkup({disclosure:true}):''}
    <ol class="assessment-history-list">${recentSessions || `<li>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.183', undefined, teacherHomeTextHy))}</li>`}</ol>
    </section>
    <h3>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.209', undefined, teacherHomeTextHy))}</h3>
    <div class="matrix-wrap"><table class="attempt-table"><thead><tr><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.210', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.211', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.212', undefined, teacherHomeTextHy))}</th><th>${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.213', undefined, teacherHomeTextHy))}</th></tr></thead><tbody>${attempts || `<tr><td colspan="4">${escapeCopy(uiText('teacherHome.teacher.renderSchoolStudentPanel.200', undefined, teacherHomeTextHy))}</td></tr>`}</tbody></table></div>`;
  if (skillId) {
    const evidence = [...$("studentDrawerContent").querySelectorAll("[data-skill-evidence]")]
      .find(node => node.dataset.skillEvidence === skillId);
    if (evidence) { evidence.open = true; evidence.querySelector("summary").focus(); }
  }
}

function closeDrawer({restoreFocus = true} = {}) {
  ++drawerLoadVersion;
  $("studentDrawerName").textContent = "";
  $("studentDrawerContent").replaceChildren();
  $("studentDrawer").classList.add("hidden");
  $("studentDrawer").setAttribute("aria-hidden", "true");
  drawerFocus.close({restoreFocus});
}

async function saveProfile() {
  const displayName = $("teacherDisplayNameInput").value.trim();
  if (displayName.length < 2) return setMessage("profileMessage", uiText('teacherHome.teacher.saveProfile.225', undefined, teacherHomeTextHy), true);
  $("saveProfileBtn").disabled = true;
  setMessage("profileMessage", uiText('teacherHome.teacher.saveProfile.226', undefined, teacherHomeTextHy));
  const { data, error } = await invokeRateAware(supabase,"manage-teacher-profile", { body: { displayName } });
  $("saveProfileBtn").disabled = false;
  if (error) return setMessage("profileMessage", (rateLimitMessage(error) ?? (friendlyError(error, uiText('teacherHome.teacher.saveProfile.227', undefined, teacherHomeTextHy)))), true);
  const savedName = data?.profile?.displayName || displayName;
  $("teacherName").textContent = savedName;
  $("teacherDisplayNameInput").value = savedName;
  if (dashboard?.teacher) dashboard.teacher.displayName = savedName;
  setMessage("profileMessage", uiText('teacherHome.teacher.saveProfile.228', undefined, teacherHomeTextHy));
}

async function createClass() {
  const name = $("classNameInput").value.trim();
  if (!name) return setMessage("classMessage", uiText('teacherHome.teacher.friendlyError.032', undefined, teacherHomeTextHy), true);
  $("createClassBtn").disabled = true;
  setMessage("classMessage", uiText('teacherHome.teacher.createClass.229', undefined, teacherHomeTextHy));
  const { data, error } = await invokeRateAware(supabase,"manage-teacher-class", {
    body: { action: "create", name, academicYear: $("academicYearInput").value.trim() },
  });
  $("createClassBtn").disabled = false;
  if (error) return setMessage("classMessage", (rateLimitMessage(error) ?? (friendlyError(error, uiText('teacherHome.teacher.createClass.230', undefined, teacherHomeTextHy)))), true);
  selectedClassId = data.class.id;
  $("classNameInput").value = "";
  setMessage("classMessage", uiText('teacherHome.teacher.createClass.231', {join_code: String(data.class.join_code)}, teacherHomeTextHy));
  showTeacherClassAfterMutation(data.class.id);
  await loadDashboard();
}

async function createInstitutionalClass(event) {
  event.preventDefault();
  if(dashboard?.yearAccess)return;
  if (!dashboard?.institutionalTeacher) return;
  const options = Array.isArray(dashboard.institutionalOptions) ? dashboard.institutionalOptions : [];
  const selectedKey = $("institutionalClassOption").value;
  const option = options.find((candidate) => institutionalOptionKey(candidate) === selectedKey);
  const name = $("institutionalClassName").value.trim();
  if (!option) {
    return setMessage("institutionalCreateMessage", uiText('teacherHome.teacher.createInstitutionalClass.232', undefined, teacherHomeTextHy), true);
  }
  if (name.length < 2) {
    return setMessage("institutionalCreateMessage", uiText('teacherHome.teacher.friendlyError.033', undefined, teacherHomeTextHy), true);
  }

  const button = $("institutionalCreateBtn");
  button.disabled = true;
  setMessage("institutionalCreateMessage", uiText('teacherHome.teacher.createInstitutionalClass.233', undefined, teacherHomeTextHy));
  const { data, error } = await invokeRateAware(supabase,"manage-institutional-teacher-class", {
    body: {
      action: "create",
      membershipId: option.teacherMembershipId,
      academicYearId: option.academicYearId,
      subjectProgramId: option.subjectProgramId,
      name,
    },
  });
  button.disabled = false;
  if (error || !data?.classId) {
    return setMessage("institutionalCreateMessage",
      (rateLimitMessage(error) ?? (friendlyError(error, uiText('teacherHome.teacher.createInstitutionalClass.234', undefined, teacherHomeTextHy)))), true);
  }

  selectedClassId = data.classId;
  $("institutionalClassName").value = "";
  setMessage("institutionalCreateMessage", uiText('teacherHome.teacher.createInstitutionalClass.235', undefined, teacherHomeTextHy));
  showTeacherClassAfterMutation(data.classId);
  await loadDashboard();
}

function buildInviteUrl(code) {
  if (!code) return "";
  const url = new URL("./join.html", window.location.href);
  url.searchParams.set("code", code);
  return url.toString();
}

async function copyText(value, successMessage, statusElementId = "copyCodeStatus") {
  if (!value) return false;
  try {
    await navigator.clipboard.writeText(value);
    setMessage(statusElementId, successMessage);
    return true;
  } catch(rateError) {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    setMessage(statusElementId,
      (rateLimitMessage(rateError) ?? (copied ? successMessage : uiText('teacherHome.teacher.copyText.236', undefined, teacherHomeTextHy))), !copied);
    return copied;
  }
}

async function copyJoinCode() {
  const klass = selectedClass();
  if (!klass?.joinCode) return;
  await copyText(klass.joinCode, uiText('teacherHome.teacher.copyInstitutionalJoinCode.114', undefined, teacherHomeTextHy));
}

async function copyInviteLink() {
  const klass = selectedClass();
  const invite = buildInviteUrl(klass?.joinCode);
  if (!invite) return;
  await copyText(invite, uiText('teacherHome.teacher.copyInviteLink.237', undefined, teacherHomeTextHy));
}

async function rotateCode() {
  if (!selectedClassId) return;
  const klass = selectedClass();
  if (!klass?.isActive) return;
  if (!window.confirm(uiText('teacherHome.teacher.rotateCode.238', undefined, teacherHomeTextHy))) return;
  $("rotateCodeBtn").disabled = true;
  const { data, error } = await invokeRateAware(supabase,"manage-teacher-class", { body: { action: "rotate_join_code", classId: selectedClassId } });
  $("rotateCodeBtn").disabled = false;
  if (error) return setMessage("copyCodeStatus", (rateLimitMessage(error) ?? (uiText('teacherHome.teacher.rotateCode.239', undefined, teacherHomeTextHy))), true);
  if (klass) klass.joinCode = data.class.join_code;
  $("joinCode").textContent = data.class.join_code;
  if ($("openJoinBtn")) $("openJoinBtn").href = buildInviteUrl(data.class.join_code);
  $("copyCodeStatus").textContent = uiText('teacherHome.teacher.rotateCode.240', undefined, teacherHomeTextHy);
}

async function toggleClassStatus() {
  const klass = selectedClass();
  if (!klass) return;
  const action = klass.isActive ? "archive" : "activate";
  if (klass.isActive && !window.confirm(uiText('teacherHome.teacher.toggleClassStatus.241', undefined, teacherHomeTextHy))) return;
  $("toggleClassBtn").disabled = true;
  const { error } = await invokeRateAware(supabase,"manage-teacher-class", { body: { action, classId: klass.id } });
  $("toggleClassBtn").disabled = false;
  if (error) return setMessage("copyCodeStatus", (rateLimitMessage(error) ?? (uiText('teacherHome.teacher.toggleClassStatus.242', undefined, teacherHomeTextHy))), true);
  await loadDashboard();
}

async function toggleInstitutionalClassStatus() {
  if (classActionBlocked()) return;
  const klass = selectedClass();
  if (!klass || !dashboard?.institutionalTeacher) return;
  const action = klass.isActive ? "archive" : "activate";
  if (klass.isActive && !await confirmSchoolClassAction(uiText('teacherHome.teacher.toggleInstitutionalClassStatus.243', undefined, teacherHomeTextHy), $("institutionalClassToggle"))) return;
  $("institutionalClassToggle").disabled = true;
  setMessage("institutionalClassMessage", action === "archive" ? uiText('teacherHome.teacher.toggleInstitutionalClassStatus.244', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.toggleInstitutionalClassStatus.245', undefined, teacherHomeTextHy));
  const { data, error, stale } = await runClassAction(klass,"manage-institutional-teacher-class", {
    body: { action, classId: klass.id },
  });
  if (stale) return;
  $("institutionalClassToggle").disabled = false;
  if (error || data?.updated !== true) {
    return setMessage("institutionalClassMessage", (rateLimitMessage(error) ?? (uiText('teacherHome.teacher.toggleInstitutionalClassStatus.246', undefined, teacherHomeTextHy))), true);
  }
  setMessage("institutionalClassMessage", action === "archive" ? uiText('teacherHome.teacher.toggleInstitutionalClassStatus.247', undefined, teacherHomeTextHy) : uiText('teacherHome.teacher.toggleInstitutionalClassStatus.248', undefined, teacherHomeTextHy));
  // Archived classes have no active evidence context. Update the URL before reload.
  klass.isActive = action === "activate";
  syncNavigation(klass);
  await loadDashboard();
}

async function removeStudent(studentId, studentName) {
  if (!studentId || !selectedClassId) return;
  const name = studentName || uiText('teacherHome.teacher.name.249', undefined, teacherHomeTextHy);
  if (!window.confirm(uiText('teacherHome.teacher.removeStudent.250', {name: String(name)}, teacherHomeTextHy))) return;
  const { error } = await invokeRateAware(supabase,"manage-teacher-class", {
    body: { action: "remove_student", classId: selectedClassId, studentId },
  });
  if (error) return alert((rateLimitMessage(error) ?? (uiText('teacherHome.teacher.removeStudent.251', undefined, teacherHomeTextHy))));
  await loadDashboard();
}

$("signOutBtn").addEventListener("click", signOut);
$("refreshBtn").addEventListener("click", () => { void loadDashboard(); });
$("saveProfileBtn").addEventListener("click", saveProfile);
$("createClassBtn").addEventListener("click", createClass);
$("institutionalCreateForm").addEventListener("submit", createInstitutionalClass);
$("copyCodeBtn").addEventListener("click", copyJoinCode);
$("copyInviteBtn").addEventListener("click", copyInviteLink);
$("rotateCodeBtn").addEventListener("click", rotateCode);
$("toggleClassBtn").addEventListener("click", toggleClassStatus);
$("institutionalClassToggle").addEventListener("click", toggleInstitutionalClassStatus);
$("renameClassBtn").addEventListener("click", () => setClassRenameEditor("legacy", true));
$("renameClassCancelBtn").addEventListener("click", () => setClassRenameEditor("legacy", false));
$("renameClassForm").addEventListener("submit", (event) => renameSelectedClass(event, false));
$("institutionalRenameClassBtn").addEventListener("click", () => setClassRenameEditor("institutional", true));
$("institutionalRenameClassCancelBtn").addEventListener("click", () => setClassRenameEditor("institutional", false));
$("institutionalRenameClassForm").addEventListener("submit", (event) => renameSelectedClass(event, true));
$("institutionalStudentInviteForm").addEventListener("submit", submitInstitutionalStudentInvitation);
$("institutionalStudentEmail").addEventListener("input", updateInstitutionalStudentEmailCount);
$("refreshInstitutionalInvites").addEventListener("click", () => loadInstitutionalStudentInvitations());
$("institutionalGenerateJoinCodeBtn").addEventListener("click", generateInstitutionalJoinCode);
$("institutionalCopyJoinCodeBtn").addEventListener("click", copyInstitutionalJoinCode);
$("institutionalCopyJoinLinkBtn").addEventListener("click", copyInstitutionalJoinLink);
$("closeDrawerBtn").addEventListener("click", closeDrawer);
$("drawerBackdrop").addEventListener("click", closeDrawer);
$("studentSearchInput").addEventListener("input", (event) => {
  rosterQuery = event.target.value || "";
  const klass = selectedClass();
  if (klass) renderRoster(klass);
});
$("matrixStudentFilter").addEventListener("change", (event) => {
  matrixStudentFilter = event.target.value || "all";
  const klass = selectedClass();
  if (klass) renderMatrix(klass);
});
$("teacherUnitFilter").addEventListener("change", changeInstitutionalUnit);

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (!$("studentDrawer").classList.contains("hidden")) {
    event.preventDefault();
    closeDrawer();
    return;
  }
  closeClassRenameEditors();
});
document.addEventListener("click", (event) => {
  const link = event.target.closest('a[href]');
  if (!link || !dashboard || event.defaultPrevented || event.button !== 0
    || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const url = new URL(link.href, window.location.href);
  if(url.origin!==window.location.origin || url.hash || !["/teacher","/teacher.html"].includes(url.pathname))return;
  const view = url.searchParams.get("view");
  if (!TEACHER_VIEWS.has(view) || view === "class") return;
  event.preventDefault();
  navigateTeacherView(view, true, url);
});

window.addEventListener("popstate", () => {
  const nav=navigationSelection();
  if(!dashboard) return void loadDashboard();
  if(nav.view==="class") {
    if(!dashboard.classes.some(c=>c.id===nav.classId))return void loadDashboard();
    void selectClass(nav.classId,{selection:nav.selection});
  } else navigateTeacherView(nav.view,false);
});
$("teacherClassRetry").addEventListener("click",()=>retryClass());
$("teacherDashboardRetry").addEventListener("click",()=>loadDashboard());
$("teacherReadErrorRetry").addEventListener("click",()=>loadDashboard());
$("classesLoadMore").addEventListener("click",()=>loadDirectory(false,{more:true}));
$("archiveLoadMore").addEventListener("click",()=>loadDirectory(true,{more:true,search:$("archiveServerQuery").value.trim()}));
$("classesRetry").addEventListener("click",()=>loadDirectory(false));
$("archiveRetry").addEventListener("click",()=>loadDirectory(true,{search:$("archiveServerQuery").value.trim()}));
$("archiveServerQuery").addEventListener("input",()=>{
  clearTimeout(archiveSearchTimer);directoryRequestVersion++;
  archiveSearchTimer=setTimeout(()=>loadDirectory(true,{search:$("archiveServerQuery").value.trim()}),250);
});
for(const id of ["institutionalInvitationHistory","institutionalCodeOption"]) $(id).addEventListener("toggle",()=>{
  if($(id).open)void loadInstitutionalStudentInvitations();
});

function bootstrapTeacherDashboard(session) {
  if (!session) return Promise.resolve();
  if (dashboardBootstrapPromise && actorId===session.user.id) return dashboardBootstrapPromise;
  if (dashboard && actorId===session.user.id && !$("dashboardPanel").classList.contains("hidden")) return Promise.resolve();
  actorId=session.user.id;
  const promise=loadDashboard(session).finally(()=>{if(dashboardBootstrapPromise===promise)dashboardBootstrapPromise=null;});
  dashboardBootstrapPromise=promise;
  return promise;
}

supabase.auth.onAuthStateChange((event, session) => {
  teacherAuthGeneration++;
  if (event === "SIGNED_OUT" || !session || (actorId && actorId!==session.user?.id)) {
    assignmentActivity?.dispose();assignmentActivity=null;assignmentActivitySignature=null;
    window.__haieduTeacherHomeStartup?.cancel();
    const switched=actorId && session?.user?.id && actorId!==session.user.id;
    clearTeacherRecent(actorId);
    if(switched)window.history.replaceState({},"",teacherViewUrl("home",true));
    selectedClassId=null;selectedAssignmentId=null;
    dashboardLoadVersion++;
    clearDetail(); directoryRequestVersion++; directoryPages={}; pendingReads.clear();
    dashboardBootstrapPromise=null; actorId=null; verifiedTeacherActor=null;
    disposeWriting(); disposeWriting = () => {};
    closeDrawer();
    clearTeacherYear();
    dashboard = null;
    $("dashboardPanel").classList.add("hidden");
    $("authPanel").classList.remove("hidden");
    $("teacherSignInLink").classList.remove("hidden");
    $("teacherReadError").classList.add("hidden");
    $("signOutBtn").classList.add("hidden");
    $("teacherLoading")?.classList.add("hidden");
    if(session?.user && event!=="SIGNED_OUT")void bootstrapTeacherDashboard(session);
    return;
  }
  if (event === "TOKEN_REFRESHED" && !$("dashboardPanel").classList.contains("hidden")) return;
  if ($("dashboardPanel").classList.contains("hidden")) void bootstrapTeacherDashboard(session);
});

// The auth event already drives its own role-gated bootstrap. A delayed SDK
// snapshot (including a failure) must never override a newer auth event.
const initialAuthGeneration=teacherAuthGeneration;
try {
  const {data:sessionData,error}=await supabase.auth.getSession();
  if(initialAuthGeneration===teacherAuthGeneration){
    if(error)throw error;
    if(sessionData?.session)await bootstrapTeacherDashboard(sessionData.session);
  }
} catch {
  if(initialAuthGeneration===teacherAuthGeneration&&!dashboard&&!dashboardBootstrapPromise){
    window.__haieduTeacherHomeStartup?.cancel();
    showDashboardReadFailure(uiText('teacherHome.teacher.readTeacherDashboard.046', undefined, teacherHomeTextHy));
  }
}
