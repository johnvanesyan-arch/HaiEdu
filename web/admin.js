import {uiText} from './interface-locale.mjs';
import {adminTextHy} from './admin-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {errorTextHy,ownErrorLabel} from './interface-errors.hy.mjs';
import {escapeHtml as esc,isSafeInternalHref} from './text-safety.mjs';
import {classHistoryMarkup} from './class-history.mjs';
import {erasurePresentation} from './task-privacy-view.mjs';
import { signOutAccount } from './account-signout.mjs';
import { mountSchoolAnalytics } from "./school-analytics-view.mjs";
import { createClient, createReadOnlyClient, accountSessionIdentity } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { schoolMembershipStatus } from "./school-membership-status.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
const pageSize = 20;
const viewBySection = {
  overviewSection: "overview",
  schoolsSection: "schools",
  accountsSection: "accounts",
  archiveSection: "archive",
  deletionsSection: "deletions",
  auditSection: "audit",
};
const sections = Object.keys(viewBySection);
let actor = null;
let currentView = "overview";
let schoolPage = 1;
let accountPage = 1;
let archivePage = 1;
let selectedSchoolId = null;
let accountCache = new Map();
const pendingDeletionIds=new Set();


function fmtDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("hy-AM");
}

function roleLabel(role) {
  return ({ admin:uiText("admin.admin.roleLabel",undefined,adminTextHy), content_admin:uiText("admin.admin.roleLabel.2",undefined,adminTextHy), school_admin:uiText("roles.schoolAdmin"), teacher:uiText("roles.teacher"), student:uiText("admin.admin.roleLabel.3",undefined,adminTextHy), parent:uiText("admin.admin.roleLabel.4",undefined,adminTextHy) })[role] || role || "—";
}

function statusLabel(status) {
  return ({ active:uiText("admin.admin.statusLabel",undefined,adminTextHy), suspended:uiText("admin.admin.statusLabel.2",undefined,adminTextHy), archived:uiText("admin.admin.statusLabel.3",undefined,adminTextHy), deletion_pending:uiText("admin.admin.statusLabel.4",undefined,adminTextHy), ended:uiText("admin.admin.statusLabel.5",undefined,adminTextHy), revoked:uiText("admin.admin.statusLabel.6",undefined,adminTextHy), pending:uiText("admin.admin.statusLabel.7",undefined,adminTextHy),processing:uiText("admin.admin.statusLabel.8",undefined,adminTextHy),completed:uiText("admin.admin.statusLabel.5",undefined,adminTextHy),rejected:uiText("admin.admin.statusLabel.9",undefined,adminTextHy),cancelled:uiText("admin.admin.statusLabel.6",undefined,adminTextHy) })[status] || status || "—";
}

function schoolStatusMarkup(user) {
  const membership = schoolMembershipStatus(user?.membershipStatus);
  const accountWarning = user?.accountStatus && user.accountStatus !== "active"
    ? `<span class="status-chip ${esc(user.accountStatus)}">${esc(uiText("admin.admin.accountWarning",undefined,adminTextHy))} ${esc(statusLabel(user.accountStatus))}</span>`
    : "";
  return `<div class="school-status-stack"><span class="status-chip school-${membership.key}">${esc(membership.label)}</span>${accountWarning}</div>`;
}

function displayUser(user) {
  if (!user) return "—";
  return user.displayName || user.email || uiText("admin.admin.displayUser",{value1:String(String(user.id || "").slice(0, 8))},adminTextHy);
}

function setMessage(text, bad = false) {
  const target = $("consoleMessage");
  if (!target) return;
  target.textContent = text || "";
  target.style.color = bad ? "#8a3342" : "#356246";
}

function friendlyError(error) {if(rateLimitMessage(error))return rateLimitMessage(error);
  const value = typeof error?.message === 'string' ? error.message : typeof error === 'string' ? error : '';
  const labels = {
    mfa_required: uiText("admin.admin.labels",undefined,adminTextHy),
    admin_required: uiText("admin.admin.labels.2",undefined,adminTextHy),
    last_active_admin_protected: uiText("admin.admin.labels.3",undefined,adminTextHy),
    last_active_school_admin_protected: uiText("admin.admin.labels.4",undefined,adminTextHy),
    master_admin_deletion_forbidden: uiText("admin.admin.labels.5",undefined,adminTextHy),
    cannot_change_own_role: uiText("admin.admin.labels.6",undefined,adminTextHy),
    cannot_change_own_status: uiText("admin.admin.labels.7",undefined,adminTextHy),
    account_type_immutable: uiText("admin.admin.labels.8",undefined,adminTextHy),
    institutional_role_change_forbidden: uiText("admin.admin.labels.9",undefined,adminTextHy),
    active_pristine_account_required: uiText("admin.admin.labels.10",undefined,adminTextHy),
    suspend_before_archiving: uiText("admin.admin.labels.11",undefined,adminTextHy),
    school_not_found: uiText("admin.admin.labels.12",undefined,adminTextHy),
    class_not_found: uiText("admin.admin.labels.13",undefined,adminTextHy),
    deletion_execution_started:uiText("admin.admin.labels.14",undefined,adminTextHy),
    deletion_client_update_required:uiText("admin.admin.labels.15",undefined,adminTextHy),
    task_privacy_storage_unavailable:uiText("admin.admin.labels.16",undefined,adminTextHy),
    task_privacy_unavailable:uiText("admin.admin.labels.17",undefined,adminTextHy),
    student_data_erasure_failed:uiText("admin.admin.labels.18",undefined,adminTextHy),
    auth_user_delete_failed:uiText("admin.admin.labels.19",undefined,adminTextHy),
    deletion_ban_failed:uiText("admin.admin.labels.20",undefined,adminTextHy),
  };
  return ownErrorLabel(labels,value) ?? errorTextHy.operationRetry;
}

