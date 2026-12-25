import {uiText} from './interface-locale.mjs';
import {adminTextHy} from './admin-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {appendClassHistory} from './class-history.mjs';
import { schoolMembershipLabel, schoolMembershipStatus } from "./school-membership-status.js";
import { signOutAccount } from './account-signout.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);

let live = true;
let loadVersion = 0;
let current = null;

function message(text, error = false) {
  const element = $("detailMessage");
  element.textContent = text;
  element.classList.toggle("is-error", error);
  element.classList.toggle("is-success", Boolean(text) && !error);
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

function showDenied(text, retry = false) {
  $("loading").classList.add("hidden");
  $("teacherDetailPanel").classList.add("hidden");
  $("deniedMessage").textContent = text;
  $("retryTeacherBtn").hidden = !retry;
  $("denied").classList.remove("hidden");
}

function appendSubjects(teacher) {
  const container = $("teacherSubjects");
  container.replaceChildren();
  const subjects = Array.isArray(teacher.subjects) ? teacher.subjects : [];
  if (!subjects.length) {
    const empty = document.createElement("p");
    empty.className = "sa-muted";
    empty.textContent = uiText("admin.school_teacher.appendSubjects",undefined,adminTextHy);
    container.append(empty);
    return;
  }
  const list = document.createElement("ul");
  list.className = "sa-invites";
  for (const subject of subjects) list.append(subjectRow(teacher, subject));
  container.append(list);
  if (teacher.status === "active" && subjects.some((subject) => subject.openClasses > 0)) {
    const help = document.createElement("p");
    help.className = "sa-muted";
    help.textContent = uiText("admin.school_teacher.removeHelp",undefined,adminTextHy);
    container.append(help);
  }
}

// The service refuses to remove a subject that an open class still needs, so no button is shown for it.
function subjectRow(teacher, subject) {
  const row = document.createElement("li"), main = document.createElement("div"), name = document.createElement("strong"), detail = document.createElement("span");
  row.dataset.testid = "teacher-subject-row";
  name.textContent = subject.name || uiText("admin.school_teacher.appendSubjects.2",undefined,adminTextHy);
  main.append(name);
  if (Number.isInteger(subject.openClasses)) {
    detail.textContent = subject.openClasses ? uiText("admin.school_teacher.openClasses",{count:String(subject.openClasses)},adminTextHy)
      : uiText("admin.school_teacher.noOpenClass",undefined,adminTextHy);
    main.append(detail);
  }
  row.append(main);
  if (teacher.status === "active" && subject.authorizationId && subject.openClasses === 0) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ghost sa-link danger-ghost";
    button.textContent = uiText("admin.school_teacher.remove",undefined,adminTextHy);
    button.setAttribute("aria-label", uiText("admin.school_teacher.removeLabel",{subject:String(name.textContent)},adminTextHy));
    button.addEventListener("click", () => removeSubject(subject, name.textContent, button));
    row.append(button);
  }
  return row;
}

async function removeSubject(subject, name, button) {
  if (!window.confirm(uiText("admin.school_teacher.removeConfirm",{subject:String(name)},adminTextHy))) return;
  setButtonBusy(button, true, uiText("admin.school_teacher.removing",undefined,adminTextHy));
  const { data, error } = await read("manage-teacher-subject", { action: "revoke", authorizationId: subject.authorizationId });
  if (!live) return;
  if (!error && data?.revoked === true) {
    await loadTeacher();
    if (live) message(uiText("admin.school_teacher.removed",{subject:String(name)},adminTextHy));
    return;
  }
  setButtonBusy(button, false, "");
  if (!rateLimitMessage(error) && await functionErrorCode(error) === "teacher_subject_in_use") {
    await loadTeacher();
    if (live) message(uiText("admin.school_teacher.removeInUse",undefined,adminTextHy), true);
    return;
  }
  message(rateLimitMessage(error) ?? uiText("admin.school_teacher.removeFailed",undefined,adminTextHy), true);
}

