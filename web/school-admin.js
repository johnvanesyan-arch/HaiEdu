import {unitName} from './unit-names.mjs';
import {numericDate} from './local-dates.mjs';
import {uiText} from './interface-locale.mjs';
import {adminTextHy} from './admin-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {analyticsClassOptions,analyticsClassLabel} from './class-history.mjs';
import { signOutAccount } from './account-signout.mjs';
import { renderEvidenceGroups } from "./analytics-provenance.mjs";
import { renderSchoolResults, showResultTeachers, classResults, classAddress, classFromAddress, className, element, partOf, passTotals, setBar, shareBar, teacherPlace, weekChart } from "./school-results.mjs";
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { createSchoolPupils } from "./school-pupils.mjs";
import { renderReportRows, reportPublished } from "./region-report.mjs";
import { schoolMembershipStatus } from "./school-membership-status.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
const dashboardState = {
  schools: [], invitations: [], years: new Map(), teachers: new Map(), analyticsOptions: null,
  // Results of the whole current year, for Home, Teachers and the class pages. Filters on the
  // Results page only change what that page shows.
  results: new Map(), shownResults: null, allClasses: false, invitationsLoaded: false, failed: new Set(),
  // Teachers with their classes and students, read once for Home's reminder about empty classes.
  classTeachers: new Map(), rosters: new Map(), homeAsked: new Set(),
};
let accountVersion = 0;
let teacherRosterLoadVersion = 0;
let analyticsLoadVersion = 0;
let yearLoadVersion = 0;
let inviteLoadVersion = 0;
let subjectLoadVersion = 0;
let regionReportVersion = 0;

function message(id, text, error = false) {
  const element = $(id);
  element.textContent = text;
  element.classList.toggle("is-error", error);
  element.classList.toggle("is-success", Boolean(text) && !error);
}

async function emailLimitExceeded(error) {
  if (error?.context?.status !== 429) return false;
  try { return (await error.context.clone().json())?.error === "email_rate_limited"; }
  catch { return false; }
}

async function functionErrorCode(error) {
  try { return (await error?.context?.clone().json())?.error || ""; }
  catch { return ""; }
}

function setButtonBusy(button, busy, busyText) {
  if (!button.dataset.defaultLabel) button.dataset.defaultLabel = button.textContent;
  button.disabled = busy;
  if (busy) button.setAttribute("aria-busy", "true");
  else button.removeAttribute("aria-busy");
  button.textContent = busy ? busyText : button.dataset.defaultLabel;
}

const today = () => new Date().toISOString().slice(0, 10);
const currentYear = years => years?.find((year) => year.status === "active" && year.starts_on <= today() && today() <= year.ends_on)
  ?? years?.find((year) => year.status === "active");
const runningYear = years => years?.find((year) => year.status === "active" && year.starts_on <= today() && today() <= year.ends_on);
const draftYear = years => years?.find((year) => year.status === "draft");
const isWorking = teacher => teacher.membership_status === "active" && teacher.account_status === "active";
const activeClasses = teacher => (Array.isArray(teacher.classes) ? teacher.classes : []).filter((klass) => klass.isActive);
const teacherName = teacher => teacher.display_name || uiText("admin.school_admin.nameText",undefined,adminTextHy);
const teacherAddress = (teacher, schoolId) =>
  `./school-teacher.html?school=${encodeURIComponent(schoolId)}&membership=${encodeURIComponent(teacher.membership_id)}`;

// One place records whether each part of the page arrived. A part that failed is never shown as zero.
function markLoad(part, schoolId, failed) {
  const key = `${part}:${schoolId}`;
  if (failed) dashboardState.failed.add(key);
  else dashboardState.failed.delete(key);
}
const loadFailed = (part, schoolId) => dashboardState.failed.has(`${part}:${schoolId}`);

function homeAction(label, href) {
  const link = document.createElement("a");
  link.className = "button-link ghost";
  link.href = href;
  link.textContent = label;
  return link;
}

function shortList(names) {
  return names.slice(0, 2).join(", ") + (names.length > 2 ? ` +${names.length - 2}` : "");
}

function renderSteps(year, teachers, invitations) {
  const waiting = invitations.filter((invite) => !invite.expired).length;
  const working = teachers.some(isWorking);
  const steps = [
    {done: Boolean(year), title: uiText("admin.school_admin.steps.year",undefined,adminTextHy),
      detail: uiText("admin.school_admin.steps.yearDetail",undefined,adminTextHy),
      action: [uiText("admin.school_admin.steps.yearAction",undefined,adminTextHy), "#yearPanel"]},
    {done: working, title: uiText("admin.school_admin.steps.teachers",undefined,adminTextHy),
      detail: waiting ? uiText("admin.school_admin.waitingInvites",{count:String(waiting)},adminTextHy) : "",
      action: [uiText("admin.school_admin.steps.teachersAction",undefined,adminTextHy), "#teacherPanel"]},
    {done: false, title: uiText("admin.school_admin.steps.classes",undefined,adminTextHy),
      detail: uiText("admin.school_admin.steps.classesDetail",undefined,adminTextHy)},
  ];
  const next = steps.findIndex((step) => !step.done);
  $("overviewStepList").replaceChildren(...steps.map((step, index) => {
    const item = document.createElement("li"), mark = document.createElement("b"), body = document.createElement("div");
    const title = document.createElement("strong");
    item.dataset.state = step.done ? "done" : index === next ? "next" : "later";
    if (index === next) item.setAttribute("aria-current", "step");
    mark.textContent = step.done ? "✓" : String(index + 1);
    mark.setAttribute("aria-hidden", "true");
    title.textContent = step.title;
    body.append(title);
    if (step.done) {
      const done = document.createElement("span");
      done.textContent = uiText("admin.school_admin.steps.done",undefined,adminTextHy);
      body.append(done);
    } else if (step.detail) {
      const detail = document.createElement("span");
      detail.textContent = step.detail;
      body.append(detail);
    }
    if (index === next && step.action) {
      const action = homeAction(...step.action);
      action.classList.remove("ghost");
      body.append(action);
    }
    item.append(mark, body);
    return item;
  }));
}

// Open classes of this year whose student list arrived and is empty. Without the list nothing is said.
function emptyClasses(schoolId, year) {
  const found = new Map();
  for (const teacher of dashboardState.rosters.get(schoolId) ?? []) {
    if (teacher.accountStatus !== "active") continue;
    for (const klass of teacher.classes ?? []) if (klass.isActive && klass.academicYear === year.label && klass.students?.length === 0) {
      if (!found.has(klass.id)) found.set(klass.id, { klass, teacher });
    }
  }
  return [...found.values()];
}

const homeIsOpen = () => !["#teachersPanel", "#teacherPanel", "#pendingPanel", "#pupilsPanel", "#resultsPanel", "#yearPanel"].includes(location.hash) && !classFromAddress(location.hash);

// Home asks once per visit, however many parts of the page arrive after each other.
async function findEmptyClasses(schoolId) {
  if (!homeIsOpen() || dashboardState.rosters.has(schoolId) || dashboardState.homeAsked.has(schoolId)) return;
  dashboardState.homeAsked.add(schoolId);
  if (await readClassTeachers(schoolId) && $("overviewSchool").value === schoolId) renderOverview();
}