async function invoke(name, body = {}) {
  const { data, error } = await invokeRateAware(supabase,name, { body });
  if (error) {if(rateLimitMessage(error))throw error;
    const response = error.context;
    const payload = response instanceof Response ? await response.json().catch(() => null) : null;
    const failure = new Error(payload?.error || data?.error || error.message);
    failure.detail = payload?.detail || data?.detail || "";
    throw failure;
  }
  if (data?.error) {if(rateLimitMessage(data?.error))throw data?.error;
    const failure = new Error(data.error);
    failure.detail = data.detail || "";
    throw failure;
  }
  return data;
}

function requestedView() {
  const section = window.location.hash.slice(1);
  return viewBySection[section] || "overview";
}

function showView(view) {
  currentView = view;
  for (const id of sections) {
    const section = $(id);
    if (section) section.hidden = viewBySection[id] !== view;
  }
}

function renderPager(targetId, page, total, onChange) {
  const target = $(targetId);
  const pages = Math.max(1, Math.ceil((total || 0) / pageSize));
  if (!target || pages <= 1) {
    if (target) target.innerHTML = "";
    return;
  }
  target.innerHTML = `<button type="button" class="ghost" data-prev ${page <= 1 ? "disabled" : ""}>${esc(uiText("admin.admin.renderPager",undefined,adminTextHy))}</button><span>${esc(uiText("admin.admin.renderPager.2",undefined,adminTextHy))} ${page} / ${pages}</span><button type="button" class="ghost" data-next ${page >= pages ? "disabled" : ""}>${esc(uiText("admin.admin.renderPager.3",undefined,adminTextHy))}</button>`;
  target.querySelector("[data-prev]")?.addEventListener("click", () => onChange(page - 1));
  target.querySelector("[data-next]")?.addEventListener("click", () => onChange(page + 1));
}

function cacheUsers(users = []) {
  for (const user of users) accountCache.set(user.id, user);
}

function actionButtons(user, compact = false) {
  if (!user || user.id === actor?.id) return `<span class="protected-note">${esc(uiText("admin.admin.actionButtons",undefined,adminTextHy))}</span>`;
  if (user.accountStatus === "active") return `<button class="secondary" data-action="suspend" data-user="${esc(user.id)}">${esc(uiText("admin.admin.actionButtons.2",undefined,adminTextHy))}</button>`;
  if (user.accountStatus === "suspended") return `<button data-action="activate" data-user="${esc(user.id)}">${esc(uiText("admin.admin.actionButtons.3",undefined,adminTextHy))}</button><button class="secondary" data-action="archive" data-user="${esc(user.id)}">${esc(uiText("admin.admin.actionButtons.4",undefined,adminTextHy))}</button>`;
  if (user.accountStatus === "archived") return `<button class="secondary" data-action="unarchive" data-user="${esc(user.id)}">${esc(uiText("admin.admin.actionButtons.7",undefined,adminTextHy))}</button>${user.role === "admin" ? `<span class="protected-note">${esc(uiText("admin.admin.actionButtons.6",undefined,adminTextHy))}</span>` : compact ? "" : `<span class="protected-note">${esc(uiText("admin.admin.actionButtons.5",undefined,adminTextHy))}</span>`}`;
  return `<span class="protected-note">${esc(uiText("admin.admin.actionButtons.8",undefined,adminTextHy))}</span>`;
}

function bindAccountActions(root = document) {
  root.querySelectorAll("button[data-action][data-user]").forEach((button) => {
    button.addEventListener("click", () => handleUserAction(button.dataset.action, button.dataset.user));
  });
}