function studentRoster(klass) {
  if (!klass.students?.length) {
    const empty = document.createElement("p");
    empty.className = "teacher-class-empty sa-muted";
    empty.textContent = klass.students ? uiText("admin.school_teacher.studentRoster",undefined,adminTextHy)
      : klass.formerTeacher ? uiText("admin.school_teacher.studentsWithActive",undefined,adminTextHy)
        : uiText("admin.school_teacher.studentsNotLoaded",undefined,adminTextHy);
    return empty;
  }
  const list = document.createElement("ul");
  list.className = "teacher-student-roster";
  for (const student of klass.students) {
    const item = document.createElement("li");
    const name = document.createElement("strong");
    name.textContent = student.displayName || uiText("admin.admin.roleLabel.3",undefined,adminTextHy);
    const email = document.createElement("span");
    email.textContent = student.email || uiText("admin.school_teacher.studentRoster.2",undefined,adminTextHy);
    item.append(name, email);
    list.append(item);
  }
  return list;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

// The button is offered only for a class that the service says can be handed over.
function handOverBox(klass, teacher, schoolId) {
  const box = element("div", "", "teacher-class-handover"), button = element("button", uiText("admin.school_teacher.handOver",undefined,adminTextHy), "ghost sa-link");
  box.dataset.testid = "class-handover";
  button.type = "button";
  button.setAttribute("aria-label", uiText("admin.school_teacher.handOverLabel",{ name: String(klass.name) },adminTextHy));
  button.addEventListener("click", () => openHandOver(box, button, klass, teacher, schoolId));
  box.append(button);
  return box;
}

async function openHandOver(box, button, klass, teacher, schoolId, notice = "") {
  setButtonBusy(button, true, uiText("admin.school_admin.loadPendingInvites",undefined,adminTextHy));
  const { data, error } = await read("manage-school-teacher", { action: "preview_handover", schoolId, assignmentId: klass.assignmentId });
  setButtonBusy(button, false, "");
  if (!live || !box.isConnected) return;
  const preview = data?.handover;
  if (error || !preview?.revision || !Array.isArray(preview.teachers))
    return message(rateLimitMessage(error) ?? uiText("admin.school_teacher.handOverFailed",undefined,adminTextHy), true);
  message("");
  const form = element("form", "", "teacher-class-handover-form");
  const heading = element("h3", uiText("admin.school_teacher.handOverTitle",{ name: String(klass.name) },adminTextHy));
  heading.tabIndex = -1;
  const status = element("p", notice, "message is-error");
  status.setAttribute("role", "status");
  const cancel = element("button", uiText("admin.school_teacher.handOverCancel",undefined,adminTextHy), "ghost");
  cancel.type = "button";
  cancel.addEventListener("click", () => { form.remove(); button.hidden = false; button.focus(); });
  const actions = element("div", "", "sa-actions");
  form.append(heading, status);
  if (!preview.teachers.length) {
    form.append(element("p", uiText("admin.school_teacher.handOverNobody",undefined,adminTextHy)));
    actions.append(cancel);
  } else {
    const label = element("label", "", "form-field"), select = element("select"), confirm = element("button", uiText("admin.school_teacher.handOverConfirm",undefined,adminTextHy));
    select.required = true;
    const same = (row) => preview.teachers.filter((item) => item.displayName === row.displayName).length > 1;
    select.append(new Option(uiText("admin.school_teacher.handOverChoose",undefined,adminTextHy), ""), ...preview.teachers.map((row) => new Option(
      row.displayName ? (same(row) && row.email ? `${row.displayName} · ${row.email}` : row.displayName) : row.email || uiText("roles.teacher"), row.membershipId)));
    label.append(element("span", uiText("admin.school_teacher.handOverTo",undefined,adminTextHy)), select);
    const effects = element("ul", "", "teacher-class-effects");
    effects.append(element("li", uiText("admin.school_teacher.handOverStudents",undefined,adminTextHy)), element("li", uiText("admin.school_teacher.handOverNew",undefined,adminTextHy)),
      element("li", uiText("admin.school_teacher.handOverOld",{ teacher: String(teacher.displayName || uiText("roles.teacher")) },adminTextHy)));
    if (preview.unusedInvitations || preview.unusedJoinCodes) effects.append(element("li",
      uiText("admin.school_teacher.handOverCredentials",{ invitations: String(preview.unusedInvitations), codes: String(preview.unusedJoinCodes) },adminTextHy)));
    confirm.type = "submit";
    actions.append(confirm, cancel);
    form.append(label, effects);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (confirm.disabled || !select.value) return;
      const chosen = select.selectedOptions[0].textContent;
      status.textContent = "";
      select.disabled = cancel.disabled = true;
      setButtonBusy(confirm, true, uiText("admin.school_teacher.handingOver",undefined,adminTextHy));
      const result = await read("manage-school-teacher", { action: "hand_over", schoolId, assignmentId: klass.assignmentId,
        toMembershipId: select.value, revision: preview.revision });
      if (!live) return;
      if (!result.error && result.data?.handover?.handedOver === true) {
        await loadTeacher();
        if (live) message(uiText("admin.school_teacher.handedOver",{ name: String(klass.name), teacher: String(chosen) },adminTextHy));
        return;
      }
      const code = rateLimitMessage(result.error) ? "" : await functionErrorCode(result.error);
      if (!live) return;
      // Show the class as it is now, then let the admin decide again.
      if (["class_handover_preview_changed", "class_handover_teacher_unavailable"].includes(code)) {
        form.remove();
        button.hidden = false;
        return openHandOver(box, button, klass, teacher, schoolId, code.endsWith("changed") ? uiText("admin.school_teacher.handOverChanged",undefined,adminTextHy) : uiText("admin.school_teacher.handOverTeacherGone",undefined,adminTextHy));
      }
      select.disabled = cancel.disabled = false;
      setButtonBusy(confirm, false, "");
      status.textContent = rateLimitMessage(result.error) ?? uiText("admin.school_teacher.handOverFailed",undefined,adminTextHy);
    });
  }
  form.append(actions);
  button.hidden = true;
  box.append(form);
  heading.focus();
}