function renderTodo(schoolId, year, teachers, invitations, fresh) {
  const tasks = [];
  const years = dashboardState.years.get(schoolId) ?? [], draft = draftYear(years), open = runningYear(years);
  if (draft && !open) tasks.push([uiText("admin.school_admin.todo.start",{year:String(draft.label)},adminTextHy),
    uiText("admin.school_admin.todo.startDetail",undefined,adminTextHy),
    uiText("admin.school_admin.todo.startAction",undefined,adminTextHy), "#yearPanel"]);
  else if (year && !draft && !fresh && Date.parse(year.ends_on) - Date.now() < 60 * 86400000) tasks.push([
    uiText("admin.school_admin.todo.next",undefined,adminTextHy), uiText("admin.school_admin.todo.nextDetail",{date:String(numericDate(year.ends_on) ?? "—")},adminTextHy),
    uiText("admin.school_admin.todo.nextAction",undefined,adminTextHy), "#yearPanel"]);
  const offers = pupils.waitingOffers();
  if (offers) tasks.push([uiText("admin.school_admin.todo.transfer",{count:String(offers)},adminTextHy),
    uiText("admin.school_admin.todo.transferDetail",undefined,adminTextHy),
    uiText("admin.school_admin.todo.transferAction",undefined,adminTextHy), "#pupilsPanel"]);
  if (!year && !draft && !fresh) tasks.push([uiText("admin.school_admin.todo.year",undefined,adminTextHy),
    uiText("admin.school_admin.steps.yearDetail",undefined,adminTextHy),
    uiText("admin.school_admin.steps.yearAction",undefined,adminTextHy), "#yearPanel"]);
  const expired = invitations.filter((invite) => invite.expired);
  if (expired.length) tasks.push([uiText("admin.school_admin.todo.expired",{count:String(expired.length)},adminTextHy),
    shortList(expired.map((invite) => invite.recipient_email)),
    uiText("admin.school_admin.todo.expiredAction",undefined,adminTextHy), "#pendingPanel"]);
  const idle = year ? teachers.filter((teacher) => isWorking(teacher) && !activeClasses(teacher).length) : [];
  if (idle.length && !fresh) tasks.push([uiText("admin.school_admin.todo.noClass",{count:String(idle.length)},adminTextHy),
    shortList(idle.map(teacherName)),
    idle.length === 1 ? uiText("admin.school_admin.todo.openTeacher",undefined,adminTextHy) : uiText("admin.school_admin.todo.openTeachers",undefined,adminTextHy),
    idle.length === 1 ? teacherAddress(idle[0], schoolId) : "#teachersPanel"]);
  const empty = year ? emptyClasses(schoolId, year) : [];
  if (empty.length) {
    const owners = new Set(empty.map((item) => item.teacher.membershipId));
    tasks.push([uiText("admin.school_admin.todo.noStudents",{count:String(empty.length)},adminTextHy),
      uiText("admin.school_admin.todo.noStudentsDetail",{classes:String(shortList(empty.map(({ klass, teacher }) => `${klass.name} · ${teacher.displayName}`)))},adminTextHy),
      owners.size === 1 ? uiText("admin.school_admin.todo.openTeacher",undefined,adminTextHy) : uiText("admin.school_admin.todo.openTeachers",undefined,adminTextHy),
      owners.size === 1 ? teacherAddress({ membership_id: empty[0].teacher.membershipId }, schoolId) : "#teachersPanel"]);
  }
  for (const item of currentClasses(schoolId).filter((row) => row.dropped).slice(0, 3)) tasks.push([
    uiText("admin.school_admin.todo.dropped",{name:String(item.label)},adminTextHy),
    uiText("admin.school_admin.todo.droppedDetail",{programme:String(item.programme),part:String(partOf(item.last, item.size)),before:String(item.previous)},adminTextHy),
    uiText("admin.school_admin.todo.openClass",undefined,adminTextHy), classAddress(item)]);
  $("overviewTodoList").replaceChildren(...tasks.map(([titleText, detailText, label, href]) => {
    const item = document.createElement("li"), body = document.createElement("div");
    const title = document.createElement("strong"), detail = document.createElement("span");
    title.textContent = titleText;
    detail.textContent = detailText;
    body.append(title, detail);
    item.append(body, homeAction(label, href));
    return item;
  }));
  $("overviewTodo").classList.toggle("sa-attention", tasks.length > 0);
  $("overviewTodoEmpty").hidden = tasks.length > 0;
  $("overviewTodo").hidden = fresh && !tasks.length;
}

// Classes with pupils in the running year. Without class figures, or between years, there are none to show.
function currentClasses(schoolId) {
  if (!runningYear(dashboardState.years.get(schoolId))) return [];
  return (classResults(dashboardState.results.get(schoolId)) ?? []).filter((item) => item.active && item.size > 0);
}

function teachersOfClass(classId) {
  const schoolId = $("overviewSchool").value;
  return (dashboardState.teachers.get(schoolId) ?? [])
    .filter((teacher) => teacher.membership_status === "active" && teacher.classes?.some((klass) => klass.classId === classId))
    .map((teacher) => ({ name: teacherName(teacher), href: teacherAddress(teacher, schoolId) }));
}

function renderActivity(schoolId, year, fresh) {
  const payload = dashboardState.results.get(schoolId), activity = payload?.analytics?.activity;
  const shown = Boolean(payload && year && !fresh && runningYear(dashboardState.years.get(schoolId)));
  const total = Number(activity?.currentStudents ?? 0), weeks = activity?.weeks ?? [], values = weeks.map((week) => Number(week.students));
  $("overviewActivity").hidden = !shown;
  $("overviewActive").textContent = partOf(values.at(-1), total);
  $("overviewActiveNote").textContent = !activity ? uiText("admin.school_admin.activityMissing",undefined,adminTextHy)
    : total ? uiText("admin.school_admin.activeBefore",{count:String(values.at(-2) ?? 0)},adminTextHy) : uiText("admin.school_admin.activityNone",undefined,adminTextHy);
  weekChart($("overviewWeeks"), weeks, total ? values : [], total);

  const classes = shown ? currentClasses(schoolId).sort((a, b) => a.last / a.size - b.last / b.size) : [], first = 6;
  const listed = dashboardState.allClasses ? classes : classes.slice(0, first);
  $("overviewClassList").hidden = !classes.length;
  $("overviewClassRows").replaceChildren(...listed.map((item) => {
    const row = element("tr"), name = element("th"), teacher = element("td"), active = element("td");
    row.dataset.testid = "school-home-class";
    name.scope = "row";
    name.append(className(item, true), element("span", "", item.programme));
    teacher.append(teacherPlace(item.classId));
    active.append(shareBar(item.last, item.size, item.dropped));
    if (item.dropped) active.append(element("em", "sa-dropped", uiText("admin.school_admin.dropped",undefined,adminTextHy)));
    row.append(name, teacher, active, element("td", "", item.lately?.short ?? "—"));
    return row;
  }));
  showResultTeachers($("overviewClassRows"), teachersOfClass);
  $("overviewClassMore").hidden = listed.length === classes.length;
  $("overviewClassMore").textContent = uiText("admin.school_admin.showAllClasses",{count:String(classes.length)},adminTextHy);
}

// One class and subject: how many pupils work, and how far they are in each chapter.
function renderClassPage() {
  const wanted = classFromAddress(location.hash), schoolId = $("overviewSchool").value;
  if (!wanted) return;
  const whole = dashboardState.results.get(schoolId);
  const find = (payload) => (classResults(payload) ?? []).find((row) => row.classId === wanted.classId && row.programmeId === wanted.programmeId);
  // The whole year first: a chosen chapter on the Results page must not hide the others here.
  const item = find(whole) ?? find(dashboardState.shownResults);
  $("classBody").hidden = !item;
  $("classTitle").textContent = item?.label ?? uiText("admin.school_results.class",undefined,adminTextHy);
  $("classScope").textContent = item ? `${item.programme} · ${item.size && item.size < item.students
    ? uiText("admin.school_admin.class.studentsLeft",{count:String(item.size),total:String(item.students)},adminTextHy)
    : uiText("admin.school_admin.class.students",{count:String(item.students)},adminTextHy)}` : "";
  $("classTeachers").replaceChildren(...(item ? [element("span", "", uiText("admin.school_admin.class.teacher",undefined,adminTextHy)), teacherPlace(item.classId)] : []));
  if (!item) {
    const failed = loadFailed("results", schoolId) && !whole;
    for (const id of ["classWeeks", "classChapters"]) $(id).replaceChildren();
    return message("classMessage", failed ? uiText("admin.school_admin.loadSchoolAnalytics.4",undefined,adminTextHy)
      : !whole ? uiText("admin.school_admin.loadSchoolAnalytics",undefined,adminTextHy)
        : classResults(whole) ? uiText("admin.school_admin.class.missing",undefined,adminTextHy)
          : uiText("admin.school_results.unavailable",undefined,adminTextHy), failed);
  }
  showResultTeachers($("classTeachers"), teachersOfClass);
  message("classMessage", item.chapters.length ? "" : uiText("admin.school_admin.class.noWork",undefined,adminTextHy));
  $("classActivity").hidden = !currentClasses(schoolId).some((row) => row.classId === item.classId && row.programmeId === item.programmeId);
  $("classActiveTitle").textContent = uiText("admin.school_admin.class.active",{part:String(partOf(item.last, item.size))},adminTextHy);
  weekChart($("classWeeks"), whole?.analytics?.activity?.weeks ?? [], item.weeks, item.size);
  const names = { diagnosticCompleted: uiText("admin.school_results.diagnostic",undefined,adminTextHy),
    practiceCompleted: uiText("admin.school_results.practice",undefined,adminTextHy), checkPassed: uiText("admin.school_results.mastery",undefined,adminTextHy) };
  $("classChapters").replaceChildren(...item.chapters.map((chapter) => {
    const row = element("tr"), name = element("th", "", chapter.label);
    row.dataset.testid = "school-class-chapter";
    name.scope = "row";
    row.append(name, ...Object.entries(names).map(([key, label]) => {
      const cell = element("td");
      cell.append(element("span", "sa-cell-label", label), shareBar(Number(chapter[key] ?? 0), item.students));
      return cell;
    }));
    return row;
  }));
}