function renderOverview(data) {
  actor = data.actor;
  const summary = data.summary || {};
  const cards = [
    [uiText("admin.admin.cards",undefined,adminTextHy), summary.activeSchools ?? 0],
    [uiText("admin.admin.cards.2",undefined,adminTextHy), summary.activeSchoolAdmins ?? 0],
    [uiText("admin.admin.cards.3",undefined,adminTextHy), summary.activeTeachers ?? 0],
    [uiText("admin.admin.cards.4",undefined,adminTextHy), summary.attentionCount ?? 0],
  ];
  $("stats").innerHTML = cards.map(([label, value]) => `<article class="card admin-stat"><span class="stat-label">${esc(label)}</span><strong>${esc(value)}</strong></article>`).join("");
  const attention = data.attention || [];
  $("attentionList").innerHTML = attention.length ? attention.map((item) => `<article class="admin-list-item ${esc(item.severity || "")}"><div><strong>${esc(item.label)}</strong><p class="subtle small">${esc(item.detail || "")}</p></div>${isSafeInternalHref(item.href,location.href) ? `<a class="text-link" href="${esc(item.href)}">${esc(uiText("admin.admin.renderOverview",undefined,adminTextHy))}</a>` : ""}</article>`).join("") : `<div class="admin-empty">${esc(uiText("admin.admin.renderOverview.2",undefined,adminTextHy))}</div>`;
  const recent = data.recentAudit || [];
  $("recentActivity").innerHTML = recent.length ? recent.map((event) => `<article class="admin-activity-item"><div><strong>${esc(event.action)}</strong><p class="subtle small">${esc(event.actorDisplayName || event.actorRole || uiText("admin.admin.renderOverview.3",undefined,adminTextHy))} · ${esc(event.targetDisplayName || event.targetType || "—")}</p></div><time class="admin-activity-time">${esc(fmtDate(event.createdAt))}</time></article>`).join("") : `<div class="admin-empty">${esc(uiText("admin.admin.renderOverview.4",undefined,adminTextHy))}</div>`;
}

function renderSchools(data) {
  actor = data.actor;
  const schools = data.schools || [];
  $("schoolDirectory").innerHTML = schools.length ? schools.map((school) => `<article class="school-card">
    <div><h3>${esc(school.name)}</h3><span class="school-code">${esc(school.schoolCode)}</span></div>
    <div class="school-metric"><span>${esc(uiText("admin.admin.renderSchools",undefined,adminTextHy))}</span><strong>${esc(school.adminCount)}</strong></div>
    <div class="school-metric"><span>${esc(uiText("nav.teachers"))}</span><strong>${esc(school.teacherCount)}</strong></div>
    <div class="school-metric"><span>${esc(uiText("admin.admin.renderSchools.2",undefined,adminTextHy))}</span><strong>${esc(school.studentCount)}</strong></div>
    <button type="button" class="ghost" data-open-school="${esc(school.id)}">${esc(uiText("admin.admin.renderSchools.3",undefined,adminTextHy))}</button>
  </article>`).join("") : `<div class="admin-empty">${esc(uiText("admin.admin.renderSchools.4",undefined,adminTextHy))}</div>`;
  $("schoolDirectory").querySelectorAll("[data-open-school]").forEach((button) => button.addEventListener("click", () => loadSchoolDetail(button.dataset.openSchool)));
  renderPager("schoolPager", data.page || 1, data.total || 0, (next) => { schoolPage = next; readView(loadSchools); });
}