function classAccordion(klass, teacher, schoolId) {
  const details = document.createElement("details");
  details.className = "teacher-class-accordion";
  const summary = document.createElement("summary");
  const title = document.createElement("span");
  title.className = "teacher-class-title";
  const name = document.createElement("strong");
  name.textContent = klass.name || uiText("home.class.kicker");
  const context = document.createElement("span");
  context.textContent = [klass.grade?.label, klass.subject?.name, klass.academicYear]
    .filter(Boolean).join(" · ") || uiText("admin.school_teacher.classAccordion",undefined,adminTextHy);
  title.append(name, context);
  const count = document.createElement("span");
  count.className = "teacher-class-count";
  count.textContent = klass.students ? uiText("admin.school_teacher.classAccordion.2",{value1:String(klass.students.length)},adminTextHy) : "";
  summary.append(title, count);
  details.append(summary, studentRoster(klass));
  if (klass.canHandOver && klass.assignmentId && ["active", "archived"].includes(teacher.status)) details.append(handOverBox(klass, teacher, schoolId));
  return details;
}

function renderTeacher(school, teacher) {
  $("teacherName").textContent = teacher.displayName || uiText("roles.teacher");
  $("teacherEmail").textContent = teacher.email || uiText("admin.school_teacher.studentRoster.2",undefined,adminTextHy);
  $("teacherStatus").textContent = teacher.accountStatus && teacher.accountStatus !== "active"
    ? (teacher.accountStatus === "suspended" ? uiText("admin.school_admin.teacherCard.3",undefined,adminTextHy) : uiText("admin.school_admin.teacherCard.5",undefined,adminTextHy))
    : schoolMembershipLabel(teacher.status ?? "active");
  appendSubjects(teacher);
  const classes = $("teacherClasses");
  classes.replaceChildren();
  const active = (teacher.classes ?? []).filter((klass) => klass.isActive !== false).length;
  $("teacherClassCount").textContent = `· ${active}`;
  if (!active) {
    const empty = document.createElement("p");
    empty.className = "sa-muted";
    empty.textContent = uiText("admin.school_teacher.renderTeacher",undefined,adminTextHy);
    classes.append(empty);
  }
  appendClassHistory(classes, teacher.classes ?? [], rows => {
    const group=document.createElement('div');
    for(const klass of rows)group.append(classAccordion(klass, teacher, school.id));
    return group;
  });
  renderAccess(teacher, school.id);
  $("loading").classList.add("hidden");
  $("denied").classList.add("hidden");
  $("teacherDetailPanel").classList.remove("hidden");
}

