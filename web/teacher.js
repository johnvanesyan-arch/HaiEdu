import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml} from './text-safety.mjs';
import {classNavigationHandoff} from './teacher-class-handoff.mjs';
import {createModalFocus} from './keyboard-focus.mjs';
import { signOutAccount } from './account-signout.mjs';
import { teacherDate, teacherDateTime } from './teacher-dates.mjs';
import { mountTeacherClassWorkspace } from './teacher-class-workspace.mjs';
import { mountTeacherLibrary } from './teacher-library-workspace.mjs';
import {mountAssignmentActivity} from './assignment-activity.mjs';
import {mountTeacherReview,mountTeacherToday,todayRequest,rememberTeacherClass,clearTeacherRecent,subjectArtwork,renderArchive,mountWrittenWork,assessmentResultMarkup,assessmentScopeMarkup,contractMarkup,skillAttentionBand,classSkillOverview,skillMatrixCell,skillEvidenceMarkup,schoolCheckResultMarkup,schoolCheckStatus,schoolCheckPercent,schoolAttemptMarkup,schoolSkillCardsMarkup,supportEvidence,answeredBeforeCheck,pupilNextStep,activeWorkProgress,recentAccuracySummary,workKindLabel,unitName,unitNumber,unitOptionName,rememberSentPractice,sentPracticeStatus,sentPracticeNote,sentPracticeStep,SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,roleDestination,createClient} from "./teacher-dependencies.bundle.mjs";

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
 if(classMutation){classWorkspace?.status('Գործողությունն ընթացքի մեջ է։ Սպասեք ավարտին։');history.replaceState({},"",lastTeacherUrl);return false;}
 if(classWorkspace?.canLeave?.()===false){history.replaceState({},"",lastTeacherUrl);return false;}
 for(const controller of [disposeLibrary,disposeAssignments,disposeReview,disposeToday,disposeWriting]){
  if(controller.canLeave?!controller.canLeave():controller.hasUnsaved?.()&&!window.confirm("Չպահպանված գնահատականը չեղարկե՞լ։")){history.replaceState({},"",lastTeacherUrl);return false;}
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
  $("matrixTable").open = false;
  // Pupil names do not stay in the hidden page after a class change or sign-out.
  for(const id of ["roster","skillOverviewHeadline","matrixAttentionSummary","matrixWrap"]) $(id).replaceChildren();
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
  classWorkspace?.status('Գործողությունն ընթացքի մեջ է։ Սպասեք ավարտին։');
  return true;
}
function directoryKey(archive) { return archive ? "archive" : "active"; }
async function loadDirectory(archive=false,{more=false,search=""}={}) {
  if (!dashboard?.directoryMode) return;
  const key=directoryKey(archive),previous=directoryPages[key];
  const request=++directoryRequestVersion, version=dashboardLoadVersion;
  const offset=more ? previous?.nextOffset??0 : 0;
  const message=$(archive?"archiveLoadMessage":"classesLoadMessage");
  message.textContent="Դասարանները բեռնվում են…";
  const {data,error}=await dashboardRead({readMode:"directory",archive,offset,search});
  if(request!==directoryRequestVersion || version!==dashboardLoadVersion || !dashboard)return;
  if(error||!data?.directory) {message.textContent=(rateLimitMessage(error) ?? ("Դասարանները չբեռնվեցին։ Փորձեք կրկին։"));return;}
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
  home: ["Գլխավոր", ""],
  library: ["Նյութերի գրադարան", "Լրացուցիչ նյութեր դասարանի համար։"],
  assignments: ["Առաջադրանքներ", "Սևագրեր և ուղարկված աշխատանքներ։"],
  assign: ["Առաջադրանքներ", "Ընտրեք դասարանը, բաժինը և աշխատանքի տեսակը։"],
  tasks: ["Առաջադրանքներ", "Ստեղծեք կամ շարունակեք ձեր առաջադրանքները՝ ընտրված դասարանի և բաժնի համար։"],
  sent: ["Առաջադրանքներ", "Ձեր ուղարկած գրավորները, առաջադրանքներն ու նյութերը՝ ըստ դասարանի և բաժնի։"],
  "assign-writing": ["Հանձնարարել գրավոր աշխատանք", "Ընտրեք առաջադրանքը, ստացողներին և հաստատեք ուղարկումը։"],
  review: ["Ստուգում", "Ներկայացված աշխատանքներ։"],
  profile: ["Իմ պրոֆիլը", "Ձեր անունը և մուտքի տվյալները։"],
  classes: ["Իմ դասարանները", "Ընտրեք դասարանը՝ աշխատելու համար։"],
  archive: ["Արխիվացված դասարաններ", "Ավարտված դասարանների պատմությունը։"],
  create: ["Նոր դասարան", "Ընտրեք դպրոցը, տարին և առարկան։"],
  class: ["Դասարանի աշխատատարածք", "Աշակերտներ, հրավերներ և առաջընթաց։"],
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

const activitySurface=view=>view==="home"?"full":view==="review"?"review":"none";
// The menu owns its own markup and may be rebuilt, so it reads this value instead of being edited here.
function publishReviewCount(value) {
  if(!document.body?.dataset)return;
  const text=value?.total>0?`${value.total}${value.partial?"+":""}`:"";
  if((document.body.dataset.teacherReviewWaiting??"")===text)return;
  document.body.dataset.teacherReviewWaiting=text;
  window.dispatchEvent(new CustomEvent("haiedu:teacher-review-waiting"));
}

function renderTeacherView(view = navigationSelection().view,initialClass=null) {
  const selected = TEACHER_VIEWS.has(view) ? view : "home";
  if(document.body?.dataset)document.body.dataset.teacherView=selected;
  assignmentActivity?.setSurface(activitySurface(selected));
  if($("teacherReviewLead"))$("teacherReviewLead").hidden=selected!=="review";
  document.querySelectorAll("#dashboardPanel [data-teacher-view]").forEach((section) => {
    section.classList.toggle("hidden", section.dataset.teacherView !== selected);
  });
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
   const controller=mountTeacherReview({root:$(roots[selected]),lead:selected==='review'?$("teacherReviewLead"):null,supabase,actorId,readDashboard:dashboardRead,initialClass,initialWorkspace:todayBoot,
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
      ? "Վերադառնալ ակտիվ դասարաններին"
      : "Վերադառնալ արխիվին";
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
  if (message.includes("teacher_role_required")) return "Այս հաշիվը ուսուցչի դեր չունի։";
  if (message.includes("display_name_too_short")) return "Անունը պետք է պարունակի առնվազն 2 նիշ։";
  if (message.includes("display_name_too_long")) return "Անունը չափազանց երկար է։";
  if (message.includes("class_name_required")) return "Մուտքագրեք դասարանի անունը։";
  if (message.includes("class_name_too_short")) return "Դասարանի անունը պետք է պարունակի առնվազն 2 նիշ։";
  if (message.includes("class_name_too_long")) return "Դասարանի անունը կարող է պարունակել առավելագույնը 120 նիշ։";
  if (message.includes("school_year_unavailable")) return "Դպրոցի ընթացիկ ուսումնական տարին հասանելի չէ։";
  if (message.includes("subject_program_unavailable")) return "Ընտրված առարկայի ծրագիրը հասանելի չէ։";
  if (message.includes("teacher_subject_unavailable")) return "Այս առարկայի ձեր թույլտվությունը հասանելի չէ։";
  if (message.includes("teacher_class_unavailable")) return "Այս դասարանի կառավարումը հասանելի չէ այս հաշվին։";
  return fallback || message || "Գործողությունը չհաջողվեց։";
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
  $("institutionalTeacherNotice").classList.toggle("hidden", !institutional||hasClasses);
  $("institutionalCreateCard").classList.toggle("hidden", !institutional);

  const shortcut = $("createClassShortcut");
  shortcut.classList.remove("hidden");
  shortcut.href = "?view=create";

  $("teacherWelcomeText").textContent = !hasClasses && institutional
    ? "Ստեղծեք դասարան ձեր հասանելի դպրոցի, ուսումնական տարվա և առարկայի շրջանակում։"
    : !hasClasses ? "Սկսեք դասարանի ստեղծումից, տվեք աշակերտներին միանալու կոդը, ապա հետևեք նրանց առաջընթացին այստեղից։" : "";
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
      option.gradeNumber ? `${option.gradeNumber}-րդ դասարան` : "",
      option.subjectName,
    ].filter(Boolean).join(" · ");
    select.appendChild(item);
  }
  if (!options.length) {
    const item = document.createElement("option");
    item.value = "";
    item.textContent = "Հասանելի ուսումնական համատեքստ չկա";
    item.disabled = true;
    item.selected = true;
    select.appendChild(item);
  }
  select.disabled = !options.length;
  $("institutionalCreateBtn").disabled = !options.length;
  setMessage("institutionalCreateMessage", options.length
    ? ""
    : "Դասարան ստեղծելու համար դպրոցը պետք է ունենա ընթացիկ ուսումնական տարի, իսկ ձեր առարկան՝ հրապարակված ծրագիր։",
    !options.length);
}

async function signOut() {
  await signOutAccount(supabase, { canLeave: allowTeacherLeave, redirect: "./account-access" });
}

function showDashboardReadFailure(message) {
  assignmentActivity?.dispose();assignmentActivity=null;assignmentActivitySignature=null;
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
    showDashboardReadFailure("Չհաջողվեց բեռնել աշխատասեղանը։ Փորձեք կրկին։");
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
      if(sessionError){setMessage("authMessage","Չհաջողվեց ստուգել մուտքի տվյալները։ Փորձեք կրկին։",true);$("teacherDashboardRetry").classList.remove("hidden");}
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
        setMessage("authMessage", "Այս հաշիվը ուսուցչի դեր չունի։", true);
      }
      return;
    }
  } catch(rateError) {
    if (version !== dashboardLoadVersion) return;
    $("teacherLoading")?.classList.add("hidden");
    $("authPanel").classList.remove("hidden");
    $("teacherSignInLink").classList.add("hidden");
    setMessage("authMessage", (rateLimitMessage(rateError) ?? ("Չհաջողվեց ստուգել հաշվի դերը։ Փորձեք կրկին։")), true);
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
    return showDashboardReadFailure(rateLimitMessage(error) ?? friendlyError(error,"Չհաջողվեց բեռնել ուսուցչի աշխատասեղանը։"));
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
    assignmentActivity=mountAssignmentActivity({root:$("teacherAssignmentActivity"),client:supabase,actorId:activityActor,role:'teacher',surface:activitySurface(navigationSelection().view),
      onUnavailable:()=>publishReviewCount(null),
      isCurrent:()=>actorId===activityActor&&dashboard?.institutionalTeacher===true&&!$("dashboardPanel").classList.contains('hidden'),
      onUpdate:activity=>{
        publishReviewCount(activity.counts?{total:activity.counts.course+activity.counts.custom,partial:activity.countsComplete===false}:null);
        const signature=JSON.stringify([activity.counts,activity.items.map(i=>i.eventId)]);
        const changed=assignmentActivitySignature!==null&&assignmentActivitySignature!==signature;
        assignmentActivitySignature=signature;
        if(changed)window.dispatchEvent(new CustomEvent('haiedu-assignment-activity',{detail:{actorId:activityActor,role:'teacher'}}));
      }});
  }
  renderInstitutionalClassCreator(data, institutional);

  const displayName = data.teacher?.displayName || "Ուսուցիչ";
  $("teacherName").textContent = displayName;
  $("teacherDisplayNameInput").value = displayName === "Ուսուցիչ" ? "" : displayName;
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
    <span class="class-list-meta"><span>${klass.studentCount==null?"Բացել դասարանը":klass.studentCount+" աշակերտ"}</span><span class="class-list-status">${klass.isActive ? "Ակտիվ" : "Արխիվացված"}</span></span>`;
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
    groupLabel: klass => klass.academicYear || "Տարին նշված չէ",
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
      ? '<div class="teacher-empty-state"><strong>Ակտիվ դասարան դեռ չկա</strong><p class="subtle small">Ստեղծեք դասարան ձեր հասանելի դպրոցի, ուսումնական տարվա և առարկայի շրջանակում։</p><a class="button-link" href="?view=create">+ Ստեղծել դասարան</a></div>'
      : '<div class="teacher-empty-state"><strong>Ակտիվ դասարան դեռ չկա</strong><p class="subtle small">Ստեղծեք ձեր առաջին դասարանը, հետո աշակերտներին տվեք միանալու կոդը։</p><a class="button-link" href="?view=create">+ Ստեղծել դասարան</a></div>';
  }
  if (!archivedClasses.length) {
    archivedList.innerHTML = '<div class="teacher-empty-state"><strong>Արխիվացված դասարաններ չկան</strong><p class="subtle small">Արխիվացված դասարանները կհայտնվեն միայն այս էջում և չեն ծանրաբեռնի ակտիվ դասարանների ցանկը։</p></div>';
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
  if (name.length < 2) return setMessage(messageId, "Դասարանի անունը պետք է պարունակի առնվազն 2 նիշ։", true);
  if (name.length > 120) return setMessage(messageId, "Դասարանի անունը կարող է պարունակել առավելագույնը 120 նիշ։", true);
  if (name === klass.name) {
    setClassRenameEditor(institutional ? "institutional" : "legacy", false);
    return setMessage(messageId, "Անունը չի փոխվել։");
  }

  const button = $(saveId);
  button.disabled = true;
  setMessage(messageId, "Անունը պահպանվում է…");
  const functionName = institutional ? "manage-institutional-teacher-class" : "manage-teacher-class";
  const { data, error, stale } = await runClassAction(klass,functionName, {
    body: { action: "rename", classId: klass.id, name },
  });
  if (stale) return;
  button.disabled = false;
  if (error) {
    return setMessage(messageId, (rateLimitMessage(error) ?? (friendlyError(error, "Դասարանի անունը չհաջողվեց փոխել։"))), true);
  }
  const savedName = data?.class?.name ?? data?.name;
  if (typeof savedName !== "string" || !savedName.trim()) {
    return setMessage(messageId, "Դասարանի անունը չհաջողվեց փոխել։", true);
  }

  klass.name = savedName;
  if (institutional) {
    $("institutionalSelectedName").textContent = savedName;
    classWorkspace?.updateClassName(savedName);
  }
  else $("selectedClassName").textContent = savedName;
  renderClassList();
  setClassRenameEditor(institutional ? "institutional" : "legacy", false);
  setMessage(messageId, "Դասարանի անունը փոխված է։");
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
    $("classLoadingMessage").textContent="Դասարանի տվյալները բեռնվում են…";
    $("teacherClassRetry").classList.add("hidden");
    const {data,error}=await dashboardRead({readMode:"class",classId:id,...(selectedAssignment?{assignmentId:selectedAssignment}:{}),...(selection?{selection}:{})});
    if(request!==institutionalUnitLoadVersion || version!==dashboardLoadVersion || selectedClassId!==id || !dashboard)return;
    const detail=data?.classes?.find(c=>c.id===id && (!selectedAssignment || c.assignmentId===selectedAssignment));
    if(error || !detail) {
      $("classLoadingMessage").textContent=(rateLimitMessage(error) ?? ("Դասարանի տվյալները հասանելի չեն։ Թարմացրեք կամ փորձեք կրկին։"));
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
      klass.gradeNumber ? `${klass.gradeNumber}-րդ դասարան` : "",
      klass.subjectName,
    ].filter(Boolean).join(" · ");
    $("institutionalClassBadge").textContent = klass.isActive ? "Ակտիվ" : "Արխիվացված";
    $("institutionalClassBadge").className = `status-badge ${klass.isActive ? "success" : "neutral"}`;
    $("institutionalClassToggle").textContent = klass.isActive ? "Արխիվացնել դասարանը" : "Վերակտիվացնել դասարանը";
    $("institutionalStudentInviteBtn").disabled = !klass.isActive;
    $("institutionalStudentEmail").disabled = !klass.isActive;
    $("institutionalStudentEmail").value = "";
    $("institutionalGenerateJoinCodeBtn").disabled = !klass.isActive;
    latestInstitutionalJoinCode = "";
    $("institutionalJoinCodeValue").textContent = "—";
    $("institutionalGeneratedJoinCode").classList.add("hidden");
    setMessage("institutionalJoinCodeMessage", klass.isActive
      ? ""
      : "Արխիվացված դասարանի համար նոր կոդ ստեղծել հնարավոր չէ։", !klass.isActive);
    updateInstitutionalStudentEmailCount();
    renderInstitutionalStudentInviteResults([]);
    // The page reads the class again after adding, so the result is kept for that one redraw.
    setMessage("schoolListMessage", schoolListDone?.classId === klass.id ? schoolListDone.text : "");
    schoolListDone = null;
    ++schoolListVersion;
    $("schoolListBox").classList.add("hidden");
    $("schoolListPupils").replaceChildren();
    setMessage("institutionalStudentInviteMessage", klass.isActive
      ? ""
      : "Արխիվացված դասարանին նոր աշակերտ հրավիրել հնարավոր չէ։", !klass.isActive);
    $("rosterDescription").textContent = "Սեղմեք անունը՝ աշակերտի տվյալները տեսնելու համար։";
    const unitFilter = $("teacherUnitFilter");
    unitFilter.replaceChildren(...(klass.unitOptions ?? []).map((unit) => {
      const option = document.createElement("option");
      option.value = `${unit.curriculumReleaseId}:${unit.unitId}`;
      option.textContent = `${unitOptionName(unit)} · Թողարկում ${unit.releaseNumber}`;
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
      $("matrixContextKicker").textContent = [klass.subjectName, klass.gradeNumber ? `${klass.gradeNumber}-րդ դասարան` : "", klass.selectedUnit?.unitSequence && !unitNumber(klass.selectedUnit) ? `Գլուխ ${klass.selectedUnit.unitSequence}` : ""].filter(Boolean).join(" · ");
      $("matrixUnitTitle").textContent = unitName(klass.selectedUnit) ?? "—";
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
      $("teacherAssignWritingLink").textContent=klass.isActive?'Ընտրել գրավոր առաջադրանքը':'Դիտել ուղարկված գրավորները';
      $("teacherWorkflowContext").textContent=[klass.name,klass.subjectName,unitName(klass.selectedUnit),klass.schoolName,klass.academicYear].filter(Boolean).join(' · ');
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
      onPracticeSkills:ids=>{if(String(klass.practiceSkillIds)===String(ids))return;klass.practiceSkillIds=ids;renderSkillOverview(klass);refreshRoster(klass);},
      onSentPractice:rows=>{if(rememberSentPractice(klass.students,rows))refreshRoster(klass);},
      onInvites:()=>{void loadSchoolList(klass);},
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
  $("rosterDescription").textContent = "Բացեք աշակերտի առաջընթացը կամ հեռացրեք նրան այս դասարանից։ Նույն հաշվով կրկին միանալիս նրա նախկին տվյալները կպահպանվեն։";
  $("matrixContextKicker").textContent = "ՖԻԶԻԿԱ 7 · ԳԼՈՒԽ I";
  $("matrixUnitTitle").textContent = "Բնության ուսումնասիրության ֆիզիկական մեթոդները";
  $("selectedClassName").textContent = klass.name;
  $("renameClassNameInput").value = klass.name;
  $("renameClassSaveBtn").disabled = false;
  $("selectedClassMeta").textContent = `${klass.academicYear ?? ""} · ${klass.studentCount} աշակերտ · ${klass.needingSupport} աջակցություն է պետք`;
  $("joinCode").textContent = klass.joinCode ?? "—";
  $("copyCodeStatus").textContent = "";

  const badge = $("classStatusBadge");
  badge.textContent = klass.isActive ? "Ակտիվ" : "Արխիվացված";
  badge.className = `status-badge ${klass.isActive ? "success" : "neutral"}`;
  $("toggleClassBtn").textContent = klass.isActive ? "Արխիվացնել դասարանը" : "Վերակտիվացնել դասարանը";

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
  $("institutionalRosterCount").textContent = `${students.length} աշակերտ`;
  const list = $("institutionalRoster");
  list.replaceChildren();
  if (!students.length) {
    const empty = document.createElement("li");
    empty.className = "institutional-student-empty";
    empty.textContent = "Այս դասարանում հաստատված աշակերտ դեռ չկա։";
    list.append(empty);
    return;
  }
  for (const student of students) {
    const item = document.createElement("li");
    const name = document.createElement("strong");
    name.textContent = student.displayName || "Աշակերտ";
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
    empty.textContent = "Այս դասարանի համար սպասվող հրավեր չկա։";
    list.append(empty);
    return;
  }
  for (const invitation of invitations) {
    const item = document.createElement("li");
    const copy = document.createElement("div");
    copy.className = "institutional-invitation-copy";
    const email = document.createElement("strong");
    email.textContent = invitation.email || "Աշակերտի էլ. հասցեն անհասանելի է";
    const expiry = document.createElement("span");
    expiry.className = "subtle small";
    expiry.textContent = `Վավեր է մինչև ${teacherDateTime(invitation.expiresAt) ?? "—"}`;
    const revoke = document.createElement("button");
    revoke.type = "button";
    revoke.className = "ghost small-button";
    revoke.textContent = "Չեղարկել";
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
  list.innerHTML = '<li class="institutional-invitation-empty">Բեռնվում է…</li>';
  codeList.innerHTML = '<li class="institutional-invitation-empty">Բեռնվում է…</li>';
  const {data,error}=await readOnce("manage-student-invitation",{
    action:"list",schoolId:klass.schoolId,classId:klass.id,assignmentId:klass.assignmentId,
  });
  if (selectedClassId !== requestedClassId || request!==invitationRequestVersion || version!==dashboardLoadVersion || !dashboard) return;
  if (error || !Array.isArray(data?.invitations) || !Array.isArray(data?.joinCodes)) {
    list.innerHTML = '<li class="institutional-invitation-empty">Հրավերների ցանկը հասանելի չէ։</li>';
    codeList.innerHTML = '<li class="institutional-invitation-empty">Կոդերի ցանկը հասանելի չէ։</li>';
    return;
  }
  renderInstitutionalStudentInvitations(data.invitations);
  renderInstitutionalJoinCodes(data.joinCodes);
}

// Pupils the school has already placed in this grade. The teacher adds them without e-mail addresses.
let schoolListVersion = 0;
async function loadSchoolList(klass = selectedClass()) {
  const mine = ++schoolListVersion, version = dashboardLoadVersion;
  $("schoolListBox").classList.add("hidden");
  $("schoolListPupils").replaceChildren();
  $("schoolListAdd").disabled = true;
  if (!klass?.isActive || !dashboard?.institutionalTeacher || !klass.assignmentId) return;
  const { data, error } = await readOnce("manage-institutional-teacher-class", {
    action: "pupil_choices", classId: klass.id, assignmentId: klass.assignmentId,
  });
  if (mine !== schoolListVersion || version !== dashboardLoadVersion || selectedClassId !== klass.id || !dashboard) return;
  // Without the list the teacher still has e-mail invitations, so a failed read adds nothing here.
  if (error || !Array.isArray(data?.pupils) || !data.pupils.length) return;
  const own = String(klass.name ?? "").toUpperCase().match(/^\s*\d*\s*[-«"]?\s*(\p{L}{1,3})(?!\p{L})/u)?.[1] ?? "";
  $("schoolListPupils").replaceChildren(...data.pupils.map((pupil) => {
    const label = document.createElement("label"), box = document.createElement("input"), text = document.createElement("span");
    box.type = "checkbox"; box.value = pupil.membershipId;
    // Chosen beforehand only when the school named this very class and the pupil has no other one for the subject.
    box.checked = Boolean(own) && String(pupil.classLabel ?? "").toUpperCase() === own && !pupil.otherClass;
    text.textContent = [pupil.name, pupil.classLabel && `${klass.gradeNumber ?? ""}${pupil.classLabel}`,
      pupil.otherClass && `արդեն կա «${pupil.otherClass}» դասարանում`].filter(Boolean).join(" · ");
    label.append(box, text);
    return label;
  }));
  syncSchoolListButton();
  $("schoolListBox").classList.remove("hidden");
}
const chosenPupils = () => [...$("schoolListPupils").querySelectorAll("input:checked")].map((box) => box.value);
function syncSchoolListButton() {
  const count = chosenPupils().length;
  $("schoolListAdd").disabled = !count || count > 60;
  $("schoolListAdd").textContent = count ? `Ավելացնել ընտրվածներին · ${count}` : "Ավելացնել ընտրվածներին";
}
async function addFromSchoolList(event) {
  event.preventDefault();
  if (classActionBlocked()) return;
  const klass = selectedClass(), membershipIds = chosenPupils();
  if (!klass?.isActive || !membershipIds.length) return;
  $("schoolListAdd").disabled = true;
  setMessage("schoolListMessage", "Ավելացվում է…");
  const { data, error, stale } = await runClassAction(klass, "manage-institutional-teacher-class", {
    body: { action: "add_pupils", classId: klass.id, assignmentId: klass.assignmentId, membershipIds },
  });
  if (stale) return;
  if (error || !Number.isInteger(data?.added)) {
    setMessage("schoolListMessage", rateLimitMessage(error) ?? "Աշակերտները չավելացան։ Ցանկը կարող է փոխված լինել․ ստուգեք և կրկին փորձեք։", true);
    return loadSchoolList(klass);
  }
  schoolListDone = { classId: klass.id, text: `Ավելացված աշակերտներ՝ ${data.added}։` };
  await loadDashboard();
}
let schoolListDone = null;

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
      ? "Ուղարկված է"
      : result.status === "not_attempted" ? "Չի փորձարկվել" : "Չի ուղարկվել";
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
    return setMessage("institutionalStudentInviteMessage", "Մուտքագրեք առնվազն մեկ էլ. հասցե։", true);
  }
  if (emails.length > MAX_STUDENT_INVITE_BATCH) {
    return setMessage("institutionalStudentInviteMessage", "Մեկ խմբով կարելի է ուղարկել առավելագույնը 20 հրավեր։", true);
  }
  const invalidEmails = emails.filter((email) => email.length > 320
    || !institutionalStudentEmailPattern.test(email));
  if (invalidEmails.length) {
    return setMessage("institutionalStudentInviteMessage",
      `Սխալ էլ. հասցե՝ ${invalidEmails.join(", ")}։ Ոչ մի հրավեր չի ուղարկվել։`, true);
  }
  button.disabled = true;
  setMessage("institutionalStudentInviteMessage", `${emails.length} հրավեր է ուղարկվում…`);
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
      (rateLimitMessage(error) ?? ("Հրավերները չուղարկվեցին։ Ստուգեք հասցեները և դասարանի ձեր գործող նշանակումը։")), true);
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
      ? " Էլ. փոստի ուղարկման սահմանաչափը սպառվել է. փորձեք մնացածը ավելի ուշ։"
      : " Չուղարկված հասցեները մնացել են դաշտում։";
    setMessage("institutionalStudentInviteMessage",
      `${succeeded} ուղարկվեց, ${failed} չուղարկվեց, ${notAttempted} չփորձարկվեց։${quotaNote}`, true);
  } else {
    const duplicateNote = Number(data?.duplicatesRemoved ?? 0) > 0
      ? ` ${data.duplicatesRemoved} կրկնվող հասցե բաց է թողնվել։` : "";
    setMessage("institutionalStudentInviteMessage", `${succeeded} հրավեր ուղարկվեց։${duplicateNote}`);
  }
  if (succeeded > 0) await loadInstitutionalStudentInvitations(klass);
}

async function revokeInstitutionalStudentInvitation(button) {
  if (classActionBlocked()) return;
  const klass = selectedClass();
  const invitationId = button?.dataset?.revokeInstitutionalInvite;
  if (!klass || !invitationId || !klass.isActive) return;
  if (!await confirmSchoolClassAction("Չեղարկե՞լ այս աշակերտի սպասվող հրավերը։", button)) return;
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
    return setMessage("institutionalStudentInviteMessage", (rateLimitMessage(error) ?? ("Հրավերը չեղարկելը չհաջողվեց։")), true);
  }
  setMessage("institutionalStudentInviteMessage", "Հրավերը չեղարկված է։");
  await loadInstitutionalStudentInvitations(klass);
}

function renderInstitutionalJoinCodes(codes) {
  const list = $("institutionalJoinCodeList");
  list.replaceChildren();
  if (!codes.length) {
    const empty = document.createElement("li");
    empty.className = "institutional-invitation-empty";
    empty.textContent = "Չօգտագործված կոդ չկա։";
    list.append(empty);
    return;
  }
  for (const code of codes) {
    const item = document.createElement("li");
    const copy = document.createElement("div");
    copy.className = "institutional-invitation-copy";
    const title = document.createElement("strong");
    title.textContent = "Մեկանգամյա կոդ";
    const expiry = document.createElement("span");
    expiry.className = "subtle small";
    expiry.textContent = `Ստեղծվել է ${teacherDateTime(code.createdAt) ?? "—"} · վավեր է մինչև ${teacherDateTime(code.expiresAt) ?? "—"}`;
    const revoke = document.createElement("button");
    revoke.type = "button";
    revoke.className = "ghost small-button";
    revoke.textContent = "Չեղարկել";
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
  setMessage("institutionalJoinCodeMessage", "Մեկանգամյա կոդը ստեղծվում է…");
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
      (rateLimitMessage(error) ?? ("Կոդը չստեղծվեց։ Ստուգեք դասարանի ձեր գործող նշանակումը։")), true);
  }
  latestInstitutionalJoinCode = data.joinCode;
  $("institutionalJoinCodeValue").textContent = latestInstitutionalJoinCode;
  $("institutionalGeneratedJoinCode").classList.remove("hidden");
  setMessage("institutionalJoinCodeMessage",
    "Կոդը պատրաստ է։ Այն ցուցադրվում է միայն հիմա, գործում է 72 ժամ և կարող է օգտագործվել մեկ անգամ։");
  await loadInstitutionalStudentInvitations(klass);
}

async function copyInstitutionalJoinCode() {
  if (!latestInstitutionalJoinCode) return;
  await copyText(latestInstitutionalJoinCode, "Կոդը պատճենված է։", "institutionalJoinCodeMessage");
}

async function copyInstitutionalJoinLink() {
  const invite = buildInviteUrl(latestInstitutionalJoinCode);
  if (!invite) return;
  await copyText(invite, "Հղումը պատճենված է։", "institutionalJoinCodeMessage");
}

async function revokeInstitutionalJoinCode(button) {
  if (classActionBlocked()) return;
  const klass = selectedClass();
  const codeId = button?.dataset?.revokeInstitutionalCode;
  if (!klass || !codeId || !klass.isActive) return;
  if (!await confirmSchoolClassAction("Չեղարկե՞լ այս չօգտագործված կոդը։", button)) return;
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
    return setMessage("institutionalJoinCodeMessage", (rateLimitMessage(error) ?? ("Կոդը չեղարկելը չհաջողվեց։")), true);
  }
  setMessage("institutionalJoinCodeMessage", "Կոդը չեղարկված է։");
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

// Practice is sent from a school class that still teaches; an archived class only shows what was sent.
const canSendPractice = (klass) => Boolean(dashboard?.institutionalTeacher && klass?.isActive && klass.assignmentId && klass.selectedUnit);
// Until the service has named the skills with questions, every weak skill keeps its button; the form then says if none exist.
const hasPracticeQuestions = (klass, skillId) => !klass.practiceSkillIds || klass.practiceSkillIds.includes(skillId);
const sendPracticeButton = (skillId, nameHy, { primary = true, student = null } = {}) =>
  `<button type="button" class="${primary ? "" : "ghost"}" data-send-practice="${escapeHtml(skillId)}" data-send-practice-name="${escapeHtml(nameHy)}"${student ? ` data-send-practice-student="${escapeHtml(student.id)}"` : ""} aria-label="${escapeHtml(["Ուղարկել վարժանք", student?.displayName, nameHy].filter(Boolean).join(" · "))}">Ուղարկել վարժանք</button>`;

// A finished practice leads to its answers, where a new one can also be sent.
const canOpenPractice = (klass) => Boolean(dashboard?.institutionalTeacher && klass?.assignmentId && klass.selectedUnit);
const sentPracticeButton = (sent, nameHy, { primary, student }) =>
  `<button type="button" class="${primary ? "" : "ghost"}" data-sent-practice-open="${escapeHtml(sent.id)}" aria-label="${escapeHtml(["Տեսնել պատասխանները", student.displayName, nameHy].filter(Boolean).join(" · "))}">Տեսնել պատասխանները</button>`;

function classOverview(klass) {
  return classSkillOverview(klass.students ?? [], klass.skills ?? dashboard?.skills ?? []);
}

function pupilNames(students) {
  const shown = students.slice(0, 3).map((student) => student.displayName).join(", ");
  return students.length > 3 ? `${shown} և ևս ${students.length - 3} աշակերտ` : shown;
}

function skillBar(row) {
  const parts = [["needs_support", "!", row.needsSupport.length, "աջակցություն է պետք"], ["developing", "~", row.developing.length, "զարգացող"],
    ["secure", "✓", row.secure, "կայուն"], ["neutral", "–", row.unknown, "տվյալները քիչ են կամ դեռ չկան"]].filter(([, , count]) => count);
  return `<div class="skill-bar" role="img" aria-label="${escapeHtml(parts.map(([, , count, label]) => `${count} աշակերտ՝ ${label}`).join(", "))}">${parts.map(([band, sign, count]) => `<span class="${band}" style="flex-grow:${count}">${sign} ${count}</span>`).join("")}</div>`;
}

function renderSkillOverview(klass) {
  const students = klass.students ?? [];
  const rows = classOverview(klass);
  const [first, second] = rows;
  // "Most" is said only when it is true; equal skills are ordered by the lowest result.
  $("skillOverviewHeadline").textContent = !first || !students.length ? ""
    : first.needsSupport.length ? (first.needsSupport.length > (second?.needsSupport.length ?? 0)
      ? `Ամենից շատ աջակցություն է պետք «${first.nameHy}» հմտության համար` : `Սկսեք «${first.nameHy}» հմտությունից`)
    : first.developing.length ? "Աջակցության կարիք չի երևում, բայց կան դեռ զարգացող հմտություններ"
    : rows.some((row) => row.secure) ? "Աջակցության կարիք չի երևում" : "Տվյալները դեռ քիչ են";
  let primary = true;
  $("matrixAttentionSummary").innerHTML = !students.length ? "" : rows.map((row) => {
    const weak = row.needsSupport.length + row.developing.length;
    let action = "";
    if (weak && row.skillId && canSendPractice(klass)) {
      if (hasPracticeQuestions(klass, row.skillId)) { action = sendPracticeButton(row.skillId, row.nameHy, { primary }); primary = false; }
      else action = '<p data-testid="weak-skill-no-questions">Ուղարկելու հարց դեռ չկա</p>';
    }
    const who = row.needsSupport.length ? `Աջակցություն է պետք՝ ${pupilNames(row.needsSupport)}` : row.developing.length ? `Զարգացող՝ ${pupilNames(row.developing)}` : "";
    return `<div class="skill-overview-row" data-testid="${weak ? "weak-skill" : "steady-skill"}">
      <div><strong>${escapeHtml(row.nameHy)}</strong>${who ? `<p>${escapeHtml(who)}</p>` : ""}</div>${skillBar(row)}<div class="skill-overview-action">${action}</div></div>`;
  }).join("");
}

const MATRIX_FILTER_COUNTS = [["all", () => true], ["needs_support", studentHasNeedsSupport], ["required_review", studentHasRequiredReview],
  ["mastery_confirmed", studentMasteryConfirmed], ["no_activity", (student) => !student.latestActivityAt]];

function renderMatrix(klass) {
  const skills = klass.skills ?? dashboard.skills ?? [];
  const allStudents = klass.students ?? [];
  const students = allStudents.filter(matchesMatrixFilter);
  renderSkillOverview(klass);
  for (const [value, matches] of MATRIX_FILTER_COUNTS) {
    const option = $("matrixStudentFilter").querySelector(`option[value="${value}"]`);
    option.dataset.label ??= option.textContent;
    option.textContent = `${option.dataset.label} · ${allStudents.filter(matches).length}`;
  }

  const header = skills.map((skill) => `<th scope="col">${escapeHtml(skill.nameHy)}</th>`).join("");
  const rows = students.map((student) => `
    <tr>
      <th class="student-matrix-name"><button class="link-button" data-student="${student.id}">${escapeHtml(student.displayName)}</button></th>
      ${student.matrix.map(skill => skillMatrixCell(skill, student.id)).join("")}
    </tr>`).join("");

  $("matrixVisibleCount").textContent = matrixStudentFilter === "all"
    ? `${students.length} աշակերտ`
    : `Ցուցադրվում է ${students.length} / ${allStudents.length} աշակերտ`;

  if (!allStudents.length) {
    $("matrixWrap").innerHTML = dashboard?.institutionalTeacher
      ? '<div class="teacher-empty-state"><strong>Աշակերտ դեռ չկա</strong><p class="subtle small">Աշակերտին հրավիրեք այս դասարանի հրավերի ձևով։</p></div>'
      : '<div class="teacher-empty-state"><strong>Աշակերտ դեռ չկա</strong><p class="subtle small">Պատճենեք վերևի կոդը կամ հրավերի հղումը և ուղարկեք աշակերտներին։</p></div>';
  } else if (!students.length) {
    $("matrixWrap").innerHTML = '<div class="matrix-empty-filter">Այս ֆիլտրին համապատասխանող աշակերտ չկա։</div>';
  } else {
    $("matrixWrap").innerHTML = `<table class="skill-matrix"><thead><tr><th scope="col" aria-label="Աշակերտ"><span class="pupil-full">Աշակերտ</span><span class="pupil-short">Աշկրտ</span></th>${header}</tr></thead><tbody>${rows}</tbody></table>`;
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
    ? `Ցուցադրվում է ${students.length} / ${klass.students.length} աշակերտ`
    : `${klass.students.length} աշակերտ`;

  for (const student of students) {
    const card = document.createElement("article");
    card.className = "roster-row";
    const attentionSkills = student.matrix?.filter(skill => skillAttentionBand(skill)) ?? student.weakSkills ?? [];
    const weak = attentionSkills.map((s) => shortSkillCode(s.code, klass.selectedUnit?.unitCode)).join(", ") || "—";
    const review = student.chapterReview;
    const reviewSummary = review
      ? `${review.totalReviewsCompleted} կրկնություն · պարտադիր ${review.requiredReviewsCompleted} · լրացուցիչ ${review.optionalReviewsCompleted}`
      : "Գլխի կրկնության տվյալ դեռ չկա";
    card.innerHTML = `
      <div><button class="link-button roster-name" data-open-student="${student.id}">${escapeHtml(student.displayName)}</button><span class="subtle small">${student.latestActivityAt ? `Վերջին ակտիվություն՝ ${teacherDateTime(student.latestActivityAt) ?? "—"}` : "Գործունեություն դեռ չկա"}</span></div>
      <div><span class="stat-label">Վերջին պատասխանների ընդհանուր ճշգրտություն</span><strong>${student.recentAccuracy === null ? "—" : `${student.recentAccuracy}%`}</strong></div>
      <div><span class="stat-label">Ուշադրության հմտություններ</span><strong>${escapeHtml(weak)}</strong></div>
      <div><span class="stat-label">Գլուխ I-ի կրկնություն</span><strong>${escapeHtml(reviewSummary)}</strong></div>
      <div class="intervention-cell"><span class="stat-label">Հաջորդ առաջարկություն</span><strong>${escapeHtml(student.intervention?.messageHy ?? "—")}</strong></div>
      <div class="roster-actions"><button class="secondary small-button" type="button" data-open-student="${student.id}" aria-label="${escapeHtml(`Դիտել · ${student.displayName}`)}">Դիտել</button>${dashboard?.institutionalTeacher ? "" : `<button class="ghost small-button roster-remove" type="button" data-remove-student="${student.id}" data-student-name="${escapeHtml(student.displayName)}">Հեռացնել</button>`}</div>`;
    roster.appendChild(card);
  }

  roster.querySelectorAll("[data-open-student]").forEach((el) => el.addEventListener("click", () => openStudent(el.dataset.openStudent, null, el)));
  roster.querySelectorAll("[data-remove-student]").forEach((el) => el.addEventListener("click", () => removeStudent(el.dataset.removeStudent, el.dataset.studentName)));

  if (!students.length) {
    roster.innerHTML = query
      ? '<div class="teacher-empty-state"><strong>Աշակերտ չի գտնվել</strong><p class="subtle small">Փորձեք այլ անուն կամ մաքրեք որոնումը։</p></div>'
      : '<div class="teacher-empty-state"><strong>Ցուցակը դեռ դատարկ է</strong><p class="subtle small">Աշակերտները այստեղ կհայտնվեն միանալու կոդը օգտագործելուց հետո։</p></div>';
  }
}

// ---- School teacher roster row and student panel (V12/V13; provisionally accepted 20–21 Nov 2026) ----
// Presentation of the class read's saved results and server classifications. The personal-account
// teacher keeps renderRoster/openStudent's original rendering above and below.
const SCHOOL_MODE_LABELS = { diagnostic: "Ախտորոշիչ", practice: "Վարժություն", chapter_review: "Գլխի կրկնություն", mastery_check: "Յուրացման ստուգում" };
const schoolDate = teacherDate;
const schoolCheckPassed = (check) => schoolCheckStatus(check) === true;
function schoolCheckCell(student) {
  const check = student.latestMasteryCheck ?? null;
  if (!check) return "<span>Դեռ չի հանձնել</span>";
  const passed = schoolCheckStatus(check), percent = schoolCheckPercent(check);
  const left = Number(student.chapterReview?.maximumAttempts) - Number(student.chapterReview?.attemptsUsed);
  const date = schoolDate(check.completedAt);
  return `<span><span class="school-pill ${passed === null ? "neutral" : passed ? "passed" : "not-passed"}">${passed === null ? "Տվյալը հասանելի չէ" : passed ? ["Հանձնված է", percent === null ? "" : `${percent}%`].filter(Boolean).join(" · ") : "Չի հանձնվել"}</span></span>${passed === false && student.chapterReview?.maximumAttempts != null && left >= 0 ? `<span>${left ? `${left} փորձ է մնացել` : "Փորձ չի մնացել"}</span>` : ""}${date ? `<span class="subtle small">${escapeHtml(date)}</span>` : ""}`;
}

// Practice names arrive after the list is drawn; keep the teacher's place when the buttons change.
function refreshRoster(klass) {
  const held = document.activeElement?.closest?.("#roster .roster-row") ? document.activeElement : null;
  const row = held?.closest(".roster-row")?.dataset.rosterStudent;
  const isName = held?.classList.contains("roster-name");
  renderSchoolRoster(klass);
  if (row) [...$("roster").querySelectorAll(".roster-row")].find((node) => node.dataset.rosterStudent === row)
    ?.querySelector(isName ? ".roster-name" : ".roster-actions button")?.focus();
}

function renderSchoolRoster(klass) {
  const roster = $("roster");
  const query = rosterQuery.trim().toLocaleLowerCase("hy-AM");
  const students = (klass.students ?? []).filter((student) => (!classWorkspace || classWorkspace.matches(student))
    && (!query || String(student.displayName).toLocaleLowerCase("hy-AM").includes(query)));
  $("rosterCount").textContent = query || classWorkspace?.filter !== 'all' && classWorkspace
    ? `Ցուցադրվում է ${students.length} / ${klass.students.length} աշակերտ` : `${klass.students.length} աշակերտ`;
  // Pupils who need support come first, then those who have not started; otherwise the class order stays.
  const place = (student) => studentHasNeedsSupport(student) ? 0 : student.latestActivityAt ? 2 : 1;
  roster.innerHTML = students.map((student, index) => ({ student, index })).sort((a, b) => place(a.student) - place(b.student) || a.index - b.index).map(({ student }) => {
    const next = pupilNextStep(student);
    const weakest = next.weakest;
    const progress = activeWorkProgress(student.activeSession);
    const more = Math.max(0, supportEvidence(student).length - 1);
    // A finished unit is already said by the check beside it.
    const step = next.kind === "practice" || next.action === "unit_complete" ? "" : next.action === "finish_active_session" && progress ? "" : next.text;
    const estimate = weakest?.estimate;
    const sent = weakest ? sentPracticeStatus(student, weakest.row) : null;
    const support = weakest ? `<strong>${escapeHtml(weakest.row.nameHy ?? weakest.row.code)}</strong><span><span class="school-pill ${escapeHtml(estimate.band)}">${estimate.band === "needs_support" ? "Աջակցություն է պետք" : "Զարգացող"} · ${escapeHtml(estimate.percent)}%</span> <span class="subtle small">${escapeHtml([workKindLabel(estimate), `${estimate.evidenceCount} պատասխան`, answeredBeforeCheck(estimate.lastAttemptAt, student.latestMasteryCheck) ? "ստուգման ավարտից առաջ" : ""].filter(Boolean).join(" · "))}</span></span>${sentPracticeNote(sent)}${more ? `<button class="link-button school-more-support" type="button" data-open-student="${escapeHtml(student.id)}" data-focus-support="true">և ևս ${more} հմտություն</button>` : ""}` : "";
    const primary = next.kind === "practice" && estimate?.band === "needs_support";
    const sendable = weakest && sent?.kind !== "open" && canSendPractice(klass) && hasPracticeQuestions(klass, weakest.row.skillId);
    const action = sent?.kind === "finished" && canOpenPractice(klass) ? sentPracticeButton(sent, weakest.row.nameHy ?? weakest.row.code, { primary, student })
      : sendable ? sendPracticeButton(weakest.row.skillId, weakest.row.nameHy ?? weakest.row.code, { primary, student })
      : `<button class="ghost" type="button" data-open-student="${escapeHtml(student.id)}" aria-label="${escapeHtml(`Դիտել · ${student.displayName}`)}">Դիտել</button>`;
    return `<article class="roster-row school-roster-row" data-testid="school-roster-row" data-roster-student="${escapeHtml(student.id)}" aria-label="${escapeHtml(student.displayName)}">
      <div><button class="link-button roster-name" type="button" data-open-student="${escapeHtml(student.id)}">${escapeHtml(student.displayName)}</button><span class="subtle small">${student.latestActivityAt ? `Վերջին աշխատանքը՝ ${schoolDate(student.latestActivityAt) ?? "—"}` : "Դեռ չի սկսել"}</span></div>
      <div data-testid="school-support-cell">${support}<div data-testid="school-next-cell">${progress ? `<span>${escapeHtml(progress)}</span>` : ""}${step ? `<span>${escapeHtml(step)}</span>` : ""}</div></div>
      <div data-testid="school-check-cell"><span class="stat-label">Յուրացման ստուգում</span>${schoolCheckCell(student)}</div>
      <div class="roster-actions">${action}</div>
    </article>`;
  }).join("");
  roster.querySelectorAll("[data-open-student]").forEach((el) => el.addEventListener("click", () => openStudent(el.dataset.openStudent, null, el, el.dataset.focusSupport ? "support" : null)));
  if (!students.length) {
    roster.innerHTML = query
      ? '<div class="teacher-empty-state"><strong>Աշակերտ չի գտնվել</strong><p class="subtle small">Փորձեք այլ անուն կամ մաքրեք որոնումը։</p></div>'
      : '<div class="teacher-empty-state"><strong>Ցուցակը դեռ դատարկ է</strong><p class="subtle small">Աշակերտները այստեղ կհայտնվեն միանալու կոդը օգտագործելուց հետո։</p></div>';
  }
}

function renderSchoolStudentPanel(data, klass, skillId, focusTarget) {
  const check = data.latestMasteryCheck ?? null;
  const review = data.chapterReview ?? null;
  const sessions = data.sessions ?? [];
  const next = pupilNextStep(data);
  const progress = activeWorkProgress(data.activeSession);
  const accuracy = recentAccuracySummary(data);
  const unitTitle = unitName(data.selectedUnit) ?? unitName(klass?.selectedUnit) ?? null;
  const weakest = next.weakest;
  const pupil = { id: data.student?.id ?? data.id, displayName: $("studentDrawerName").textContent };
  // The class list knows what was sent; one pupil's own record does not.
  const inClass = klass?.students?.find((student) => student.id === pupil.id);
  const sent = weakest ? sentPracticeStatus(inClass, weakest.row) : null;
  const sentStep = next.kind === "practice" ? sentPracticeStep(sent, weakest.row.nameHy ?? weakest.row.code, weakest.estimate.percent) : null;
  const canSend = weakest && sent?.kind !== "open" && canSendPractice(klass) && hasPracticeQuestions(klass, weakest.row.skillId);
  const reason = sentStep ? `<p class="subtle small">${sentStep.reason}</p>` : next.kind === "practice" ? `<p class="subtle small">Սա ամենացածր արդյունքն է՝ ${escapeHtml([`${weakest.estimate.percent}%`, workKindLabel(weakest.estimate), `${weakest.estimate.evidenceCount} պատասխան`].filter(Boolean).join(" · "))}։</p>` : "";
  const nextCard = `<section class="school-fact school-next" aria-labelledby="schoolNextTitle" data-testid="school-next-step"><div><h3 id="schoolNextTitle">Հաջորդ քայլը</h3>${progress ? `<p>${escapeHtml(progress)}</p>` : ""}<p class="class-data-headline">${escapeHtml(sentStep?.text ?? next.text ?? "—")}</p>${reason}</div>${sent?.kind === "finished" && canOpenPractice(klass) ? sentPracticeButton(sent, weakest.row.nameHy ?? weakest.row.code, { primary: next.kind === "practice", student: pupil }) : canSend ? sendPracticeButton(weakest.row.skillId, weakest.row.nameHy ?? weakest.row.code, { primary: next.kind === "practice", student: pupil }) : ""}</section>`;
  const reviewsDone = Number(review?.requiredReviewsCompleted ?? 0) + Number(review?.optionalReviewsCompleted ?? 0);
  const checkCard = `<section class="school-fact" aria-labelledby="schoolCheckTitle"><h3 id="schoolCheckTitle">Յուրացման ստուգում</h3>${schoolCheckResultMarkup(check, sessions)}${check && schoolCheckPassed(check) ? "<p>Գլխի կրկնությունը պարտադիր չէ։</p>" : ""}${check?.assessmentResult ? assessmentScopeMarkup({ disclosure: true }) : ""}</section>`;
  const accuracyLine = accuracy ? `<p class="school-recent-accuracy" data-testid="school-recent-accuracy"><span class="stat-label">Վերջին պատասխանների ընդհանուր ճշգրտություն</span><span>${escapeHtml(`${accuracy.kind} · վերջին ${accuracy.count} պատասխաններից ${accuracy.percent}%-ը ճիշտ է`)}</span></p>` : "";
  const reviewRows = (review?.history ?? []).map((row) => `<li><span>${row.qualifying ? "Պարտադիր" : "Լրացուցիչ"}</span><span class="subtle small">${row.completedAt ? `Ավարտված · ${escapeHtml(schoolDate(row.completedAt) ?? "—")}` : "Ընթացքի մեջ"}</span></li>`).join("");
  const reviewTableRows = (review?.history ?? []).map((row) => `<tr><td>${row.qualifying ? "Պարտադիր" : "Լրացուցիչ"}</td><td>${escapeHtml(row.cycleNumber ?? "—")} / ${escapeHtml(row.sessionNumber ?? "—")}</td><td>${escapeHtml(row.targetQuestions ?? "—")}</td><td>${row.completedAt ? teacherDateTime(row.completedAt) ?? "—" : "Ընթացքի մեջ"}</td></tr>`).join("");
  const sessionRows = sessions.map((session) => {
    const status = ({ completed: "Ավարտված", active: "Ընթացքի մեջ", abandoned: "Դադարեցված" })[session.status] ?? "Վիճակը հասանելի չէ";
    const result = session.mode === "mastery_check" && session.status === "completed" ? schoolAttemptMarkup(session)
      : `<p>${assessmentResultMarkup(session.reporting, { includeScope: false }) || escapeHtml(`${session.correct ?? "—"} / ${session.answered}`)}</p>`;
    return `<li><div class="assessment-record-heading"><h4>${escapeHtml(SCHOOL_MODE_LABELS[session.mode] ?? session.mode)} · ${escapeHtml(status)}</h4><span>${session.completedAt ? escapeHtml(schoolDate(session.completedAt) ?? "—") : "Ընթացքի մեջ"}</span></div>${result}${contractMarkup(session.contract)}</li>`;
  }).join("");
  const coverage = review?.currentCycleEligiblePoolSize ? `${review.currentCycleUniqueSeen ?? 0} / ${review.currentCycleEligiblePoolSize}` : "—";
  const mini = (label, value) => `<div class="mini-card"><span>${label}</span><strong>${escapeHtml(String(value))}</strong></div>`;
  const reviewSkills = (review?.skills ?? []).map((s) => `<tr><td>${escapeHtml(shortSkillCode(s.code, data.unitCode))}</td><td>${s.reviewObservations}</td><td>${s.independentCorrect} / ${s.independentObservations}</td><td>${s.hintAssistedResponses}</td><td>${s.failedLatestMastery ? "Այո" : "Ոչ"}</td><td>Շեմերը դեռ սահմանված չեն</td></tr>`).join("");
  const attempts = (data.recentAttempts ?? []).map((a) => `<tr><td>${escapeHtml(a.itemCode ?? "—")}</td><td>${a.correct ? "✓" : "✗"}</td><td>${a.hintUsed ? "այո" : "ոչ"}</td><td>${teacherDateTime(a.createdAt) ?? "—"}</td></tr>`).join("");
  $("studentDrawerContent").innerHTML = `
    <div class="school-panel" data-teacher-view="school">
    <p class="subtle small">${escapeHtml(["Այս դասարանի գրառումները", klass?.name, unitTitle].filter(Boolean).join(" · "))}</p>
    ${nextCard}
    ${schoolSkillCardsMarkup(data.matrix ?? data.skills ?? [], data.academicContext ?? {}, check, inClass)}
    ${checkCard}
    <details class="school-more-details" data-testid="school-work-history"><summary>Աշխատանքների պատմություն · ${sessions.length}</summary><section class="teacher-assessment-history">
      ${sessionRows ? `<p class="subtle small" data-testid="history-recent-notice">Ցուցադրվում են այս դասարանի վերջին աշխատանքները։</p>${assessmentScopeMarkup({ disclosure: true })}<ol class="assessment-history-list">${sessionRows}</ol>` : "<p>Աշխատանքների պատմությունը դեռ դատարկ է։</p>"}</section></details>
    <details class="school-more-details" data-testid="school-review-history"><summary>Կրկնությունների պատմություն · ${reviewsDone}</summary>${reviewRows ? `<ul class="school-list">${reviewRows}</ul>` : '<p class="subtle small">Այս դասարանում ավարտված կրկնություն դեռ չկա։</p>'}</details>
    <details class="school-more-details" data-testid="more-details"><summary>Լրացուցիչ մանրամասներ</summary>
      ${accuracyLine}
      <p class="subtle small" data-testid="review-thresholds-note">Գլխի կրկնության «ուշադրության» շեմերը դեռ չեն հաստատվել։ Ստորև ցուցադրվում են միայն դիտարկելի փաստերը, ոչ վերջնական դասակարգում։</p>
      <h4>Յուրացման ստուգում և կրկնություն</h4>
      <section class="drawer-summary-grid">${mini("Պարտադիր կրկնություններ", review?.requiredReviewsCompleted ?? 0)}${mini("Լրացուցիչ կրկնություններ", review?.optionalReviewsCompleted ?? 0)}${mini("Ընթացիկ ծածկույթ", coverage)}${mini("Ծածկույթի տոկոս", review?.currentCycleCoveragePercent == null ? "—" : `${review.currentCycleCoveragePercent}%`)}${mini("Տեսած տարբեր հարցեր", review?.lifetimeUniqueItemsSeen ?? 0)}${mini("Նույն հարցի կրկնություններ", review?.exactRepeatCount ?? 0)}${mini("Դեպքեր, երբ նոր հարց չէր մնացել", review?.poolExhaustionEventCount ?? "—")}${mini("Ինքնուրույն ճիշտ պատասխանների տոկոս", review?.independentAccuracyPercent == null ? "—" : `${review.independentAccuracyPercent}%`)}${mini("Օգնություն օգտագործած պատասխաններ", review?.hintAssistedResponses ?? 0)}</section>
      <h4>Կրկնությունների պատմություն</h4>
      <div class="matrix-wrap" tabindex="0" role="region" aria-label="Կրկնությունների պատմություն"><table class="attempt-table" data-testid="school-review-history-details"><thead><tr><th>Տեսակ</th><th>Ցիկլ / սեսիա</th><th>Հարցեր</th><th>Ավարտ</th></tr></thead><tbody>${reviewTableRows || '<tr><td colspan="4">Տվյալ չկա</td></tr>'}</tbody></table></div>
      <h4>Գլխի կրկնության հմտությունների տվյալներ</h4>
      <div class="matrix-wrap"><table class="attempt-table"><thead><tr><th>Հմտություն</th><th>Դիտարկումներ</th><th>Ինքնուրույն ճիշտ</th><th>Օգնություն օգտագործած</th><th>Սխալ՝ վերջին յուրացման ստուգման ժամանակ</th><th>Վիճակ</th></tr></thead><tbody>${reviewSkills || '<tr><td colspan="6">Գլխի կրկնության բավարար տվյալ դեռ չկա</td></tr>'}</tbody></table></div>
      <h4>Վերջին փորձերը</h4>
      <div class="matrix-wrap"><table class="attempt-table"><thead><tr><th>Հարց</th><th>Արդյունք</th><th>Օգնություն</th><th>Ժամանակ</th></tr></thead><tbody>${attempts || '<tr><td colspan="4">Տվյալ չկա</td></tr>'}</tbody></table></div>
    </details>
    </div>`;
  $("studentDrawerContent").querySelector("[data-send-practice],[data-sent-practice-open]")?.addEventListener("click", (event) => {
    const button = event.currentTarget;
    if (!classWorkspace?.canLeave()) return;
    closeDrawer({ restoreFocus: false });
    if (button.dataset.sentPracticeOpen) classWorkspace.openSentPractice(button.dataset.sentPracticeOpen);
    else classWorkspace.sendPractice(button.dataset.sendPractice, button.dataset.sendPracticeName, button.dataset.sendPracticeStudent);
  });
  if (skillId) {
    const card = [...$("studentDrawerContent").querySelectorAll("[data-skill-evidence]")].find((node) => node.dataset.skillEvidence === skillId);
    if (card) { card.closest(".school-skill-group")?.setAttribute("open", ""); card.open = true; card.querySelector("summary").focus(); }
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
  $("studentDrawerName").textContent = "Բեռնվում է…";
  $("studentDrawerContent").innerHTML = '<p class="subtle">Տվյալները բեռնվում են…</p>';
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
    $("studentDrawerContent").innerHTML = `<p class="message bad">${escapeHtml(friendlyError(error, "Չհաջողվեց բեռնել աշակերտի տվյալները։"))}</p>`;
    return;
  }

  // The class list knows when two pupils share a name; one pupil's own record does not.
  $("studentDrawerName").textContent = klass?.students?.find((student) => student.id === studentId)?.displayName || data.student.displayName;
  if (dashboard?.institutionalTeacher) { renderSchoolStudentPanel(data, klass, skillId, focusTarget); return; }
  const attempts = data.recentAttempts.map((a) => `
    <tr><td>${escapeHtml(a.itemCode ?? "—")}</td><td>${a.correct ? "✓" : "✗"}</td><td>${a.hintUsed ? "այո" : "ոչ"}</td><td>${teacherDateTime(a.createdAt) ?? "—"}</td></tr>`).join("");
  const review = data.chapterReview;
  const reviewHistory = (review?.history ?? []).map((row) => `
    <tr><td>${row.qualifying ? "Պարտադիր" : "Լրացուցիչ"}</td><td>${row.cycleNumber ?? "—"} / ${row.sessionNumber ?? "—"}</td><td>${row.targetQuestions}</td><td>${row.completedAt ? teacherDateTime(row.completedAt) ?? "—" : "Ընթացքի մեջ"}</td></tr>`).join("");
  const reviewSkills = (review?.skills ?? []).map((s) => `
    <tr><td>${escapeHtml(shortSkillCode(s.code, data.unitCode))}</td><td>${s.reviewObservations}</td><td>${s.independentCorrect} / ${s.independentObservations}</td><td>${s.hintAssistedResponses}</td><td>${s.failedLatestMastery ? "Այո" : "Ոչ"}</td><td>Շեմերը դեռ սահմանված չեն</td></tr>`).join("");
  const masteryStatus = review?.masteryStatus === "confirmed" ? "Ստուգումը հանձնված է"
    : review?.masteryStatus === "not_demonstrated" ? "Ստուգումը դեռ չի հանձնվել" : "Ընթացքի մեջ";
  const masteryResult = data.latestMasteryCheck?.result === "passed" ? "Հանձնված է"
    : data.latestMasteryCheck?.result === "failed" ? "Չի հանձնվել"
    : data.latestMasteryCheck?.result ?? null;
  const coverage = review?.currentCycleEligiblePoolSize
    ? `${review.currentCycleUniqueSeen ?? 0} / ${review.currentCycleEligiblePoolSize}` : "—";
  const modeSummary = data.modeSummary ?? {};
  const recentSessions = (data.sessions ?? []).map((session) => {
    const labels = { diagnostic: "Ախտորոշիչ", practice: "Վարժություն", chapter_review: "Գլխի կրկնություն", mastery_check: "Յուրացման ստուգում" };
    return `<li><div class="assessment-record-heading"><h4>${escapeHtml(labels[session.mode] ?? session.mode)} · ${escapeHtml(({completed:"Ավարտված",active:"Ընթացքի մեջ",abandoned:"Դադարեցված"})[session.status] ?? "Վիճակը հասանելի չէ")}</h4><span>${session.completedAt ? teacherDateTime(session.completedAt) ?? "—" : "Ընթացքի մեջ"}</span></div><div>${assessmentResultMarkup(session.reporting,{includeScope:false}) || `${session.correct ?? "—"} / ${session.answered}`}</div>${contractMarkup(session.contract)}</li>`;
  }).join("");
  const unitTitle = unitName(data.selectedUnit) ?? unitName(klass?.selectedUnit) ?? "—";
  const contextKicker = dashboard?.institutionalTeacher
    ? [klass?.subjectName, klass?.gradeNumber ? `${klass.gradeNumber}-րդ դասարան` : "", klass?.selectedUnit?.unitSequence && !unitNumber(klass.selectedUnit) ? `Գլուխ ${klass.selectedUnit.unitSequence}` : ""].filter(Boolean).join(" · ")
    : "Ֆիզիկա 7 · Գլուխ I";
  $("studentDrawerContent").innerHTML = `
    <section class="drawer-summary-grid">
      <div class="mini-card"><span>Սկզբնական ախտորոշիչ</span><div class="drawer-assessment-result">${data.latestDiagnostic?.assessmentResult ? assessmentResultMarkup(data.latestDiagnostic.assessmentResult,{includeScope:false}) : data.latestDiagnostic ? `${data.latestDiagnostic.percent}%` : "—"}</div></div>
      <div class="mini-card"><span>Վարժություն</span><strong>${modeSummary.practice?.completed ?? 0} ավարտված</strong></div>
      <div class="mini-card"><span>Գլխի կրկնություն</span><strong>${modeSummary.chapter_review?.completed ?? review?.totalReviewsCompleted ?? 0} ավարտված</strong></div>
      <div class="mini-card"><span>Յուրացման ստուգում</span><div class="drawer-assessment-result">${data.latestMasteryCheck?.assessmentResult ? assessmentResultMarkup(data.latestMasteryCheck.assessmentResult,{includeScope:false}) : data.latestMasteryCheck ? `${escapeHtml(masteryResult ?? "—")} · ${data.latestMasteryCheck.percent}%` : "—"}</div></div>
    </section>
    ${data.latestDiagnostic?.assessmentResult||data.latestMasteryCheck?.assessmentResult?assessmentScopeMarkup({disclosure:true}):''}
    <section class="teacher-intervention"><strong>Առաջարկվող միջամտություն</strong><p>${escapeHtml(data.recommendation?.messageHy ?? "—")}</p></section>
    <p class="mode-kicker">${escapeHtml(contextKicker)}</p>
    <p class="subtle small">${escapeHtml(unitTitle)}</p>
    ${skillEvidenceMarkup(data.matrix ?? data.skills ?? [], data.unitCode, data.academicContext)}
    <h3>Յուրացման ստուգում և կրկնություն</h3>
    <section class="drawer-summary-grid">
      <div class="mini-card"><span>Յուրացման ստուգման արդյունք</span><strong>${escapeHtml(masteryStatus)}</strong></div>
      <div class="mini-card"><span>Փորձեր</span><strong>${review ? `${review.attemptsUsed} / ${review.maximumAttempts}` : "—"}</strong></div>
      <div class="mini-card"><span>Հանձնված փորձ</span><strong>${review?.passedOnAttempt ?? "—"}</strong></div>
      <div class="mini-card"><span>Պարտադիր կրկնություններ</span><strong>${review?.requiredReviewsCompleted ?? 0}</strong></div>
      <div class="mini-card"><span>Լրացուցիչ կրկնություններ</span><strong>${review?.optionalReviewsCompleted ?? 0}</strong></div>
      <div class="mini-card"><span>Ընթացիկ ծածկույթ</span><strong>${escapeHtml(coverage)}</strong></div>
      <div class="mini-card"><span>Ծածկույթի տոկոս</span><strong>${review?.currentCycleCoveragePercent == null ? "—" : `${review.currentCycleCoveragePercent}%`}</strong></div>
      <div class="mini-card"><span>Տեսած տարբեր հարցեր</span><strong>${review?.lifetimeUniqueItemsSeen ?? 0}</strong></div>
      <div class="mini-card"><span>Նույն հարցի կրկնություններ</span><strong>${review?.exactRepeatCount ?? 0}</strong></div>
      <div class="mini-card"><span>Դեպքեր, երբ նոր հարց չէր մնացել</span><strong>${review?.poolExhaustionEventCount ?? "—"}</strong></div>
      <div class="mini-card"><span>Ինքնուրույն ճիշտ պատասխանների տոկոս</span><strong>${review?.independentAccuracyPercent == null ? "—" : `${review.independentAccuracyPercent}%`}</strong></div>
      <div class="mini-card"><span>Օգնություն օգտագործած պատասխաններ</span><strong>${review?.hintAssistedResponses ?? 0}</strong></div>
    </section>
    <p class="subtle small">Գլխի կրկնության «ուշադրության» շեմերը դեռ չեն հաստատվել։ Ստորև ցուցադրվում են միայն դիտարկելի փաստերը, ոչ վերջնական դասակարգում։</p>
    <h3>Կրկնությունների պատմություն</h3>
    <div class="matrix-wrap"><table class="attempt-table"><thead><tr><th>Տեսակ</th><th>Ցիկլ / սեսիա</th><th>Հարցեր</th><th>Ավարտ</th></tr></thead><tbody>${reviewHistory || '<tr><td colspan="4">Տվյալ չկա</td></tr>'}</tbody></table></div>
    <h3>Գլխի կրկնության հմտությունների տվյալներ</h3>
    <div class="matrix-wrap"><table class="attempt-table"><thead><tr><th>Հմտություն</th><th>Դիտարկումներ</th><th>Ինքնուրույն ճիշտ</th><th>Օգնություն օգտագործած</th><th>Սխալ՝ վերջին յուրացման ստուգման ժամանակ</th><th>Վիճակ</th></tr></thead><tbody>${reviewSkills || '<tr><td colspan="6">Գլխի կրկնության բավարար տվյալ դեռ չկա</td></tr>'}</tbody></table></div>
    <section class="teacher-assessment-history" aria-labelledby="teacherHistoryTitle">
    <h3 id="teacherHistoryTitle">Աշխատանքների պատմություն</h3>
    ${recentSessions?assessmentScopeMarkup({disclosure:true}):''}
    <ol class="assessment-history-list">${recentSessions || '<li>Աշխատանքների պատմությունը դեռ դատարկ է։</li>'}</ol>
    </section>
    <h3>Վերջին փորձերը</h3>
    <div class="matrix-wrap"><table class="attempt-table"><thead><tr><th>Հարց</th><th>Արդյունք</th><th>Օգնություն</th><th>Ժամանակ</th></tr></thead><tbody>${attempts || '<tr><td colspan="4">Տվյալ չկա</td></tr>'}</tbody></table></div>`;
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
  if (displayName.length < 2) return setMessage("profileMessage", "Մուտքագրեք ձեր անունն ու ազգանունը։", true);
  $("saveProfileBtn").disabled = true;
  setMessage("profileMessage", "Պահպանում ենք…");
  const { data, error } = await invokeRateAware(supabase,"manage-teacher-profile", { body: { displayName } });
  $("saveProfileBtn").disabled = false;
  if (error) return setMessage("profileMessage", (rateLimitMessage(error) ?? (friendlyError(error, "Չհաջողվեց պահպանել անունը։"))), true);
  const savedName = data?.profile?.displayName || displayName;
  $("teacherName").textContent = savedName;
  $("teacherDisplayNameInput").value = savedName;
  if (dashboard?.teacher) dashboard.teacher.displayName = savedName;
  setMessage("profileMessage", "Անունը պահպանված է։");
}

async function createClass() {
  const name = $("classNameInput").value.trim();
  if (!name) return setMessage("classMessage", "Մուտքագրեք դասարանի անունը։", true);
  $("createClassBtn").disabled = true;
  setMessage("classMessage", "Դասարանը ստեղծվում է…");
  const { data, error } = await invokeRateAware(supabase,"manage-teacher-class", {
    body: { action: "create", name, academicYear: $("academicYearInput").value.trim() },
  });
  $("createClassBtn").disabled = false;
  if (error) return setMessage("classMessage", (rateLimitMessage(error) ?? (friendlyError(error, "Չհաջողվեց ստեղծել դասարանը։"))), true);
  selectedClassId = data.class.id;
  $("classNameInput").value = "";
  setMessage("classMessage", `Դասարանը ստեղծվեց։ Միանալու կոդ՝ ${data.class.join_code}`);
  showTeacherClassAfterMutation(data.class.id);
  await loadDashboard();
}

async function createInstitutionalClass(event) {
  event.preventDefault();
  if (!dashboard?.institutionalTeacher) return;
  const options = Array.isArray(dashboard.institutionalOptions) ? dashboard.institutionalOptions : [];
  const selectedKey = $("institutionalClassOption").value;
  const option = options.find((candidate) => institutionalOptionKey(candidate) === selectedKey);
  const name = $("institutionalClassName").value.trim();
  if (!option) {
    return setMessage("institutionalCreateMessage", "Ընտրեք հասանելի դպրոցական համատեքստը։", true);
  }
  if (name.length < 2) {
    return setMessage("institutionalCreateMessage", "Դասարանի անունը պետք է պարունակի առնվազն 2 նիշ։", true);
  }

  const button = $("institutionalCreateBtn");
  button.disabled = true;
  setMessage("institutionalCreateMessage", "Դպրոցի դասարանը ստեղծվում է…");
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
      (rateLimitMessage(error) ?? (friendlyError(error, "Չհաջողվեց ստեղծել դպրոցի դասարանը։"))), true);
  }

  selectedClassId = data.classId;
  $("institutionalClassName").value = "";
  setMessage("institutionalCreateMessage", "Դպրոցի դասարանը ստեղծված է։ Այժմ կարող եք հրավիրել աշակերտներին։");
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
      (rateLimitMessage(rateError) ?? (copied ? successMessage : "Չհաջողվեց պատճենել։ Ընտրեք արժեքը ձեռքով։")), !copied);
    return copied;
  }
}

async function copyJoinCode() {
  const klass = selectedClass();
  if (!klass?.joinCode) return;
  await copyText(klass.joinCode, "Կոդը պատճենված է։");
}

async function copyInviteLink() {
  const klass = selectedClass();
  const invite = buildInviteUrl(klass?.joinCode);
  if (!invite) return;
  await copyText(invite, "Հրավերի հղումը պատճենված է։");
}

async function rotateCode() {
  if (!selectedClassId) return;
  const klass = selectedClass();
  if (!klass?.isActive) return;
  if (!window.confirm("Ստեղծե՞լ նոր միանալու կոդ։ Նախորդ կոդը այլևս չի աշխատի։")) return;
  $("rotateCodeBtn").disabled = true;
  const { data, error } = await invokeRateAware(supabase,"manage-teacher-class", { body: { action: "rotate_join_code", classId: selectedClassId } });
  $("rotateCodeBtn").disabled = false;
  if (error) return setMessage("copyCodeStatus", (rateLimitMessage(error) ?? ("Չհաջողվեց ստեղծել նոր կոդ։")), true);
  if (klass) klass.joinCode = data.class.join_code;
  $("joinCode").textContent = data.class.join_code;
  if ($("openJoinBtn")) $("openJoinBtn").href = buildInviteUrl(data.class.join_code);
  $("copyCodeStatus").textContent = "Նոր կոդը պատրաստ է։";
}

async function toggleClassStatus() {
  const klass = selectedClass();
  if (!klass) return;
  const action = klass.isActive ? "archive" : "activate";
  if (klass.isActive && !window.confirm("Արխիվացնե՞լ դասարանը։ Արխիվացված դասարանի կոդով նոր աշակերտներ չեն կարող միանալ։")) return;
  $("toggleClassBtn").disabled = true;
  const { error } = await invokeRateAware(supabase,"manage-teacher-class", { body: { action, classId: klass.id } });
  $("toggleClassBtn").disabled = false;
  if (error) return setMessage("copyCodeStatus", (rateLimitMessage(error) ?? ("Դասարանի կարգավիճակը չհաջողվեց փոխել։")), true);
  await loadDashboard();
}

async function toggleInstitutionalClassStatus() {
  if (classActionBlocked()) return;
  const klass = selectedClass();
  if (!klass || !dashboard?.institutionalTeacher) return;
  const action = klass.isActive ? "archive" : "activate";
  if (klass.isActive && !await confirmSchoolClassAction("Արխիվացնե՞լ դպրոցի այս դասարանը։ Աշակերտների և դասարանի պատմությունը կպահպանվի։", $("institutionalClassToggle"))) return;
  $("institutionalClassToggle").disabled = true;
  setMessage("institutionalClassMessage", action === "archive" ? "Արխիվացվում է…" : "Վերակտիվացվում է…");
  const { data, error, stale } = await runClassAction(klass,"manage-institutional-teacher-class", {
    body: { action, classId: klass.id },
  });
  if (stale) return;
  $("institutionalClassToggle").disabled = false;
  if (error || data?.updated !== true) {
    return setMessage("institutionalClassMessage", (rateLimitMessage(error) ?? ("Դասարանի կարգավիճակը չփոխվեց։ Ստուգեք թույլտվությունները և ուսումնական տարին։")), true);
  }
  setMessage("institutionalClassMessage", action === "archive" ? "Դասարանն արխիվացված է։" : "Դասարանը վերակտիվացված է։");
  // Archived classes have no active evidence context. Update the URL before reload.
  klass.isActive = action === "activate";
  syncNavigation(klass);
  await loadDashboard();
}

async function removeStudent(studentId, studentName) {
  if (!studentId || !selectedClassId) return;
  const name = studentName || "այս աշակերտին";
  if (!window.confirm(`Հեռացնե՞լ ${name}-ին այս դասարանից։ Աշակերտի հաշիվը և ուսումնական տվյալները չեն ջնջվի։`)) return;
  const { error } = await invokeRateAware(supabase,"manage-teacher-class", {
    body: { action: "remove_student", classId: selectedClassId, studentId },
  });
  if (error) return alert((rateLimitMessage(error) ?? ("Չհաջողվեց հեռացնել աշակերտին դասարանից։")));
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
$("schoolListForm").addEventListener("submit", addFromSchoolList);
$("schoolListPupils").addEventListener("change", syncSchoolListButton);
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
// Review has one refresh button; it also rereads the teacher's own waiting work.
for(const id of ["teacherReviewLead","teacherReviewRoot"])$(id)?.addEventListener("click",event=>{if(event.target.closest?.("[data-today-refresh]"))void assignmentActivity?.refresh();});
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
    showDashboardReadFailure("Չհաջողվեց ստուգել մուտքի տվյալները։ Փորձեք կրկին։");
  }
}