function renderSchoolDetail(data) {
  const target = $("schoolDetail");
  const school = data.school;
  if (!school) { target.classList.add("hidden"); return; }
  cacheUsers([...(data.admins || []), ...(data.teachers || [])]);
  const admins = data.admins || [];
  const teachers = data.teachers || [];
  target.innerHTML = `<div class="school-detail-header">
    <div><span class="mode-kicker">${esc(uiText("admin.admin.renderSchoolDetail.5",undefined,adminTextHy))}</span><h3>${esc(school.name)}</h3><span class="school-code">${esc(school.schoolCode)}</span></div>
    <div class="school-detail-stats"><span>${esc(admins.length)} ${esc(uiText("admin.admin.renderSchoolDetail.6",undefined,adminTextHy))}</span><span>${esc(teachers.length)} ${esc(uiText("admin.admin.renderSchoolDetail.7",undefined,adminTextHy))}</span><span>${esc(data.classCount || 0)} ${esc(uiText("admin.admin.renderSchoolDetail.8",undefined,adminTextHy))}</span><span>${esc(data.studentCount || 0)} ${esc(uiText("admin.admin.renderSchoolDetail.9",undefined,adminTextHy))}</span></div>
  </div>
  <section class="school-branch"><div class="school-branch-heading"><h4>${esc(uiText("admin.admin.cards.2",undefined,adminTextHy))}</h4><span class="subtle small">${esc(uiText("admin.admin.renderSchoolDetail.10",undefined,adminTextHy))}</span></div>
    <div class="person-list">${admins.length ? admins.map((user) => `<article class="person-card"><div class="person-card-static"><div><span class="person-name">${esc(displayUser(user))}</span><div class="person-meta">${esc(user.email || uiText("admin.admin.renderSchoolDetail.2",undefined,adminTextHy))}</div></div>${schoolStatusMarkup(user)}<div class="admin-actions">${actionButtons(user, true)}</div></div></article>`).join("") : `<div class="admin-empty">${esc(uiText("admin.admin.renderSchoolDetail",undefined,adminTextHy))}</div>`}</div>
  </section>
  <section class="school-branch"><div class="school-branch-heading"><h4>${esc(uiText("admin.admin.renderSchoolDetail.11",undefined,adminTextHy))}</h4><span class="subtle small">${esc(uiText("admin.admin.renderSchoolDetail.12",undefined,adminTextHy))}</span></div>
    <div class="person-list">${teachers.length ? teachers.map((teacher) => `<details class="person-card"><summary><div><span class="person-name">${esc(displayUser(teacher))}</span><div class="person-meta">${esc(teacher.email || uiText("admin.admin.renderSchoolDetail.2",undefined,adminTextHy))} · ${esc((teacher.subjects || []).join(", ") || uiText("admin.admin.renderSchoolDetail.4",undefined,adminTextHy))}</div></div>${schoolStatusMarkup(teacher)}<div class="admin-actions">${actionButtons(teacher, true)}</div></summary><div class="class-assignment-list">${renderTeacherClasses(teacher.classes || [], school.id)}</div></details>`).join("") : `<div class="admin-empty">${esc(uiText("admin.admin.renderSchoolDetail.3",undefined,adminTextHy))}</div>`}</div>
  </section>`;
  target.classList.remove("hidden");
  bindAccountActions(target);
  target.querySelectorAll("[data-load-roster]").forEach((button) => button.addEventListener("click", () => loadClassStudents(button.dataset.school, button.dataset.loadRoster)));
  target.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderTeacherClasses(classes, schoolId) {
  if (!classes.length) return `<div class="admin-empty">${esc(uiText("admin.admin.renderTeacherClasses",undefined,adminTextHy))}</div>`;
  return classHistoryMarkup(classes,(klass) => `<div class="class-assignment"><strong>${esc(klass.name)}</strong><span>${esc(klass.gradeLabel || uiText("admin.admin.renderTeacherClasses.2",undefined,adminTextHy))}</span><span>${esc(klass.subjectName || uiText("admin.admin.renderSchoolDetail.4",undefined,adminTextHy))}</span><span>${esc(klass.academicYear || "")}</span><span>${esc(klass.studentCount || 0)} ${esc(uiText("admin.admin.renderSchoolDetail.9",undefined,adminTextHy))}</span><button type="button" class="ghost" data-load-roster="${esc(klass.id)}" data-school="${esc(schoolId)}">${esc(uiText("admin.admin.renderSchools.2",undefined,adminTextHy))}</button></div><div id="roster-${esc(klass.id)}"></div>`,{isActive:klass=>klass.active!==false});
}

function renderAccounts(data, archived = false) {
  actor = data.actor;
  const users = data.users || [];
  cacheUsers(users);
  const target = archived ? $("archiveRows") : $("userRows");
  target.innerHTML = users.length ? users.map((user) => archived ? `<tr>
    <td><strong>${esc(displayUser(user))}</strong><div class="subtle small">${esc(user.email || uiText("admin.admin.renderSchoolDetail.2",undefined,adminTextHy))}</div></td>
    <td><span class="role-chip">${esc(roleLabel(user.role))}</span></td>
    <td>${esc(fmtDate(user.statusChangedAt))}</td>
    <td><div class="admin-actions">${actionButtons(user)}</div></td>
  </tr>` : `<tr>
    <td><strong>${esc(displayUser(user))}</strong><div class="subtle small">${esc(user.email || uiText("admin.admin.renderSchoolDetail.2",undefined,adminTextHy))}</div></td>
    <td><span class="role-chip">${esc(roleLabel(user.role))}</span></td>
    <td><span class="status-chip ${esc(user.accountStatus)}">${esc(statusLabel(user.accountStatus))}</span></td>
    <td>${esc(fmtDate(user.lastSignInAt))}</td>
    <td><div class="admin-actions">${renderRoleEditor(user)}${actionButtons(user, true)}</div></td>
  </tr>`).join("") : `<tr><td colspan="${archived ? 4 : 5}" class="empty-row">${esc(uiText("admin.admin.renderAccounts",undefined,adminTextHy))}</td></tr>`;
  bindAccountActions(target);
  target.querySelectorAll("[data-set-role]").forEach((button) => button.addEventListener("click", () => handleUserAction("set_role", button.dataset.setRole)));
  renderPager(archived ? "archivePager" : "accountPager", data.page || 1, data.total || 0, (next) => {
    if (archived) { archivePage = next; readView(loadArchive); } else { accountPage = next; readView(loadAccounts); }
  });
}

function renderRoleEditor(user) {
  if (user.id === actor?.id || !["content_admin", "admin"].includes(user.role) || user.accountStatus !== "active") return "";
  const roles = ["content_admin", "admin"];
  const options = roles.map((role) => `<option value="${role}" ${role === user.role ? "selected" : ""}>${esc(roleLabel(role))}</option>`).join("");
  return `<select data-role-select="${esc(user.id)}" aria-label="${esc(uiText("admin.admin.renderRoleEditor",undefined,adminTextHy))}">${options}</select><button type="button" class="ghost" data-set-role="${esc(user.id)}">${esc(uiText("admin.admin.renderRoleEditor.2",undefined,adminTextHy))}</button>`;
}

function renderDeletionRequests(data) {
  actor = data.actor;
  cacheUsers(data.users || []);
  const requests = data.deletionRequests || [];
  $("deletionRows").innerHTML = requests.length ? requests.map((request) => {
    const user = accountCache.get(request.user_id);
    let actions = "—";
    if (request.status === "pending") actions = `<div class="admin-actions"><button data-delete-approve="${esc(request.id)}">${esc(uiText("admin.admin.renderDeletionRequests",undefined,adminTextHy))}</button><button class="secondary" data-delete-reject="${esc(request.id)}">${esc(uiText("admin.admin.renderDeletionRequests.2",undefined,adminTextHy))}</button></div>`;
    if (request.status === "processing") {const state=erasurePresentation(request);actions = `<div class="admin-actions"><button class="danger-btn" data-delete-execute="${esc(request.id)}" data-delete-started="${state.started}"${pendingDeletionIds.has(request.id)?' disabled':''}>${state.action}</button>${state.canReject?`<button class="secondary" data-delete-reject="${esc(request.id)}">${esc(uiText("admin.admin.renderDeletionRequests.3",undefined,adminTextHy))}</button>`:''}</div>`;}
    return `<tr><td><code>${esc(request.id.slice(0, 8))}</code></td><td>${esc(displayUser(user))}</td><td><span class="status-chip ${esc(request.status)}">${esc(statusLabel(request.status))}</span>${request.resolution_code ? `<div class="subtle small">${esc(request.resolution_code)}</div>` : ""}</td><td>${esc(fmtDate(request.requested_at))}</td><td>${actions}</td></tr>`;
  }).join("") : `<tr><td colspan="5" class="empty-row">${esc(uiText("admin.admin.renderDeletionRequests.4",undefined,adminTextHy))}</td></tr>`;
  $("deletionRows").querySelectorAll("[data-delete-approve]").forEach((button) => button.addEventListener("click", () => approveDeletion(button.dataset.deleteApprove)));
  $("deletionRows").querySelectorAll("[data-delete-execute]").forEach((button) => button.addEventListener("click", () => executeDeletion(button.dataset.deleteExecute,button.dataset.deleteStarted==='true')));
  $("deletionRows").querySelectorAll("[data-delete-reject]").forEach((button) => button.addEventListener("click", () => rejectDeletion(button.dataset.deleteReject)));
}

function renderAudit(data) {
  actor = data.actor;
  cacheUsers(data.users || []);
  const rows = data.auditEvents || [];
  $("auditRows").innerHTML = rows.length ? rows.map((event) => {
    const detail = Object.entries(event.details || {}).slice(0, 4).map(([key, value]) => `${key}: ${String(value)}`).join(" · ");
    const eventActor = accountCache.get(event.actor_user_id);
    const eventTarget = accountCache.get(event.target_user_id);
    return `<tr><td>${esc(fmtDate(event.created_at))}</td><td><strong>${esc(event.action)}</strong><div class="audit-meta">${esc(detail)}</div></td><td>${esc(eventActor ? displayUser(eventActor) : event.actor_role || "—")}</td><td>${esc(eventTarget ? displayUser(eventTarget) : event.target_key || event.target_type || "—")}</td><td>${esc(event.outcome)}</td></tr>`;
  }).join("") : `<tr><td colspan="5" class="empty-row">${esc(uiText("admin.admin.renderAudit",undefined,adminTextHy))}</td></tr>`;
}

async function ensureMfa(session) {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel(session.access_token);
  if (error) throw error;
  return data?.currentLevel === "aal2";
}

async function loadOverview(isCurrent = () => true) {
  setMessage(uiText("admin.admin.loadOverview",undefined,adminTextHy));
  const data = await invoke("get-admin-dashboard", { view: "overview" });
  if (!isCurrent()) return;
  renderOverview(data);
}

function readView(action) { const version = adminSessionEpoch; const current = () => version === adminSessionEpoch; void action(current).catch(error => { if (current()) setMessage(rateLimitMessage(error) ?? friendlyError(error), true); }); }

async function loadSchools(isCurrent = () => true) {
  setMessage(uiText("admin.admin.loadSchools",undefined,adminTextHy));
  const data = await invoke("get-admin-dashboard", { view: "schools", page: schoolPage, pageSize, search: $("schoolSearch").value.trim() });
  if (!isCurrent()) return;
  renderSchools(data);
}

let schoolDetailVersion=0, disposeSchoolAnalytics=()=>{};
async function loadSchoolDetail(schoolId) {
  const version=++schoolDetailVersion;
  disposeSchoolAnalytics();$("schoolDetail").replaceChildren();
  try {
    selectedSchoolId = schoolId;
    setMessage(uiText("admin.admin.loadSchoolDetail",undefined,adminTextHy));
    const data=await invoke("get-admin-dashboard", { view: "school_detail", schoolId });
    if(version!==schoolDetailVersion || selectedSchoolId!==schoolId)return;
    renderSchoolDetail(data);
    const root=document.createElement("section");root.className="card";$("schoolDetail").appendChild(root);
    disposeSchoolAnalytics=mountSchoolAnalytics(root,supabase,schoolId);
    setMessage("");
  } catch (error) { if(version===schoolDetailVersion)setMessage((rateLimitMessage(error) ?? (friendlyError(error))), true); }
}

async function loadClassStudents(schoolId, classId, page = 1) {
  const target = $(`roster-${classId}`);
  try {
    target.innerHTML = `<div class="student-roster">${esc(uiText("admin.admin.loadClassStudents",undefined,adminTextHy))}</div>`;
    const data = await invoke("get-admin-dashboard", { view: "class_students", schoolId, classId, page, pageSize });
    const students = data.students || [];
    target.innerHTML = `<div class="student-roster"><strong>${esc(data.className || uiText("home.class.kicker"))} ${esc(uiText("admin.admin.loadClassStudents.3",undefined,adminTextHy))}</strong><div class="student-roster-list">${students.length ? students.map((student) => `<div class="student-row"><strong>${esc(displayUser(student))}</strong><div class="subtle small">${esc(student.email || uiText("admin.admin.renderSchoolDetail.2",undefined,adminTextHy))}</div></div>`).join("") : `<span class="subtle">${esc(uiText("admin.admin.loadClassStudents.2",undefined,adminTextHy))}</span>`}</div><div class="admin-pager">${page > 1 ? `<button type="button" class="ghost" data-roster-page="${page - 1}">${esc(uiText("admin.admin.renderPager",undefined,adminTextHy))}</button>` : ""}${page * pageSize < (data.total || 0) ? `<button type="button" class="ghost" data-roster-page="${page + 1}">${esc(uiText("admin.admin.renderPager.3",undefined,adminTextHy))}</button>` : ""}</div></div>`;
    target.querySelectorAll("[data-roster-page]").forEach((button) => button.addEventListener("click", () => loadClassStudents(schoolId, classId, Number(button.dataset.rosterPage))));
  } catch (error) { target.innerHTML = `<div class="student-roster">${esc(friendlyError(error))}</div>`; }
}

async function loadAccounts(isCurrent = () => true) {
  setMessage(uiText("admin.admin.loadAccounts",undefined,adminTextHy));
  const data = await invoke("get-admin-dashboard", { view: "accounts", page: accountPage, pageSize, search: $("accountSearch").value.trim(), role: $("accountRole").value, status: $("accountStatus").value, archived: false });
  if (!isCurrent()) return;
  renderAccounts(data, false);
}

async function loadArchive(isCurrent = () => true) {
  setMessage(uiText("admin.admin.loadArchive",undefined,adminTextHy));
  const data = await invoke("get-admin-dashboard", { view: "accounts", page: archivePage, pageSize, search: $("archiveSearch").value.trim(), archived: true });
  if (!isCurrent()) return;
  renderAccounts(data, true);
}

async function loadDeletions(isCurrent=async()=>true) {
  setMessage(uiText("admin.admin.loadDeletions",undefined,adminTextHy));
  const data=await invoke("get-admin-dashboard", { view: "deletions" });
  if(await isCurrent())renderDeletionRequests(data);
  return data;
}

async function loadAudit(isCurrent = () => true) {
  setMessage(uiText("admin.admin.loadAudit",undefined,adminTextHy));
  const data = await invoke("get-admin-dashboard", { view: "audit" });
  if (!isCurrent()) return;
  renderAudit(data);
}

async function loadCurrentView(isCurrent) {
  const version = adminSessionEpoch;
  const current = typeof isCurrent === "function" ? isCurrent : () => version === adminSessionEpoch;
  if (!current()) return;
  try {
    showView(requestedView());
    const loaders = { overview:loadOverview, schools:loadSchools, accounts:loadAccounts, archive:loadArchive, deletions:loadDeletions, audit:loadAudit };
    await loaders[currentView](current);
    if (!current()) return;
    setMessage("");
  } catch (error) {
    if (!current()) return;
    if (String(error?.message) === "mfa_required") {
      $("console").classList.add("hidden");
      $("mfaPanel").classList.remove("hidden");
      return;
    }
    setMessage((rateLimitMessage(error) ?? (friendlyError(error))), true);
  }
}

async function handleUserAction(action, userId) {
  if (!userId) return;
  const user = accountCache.get(userId);
  try {
    if (action === "set_role") {
      const role = document.querySelector(`[data-role-select="${CSS.escape(userId)}"]`)?.value;
      if (!role || !confirm(uiText("admin.admin.handleUserAction",{value1:String(displayUser(user)),value2:String(roleLabel(role))},adminTextHy))) return;
      setMessage(uiText("admin.admin.handleUserAction.2",undefined,adminTextHy));
      await invoke("manage-admin-account", { action, targetUserId: userId, role });
    } else {
      const prompts = {
        suspend: uiText("admin.admin.prompts",{value1:String(displayUser(user))},adminTextHy),
        activate: uiText("admin.admin.prompts.2",{value1:String(displayUser(user))},adminTextHy),
        archive: uiText("admin.admin.prompts.3",{value1:String(displayUser(user))},adminTextHy),
        unarchive: uiText("admin.admin.prompts.4",{value1:String(displayUser(user))},adminTextHy),
      };
      if (!prompts[action] || !confirm(prompts[action])) return;
      setMessage(uiText("admin.admin.handleUserAction.3",undefined,adminTextHy));
      await invoke("manage-admin-account", { action, targetUserId: userId });
    }
    await loadCurrentView();
    if (selectedSchoolId && currentView === "schools") await loadSchoolDetail(selectedSchoolId);
    setMessage(uiText("admin.admin.handleUserAction.4",undefined,adminTextHy));
  } catch (error) { setMessage((rateLimitMessage(error) ?? (friendlyError(error))), true); }
}

async function approveDeletion(requestId) {
  if (!confirm(uiText("admin.admin.approveDeletion",undefined,adminTextHy))) return;
  try { await invoke("manage-admin-account", { action:"approve_deletion", requestId }); await loadDeletions(); setMessage(uiText("admin.admin.approveDeletion.2",undefined,adminTextHy)); }
  catch (error) { setMessage((rateLimitMessage(error) ?? (friendlyError(error))), true); }
}

async function executeDeletion(requestId,started=false) {
  if(pendingDeletionIds.has(requestId))return;
  if(!started){
    if (!confirm(uiText("admin.admin.executeDeletion",undefined,adminTextHy))) return;
    if(prompt(uiText("admin.admin.executeDeletion.2",undefined,adminTextHy), "")!=="DELETE")return;
  }
  pendingDeletionIds.add(requestId);const actorId=actor?.id;
  const current=async()=>{try{const r=await supabase.auth.getSession();return Boolean(!r.error&&actorId&&r.data?.session?.user?.id===actorId);}catch{return false;}};
  document.querySelectorAll('[data-delete-execute],[data-delete-reject]').forEach(b=>{if(b.dataset.deleteExecute===requestId||b.dataset.deleteReject===requestId)b.disabled=true;});
  try {
    if(!await current())return;
    const result=await invoke("manage-admin-account",{action:"execute_deletion",executionProtocol:"teacher-task-privacy-v1",requestId});
    if(!await current())return;
    await loadDeletions(current);
    if(!await current())return;
    setMessage(result.completed===false?(result.erasure?.retryAfterSeconds>0?uiText("admin.admin.executeDeletion.3",{value1:String(Math.ceil(result.erasure.retryAfterSeconds/60))},adminTextHy):uiText("admin.admin.executeDeletion.4",{value1:String(result.erasure?.pendingFiles??0)},adminTextHy)):uiText("admin.admin.executeDeletion.5",undefined,adminTextHy));
  } catch(error){if(await current()){
    const readback=await loadDeletions(current).catch(()=>null);
    if(await current()){
      const completed=readback?.deletionRequests?.some(r=>r.id===requestId&&r.status==='completed');
      setMessage((rateLimitMessage(error) ?? (completed?uiText("admin.admin.executeDeletion.5",undefined,adminTextHy):friendlyError(error))),!completed);
    }
  }}
  finally{pendingDeletionIds.delete(requestId);if(await current())document.querySelectorAll('[data-delete-execute],[data-delete-reject]').forEach(b=>{if(b.dataset.deleteExecute===requestId||b.dataset.deleteReject===requestId)b.disabled=false;});}
}

async function rejectDeletion(requestId) {
  const resolutionCode = prompt(uiText("admin.admin.resolutionCode",undefined,adminTextHy), "not_verified") || "not_verified";
  try { await invoke("manage-admin-account", { action:"reject_deletion", requestId, resolutionCode }); await loadDeletions(); setMessage(uiText("admin.admin.rejectDeletion",undefined,adminTextHy)); }
  catch (error) { setMessage((rateLimitMessage(error) ?? (friendlyError(error))), true); }
}

let adminEntryPromise = null;
let adminEntryUserId = null;
let adminSessionEpoch = 0;
let adminAuthEventVersion = 0;
let adminObservedUserId;
let adminObservedSessionId;
let adminObservedToken;
let adminObservedAal;

function adminAalHint(session) {
  // Unverified JWT copy only schedules a fresh pinned authority read. It never
  // grants console access; ensureMfa remains the authority for that decision.
  try {
    const part = session?.access_token?.split(".")[1];
    if (!part) return null;
    const normal = part.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(normal.padEnd(Math.ceil(normal.length / 4) * 4, "=")), value => value.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder("utf-8", {fatal: true}).decode(bytes));
    return ["aal1", "aal2"].includes(claims.aal) ? claims.aal : null;
  } catch { return null; }
}