function accessAction(titleText, detail, className, run) {
  const box = document.createElement("div"), title = document.createElement("strong"), text = document.createElement("p"), button = document.createElement("button");
  title.textContent = titleText;
  text.className = "sa-muted";
  text.textContent = detail;
  button.type = "button";
  button.className = className;
  button.textContent = titleText;
  button.addEventListener("click", () => run(button));
  box.append(title, text, button);
  return box;
}

// Only this page changes a teacher's access to the school; the list only leads here.
function renderAccess(teacher, schoolId) {
  const actions = $("teacherAccessActions"), status = teacher.status;
  actions.replaceChildren();
  $("teacherAccess").hidden = !["active", "archived"].includes(status);
  if ($("teacherAccess").hidden) return;
  if (status === "active") actions.append(accessAction(uiText("admin.admin.actionButtons.4",undefined,adminTextHy),
    uiText("admin.school_teacher.archiveDetail",undefined,adminTextHy), "ghost danger-ghost",
    (button) => changeArchive(teacher, schoolId, false, button)));
  else {
    const restore = accessAction(uiText("admin.admin.actionButtons.7",undefined,adminTextHy),
      teacher.accountStatus === "active" ? uiText("admin.school_teacher.restoreDetail",undefined,adminTextHy) : uiText("admin.school_admin.teacherCard.6",undefined,adminTextHy),
      "ghost", (button) => changeArchive(teacher, schoolId, true, button));
    restore.querySelector("button").disabled = teacher.accountStatus !== "active";
    actions.append(restore);
  }
  actions.append(accessAction(uiText("admin.school_admin.teacherCard.14",undefined,adminTextHy),
    uiText("admin.school_teacher.offboardDetail",undefined,adminTextHy), "ghost danger-ghost",
    (button) => offboardTeacher(teacher, schoolId, button)));
}

async function changeArchive(teacher, schoolId, archived, button) {
  const openClasses = teacher.classes.filter((klass) => klass.canHandOver).length;
  if (!archived && !window.confirm(uiText("admin.school_admin.teacherCard.7",undefined,adminTextHy)
    + (openClasses ? uiText("admin.school_teacher.archiveOpen",{ count: String(openClasses) },adminTextHy) : ""))) return;
  setButtonBusy(button, true, archived ? uiText("admin.school_admin.teacherCard.8",undefined,adminTextHy) : uiText("admin.school_admin.teacherCard.9",undefined,adminTextHy));
  let data, error;
  try {
    ({ data, error } = await invokeRateAware(supabase,"manage-school-teacher", {
      body: { action: archived ? "restore" : "archive", schoolId, membershipId: teacher.membershipId },
    }));
  } catch (requestError) {
    error = requestError;
  }
  if (!live) return;
  if (error || data?.updated !== true) {
    setButtonBusy(button, false, "");
    return message(rateLimitMessage(error) ?? (archived
      ? uiText("admin.school_admin.teacherCard.10",undefined,adminTextHy)
      : uiText("admin.school_admin.teacherCard.11",undefined,adminTextHy)), true);
  }
  await loadTeacher();
  if (live) message(archived
    ? uiText("admin.school_admin.teacherCard.12",undefined,adminTextHy)
    : uiText("admin.school_admin.teacherCard.13",undefined,adminTextHy));
}