function renderOverview() {
  const schoolId = $("overviewSchool")?.value;
  const school = dashboardState.schools.find((item) => item.id === schoolId);
  if (!school) return;
  const years = dashboardState.years.get(schoolId), teachers = dashboardState.teachers.get(schoolId);
  const results = dashboardState.results.get(schoolId)?.analytics;
  const invitations = dashboardState.invitationsLoaded
    ? dashboardState.invitations.filter((invite) => invite.school_id === schoolId) : null;
  const year = currentYear(years);
  const failed = {
    invitations: loadFailed("invitations", ""), years: loadFailed("years", schoolId),
    teachers: loadFailed("teachers", schoolId), results: loadFailed("results", schoolId) && !results,
  };
  const missing = uiText("admin.school_admin.notLoaded",undefined,adminTextHy);
  $("overviewTitle").textContent = school.name;
  $("overviewSchoolCode").textContent = school.school_code ? uiText("admin.school_admin.renderOverview",{value1:String(school.school_code)},adminTextHy) : "";

  $("overviewTeachers").textContent = teachers ? String(teachers.filter(isWorking).length) : "—";
  const waiting = invitations?.filter((invite) => !invite.expired).length ?? 0;
  $("overviewTeachersNote").textContent = failed.teachers ? missing
    : failed.invitations ? uiText("admin.school_admin.invitesNotLoaded",undefined,adminTextHy)
      : waiting ? uiText("admin.school_admin.waitingInvites",{count:String(waiting)},adminTextHy) : "";
  $("overviewClasses").textContent = teachers ? String(teachers.filter(isWorking).flatMap(activeClasses).length) : "—";
  $("overviewClassesNote").textContent = failed.teachers ? missing : "";
  const enrolled = results ? Number(results.activity?.currentStudents ?? results.enrollment?.students ?? 0) : null;
  $("overviewPupils").textContent = enrolled ? String(enrolled) : "—";
  $("overviewPupilsNote").textContent = failed.results ? missing
    : enrolled === 0 ? uiText("admin.school_admin.noStudents",undefined,adminTextHy) : "";
  $("overviewYear").textContent = year?.label ?? "—";
  $("overviewYearNote").textContent = failed.years ? missing
    : year ? uiText("admin.school_admin.yearUntil",{date:String(numericDate(year.ends_on) ?? "—")},adminTextHy)
      : years ? uiText("admin.school_admin.yearMissing",undefined,adminTextHy) : "";

  const problems = [
    failed.invitations && uiText("admin.school_admin.problem.invitations",undefined,adminTextHy),
    failed.years && uiText("admin.school_admin.problem.years",undefined,adminTextHy),
    failed.teachers && uiText("admin.school_admin.problem.teachers",undefined,adminTextHy),
    failed.results && uiText("admin.school_admin.problem.results",undefined,adminTextHy),
  ].filter(Boolean);
  $("overviewProblem").hidden = !problems.length;
  $("overviewProblemText").textContent = problems.length
    ? uiText("admin.school_admin.problem.text",{parts:String(problems.join(", "))},adminTextHy) : "";

  // Advice needs the whole picture: with a part missing, the page says what is missing instead.
  const complete = Boolean(years && teachers && invitations) && !failed.invitations && !failed.years && !failed.teachers;
  const fresh = complete && !teachers.some((teacher) => teacher.classes?.length);
  $("overviewSteps").hidden = !fresh;
  $("overviewToday").hidden = fresh;
  if (fresh) renderSteps(year, teachers, invitations);
  renderActivity(schoolId, year, fresh);
  if (complete) renderTodo(schoolId, year, teachers, invitations, fresh);
  else $("overviewTodo").hidden = true;
  if (complete && year && !fresh) void findEmptyClasses(schoolId);
  message("overviewMessage", complete || problems.length ? "" : uiText("admin.school_admin.loadPendingInvites",undefined,adminTextHy));
}

function replaceAnalyticsOptions(select, rows, allLabel, selectedValue = "") {
  select.replaceChildren();
  if (allLabel) select.add(new Option(allLabel, ""));
  for (const row of rows) select.add(new Option(row.label || row.name, row.id));
  const available = [...select.options].some((option) => option.value === selectedValue);
  select.value = available ? selectedValue : "";
}

function showTotal(id, value, total) {
  $(id).textContent = partOf(value, total);
  setBar($(`${id}Bar`), Number(value ?? 0), Number(total ?? 0));
}

function renderSchoolAnalytics(payload) {
  const analytics = payload?.analytics;
  if (!analytics) return;
  const enrollmentContexts = Number(analytics.enrollment?.contexts ?? 0);
  // Passes come from the class grid itself, so the total and the grid always agree.
  const classes = classResults(payload), passes = passTotals(classes ?? []);
  showTotal("analyticsParticipation", analytics.participation?.students, analytics.enrollment?.students);
  showTotal("analyticsDiagnostic", analytics.diagnostic?.completedContexts, analytics.diagnostic?.eligibleContexts ?? enrollmentContexts);
  showTotal("analyticsMastery", classes ? passes.passed : analytics.mastery?.passedContexts, classes ? passes.attempted : analytics.mastery?.attemptedContexts);
  $("analyticsReview").textContent = uiText("admin.school_admin.reviews",{count:String(Number(analytics.chapterReview?.completedSessions ?? 0))},adminTextHy);
  const chosen = ["analyticsYearFilter", "analyticsProgrammeFilter", "analyticsClassFilter", "analyticsReleaseFilter", "analyticsUnitFilter"]
    .filter((id) => $(id).value).map((id) => $(id).selectedOptions[0].textContent);
  if (!$("analyticsProgrammeFilter").value && !$("analyticsClassFilter").value)
    chosen.splice(1, 0, uiText("admin.school_admin.allSubjects",undefined,adminTextHy));
  $("analyticsScope").textContent = chosen.join(" · ");

  renderSchoolResults($("analyticsResults"), payload, { linked: true });
  showResultTeachers($("analyticsResults"), teachersOfClass);
  renderEvidenceGroups($("analyticsEvidenceGroups"),payload);
  $("analyticsDetails").hidden = false;
  if (!enrollmentContexts) message("analyticsMessage", uiText("admin.school_admin.renderSchoolAnalytics.6",undefined,adminTextHy));
  else if (!Number(analytics.evidence?.exactSessions ?? 0)) message("analyticsMessage", uiText("admin.school_admin.renderSchoolAnalytics.7",undefined,adminTextHy));
  else message("analyticsMessage", "");
}

// Only the overview says which students are in a class. It is a larger reply, so Home alone asks
// for it, once per school. A failed read is tried again on the next visit.
async function readClassTeachers(schoolId) {
  const version = accountVersion;
  if (!dashboardState.classTeachers.has(schoolId)) {
    const reading = invokeRateAware(supabase,"get-school-admin-overview",{ body: {} }).then(({ data, error }) => {
      if (error || !Array.isArray(data?.schools)) throw error ?? new Error("overview_unavailable");
      return data.schools.find((school) => school.id === schoolId)?.teachers ?? [];
    });
    dashboardState.classTeachers.set(schoolId, reading);
  }
  const reading = dashboardState.classTeachers.get(schoolId);
  try {
    const teachers = await reading;
    if (version !== accountVersion) return null;
    dashboardState.rosters.set(schoolId, teachers);
    return teachers;
  } catch {
    if (dashboardState.classTeachers.get(schoolId) === reading) dashboardState.classTeachers.delete(schoolId);
    return null;
  }
}