function observeAdminIdentity(session, { signedOut = false, authorityChanged = false } = {}) {
  const userId = session?.user?.id ?? null;
  const sessionId = accountSessionIdentity(session)?.sessionId ?? null;
  const token = session?.access_token ?? null;
  const aal = adminAalHint(session);
  if (!signedOut && !authorityChanged && userId === adminObservedUserId && sessionId === adminObservedSessionId) {
    adminObservedToken = token;
    adminObservedAal = aal;
    return;
  }
  adminObservedUserId = userId;
  adminObservedSessionId = sessionId;
  adminObservedToken = token;
  adminObservedAal = aal;
  adminSessionEpoch += 1;
  adminEntryPromise = null;
  adminEntryUserId = null;
  actor = null;
  accountCache.clear();
  selectedSchoolId = null;
  schoolPage = accountPage = archivePage = 1;
  schoolDetailVersion += 1;
  disposeSchoolAnalytics();
  disposeSchoolAnalytics = () => {};
  for (const id of ["stats", "attentionList", "recentActivity", "schoolDirectory", "schoolPager", "schoolDetail", "userRows", "accountPager", "archiveRows", "archivePager", "deletionRows", "auditRows"]) $(id)?.replaceChildren();
  $("console").classList.add("hidden");
  $("mfaPanel").classList.add("hidden");
  $("authMessage").textContent = "";
  setMessage("");
}