async function offboardTeacher(teacher, schoolId, button) {
  setButtonBusy(button, true, uiText("admin.school_admin.offboardTeacher",undefined,adminTextHy));
  try {
    const body = { schoolId, membershipId: teacher.membershipId, reason: "administrative" };
    const preview = await invokeRateAware(supabase,"manage-school-teacher", {
      body: { ...body, action: "preview_offboard" },
    });
    const impact = preview.data?.offboarding;
    if (preview.error || !impact?.revision) throw (rateLimitMessage(preview.error) ? preview.error : (new Error("preview_failed")));
    if (!live) return;
    if (impact.openClasses > 0)
      return message(uiText("admin.school_teacher.offboardOpen",{count:String(impact.openClasses)},adminTextHy), true);
    const confirmed = window.confirm(
      uiText("admin.school_admin.confirmed.2",{value1:String(teacher.displayName || uiText("admin.school_admin.confirmed",undefined,adminTextHy))},adminTextHy)
      + uiText("admin.school_admin.confirmed.3",{value1:String(impact.activeAssignments),value2:String(impact.activeSubjectGrants)},adminTextHy)
      + uiText("admin.school_admin.confirmed.4",{value1:String(impact.unusedInvitations),value2:String(impact.unusedJoinCodes)},adminTextHy)
      + uiText("admin.school_admin.confirmed.5",undefined,adminTextHy),
    );
    if (!confirmed || !live) return;
    setButtonBusy(button, true, uiText("admin.school_admin.offboardTeacher.2",undefined,adminTextHy));
    const result = await invokeRateAware(supabase,"manage-school-teacher", {
      body: { ...body, action: "offboard", revision: impact.revision },
    });
    if (result.error || result.data?.offboarding?.ended !== true) {
      if (rateLimitMessage(result.error)) throw result.error;
      const code = result.data?.error ?? await functionErrorCode(result.error);
      if (["teacher_offboarding_preview_changed", "teacher_has_open_classes"].includes(code))
        return message(uiText("admin.school_admin.offboardTeacher.3",undefined,adminTextHy), true);
      throw new Error("offboarding_failed");
    }
    await loadTeacher();
    if (live) message(uiText("admin.school_admin.offboardTeacher.4",undefined,adminTextHy));
  } catch (rateError) {
    if (live) message(rateLimitMessage(rateError) ?? uiText("admin.school_admin.offboardTeacher.5",undefined,adminTextHy), true);
  } finally {
    setButtonBusy(button, false, "");
  }
}

// The two school reads describe the same teacher: the roster knows the membership, every status
// and whether a class's year is still open; the overview adds the students of each class.
function mergeTeacher(row, overview) {
  const year = (klass) => klass.academicYear ?? "";
  const same = (a, b) => a.name === b.name && a.subjectName === b.subject?.name && year(a) === year(b);
  const roster = row.classes ?? [];
  const classes = overview ? (overview.classes ?? []).map((klass) => {
    // Two classes can share a name, so match the class itself where the roster names it.
    const matches = roster.filter((item) => item.classId ? item.classId === klass.id : same(item, klass));
    const { assignmentId, canHandOver } = matches.length === 1 ? matches[0] : {};
    return { ...klass, assignmentId, canHandOver, isActive: klass.isActive !== false && (!matches.length || matches.some((item) => item.isActive)) };
  }) : roster.map((klass) => ({ name: klass.name, isActive: klass.isActive, academicYear: klass.academicYear,
    assignmentId: klass.assignmentId, canHandOver: klass.canHandOver,
    subject: { name: klass.subjectName }, students: null, formerTeacher: row.membership_status !== "active" }));
  return {
    membershipId: row.membership_id, displayName: row.display_name, email: row.email,
    status: schoolMembershipStatus(row.membership_status).key, accountStatus: row.account_status,
    subjects: (row.subjects ?? []).map(({ nameHy, authorizationId, openClasses }) => ({ name: nameHy, authorizationId, openClasses,
      id: overview?.subjects?.find((subject) => subject.name === nameHy)?.id })), classes,
  };
}

function renderSubjectForm(teacher, options) {
  const form = $("subjectForm"), select = $("subjectSelect"), names = new Set(teacher.subjects.map((subject) => subject.name));
  const available = teacher.status === "active" && Array.isArray(options)
    ? options.filter((subject) => !names.has(subject.nameHy) && !teacher.subjects.some((held) => held.id === subject.id)) : [];
  select.replaceChildren(...available.map((subject) => new Option(subject.nameHy || subject.code, subject.id)));
  form.hidden = !available.length;
}

async function read(name, body) {
  try { return await invokeRateAware(supabase, name, { body }); }
  catch (error) { return { data: null, error }; }
}