async function loadSchoolAnalytics({ resetFilters = false } = {}) {
  const version = ++analyticsLoadVersion;
  const schoolId = $("overviewSchool")?.value;
  if (!schoolId) return;
  const refresh = $("refreshAnalyticsBtn");
  if (resetFilters) {
    for (const id of ["analyticsYearFilter", "analyticsProgrammeFilter", "analyticsClassFilter","analyticsReleaseFilter","analyticsUnitFilter"]) $(id).replaceChildren();
    dashboardState.analyticsOptions = null;
    $("analyticsArchivedClasses").checked=false;
  }
  const requestedYearId = resetFilters ? "" : $("analyticsYearFilter").value;
  const requestedProgrammeId = resetFilters ? "" : $("analyticsProgrammeFilter").value;
  const requestedClassId = resetFilters ? "" : $("analyticsClassFilter").value;
  const requestedReleaseId = resetFilters ? "" : $("analyticsReleaseFilter").value;
  const requestedUnitId = resetFilters ? "" : $("analyticsUnitFilter").value;
  const wholeYear = !requestedYearId && !requestedProgrammeId && !requestedClassId && !requestedReleaseId && !requestedUnitId;
  dashboardState.shownResults = null;
  for (const id of ["analyticsParticipation","analyticsDiagnostic","analyticsMastery"]) showTotal(id, 0, 0);
  $("analyticsReview").textContent = "";
  $("analyticsScope").textContent = "";
  $("analyticsEvidenceGroups").replaceChildren();
  $("analyticsResults").replaceChildren();
  $("analyticsDetails").hidden = true;
  message("analyticsMessage", uiText("admin.school_admin.loadSchoolAnalytics",undefined,adminTextHy));
  setButtonBusy(refresh, true, uiText("admin.school_admin.loadSchoolAnalytics.2",undefined,adminTextHy));

  let data, error;
  try {
    ({ data, error } = await invokeRateAware(supabase,"get-school-performance-analytics", {
      body: {
        schoolId,
        academicYearId: requestedYearId || undefined,
        subjectProgramId: requestedProgrammeId || undefined,
        classId: requestedClassId || undefined,
        curriculumReleaseId: requestedReleaseId || undefined, unitId: requestedUnitId || undefined,
      },
    }));
  } catch (requestError) {
    error = requestError;
  } finally {
    if (version === analyticsLoadVersion) setButtonBusy(refresh, false, uiText("admin.school_admin.loadSchoolAnalytics.2",undefined,adminTextHy));
  }
  if (version !== analyticsLoadVersion || $("overviewSchool").value !== schoolId) return;
  if (error || !data?.analytics || !data?.options) {
    const code = await functionErrorCode(error);
    if (version !== analyticsLoadVersion || $("overviewSchool").value !== schoolId) return;
    refresh.hidden = false;
    if (wholeYear) { markLoad("results", schoolId, true); renderOverview(); renderClassPage(); }
    message("analyticsMessage", (rateLimitMessage(error) ?? (code === "analytics_scope_unavailable"
      ? uiText("admin.school_admin.loadSchoolAnalytics.3",undefined,adminTextHy)
      : uiText("admin.school_admin.loadSchoolAnalytics.4",undefined,adminTextHy))), true);
    return;
  }

  refresh.hidden = true;
  if (wholeYear) {
    markLoad("results", schoolId, false);
    dashboardState.results.set(schoolId, data);
    renderOverview();
    if (dashboardState.teachers.has(schoolId)) renderTeacherRoster(dashboardState.teachers.get(schoolId), schoolId);
  }
  dashboardState.shownResults = data;
  renderClassPage();
  dashboardState.analyticsOptions = data.options;
  replaceAnalyticsOptions($("analyticsYearFilter"), data.options.academicYears ?? [], null, data.scope?.academicYearId ?? "");
  replaceAnalyticsOptions($("analyticsProgrammeFilter"), data.options.programmes ?? [], uiText("admin.school_admin.loadSchoolAnalytics.5",undefined,adminTextHy), data.scope?.subjectProgramId ?? "");
  const selectedProgrammeId = data.scope?.subjectProgramId ?? "";
  const selectedClassId = data.scope?.classId ?? "";
  if((data.options.classes ?? []).some(row=>row.id===selectedClassId&&row.isActive===false))$("analyticsArchivedClasses").checked=true;
  const classRows = analyticsClassOptions(data.options.classes ?? [], {
    programmeId:selectedProgrammeId,includeArchived:$("analyticsArchivedClasses").checked,selectedId:selectedClassId,
  }).map(row=>({...row,label:analyticsClassLabel(row)}));
  replaceAnalyticsOptions($("analyticsClassFilter"), classRows, uiText("admin.school_admin.loadSchoolAnalytics.6",undefined,adminTextHy), data.scope?.classId ?? "");
  replaceAnalyticsOptions($("analyticsReleaseFilter"),data.options.releases ?? [],uiText("admin.school_admin.loadSchoolAnalytics.7",undefined,adminTextHy),data.scope?.curriculumReleaseId ?? "");
  replaceAnalyticsOptions($("analyticsUnitFilter"),(data.options.units ?? []).filter(row=>row.curriculumReleaseId===data.scope?.curriculumReleaseId).map(row=>({...row,label:unitName(row.id,row.label)})),uiText("admin.school_admin.loadSchoolAnalytics.8",undefined,adminTextHy),data.scope?.unitId ?? "");
  renderSchoolAnalytics(data);
}

// A change belongs to the school it was started for. The school choice waits until the change is
// finished and reported, so neither a success nor a failure can appear under another school.
let pendingSchoolActions = 0;
async function schoolAction(work) {
  const version = accountVersion;
  pendingSchoolActions++;
  $("overviewSchool").disabled = true;
  try {
    await work(() => version === accountVersion);
  } finally {
    if (!--pendingSchoolActions) $("overviewSchool").disabled = false;
  }
}

const invite = (kind, values, messageId, form) => schoolAction(async (signedIn) => {
  const button = form.querySelector("button[type=submit]");
  setButtonBusy(button, true, uiText("admin.school_admin.invite",undefined,adminTextHy));
  message(messageId, "");

  let data, error = null;
  try {
    ({ data, error } = await invokeRateAware(supabase,"provision-staff-account", {
      body: { kind, ...values },
    }));
  } catch (requestError) {
    error = requestError;
  } finally {
    setButtonBusy(button, false, uiText("admin.school_admin.invite",undefined,adminTextHy));
  }
  if (!signedIn()) return;

  if (error) {
    if (await functionErrorCode(error) === "mfa_required") {
      message(messageId, (rateLimitMessage(error) ?? (uiText("admin.school_admin.invite.2",undefined,adminTextHy))), true);
      window.setTimeout(() => location.assign("./admin-security.html"), 700);
      return;
    }
    if (await emailLimitExceeded(error))
      return message(messageId,
        (rateLimitMessage(error) ?? (uiText("admin.school_admin.invite.3",undefined,adminTextHy))), true);
    return message(messageId,
      (rateLimitMessage(error) ?? (uiText("admin.school_admin.invite.4",undefined,adminTextHy))), true);
  }

  form.reset();
  if (kind === "teacher") openInviteForm(false);
  await loadPendingInvites();
  if (!signedIn()) return;
  message(kind === "teacher" ? "teachersMessage" : messageId, data?.delivery === "failed"
    ? uiText("admin.school_admin.inviteUnsent",undefined,adminTextHy) : uiText("admin.school_admin.invite.5",undefined,adminTextHy), data?.delivery === "failed");
});

// The menu script shows the section, sometimes later than this page asks for the focus. Keep trying
// until the page has loaded and the field has the focus, unless the reader has moved to another one.
function focusWhenShown(target, stillWanted) {
  const until = performance.now() + 10000;
  requestAnimationFrame(function attempt() {
    const current = document.activeElement;
    if (!stillWanted() || performance.now() > until || (current !== document.body && current !== target && current?.isConnected && current.checkVisibility())) return;
    if (current !== target) target.focus();
    if (document.activeElement !== target || document.readyState !== "complete") requestAnimationFrame(attempt);
  });
}

function openInviteForm(open, focus = false) {
  const panel = $("teacherPanel"), button = $("inviteTeacherBtn"), wasOpen = !panel.hidden;
  panel.hidden = !open;
  button.setAttribute("aria-expanded", String(open));
  button.hidden = open;
  if (open) message("teachersMessage", "");
  if (focus && open !== wasOpen) focusWhenShown(open ? $("teacherEmail") : button, () => panel.hidden !== open);
}

async function loadPendingInvites() {
  const version = ++inviteLoadVersion;
  const list = $("pendingInvites");
  const refreshButton = $("refreshInvitesBtn");
  list.replaceChildren();
  $("pendingPanel").hidden = false;
  $("pendingHelp").hidden = true;
  $("pendingCount").textContent = "";
  message("pendingMessage", uiText("admin.school_admin.loadPendingInvites",undefined,adminTextHy));
  setButtonBusy(refreshButton, true, uiText("admin.school_admin.loadSchoolAnalytics.2",undefined,adminTextHy));

  let data;
  let error = null;
  try {
    ({ data, error } = await invokeRateAware(supabase,"manage-staff-invitation", {
      body: { action: "list" },
    }));
  } catch (requestError) {
    error = requestError;
  } finally {
    if (version === inviteLoadVersion) setButtonBusy(refreshButton, false, uiText("admin.school_admin.loadSchoolAnalytics.2",undefined,adminTextHy));
  }
  if (version !== inviteLoadVersion) return;

  const failed = Boolean(error || !Array.isArray(data?.invitations));
  markLoad("invitations", "", failed);
  refreshButton.hidden = !failed;
  if (failed) {
    renderOverview();
    message("pendingMessage", (rateLimitMessage(error) ?? (uiText("admin.school_admin.loadPendingInvites.2",undefined,adminTextHy))), true);
    return;
  }

  dashboardState.invitations = data.invitations;
  dashboardState.invitationsLoaded = true;
  renderOverview();
  renderPendingInvites();
}