async function enterConsole(session, isCurrent = () => true) {
  if (!isCurrent()) return;
  $("authPanel").classList.add("hidden");
  $("mfaPanel").classList.add("hidden");
  $("console").classList.add("hidden");
  if (!session) {
    $("authPanel").classList.remove("hidden");
    $("signOutBtn").classList.add("hidden");
    return;
  }
  const token = session.access_token;
  if (typeof token !== "string" || !token || !accountSessionIdentity(session)) {
    $("authPanel").classList.remove("hidden");
    $("signOutBtn").classList.add("hidden");
    return;
  }
  const reader = createReadOnlyClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {accessToken: async () => {
    if (!isCurrent()) throw new Error("account_session_changed");
    return token;
  }});
  const { data: profile, error } = await reader.from("profiles").select("role,account_status").eq("id", session.user.id).maybeSingle();
  if (!isCurrent()) return;
  if (error || profile?.role !== "admin" || profile.account_status !== "active") {
    $("authPanel").classList.remove("hidden");
    $("authMessage").textContent = uiText("admin.admin.enterConsole",undefined,adminTextHy);
    return;
  }
  const ready = await ensureMfa(session);
  if (!isCurrent()) return;
  if (!ready) {
    $("mfaPanel").classList.remove("hidden");
    $("signOutBtn").classList.remove("hidden");
    return;
  }
  $("console").classList.remove("hidden");
  $("signOutBtn").classList.remove("hidden");
  await loadCurrentView(isCurrent);
}