async function loadTeacher() {
  const version = ++loadVersion;
  const params = new URLSearchParams(location.search);
  const schoolId = params.get("school"), membershipId = params.get("membership");
  if (!schoolId || !membershipId) return showDenied(uiText("admin.school_teacher.page.2",undefined,adminTextHy));
  const [roster, overview, options] = await Promise.all([
    read("get-school-teachers", { schoolId }),
    read("get-school-admin-overview", {}),
    read("get-school-subject-options", { schoolId }),
  ]);
  if (!live || version !== loadVersion) return;
  if (roster.error || !Array.isArray(roster.data?.teachers)) {
    const refused = [401, 403].includes(roster.error?.context?.status);
    return showDenied(rateLimitMessage(roster.error) ?? (refused ? uiText("admin.school_teacher.page.3",undefined,adminTextHy)
      : uiText("admin.school_teacher.notLoaded",undefined,adminTextHy)), !refused);
  }
  const row = roster.data.teachers.find((item) => item.membership_id === membershipId);
  if (!row) return showDenied(uiText("admin.school_teacher.page.3",undefined,adminTextHy));
  const detail = overview.data?.schools?.find((item) => item.id === schoolId)?.teachers?.find((item) => item.membershipId === membershipId);
  const teacher = mergeTeacher(row, detail);
  current = { teacher, schoolId };
  renderTeacher({ id: schoolId }, teacher);
  renderSubjectForm(teacher, options.data?.subjects);
  message(teacher.classes.length && !detail && teacher.status === "active"
    ? uiText("admin.school_teacher.studentsNotLoaded",undefined,adminTextHy) : "", true);
}

$("subjectForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button"), select = $("subjectSelect");
  const subject = select.selectedOptions[0];
  if (!subject || !current) return;
  // The subject lets the teacher open classes at once, so ask before giving it.
  if (!window.confirm(uiText("admin.school_teacher.addConfirm",{subject:String(subject.textContent)},adminTextHy))) return;
  const name = subject.textContent;
  setButtonBusy(button, true, uiText("admin.school_teacher.adding",undefined,adminTextHy));
  const { data, error } = await read("manage-teacher-subject", {
    action: "grant", membershipId: current.teacher.membershipId, subjectId: subject.value,
  });
  setButtonBusy(button, false, "");
  if (!live) return;
  if (error || !data?.authorizationId)
    return message(rateLimitMessage(error) ?? uiText("admin.school_teacher.addFailed",undefined,adminTextHy), true);
  await loadTeacher();
  if (live) message(uiText("admin.school_teacher.added",{subject:String(name)},adminTextHy));
});
$("retryTeacherBtn").addEventListener("click", async () => {
  const button = $("retryTeacherBtn");
  setButtonBusy(button, true, uiText("admin.school_admin.loadPendingInvites",undefined,adminTextHy));
  await loadTeacher();
  setButtonBusy(button, false, "");
});
$("signOutBtn").addEventListener("click", async () => {
  await signOutAccount(supabase, { redirect: "./account-access" });
});
supabase.auth.onAuthStateChange((event) => {
  if (event !== "SIGNED_OUT") return;
  live = false;
  ++loadVersion;
  current = null;
  for (const id of ["teacherSubjects", "teacherClasses", "teacherAccessActions"]) $(id).replaceChildren();
  for (const id of ["teacherName", "teacherEmail", "teacherStatus", "teacherClassCount"]) $(id).textContent = "";
  $("teacherDetailPanel").classList.add("hidden");
});

const { data: auth } = await supabase.auth.getUser();
const userId = auth.user?.id;
const { data: profile } = userId ? await supabase.from("profiles")
  .select("role,account_status").eq("id", userId).maybeSingle() : { data: null };

if (profile?.account_status !== "active" || profile?.role !== "school_admin") {
  showDenied(uiText("admin.school_teacher.page",undefined,adminTextHy));
} else {
  $("accountAccessLink").classList.add("hidden");
  $("signOutBtn").classList.remove("hidden");
  $("staffHeader").classList.add("hidden");
  await loadTeacher();
}