function renderPendingInvites() {
  const schoolId = $("overviewSchool").value;
  const invitations = dashboardState.invitations.filter((invite) => !invite.school_id || invite.school_id === schoolId);
  // An empty list needs no box of its own.
  $("pendingPanel").hidden = !invitations.length;
  const expired = invitations.filter((invite) => invite.expired).length, waiting = invitations.length - expired;
  $("pendingCount").textContent = [waiting && uiText("admin.school_admin.countWaiting",{count:String(waiting)},adminTextHy),
    expired && uiText("admin.school_admin.countExpired",{count:String(expired)},adminTextHy)].filter(Boolean).map((part) => `· ${part}`).join(" ");
  $("pendingHelp").hidden = !invitations.some((invite) => !invite.expired);
  message("pendingMessage", "");
  $("pendingInvites").replaceChildren(...invitations.map(inviteRow));
}

// The new invitation is saved before its email is sent, so read the list again before saying what happened.
async function reportNotInvitedAgain(error, signedIn) {
  const saved = ["resend_delivery_unavailable", "email_rate_limited"].includes(await functionErrorCode(error));
  await loadPendingInvites();
  if (!signedIn()) return;
  message("pendingMessage", rateLimitMessage(error) ?? (saved ? uiText("admin.school_admin.inviteUnsent",undefined,adminTextHy)
    : uiText("admin.school_admin.inviteAgainFailed",undefined,adminTextHy)), true);
}

function inviteRow(invite) {
  const row = document.createElement("li");
  row.className = `invite-row${invite.expired ? " expired" : ""}`;
  row.dataset.testid = "school-invite-row";
  const main = document.createElement("div");
  const email = document.createElement("strong");
  email.className = "invite-email";
  email.textContent = invite.recipient_email;
  const scope = document.createElement("span");
  scope.textContent = [invite.subject_name,
    invite.expired ? uiText("admin.school_admin.loadPendingInvites.6",undefined,adminTextHy)
      : uiText("admin.school_admin.loadPendingInvites.7",{value1:String(numericDate(invite.expires_at) ?? "—")},adminTextHy)]
    .filter(Boolean).join(" · ");
  main.append(email, scope);
  if (invite.expired) {
    const help = document.createElement("small");
    help.textContent = uiText("admin.school_admin.expiredHelp",undefined,adminTextHy);
    main.append(help);
  }

  const actions = document.createElement("div");
  actions.className = "sa-actions";
  const resendButton = document.createElement("button");
  resendButton.type = "button";
  resendButton.className = "ghost";
  resendButton.textContent = invite.expired ? uiText("admin.school_admin.inviteAgain",undefined,adminTextHy) : uiText("admin.school_admin.loadPendingInvites.8",undefined,adminTextHy);
  resendButton.addEventListener("click", () => schoolAction(async (signedIn) => {
    setButtonBusy(resendButton, true, uiText("admin.school_admin.invite",undefined,adminTextHy));
    let result, resendError;
    try {
      ({ data: result, error: resendError } = await invokeRateAware(supabase,"manage-staff-invitation", {
        body: { action: "resend", invitationId: invite.invitation_id },
      }));
    } catch (requestError) {
      resendError = requestError;
    }
    if (!signedIn()) return;
    if (resendError || result?.resendRequested !== true) {
      if (invite.expired) return reportNotInvitedAgain(resendError, signedIn);
      setButtonBusy(resendButton, false, uiText("admin.school_admin.invite",undefined,adminTextHy));
      if (await emailLimitExceeded(resendError))
        return message("pendingMessage", (rateLimitMessage(resendError) ?? (uiText("admin.school_admin.loadPendingInvites.9",undefined,adminTextHy))), true);
      return message("pendingMessage", (rateLimitMessage(resendError) ?? (await functionErrorCode(resendError) === "resend_unavailable"
        ? uiText("admin.school_admin.resendWait",undefined,adminTextHy)
        : uiText("admin.school_admin.loadPendingInvites.10",undefined,adminTextHy))), true);
    }
    await loadPendingInvites();
    if (!signedIn()) return;
    message("pendingMessage", invite.expired ? uiText("admin.school_admin.inviteAgainDone",undefined,adminTextHy) : uiText("admin.school_admin.loadPendingInvites.11",undefined,adminTextHy));
  }));
  actions.append(resendButton);

  const button = document.createElement("button");
  button.type = "button";
  button.className = "ghost sa-link danger-ghost";
  button.textContent = invite.expired ? uiText("admin.school_admin.removeExpired",undefined,adminTextHy) : uiText("control.cancel");
  button.addEventListener("click", () => schoolAction(async (signedIn) => {
    if (!window.confirm(invite.expired ? uiText("admin.school_admin.removeExpiredConfirm",undefined,adminTextHy)
      : uiText("admin.school_admin.loadPendingInvites.12",undefined,adminTextHy))) return;
    setButtonBusy(button, true, uiText("admin.school_admin.loadPendingInvites.13",undefined,adminTextHy));
    let result, revokeError;
    try {
      ({ data: result, error: revokeError } = await invokeRateAware(supabase,"manage-staff-invitation", {
        body: { action: "revoke", invitationId: invite.invitation_id },
      }));
    } catch (requestError) {
      revokeError = requestError;
    }
    if (!signedIn()) return;
    if (revokeError || result?.revoked !== true) {
      setButtonBusy(button, false, uiText("admin.school_admin.loadPendingInvites.13",undefined,adminTextHy));
      return message("pendingMessage", (rateLimitMessage(revokeError) ?? uiText("admin.school_admin.loadPendingInvites.14",undefined,adminTextHy)), true);
    }
    await loadPendingInvites();
    if (!signedIn()) return;
    // The list disappears when it becomes empty, so the result is said above it.
    message("teachersMessage", uiText("admin.school_admin.loadPendingInvites.15",undefined,adminTextHy));
  }));
  actions.append(button);
  row.append(main, actions);
  return row;
}

function teacherRow(teacher, schoolId) {
  const item = document.createElement("li");
  item.dataset.search = `${teacher.display_name ?? ""} ${teacher.email ?? ""}`.toLocaleLowerCase("hy");
  const membership = schoolMembershipStatus(teacher.membership_status);
  const ended = membership.key === "ended";
  const row = document.createElement(ended ? "div" : "a");
  row.className = "sa-row";
  row.dataset.testid = "school-teacher-row";
  if (!ended) row.href = teacherAddress(teacher, schoolId);
  const main = document.createElement("div"), name = document.createElement("strong"), detail = document.createElement("span");
  name.textContent = teacherName(teacher);
  const subjects = (Array.isArray(teacher.subjects) ? teacher.subjects : []).map((subject) => subject.nameHy).filter(Boolean);
  detail.textContent = ended ? (teacher.email || uiText("admin.school_admin.teacherCard.2",undefined,adminTextHy))
    : subjects.join(", ") || uiText("admin.school_admin.teacherCard.16",undefined,adminTextHy);
  main.append(name, detail);
  const state = document.createElement("em"), classes = activeClasses(teacher);
  state.textContent = teacher.account_status === "suspended" ? uiText("admin.school_admin.teacherCard.3",undefined,adminTextHy)
    : teacher.account_status === "archived" ? uiText("admin.school_admin.teacherCard.4",undefined,adminTextHy)
      : teacher.account_status !== "active" ? uiText("admin.school_admin.teacherCard.5",undefined,adminTextHy)
        : membership.key !== "active" ? ""
          : classes.length ? "" : uiText("admin.school_admin.noClass",undefined,adminTextHy);
  row.append(main);
  if (membership.key !== "active") row.append(state);
  else {
    row.classList.add("sa-teacher-row");
    const place = element("span", "sa-chips"), ids = new Set(classes.map((klass) => klass.classId));
    place.append(...classes.map((klass) => element("b", "", klass.name)));
    if (state.textContent) place.append(state);
    const working = currentClasses(schoolId).filter((item) => ids.has(item.classId));
    const active = element("span", "sa-teacher-active"), sum = (key) => working.reduce((total, item) => total + item[key], 0);
    if (working.length) active.append(element("span", "sa-cell-label", uiText("admin.school_admin.teacherActivity",undefined,adminTextHy)), shareBar(sum("last"), sum("size")));
    row.append(place, active);
  }
  if (!ended) {
    const arrow = document.createElement("i");
    arrow.textContent = "›";
    arrow.setAttribute("aria-hidden", "true");
    row.append(arrow);
  }
  item.append(row);
  return item;
}