$("signOutBtn").addEventListener("click", () => signOutAccount(supabase, { scope: "global", redirect: "./account-access.html" }));
document.querySelectorAll("[data-refresh-view]").forEach((button) => button.addEventListener("click", loadCurrentView));
$("schoolSearchForm").addEventListener("submit", (event) => { event.preventDefault(); schoolPage = 1; selectedSchoolId = null; ++schoolDetailVersion; disposeSchoolAnalytics(); $("schoolDetail").classList.add("hidden"); readView(loadSchools); });
$("accountFilterForm").addEventListener("submit", (event) => { event.preventDefault(); accountPage = 1; readView(loadAccounts); });
$("archiveFilterForm").addEventListener("submit", (event) => { event.preventDefault(); archivePage = 1; readView(loadArchive); });
window.addEventListener("hashchange", loadCurrentView);
function bootstrapAdminConsole(session, { force = false } = {}) {
  observeAdminIdentity(session);
  const userId = session?.user?.id ?? null;
  const sessionId = accountSessionIdentity(session)?.sessionId ?? null;
  const version = adminSessionEpoch;
  const current = () => version === adminSessionEpoch && adminObservedUserId === userId && adminObservedSessionId === sessionId;
  if (!session) return enterConsole(null, current);
  if (!force && adminEntryPromise && adminEntryUserId === userId) return adminEntryPromise;
  if (!force && adminEntryUserId === userId && !$("console").classList.contains("hidden")) return Promise.resolve();
  adminEntryUserId = userId;
  const snapshot = Object.freeze({access_token: session.access_token, user: Object.freeze({id: userId})});
  const pending = enterConsole(snapshot, current).catch(error => {
    if (!current()) return;
    $("console").classList.add("hidden");
    $("authPanel").classList.remove("hidden");
    $("authMessage").textContent = rateLimitMessage(error) ?? friendlyError(error);
  }).finally(() => { if (adminEntryPromise === pending) adminEntryPromise = null; });
  adminEntryPromise = pending;
  return pending;
}