function teacherList(teachers, schoolId) {
  const list = document.createElement("ul");
  list.className = "sa-rows";
  list.append(...teachers.map((teacher) => teacherRow(teacher, schoolId)));
  return list;
}

function appendTeacherFold(container, titleText, teachers, schoolId) {
  if (!teachers.length) return;
  const fold = document.createElement("details"), summary = document.createElement("summary");
  fold.className = "sa-fold";
  summary.textContent = titleText;
  fold.append(summary, teacherList(teachers, schoolId));
  container.append(fold);
}

function filterTeachers() {
  const wanted = $("teacherSearch").value.trim().toLocaleLowerCase("hy");
  let found = 0;
  for (const item of $("teachersPanel").querySelectorAll(".sa-rows>li")) {
    item.hidden = Boolean(wanted) && !item.dataset.search.includes(wanted);
    if (!item.hidden) found++;
  }
  for (const fold of $("teacherArchive").querySelectorAll("details")) {
    const matches = Boolean(fold.querySelector("li:not([hidden])"));
    fold.hidden = !matches;
    fold.open = Boolean(wanted) && matches;
  }
  message("rosterMessage", wanted && !found ? uiText("admin.school_admin.noMatch",undefined,adminTextHy) : "");
}

function renderTeacherRoster(teachers, schoolId) {
  const active = teachers.filter((teacher) => teacher.membership_status === "active");
  $("teacherRoster").replaceChildren(...(active.length ? [teacherList(active, schoolId)] : []));
  $("rosterCount").textContent = `· ${active.length}`;
  const counted = Boolean($("teacherRoster").querySelector(".sa-bar"));
  $("teacherColumns").hidden = !active.length;
  $("teacherColumns").lastElementChild.hidden = !counted;
  $("teacherActivityNote").hidden = !counted;
  $("teacherSearchField").hidden = teachers.length < 2;
  const archive = $("teacherArchive");
  archive.replaceChildren();
  const archived = teachers.filter((teacher) => teacher.membership_status === "archived");
  const ended = teachers.filter((teacher) => !["active", "archived"].includes(teacher.membership_status));
  appendTeacherFold(archive, uiText("admin.school_admin.archivedTeachers",{count:String(archived.length)},adminTextHy), archived, schoolId);
  appendTeacherFold(archive, uiText("admin.school_admin.formerTeachers",{count:String(ended.length)},adminTextHy), ended, schoolId);
  if ($("teacherSearch").value.trim()) filterTeachers();
  else message("rosterMessage", active.length ? "" : uiText("admin.school_admin.loadTeacherRoster.2",undefined,adminTextHy));
}

async function loadTeacherRoster() {
  const version = ++teacherRosterLoadVersion;
  const schoolId = $("overviewSchool").value;
  const list = $("teacherRoster");
  const refresh = $("refreshTeachersBtn");
  list.replaceChildren();
  $("teacherArchive").replaceChildren();
  $("rosterCount").textContent = "";
  $("teacherColumns").hidden = $("teacherActivityNote").hidden = true;
  if (!schoolId) {
    setButtonBusy(refresh, false, "");
    return;
  }
  message("rosterMessage", uiText("admin.school_admin.loadPendingInvites",undefined,adminTextHy));
  setButtonBusy(refresh, true, uiText("admin.school_admin.loadSchoolAnalytics.2",undefined,adminTextHy));
  let data, error;
  try {
    ({ data, error } = await invokeRateAware(supabase,"get-school-teachers", {
      body: { schoolId },
    }));
  } catch (requestError) {
    error = requestError;
  } finally {
    if (version === teacherRosterLoadVersion) setButtonBusy(refresh, false, uiText("admin.school_admin.loadSchoolAnalytics.2",undefined,adminTextHy));
  }
  if (version !== teacherRosterLoadVersion) return;
  if ($("overviewSchool").value !== schoolId) return;
  const failed = Boolean(error || !Array.isArray(data?.teachers));
  markLoad("teachers", schoolId, failed);
  refresh.hidden = !failed;
  if (failed) {
    renderOverview();
    message("rosterMessage", (rateLimitMessage(error) ?? (uiText("admin.school_admin.loadTeacherRoster",undefined,adminTextHy))), true);
    return;
  }
  dashboardState.teachers.set(schoolId, data.teachers);
  renderOverview();
  renderTeacherRoster(data.teachers, schoolId);
  showResultTeachers($("analyticsResults"), teachersOfClass);
  renderClassPage();
}

async function loadTeacherSubjects(schoolId) {
  const version = ++subjectLoadVersion;
  const subjectSelect = $("teacherSubject");
  subjectSelect.replaceChildren();
  subjectSelect.disabled = true;
  const loadingOption = new Option(uiText("admin.school_admin.loadPendingInvites",undefined,adminTextHy), "");
  loadingOption.disabled = true;
  loadingOption.selected = true;
  subjectSelect.add(loadingOption);

  let options, error;
  try {
    ({ data: options, error } = await invokeRateAware(supabase,"get-school-subject-options", {
      body: { schoolId },
    }));
  } catch (requestError) {
    error = requestError;
  }
  if (version !== subjectLoadVersion) return true;
  const subjects = options?.subjects;
  subjectSelect.replaceChildren();

  if (error || !Array.isArray(subjects) || !subjects.length) {
    const emptyOption = new Option(uiText("admin.school_admin.emptyOption",undefined,adminTextHy), "");
    emptyOption.disabled = true;
    emptyOption.selected = true;
    subjectSelect.add(emptyOption);
    return false;
  }

  for (const subject of subjects) {
    subjectSelect.add(new Option(subject.nameHy || subject.code, subject.id));
  }
  subjectSelect.disabled = false;
  return true;
}

async function loadYears() {
  const version = ++yearLoadVersion;
  const schoolId = $("overviewSchool").value;
  const list = $("yearList"), archive = $("yearArchive"), refresh = $("refreshYearsBtn");
  list.replaceChildren();
  archive.replaceChildren();
  if (!schoolId) return;
  setButtonBusy(refresh, true, uiText("admin.school_admin.loadSchoolAnalytics.2",undefined,adminTextHy));
  let data, error;
  try {
    ({ data, error } = await invokeRateAware(supabase,"manage-school-academic-year", {
      body: { action: "list", schoolId },
    }));
  } catch (requestError) {
    error = requestError;
  } finally {
    if (version === yearLoadVersion) setButtonBusy(refresh, false, "");
  }
  if (version !== yearLoadVersion || $("overviewSchool").value !== schoolId) return;
  const failed = Boolean(error || !Array.isArray(data?.years));
  markLoad("years", schoolId, failed);
  refresh.hidden = !failed;
  if (failed) {
    renderOverview();
    message("yearMessage", (rateLimitMessage(error) ?? (uiText("admin.school_admin.loadYears",undefined,adminTextHy))), true);
    return;
  }
  dashboardState.years.set(schoolId, data.years);
  pupils.setYears(schoolId, data.years);
  if (location.hash === "#pupilsPanel" || draftYear(data.years)) void pupils.open();
  renderOverview();
  renderClassPage();
  if (dashboardState.teachers.has(schoolId)) renderTeacherRoster(dashboardState.teachers.get(schoolId), schoolId);
  const active = data.years.filter((year) => year.status === "active");
  const draft = draftYear(data.years);
  const archived = data.years.filter((year) => !["active", "draft"].includes(year.status));
  message("yearMessage", "");
  if (!active.length && !draft) {
    const empty = document.createElement("p");
    empty.className = "sa-muted";
    empty.textContent = uiText("admin.school_admin.loadYears.2",undefined,adminTextHy);
    list.append(empty);
  }
  editYear(null);
  $("yearNew").open = !active.length;
  list.append(...active.map((year) => yearCard(year, schoolId)));
  renderDraftYear();
  if (archived.length) {
    const fold = document.createElement("details"), summary = document.createElement("summary"), body = document.createElement("div");
    fold.className = "sa-fold";
    summary.textContent = uiText("admin.school_admin.archivedYears",{count:String(archived.length)},adminTextHy);
    body.className = "sa-fold-body sa-page";
    body.append(...archived.map((year) => yearCard(year, schoolId)));
    fold.append(summary, body);
    archive.append(fold);
  }
}

function yearCard(year, schoolId) {
  const archived = year.status !== "active";
  const card = document.createElement(archived ? "div" : "section");
  card.className = archived ? "sa-year" : "card sa-card sa-year";
  const name = document.createElement(archived ? "strong" : "h2"), dates = document.createElement("p"), note = document.createElement("p");
  const day = today();
  name.textContent = year.label;
  dates.textContent = [`${numericDate(year.starts_on) ?? "—"} – ${numericDate(year.ends_on) ?? "—"}`,
    archived ? "" : day < year.starts_on ? uiText("admin.school_admin.yearFuture",undefined,adminTextHy)
      : day > year.ends_on ? uiText("admin.school_admin.yearOver",undefined,adminTextHy)
        : uiText("admin.school_admin.yearCurrent",undefined,adminTextHy)].filter(Boolean).join(" · ");
  note.className = "sa-muted";
  const button = document.createElement("button");
  button.type = "button";
  button.className = `ghost${archived ? "" : " danger-ghost"}`;
  button.textContent = archived ? uiText("admin.admin.actionButtons.7",undefined,adminTextHy) : uiText("admin.school_admin.archiveYear",undefined,adminTextHy);
  // An old year stays as history: a line of text says so instead of a button that cannot work.
  const canRestore = year.starts_on <= day && day <= year.ends_on;
  note.textContent = !archived ? uiText("admin.school_admin.archiveYearNote",undefined,adminTextHy)
    : canRestore ? "" : uiText("admin.school_admin.loadYears.3",undefined,adminTextHy);
  button.addEventListener("click", () => schoolAction(async (signedIn) => {
    if (!archived && !window.confirm(
      uiText("admin.school_admin.loadYears.4",undefined,adminTextHy),
    )) return;
    setButtonBusy(button, true, archived ? uiText("admin.school_admin.teacherCard.8",undefined,adminTextHy) : uiText("admin.school_admin.teacherCard.9",undefined,adminTextHy));
    let result, updateError;
    try {
      ({ data: result, error: updateError } = await invokeRateAware(supabase,"manage-school-academic-year", {
        body: { action: archived ? "restore" : "archive", schoolId, yearId: year.id },
      }));
    } catch (requestError) {
      updateError = requestError;
    }
    if (!signedIn()) return;
    if (updateError || result?.updated !== true) {
      setButtonBusy(button, false, "");
      return message("yearMessage", (rateLimitMessage(updateError) ?? (archived
        ? uiText("admin.school_admin.loadYears.5",undefined,adminTextHy)
        : uiText("admin.school_admin.loadYears.6",undefined,adminTextHy))), true);
    }
    await reloadAfterYearChange();
    if (!signedIn()) return;
    message("yearMessage", archived
      ? uiText("admin.school_admin.loadYears.7",undefined,adminTextHy)
      : uiText("admin.school_admin.loadYears.8",undefined,adminTextHy));
  }));
  card.append(name, dates);
  if (!archived || canRestore) card.append(button);
  if (note.textContent) card.append(note);
  return card;
}

const pupils = createSchoolPupils({
  invoke: async (body, name = "manage-school-academic-year") => {
    try { return await invokeRateAware(supabase, name, { body }); } catch (error) { return { data: null, error }; }
  },
  act: schoolAction, message, busy: setButtonBusy, refusal: functionErrorCode, waitMessage: rateLimitMessage,
  onYears: renderDraftYear,
  // The whole year again, not the filtered part: Home, Teachers and the class pages count from it.
  onMoved: () => { void loadSchoolAnalytics({ resetFilters: true }); }, onOffers: renderOverview,
});

// The prepared year stands next to the running one. The form below only makes or corrects it.
let editedYear = null;
function renderDraftYear() {
  const draft = draftYear(dashboardState.years.get($("overviewSchool").value));
  $("yearList").querySelector('[data-testid="school-year-draft"]')?.remove();
  if (draft) $("yearList").append(pupils.draftCard(draft, { edit: (year) => editYear(year, true), start: startYear }));
}
function editYear(year, focus = false) {
  const years = dashboardState.years.get($("overviewSchool").value), prepares = Boolean(year || runningYear(years));
  editedYear = year;
  $("yearNew").hidden = !year && Boolean(draftYear(years));
  $("yearNew").open = Boolean(year);
  $("yearNewTitle").textContent = year ? uiText("admin.school_admin.yearEdit",undefined,adminTextHy)
    : prepares ? uiText("admin.school_admin.yearPrepare",undefined,adminTextHy) : uiText("admin.school_admin.yearOpen",undefined,adminTextHy);
  $("yearFormSave").textContent = year ? uiText("admin.school_admin.yearEditSave",undefined,adminTextHy)
    : prepares ? uiText("admin.school_admin.yearPrepareSave",undefined,adminTextHy) : uiText("admin.school_admin.yearOpenSave",undefined,adminTextHy);
  delete $("yearFormSave").dataset.defaultLabel;
  $("yearFormNote").hidden = !prepares;
  $("yearFormNote").textContent = prepares ? uiText("admin.school_admin.yearPrepareNote",undefined,adminTextHy) : "";
  $("yearLabel").value = year?.label ?? ""; $("yearStart").value = year?.starts_on ?? ""; $("yearEnd").value = year?.ends_on ?? "";
  message("yearFormMessage", "");
  if (focus) $("yearLabel").focus();
}
const startYear = (year, undecided, button) => schoolAction(async (signedIn) => {
  setButtonBusy(button, true, uiText("admin.school_admin.starting",undefined,adminTextHy));
  let data, error;
  try {
    ({ data, error } = await invokeRateAware(supabase,"manage-school-academic-year", {
      body: { action: "start", schoolId: $("overviewSchool").value, yearId: year.id, undecided },
    }));
  } catch (requestError) { error = requestError; }
  if (!signedIn()) return;
  if (error || data?.year?.started !== true) {
    const text = await pupils.explain(error, uiText("admin.school_pupils.startFailed",undefined,adminTextHy));
    await pupils.reload();
    if (signedIn()) message("yearMessage", text, true);
    return;
  }
  await reloadAfterYearChange();
  if (signedIn()) message("yearMessage", uiText("admin.school_admin.yearStarted",{year:String(year.label)},adminTextHy));
});

// The yearly report of the region, only for an admin the platform has allowed to see it.
// Most admins have no such permission, so neither its absence nor a failed reading adds anything to the page.
async function loadRegionReport() {
  const version = ++regionReportVersion, schoolId = $("overviewSchool").value;
  $("regionReport").hidden = true;
  $("regionReportRows").replaceChildren();
  if (location.hash !== "#resultsPanel" || !schoolId) return;
  let report;
  try { report = (await invokeRateAware(supabase,"manage-school-academic-year", { body: { action: "region_report", schoolId } })).data; } catch { return; }
  if (version !== regionReportVersion || report?.access !== true) return;
  $("regionReportState").textContent = report.year ? reportPublished(report) : uiText("admin.regions.notPublished",undefined,adminTextHy);
  renderReportRows($("regionReportRows"), report.rows ?? []);
  $("regionReportNote").hidden = !report.year;
  $("regionReportAccess").textContent = uiText("admin.regions.accessUntil",{date:String(numericDate(report.expiresAt) ?? "—")},adminTextHy);
  $("regionReport").hidden = false;
}

async function reloadAfterYearChange() {
  await Promise.all([loadYears(), loadTeacherRoster(), loadSchoolAnalytics({ resetFilters: true })]);
}

async function loadSchool() {
  const schoolId = $("overviewSchool").value;
  pupils.setYears(schoolId, null);
  renderOverview();
  const [subjectsLoaded] = await Promise.all([
    loadTeacherSubjects(schoolId), loadYears(), pupils.loadOffers(), loadTeacherRoster(), loadSchoolAnalytics({ resetFilters: true }),
  ]);
  if (!subjectsLoaded && $("overviewSchool").value === schoolId)
    message("teacherMessage", uiText("admin.school_admin.page",undefined,adminTextHy), true);
}

// Old links to the invitation sections still land in the right place.
function followHash() {
  if (homeIsOpen()) { dashboardState.homeAsked.clear(); renderOverview(); }
  renderClassPage();
  void loadRegionReport();
  if (location.hash === "#teacherPanel") openInviteForm(true, true);
  if (location.hash === "#pupilsPanel") void pupils.open();
}