supabase.auth.onAuthStateChange((event, session) => {
  adminAuthEventVersion += 1;
  const changed = (session?.user?.id ?? null) !== adminObservedUserId
    || (accountSessionIdentity(session)?.sessionId ?? null) !== adminObservedSessionId;
  if (event === "SIGNED_OUT") {
    observeAdminIdentity(null, { signedOut: true });
    return void bootstrapAdminConsole(null);
  }
  if (!session) return;
  const nextAal = adminAalHint(session);
  const authorityChanged = event === "MFA_CHALLENGE_VERIFIED"
    || (event === "SIGNED_IN" && session.access_token !== adminObservedToken)
    || (event === "TOKEN_REFRESHED" && (!nextAal || !adminObservedAal || nextAal !== adminObservedAal));
  observeAdminIdentity(session, { authorityChanged });
  if (event === "TOKEN_REFRESHED" && !changed && !authorityChanged && !$("console").classList.contains("hidden")) return;
  if (changed || authorityChanged || ($("console").classList.contains("hidden") && $("mfaPanel").classList.contains("hidden"))) void bootstrapAdminConsole(session);
});
const adminInitialAuthVersion = adminAuthEventVersion;
try {
  const { data: sessionData, error } = await supabase.auth.getSession();
  if (adminInitialAuthVersion === adminAuthEventVersion) {
    if (error) throw error;
    await bootstrapAdminConsole(sessionData?.session ?? null);
  }
} catch (error) {
  if (adminInitialAuthVersion === adminAuthEventVersion) {
    await bootstrapAdminConsole(null);
    if (adminInitialAuthVersion === adminAuthEventVersion) $("authMessage").textContent = rateLimitMessage(error) ?? friendlyError(error);
  }
}