$("overviewSchool").addEventListener("change", async () => {
  dashboardState.allClasses = false;
  // A class belongs to one school, so another school opens with its results.
  if (classFromAddress(location.hash)) location.hash = "#resultsPanel";
  for (const id of ["teacherMessage", "teachersMessage", "yearMessage", "yearFormMessage", "pupilsMessage", "transfersMessage"]) message(id, "");
  $("teacherSearch").value = "";
  renderPendingInvites();
  void loadRegionReport();
  await loadSchool();
});
$("overviewRetry").addEventListener("click", async () => {
  const button = $("overviewRetry"), schoolId = $("overviewSchool").value;
  setButtonBusy(button, true, uiText("admin.school_admin.loadSchoolAnalytics.2",undefined,adminTextHy));
  try {
    await Promise.all([
      loadFailed("invitations", "") && loadPendingInvites(), loadFailed("years", schoolId) && loadYears(),
      loadFailed("teachers", schoolId) && loadTeacherRoster(),
      loadFailed("results", schoolId) && loadSchoolAnalytics({ resetFilters: true }),
    ]);
  } finally { setButtonBusy(button, false, ""); }
});
$("overviewClassMore").addEventListener("click", () => {
  dashboardState.allClasses = true;
  renderOverview();
  $("overviewClassRows").children[6]?.querySelector("a")?.focus();
});
$("inviteTeacherBtn").addEventListener("click", () => openInviteForm(true, true));
$("closeInviteBtn").addEventListener("click", () => openInviteForm(false, true));
$("teacherSearch").addEventListener("input", filterTeachers);
window.addEventListener("hashchange", followHash);
$("refreshAnalyticsBtn").addEventListener("click", () => loadSchoolAnalytics());
$("analyticsYearFilter").addEventListener("change", () => {
  $("analyticsProgrammeFilter").value = "";
  $("analyticsClassFilter").value = "";
  $("analyticsReleaseFilter").value = ""; $("analyticsUnitFilter").value = "";
  loadSchoolAnalytics();
});
$("analyticsProgrammeFilter").addEventListener("change", () => {
  $("analyticsClassFilter").value = "";
  $("analyticsReleaseFilter").value = ""; $("analyticsUnitFilter").value = "";
  loadSchoolAnalytics();
});
$("analyticsArchivedClasses").addEventListener("change", () => {
  const selected=(dashboardState.analyticsOptions?.classes??[]).find(row=>row.id===$("analyticsClassFilter").value);
  if(!$("analyticsArchivedClasses").checked&&selected?.isActive===false){
    $("analyticsClassFilter").value="";$("analyticsReleaseFilter").value="";$("analyticsUnitFilter").value="";
  }
  loadSchoolAnalytics();
});
$("analyticsClassFilter").addEventListener("change", () => { $("analyticsReleaseFilter").value="";$("analyticsUnitFilter").value="";loadSchoolAnalytics(); });
$("analyticsReleaseFilter").addEventListener("change", () => { $("analyticsUnitFilter").value="";loadSchoolAnalytics(); });
$("analyticsUnitFilter").addEventListener("change", () => loadSchoolAnalytics());
$("yearForm").addEventListener("submit", (event) => schoolAction(async (signedIn) => {
  event.preventDefault();
  const form = event.currentTarget, button = form.querySelector("button[type=submit]"), schoolId = $("overviewSchool").value;
  const years = dashboardState.years.get(schoolId) ?? [];
  // While a year is running, or before the first day, the next one is only prepared. It starts when the school says so.
  const prepares = Boolean(editedYear || runningYear(years) || (years.some((year) => year.status === "active") && $("yearStart").value > today()));
  setButtonBusy(button, true, prepares ? uiText("admin.school_pupils.saving",undefined,adminTextHy) : uiText("admin.school_admin.page.2",undefined,adminTextHy));
  message("yearFormMessage", "");
  let data, error;
  try {
    ({ data, error } = await invokeRateAware(supabase,"manage-school-academic-year", {
      body: {
        action: prepares ? "prepare" : "create", schoolId, ...(editedYear ? { yearId: editedYear.id } : {}),
        label: $("yearLabel").value.trim(), startsOn: $("yearStart").value, endsOn: $("yearEnd").value,
      },
    }));
  } catch (requestError) {
    error = requestError;
  }
  // The service explains a refusal in the response body, which arrives with the error.
  if (!signedIn()) return;
  const refusal = error ? await functionErrorCode(error) : data?.error;
  setButtonBusy(button, false, uiText("admin.school_admin.page.2",undefined,adminTextHy));
  if (error || !data?.yearId) {
    message("yearFormMessage", (rateLimitMessage(error) ?? (refusal === "school_year_overlap"
      ? uiText("admin.school_admin.page.3",undefined,adminTextHy)
      : refusal === "school_year_label_taken" ? uiText("admin.school_admin.yearLabelTaken",undefined,adminTextHy)
      : prepares ? uiText("admin.school_admin.yearPrepareFailed",undefined,adminTextHy)
      : uiText("admin.school_admin.page.4",undefined,adminTextHy))), true);
    return;
  }
  form.reset();
  await reloadAfterYearChange();
  if (!signedIn()) return;
  message("yearMessage", prepares ? uiText("admin.school_admin.yearPrepared",undefined,adminTextHy) : uiText("admin.school_admin.page.5",undefined,adminTextHy));
}));

$("refreshTeachersBtn").addEventListener("click", loadTeacherRoster);
$("refreshYearsBtn").addEventListener("click", loadYears);
$("refreshInvitesBtn").addEventListener("click", loadPendingInvites);
$("teacherForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  await invite("teacher", {
    schoolId: $("overviewSchool").value,
    subjectId: $("teacherSubject").value,
    email: $("teacherEmail").value.trim(),
  }, "teacherMessage", event.currentTarget);
});
supabase.auth.onAuthStateChange((event) => {
  if (event !== "SIGNED_OUT") return;
  ++analyticsLoadVersion; ++teacherRosterLoadVersion; ++yearLoadVersion; ++inviteLoadVersion; ++subjectLoadVersion; ++regionReportVersion;
  ++accountVersion;
  dashboardState.results.clear(); dashboardState.teachers.clear(); dashboardState.shownResults = null;
  dashboardState.classTeachers.clear(); dashboardState.rosters.clear(); dashboardState.homeAsked.clear();
  pupils.clear(); editYear(null);
  // Nothing about the school stays on the page after sign-out.
  $("regionReport").hidden = true;
  for (const id of ["regionReportRows", "analyticsEvidenceGroups", "analyticsResults", "teacherRoster", "teacherArchive", "pendingInvites",
    "overviewTodoList", "overviewStepList", "overviewWeeks", "overviewClassRows", "classTeachers", "classWeeks", "classChapters", "yearList", "yearArchive", "overviewSchool",
    "analyticsYearFilter", "analyticsProgrammeFilter", "analyticsClassFilter", "analyticsReleaseFilter", "analyticsUnitFilter"]) $(id).replaceChildren();
  for (const id of ["overviewTitle", "overviewSchoolCode", "analyticsScope", "overviewYear", "overviewYearNote", "overviewActive", "overviewActiveNote", "overviewPupils", "classTitle", "classScope", "classActiveTitle", "classMessage"]) $(id).textContent = "";
  for (const id of ["overviewPanel", "teachersPanel", "pupilsPanel", "resultsPanel", "classPanel", "yearPanel", "schoolSwitch"]) $(id).classList.add("hidden");
});
$("signOutBtn").addEventListener("click", async () => {
  await signOutAccount(supabase, { redirect: "./account-access" });
});

const { data: sessionData } = await supabase.auth.getSession();
const id = sessionData.session?.user?.id;
const { data: profile } = id ? await supabase.from("profiles")
  .select("role,account_status").eq("id", id).maybeSingle() : { data: null };
$("loading").classList.add("hidden");

if (profile?.account_status !== "active" || !["admin", "school_admin"].includes(profile?.role)) {
  $("denied").classList.remove("hidden");
} else {
  $("accountAccessLink").classList.add("hidden");
  $("signOutBtn").classList.remove("hidden");

  if (profile.role === "admin") {
    const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    // The platform's own pages hold the schools and their invitations; old links to this page still arrive there.
    location.replace(assurance?.currentLevel !== "aal2" ? "./admin-security.html"
      : location.hash === "#pendingPanel" ? "./admin.html#invitesPanel" : "./admin.html#schoolsSection");
  }

  if (profile.role === "school_admin") {
    const { data: schools, error: schoolError } = await supabase.from("schools")
      .select("id,name,school_code").order("name");

    if (schoolError || !schools?.length) {
      $("denied").classList.remove("hidden");
    } else {
      dashboardState.schools = schools;
      for (const school of schools) $("overviewSchool").add(new Option(school.name, school.id));
      // One choice of school serves every section, and only when there is a choice.
      $("schoolSwitch").classList.toggle("hidden", schools.length < 2);
      $("staffHeader").classList.add("hidden");
      for (const id of ["overviewPanel", "teachersPanel", "pupilsPanel", "resultsPanel", "classPanel", "yearPanel"]) $(id).classList.remove("hidden");
      followHash();
      void loadPendingInvites();
      await loadSchool();
    }
  }
}
