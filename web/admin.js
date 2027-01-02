import {numericDate,numericDateTime} from './local-dates.mjs';
import {uiText} from './interface-locale.mjs';
import {adminTextHy} from './admin-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {errorTextHy,ownErrorLabel} from './interface-errors.hy.mjs';
import {escapeHtml as esc,isSafeInternalHref} from './text-safety.mjs';
import { schoolMembershipStatus } from "./school-membership-status.js";
import {classHistoryMarkup} from './class-history.mjs';
import {erasurePresentation} from './task-privacy-view.mjs';
import {deletionRejection} from './deletion-rejection.hy.mjs';
import { signOutAccount } from './account-signout.mjs';
import { mountSchoolAnalytics } from "./school-analytics-view.mjs";
import { createAdminRegions, regionError } from "./admin-regions.mjs";
import { quietSchools, renderLearning, schoolAddress, schoolTable } from "./admin-learning.mjs";
import { createClient, createReadOnlyClient, accountSessionIdentity } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
const pageSize = 20;
const firstTeachers = 8;
const sectionByView = {
  overview: "overviewSection",
  schools: "schoolsSection",
  school: "schoolSection",
  accounts: "accountsSection",
  archive: "archiveSection",
  deletions: "deletionsSection",
  audit: "auditSection",
  regions: "regionsSection",
  region: "regionSection",
};
const accountViews = ["accounts", "archive", "deletions"];
const schoolTabs = ["results", "teachers", "admins"];
let actor = null;
let currentView = "overview";
// Each reading of a view gets a number. Only the newest one may draw or report.
let viewVersion = 0;
let schoolPage = 1;
let accountPage = 1;
let archivePage = 1;
let overviewData = null;
let invitations = null;
let invitationsFailed = false;
let invitationsVersion = 0;
let deletionsVersion = 0;
let rosterVersion = 0;
let disposeSchoolAnalytics = () => {};
// The school whose page is complete, so choosing one of its tabs reads nothing again.
let shownSchoolId = null;
let auditData = null;
let auditGroup = "";
let closeDialog = () => {};
let accountCache = new Map();
const pendingDeletionIds = new Set();

function fmtDate(value) {
  return numericDate(value) ?? "—";
}

function roleLabel(role) {
  return ({ admin:uiText("roles.platformAdmin"), content_admin:uiText("roles.contentTeam"), school_admin:uiText("roles.schoolAdmin"), teacher:uiText("roles.teacher"), student:uiText("admin.platform.student",undefined,adminTextHy), parent:uiText("admin.platform.parent",undefined,adminTextHy) })[role] || role || "—";
}

function statusLabel(status) {
  return ({ active:uiText("admin.platform.status.active",undefined,adminTextHy), suspended:uiText("admin.platform.status.suspended",undefined,adminTextHy), archived:uiText("admin.platform.status.archived",undefined,adminTextHy), deletion_pending:uiText("admin.platform.status.deletionPending",undefined,adminTextHy), pending:uiText("admin.platform.status.pending",undefined,adminTextHy), processing:uiText("admin.platform.status.processing",undefined,adminTextHy), completed:uiText("admin.platform.status.completed",undefined,adminTextHy), rejected:uiText("admin.platform.status.rejected",undefined,adminTextHy), cancelled:uiText("admin.platform.status.cancelled",undefined,adminTextHy) })[status] || status || "—";
}

function displayUser(user) {
  if (!user) return "—";
  return user.displayName || user.email || uiText("admin.platform.unnamed",{value1:String(String(user.id || "").slice(0, 8))},adminTextHy);
}

function setMessage(text, bad = false, wait = false) {
  const target = $("consoleMessage");
  if (!target) return;
  target.textContent = text || "";
  target.style.color = bad ? "#8a3342" : wait ? "" : "#356246";
  if (wait) target.dataset.wait = "true";
  else delete target.dataset.wait;
}

function friendlyError(error) {if(rateLimitMessage(error))return rateLimitMessage(error);
  const value = typeof error?.message === 'string' ? error.message : typeof error === 'string' ? error : '';
  const labels = {
    mfa_required: uiText("admin.platform.error.mfa",undefined,adminTextHy),
    admin_required: uiText("admin.platform.error.adminRequired",undefined,adminTextHy),
    last_active_admin_protected: uiText("admin.platform.error.lastAdmin",undefined,adminTextHy),
    last_active_school_admin_protected: uiText("admin.platform.error.lastSchoolAdmin",undefined,adminTextHy),
    master_admin_deletion_forbidden: uiText("admin.platform.error.adminDeletion",undefined,adminTextHy),
    cannot_change_own_role: uiText("admin.platform.error.ownRole",undefined,adminTextHy),
    cannot_change_own_status: uiText("admin.platform.error.ownStatus",undefined,adminTextHy),
    account_type_immutable: uiText("admin.platform.error.accountType",undefined,adminTextHy),
    institutional_role_change_forbidden: uiText("admin.platform.error.schoolRole",undefined,adminTextHy),
    active_pristine_account_required: uiText("admin.platform.error.cleanAccount",undefined,adminTextHy),
    suspend_before_archiving: uiText("admin.platform.error.suspendFirst",undefined,adminTextHy),
    school_not_found: uiText("admin.platform.error.school",undefined,adminTextHy),
    class_not_found: uiText("admin.platform.error.class",undefined,adminTextHy),
    staff_offboarding_required: uiText("admin.platform.error.staffDeletion",undefined,adminTextHy),
    email_rate_limited: uiText("admin.school_admin.invite.3",undefined,adminTextHy),
    staff_invitation_unavailable: uiText("admin.school_admin.invite.4",undefined,adminTextHy),
    resend_unavailable: uiText("admin.school_admin.resendWait",undefined,adminTextHy),
    deletion_execution_started:uiText("admin.platform.error.deletionStarted",undefined,adminTextHy),
    deletion_client_update_required:uiText("admin.platform.error.deletionReload",undefined,adminTextHy),
    task_privacy_storage_unavailable:uiText("admin.platform.error.deletionFiles",undefined,adminTextHy),
    task_privacy_unavailable:uiText("admin.platform.error.deletionResult",undefined,adminTextHy),
    student_data_erasure_failed:uiText("admin.platform.error.deletionData",undefined,adminTextHy),
    auth_user_delete_failed:uiText("admin.platform.error.deletionAccount",undefined,adminTextHy),
    deletion_ban_failed:uiText("admin.platform.error.deletionStart",undefined,adminTextHy),
  };
  return ownErrorLabel(labels,value) ?? regionError(value) ?? errorTextHy.operationRetry;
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
// One school has its own address; "invitesPanel" is the link to the invitations inside Schools.
function requestedView() {
  const section = window.location.hash.slice(1);
  if (section.startsWith("school=")) return "school";
  if (section.startsWith("region=")) return "region";
  if (section === "invitesPanel") return "schools";
  return Object.keys(sectionByView).find((view) => sectionByView[view] === section) || "overview";
}

// "#school=<id>" opens the results; "#school=<id>/teachers" and "/admins" open the other two tabs.
const schoolPath = () => window.location.hash.slice("#school=".length).split("/");
function requestedSchoolId() {
  try { return decodeURIComponent(schoolPath()[0]); }
  catch { return ""; }
}
const requestedSchoolTab = () => schoolTabs.includes(schoolPath()[1]) ? schoolPath()[1] : "results";

function showView(view) {
  currentView = view;
  for (const [name, id] of Object.entries(sectionByView)) $(id).hidden = name !== view;
  $("accountsHead").hidden = !accountViews.includes(view);
  document.querySelectorAll("#accountsHead .admin-tabs a").forEach((link) => {
    if (link.getAttribute("href") === `#${sectionByView[view]}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  $("viewProblem").hidden = true;
  const section = $(sectionByView[view]);
  if (section.dataset.state !== "ready") section.dataset.state = "loading";
  // The message about a failure stands directly under the page's heading.
  if (!accountViews.includes(view)) section.querySelector(".sa-head")?.after($("viewProblem"));
  else $("accountsHead").after($("viewProblem"));
}

function showProblem(error) {
  $(sectionByView[currentView]).dataset.state = "failed";
  $("viewProblemText").textContent = rateLimitMessage(error) ?? (currentView === "overview" ? uiText("admin.platform.home.failed",undefined,adminTextHy) : friendlyError(error));
  $("viewProblem").hidden = false;
}

function renderPager(targetId, page, total, onChange) {
  const target = $(targetId);
  const pages = Math.max(1, Math.ceil((total || 0) / pageSize));
  if (!target || pages <= 1) {
    if (target) target.innerHTML = "";
    return;
  }
  target.innerHTML = `<button type="button" class="ghost" data-prev ${page <= 1 ? "disabled" : ""}>${esc(uiText("admin.platform.pager.previous",undefined,adminTextHy))}</button><span>${esc(uiText("admin.platform.pager.page",undefined,adminTextHy))} ${page} / ${pages}</span><button type="button" class="ghost" data-next ${page >= pages ? "disabled" : ""}>${esc(uiText("admin.platform.pager.next",undefined,adminTextHy))}</button>`;
  target.querySelector("[data-prev]")?.addEventListener("click", () => onChange(page - 1));
  target.querySelector("[data-next]")?.addEventListener("click", () => onChange(page + 1));
}

function cacheUsers(users = []) {
  for (const user of users) accountCache.set(user.id, user);
}

const countText = (count) => `· ${count}`;
const emptyRow = (text) => `<li class="admin-empty">${esc(text)}</li>`;

function actionButtons(user) {
  if (!user || user.id === actor?.id) return `<span class="sa-muted">${esc(uiText("admin.platform.action.own",undefined,adminTextHy))}</span>`;
  const button = (action, label) => `<button type="button" class="ghost" data-action="${action}" data-user="${esc(user.id)}">${esc(label)}</button>`;
  if (user.accountStatus === "active") return button("suspend", uiText("admin.platform.action.suspend",undefined,adminTextHy)) + renderRoleEditor(user);
  if (user.accountStatus === "suspended") return button("activate", uiText("admin.platform.action.activate",undefined,adminTextHy)) + button("archive", uiText("admin.platform.action.archive",undefined,adminTextHy));
  if (user.accountStatus === "archived") return button("unarchive", uiText("admin.platform.action.restore",undefined,adminTextHy));
  return `<a class="admin-open-account" href="#deletionsSection">${esc(uiText("admin.platform.action.seeRequest",undefined,adminTextHy))}</a>`;
}

// Only the two platform roles can be exchanged; every other role belongs to its school or class.
function renderRoleEditor(user) {
  if (user.id === actor?.id || !["content_admin", "admin"].includes(user.role) || user.accountStatus !== "active") return "";
  const next = user.role === "admin" ? "content_admin" : "admin";
  return `<button type="button" class="ghost" data-set-role="${esc(user.id)}" data-role="${next}">${esc(uiText("admin.platform.action.role",undefined,adminTextHy))}</button>`;
}

function bindAccountActions(root = document) {
  root.querySelectorAll("button[data-action][data-user]").forEach((button) => {
    button.addEventListener("click", () => handleUserAction(button.dataset.action, button.dataset.user));
  });
  root.querySelectorAll("[data-set-role]").forEach((button) => {
    button.addEventListener("click", () => handleUserAction("set_role", button.dataset.setRole, button.dataset.role));
  });
}

// Links that open Accounts already narrowed to one role or one person.
function bindAccountLinks(root) {
  root.querySelectorAll("[data-accounts-role],[data-accounts-search]").forEach((link) => link.addEventListener("click", () => {
    const archived = link.getAttribute("href") === "#archiveSection";
    $(archived ? "archiveSearch" : "accountSearch").value = link.dataset.accountsSearch || "";
    archivePage = 1;
    if (archived) return;
    $("accountRole").value = link.dataset.accountsRole || "";
    $("accountStatus").value = "";
    accountPage = 1;
  }));
}

function renderOverview(data) {
  actor = data.actor;
  overviewData = data;
  const summary = data.summary || {};
  const cards = [
    [uiText("admin.platform.home.schools",undefined,adminTextHy), summary.activeSchools ?? 0, "#schoolsSection", ""],
    [uiText("admin.platform.home.schoolAdmins",undefined,adminTextHy), summary.activeSchoolAdmins ?? 0, "#accountsSection", "school_admin"],
    [uiText("admin.platform.home.teachers",undefined,adminTextHy), summary.activeTeachers ?? 0, "#accountsSection", "teacher"],
    [uiText("admin.platform.home.students",undefined,adminTextHy), summary.activeStudents ?? 0, "#accountsSection", "student"],
  ];
  $("stats").innerHTML = cards.map(([label, value, href, role]) => `<a class="sa-stat" href="${href}"${role ? ` data-accounts-role="${role}"` : ""}><strong>${esc(value)}</strong><span>${esc(label)}</span></a>`).join("");
  bindAccountLinks($("stats"));
  renderLearning(data.learning);
  renderAttention();
}

// What needs a decision now. The archive never does, and a waiting invitation needs one only after it expires.
function renderAttention() {
  const items = [], quiet = quietSchools(overviewData?.learning);
  if (quiet.length) items.push([uiText("admin.learning.quiet",{count:String(quiet.length)},adminTextHy),
    quiet.slice(0, 3).map((school) => school.name).join(" · ") + (quiet.length > 3 ? ` +${quiet.length - 3}` : ""), uiText("admin.platform.home.openSchools",undefined,adminTextHy), "#schoolsSection", "activity"]);
  for (const item of overviewData?.attention || []) {
    if (item.href === "#archiveSection" || item.href?.startsWith("./school-admin.html")) continue;
    if (item.href === "#schoolsSection") items.push([item.label, item.detail, uiText("admin.platform.home.openSchools",undefined,adminTextHy), item.href]);
    else if (item.href === "#deletionsSection") items.push([item.label, uiText("admin.platform.home.deletionsDetail",undefined,adminTextHy), uiText("admin.platform.home.openDeletions",undefined,adminTextHy), item.href]);
    else if (item.href === "./admin-security.html" && overviewData.summary?.activeMasterAdmins < 2)
      items.push([uiText("admin.platform.home.secondAdmin",undefined,adminTextHy), uiText("admin.platform.home.secondAdminDetail",undefined,adminTextHy), uiText("admin.platform.home.openAccounts",undefined,adminTextHy), "#accountsSection"]);
    else items.push([item.label, item.detail, uiText("admin.platform.home.open",undefined,adminTextHy), item.href]);
  }
  const expired = (invitations || []).filter((invite) => invite.expired && invite.kind === "school_admin");
  if (expired.length) items.push([uiText("admin.platform.home.expired",{count:String(expired.length)},adminTextHy),
    [expired[0].recipient_email, expired[0].school_name].filter(Boolean).join(" · ") + (expired.length > 1 ? ` +${expired.length - 1}` : ""),
    uiText("admin.platform.home.openInvites",undefined,adminTextHy), "#invitesPanel"]);
  if (invitationsFailed) items.push([uiText("admin.platform.home.invitesFailed",undefined,adminTextHy), "", uiText("admin.platform.home.openInvites",undefined,adminTextHy), "#invitesPanel"]);
  $("attentionList").innerHTML = items.map(([title, detail, label, href, sort]) => `<li><div><strong>${esc(title)}</strong><span>${esc(detail || "")}</span></div>${isSafeInternalHref(href,location.href) ? `<a class="admin-open-account" href="${esc(href)}"${sort ? ` data-schools-sort="${sort}"` : ""}>${esc(label)}</a>` : ""}</li>`).join("");
  $("attentionList").querySelectorAll("[data-schools-sort]").forEach((link) => link.addEventListener("click", () => {
    $("schoolSort").value = link.dataset.schoolsSort;
    $("schoolSearch").value = "";
    schoolPage = 1;
  }));
  $("attentionCard").classList.toggle("sa-attention", items.length > 0);
  $("attentionEmpty").hidden = items.length > 0 || !invitations;
}

function renderSchools(data) {
  actor = data.actor;
  const schools = data.schools || [];
  $("directoryHeading").textContent = $("schoolSearch").value.trim() ? uiText("admin.platform.schools.found",undefined,adminTextHy) : uiText("admin.platform.schools.all",undefined,adminTextHy);
  $("directoryCount").textContent = countText(data.total || 0);
  // Without the totals the service keeps the order by name, and the choice says the same.
  $("schoolSort").value = data.sort || "name";
  $("schoolLearningNote").hidden = !schools.length || data.learningAvailable === true;
  $("schoolDirectory").innerHTML = schools.length ? schoolTable(schools, data.learningAvailable) : `<p class="admin-empty">${esc(uiText("admin.platform.schools.empty",undefined,adminTextHy))}</p>`;
  renderPager("schoolPager", data.page || 1, data.total || 0, (next) => { schoolPage = next; void loadCurrentView(); });
}

// Loads the invitations for Home and Schools. A failure here never hides the rest of the page.
async function loadInvitations() {
  const version = ++invitationsVersion, epoch = adminSessionEpoch;
  const current = () => version === invitationsVersion && epoch === adminSessionEpoch;
  try {
    const data = await invoke("manage-staff-invitation", { action: "list" });
    if (!current()) return;
    if (!Array.isArray(data?.invitations)) throw new Error("invitations_unavailable");
    invitations = data.invitations;
    invitationsFailed = false;
    renderInvitations();
  } catch (error) {
    if (!current()) return;
    invitations = null;
    invitationsFailed = true;
    renderInvitations();
    inviteMessage(rateLimitMessage(error) ?? uiText("admin.school_admin.loadPendingInvites.2",undefined,adminTextHy), true);
  }
  if (overviewData) renderAttention();
}

function inviteMessage(text, bad = false) {
  $("invitesMessage").textContent = text;
  $("invitesMessage").classList.toggle("is-error", bad);
  $("invitesMessage").classList.toggle("is-success", Boolean(text) && !bad);
  $("invitesPanel").hidden = !text && !invitations?.length;
}

function renderInvitations() {
  const list = invitations || [], schools = list.filter((invite) => invite.kind !== "teacher"), teachers = list.filter((invite) => invite.kind === "teacher");
  const counts = (rows) => {
    const expired = rows.filter((invite) => invite.expired).length, waiting = rows.length - expired;
    return [waiting && uiText("admin.school_admin.countWaiting",{count:String(waiting)},adminTextHy), expired && uiText("admin.school_admin.countExpired",{count:String(expired)},adminTextHy)].filter(Boolean).map(countText).join(" ");
  };
  inviteMessage("");
  renderSchoolInvites();
  $("invitesRetry").hidden = !invitationsFailed;
  $("invitesCount").textContent = counts(schools);
  $("teacherInvitesCount").textContent = counts(teachers);
  $("teacherInvitesFold").hidden = !teachers.length;
  $("invitesHelp").hidden = !list.some((invite) => !invite.expired);
  for (const [id, rows] of [["schoolInvites", schools], ["teacherInvites", teachers]]) {
    $(id).innerHTML = rows.map(inviteRow).join("");
    $(id).querySelectorAll("[data-invite-action]").forEach((button) => button.addEventListener("click", () => handleInvite(button)));
  }
}

const inviteState = (invite) => invite.expired ? uiText("admin.school_admin.loadPendingInvites.6",undefined,adminTextHy)
  : uiText("admin.school_admin.loadPendingInvites.7",{value1:String(fmtDate(invite.expires_at))},adminTextHy);

// Only the school's own admin can send a teacher's invitation; here it can only be cancelled.
function inviteRow(invite) {
  const sendable = invite.kind !== "teacher";
  const state = inviteState(invite);
  const button = (action, label, look = "") => `<button type="button" class="ghost${look}" data-invite-action="${action}" data-invite="${esc(invite.invitation_id)}">${esc(label)}</button>`;
  return `<li data-testid="admin-invite-row"${invite.expired ? ' class="expired"' : ""}><div><strong>${esc(invite.school_name || invite.recipient_email)}</strong><span>${esc([invite.recipient_email, invite.subject_name, state].filter(Boolean).join(" · "))}</span>${invite.expired && sendable ? `<small>${esc(uiText("admin.school_admin.expiredHelp",undefined,adminTextHy))}</small>` : ""}</div><div class="sa-actions">${sendable ? button("resend", invite.expired ? uiText("admin.school_admin.inviteAgain",undefined,adminTextHy) : uiText("admin.school_admin.loadPendingInvites.8",undefined,adminTextHy)) : ""}${button("revoke", invite.expired ? uiText("admin.school_admin.removeExpired",undefined,adminTextHy) : uiText("control.cancel"), " sa-link danger-ghost")}</div></li>`;
}

async function handleInvite(button) {
  const { inviteAction:action, invite:invitationId } = button.dataset, epoch = adminSessionEpoch;
  const invite = invitations?.find((row) => row.invitation_id === invitationId);
  if (!invite || button.disabled) return;
  if (action === "revoke" && !confirm(invite.expired ? uiText("admin.school_admin.removeExpiredConfirm",undefined,adminTextHy) : uiText("admin.school_admin.loadPendingInvites.12",undefined,adminTextHy))) return;
  const buttons = [...button.closest("li").querySelectorAll("button")];
  buttons.forEach((item) => { item.disabled = true; });
  inviteMessage(action === "revoke" ? uiText("admin.school_admin.loadPendingInvites.13",undefined,adminTextHy) : uiText("admin.school_admin.invite",undefined,adminTextHy));
  try {
    const result = await invoke("manage-staff-invitation", { action, invitationId });
    if (epoch !== adminSessionEpoch) return;
    if ((action === "resend" ? result?.resendRequested : result?.revoked) !== true) throw new Error("invitation_unchanged");
    await loadInvitations();
    if (epoch !== adminSessionEpoch || invitationsFailed) return;
    inviteMessage(action === "revoke" ? uiText("admin.school_admin.loadPendingInvites.15",undefined,adminTextHy) : invite.expired ? uiText("admin.school_admin.inviteAgainDone",undefined,adminTextHy) : uiText("admin.school_admin.loadPendingInvites.11",undefined,adminTextHy));
  } catch (error) {
    if (epoch !== adminSessionEpoch) return;
    if (action === "resend" && invite.expired && error?.message !== "mfa_required") {
      // The new invitation is saved before its email is sent, so read the list again before saying what happened.
      const saved = ["resend_delivery_unavailable", "email_rate_limited"].includes(error?.message);
      await loadInvitations();
      if (epoch === adminSessionEpoch && !invitationsFailed) inviteMessage(rateLimitMessage(error) ?? (saved
        ? uiText("admin.school_admin.inviteUnsent",undefined,adminTextHy) : uiText("admin.school_admin.inviteAgainFailed",undefined,adminTextHy)), true);
      return;
    }
    buttons.forEach((item) => { item.disabled = false; });
    const known = ["email_rate_limited", "resend_unavailable", "mfa_required"].includes(error?.message);
    inviteMessage(rateLimitMessage(error) ?? (known ? friendlyError(error) : action === "revoke" ? uiText("admin.school_admin.loadPendingInvites.14",undefined,adminTextHy) : uiText("admin.school_admin.loadPendingInvites.10",undefined,adminTextHy)), true);
  }
}

function openInviteForm(open) {
  $("schoolInvitePanel").hidden = !open;
  $("inviteSchoolBtn").hidden = open;
  $("inviteSchoolBtn").setAttribute("aria-expanded", String(open));
  schoolMessage("");
}

function schoolMessage(text, bad = false) {
  $("schoolMessage").textContent = text;
  $("schoolMessage").classList.toggle("is-error", bad);
}

const sentMessage = (result) => result?.delivery === "failed" ? [uiText("admin.school_admin.inviteUnsent",undefined,adminTextHy), true]
  : [uiText("admin.school_admin.invite.5",undefined,adminTextHy), false];

async function inviteSchool(event) {
  event.preventDefault();
  const form = event.currentTarget, button = form.querySelector("button[type=submit]"), epoch = adminSessionEpoch;
  if (button.disabled) return;
  button.disabled = true;
  schoolMessage(uiText("admin.school_admin.invite",undefined,adminTextHy));
  try {
    const result = await invoke("provision-staff-account", { kind:"school_admin", schoolName:$("schoolName").value.trim(), email:$("schoolAdminEmail").value.trim() });
    if (epoch !== adminSessionEpoch) return;
    form.reset();
    openInviteForm(false);
    await loadInvitations();
    if (epoch !== adminSessionEpoch || invitationsFailed) return;
    inviteMessage(...sentMessage(result));
  } catch (error) {
    if (epoch !== adminSessionEpoch) return;
    if (error?.message === "mfa_required") return void window.location.assign("./admin-security.html");
    schoolMessage(rateLimitMessage(error) ?? (error?.message === "email_rate_limited" ? friendlyError(error) : uiText("admin.school_admin.invite.4",undefined,adminTextHy)), true);
  } finally { button.disabled = false; }
}

// Another admin for the school that is open now. Nothing changes for the admins it already has.
function bindAdminInvite(target, schoolId) {
  const form = target.querySelector("#schoolAdminForm"), opener = target.querySelector("[data-invite-admin]"), result = target.querySelector("#schoolAdminMessage");
  const say = (text, bad = false) => {
    result.textContent = text;
    result.classList.toggle("is-error", bad);
    result.classList.toggle("is-success", Boolean(text) && !bad);
  };
  const show = (open) => {
    form.hidden = !open;
    opener.hidden = open;
    opener.setAttribute("aria-expanded", String(open));
    (open ? form.querySelector("input") : opener).focus();
  };
  opener.addEventListener("click", () => { say(""); show(true); });
  form.querySelector("[data-close-invite]").addEventListener("click", () => { say(""); show(false); });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector("button[type=submit]"), epoch = adminSessionEpoch;
    if (button.disabled) return;
    button.disabled = true;
    say(uiText("admin.school_admin.invite",undefined,adminTextHy));
    try {
      const sent = await invoke("provision-staff-account", { kind:"school_admin", schoolId, email:form.querySelector("input").value.trim() });
      if (epoch !== adminSessionEpoch) return;
      form.reset();
      show(false);
      say(...sentMessage(sent));
      await loadInvitations();
    } catch (error) {
      if (epoch !== adminSessionEpoch) return;
      if (error?.message === "mfa_required") return void window.location.assign("./admin-security.html");
      say(rateLimitMessage(error) ?? (error?.message === "email_rate_limited" ? friendlyError(error) : uiText("admin.school_admin.invite.4",undefined,adminTextHy)), true);
    } finally { button.disabled = false; }
  });
}

// The open school shows who is already invited, so the same person is not invited twice.
function renderSchoolInvites() {
  const list = $("schoolAdminInvites");
  if (!list) return;
  const waiting = (invitations || []).filter((invite) => invite.kind === "school_admin" && invite.school_id === list.dataset.school);
  list.hidden = !waiting.length;
  list.innerHTML = waiting.map((invite) => `<li data-testid="admin-school-invite"${invite.expired ? ' class="expired"' : ""}><div><strong>${esc(invite.recipient_email)}</strong><span>${esc(uiText("admin.platform.school.invited",{state:String(inviteState(invite))},adminTextHy))}</span></div><a href="#invitesPanel">${esc(uiText("admin.platform.school.openInvites",undefined,adminTextHy))}</a></li>`).join("");
}

// The place in the school and the account itself are two different things; each is named only when it needs attention.
function schoolTrouble(user) {
  const membership = schoolMembershipStatus(user?.membershipStatus);
  const trouble = [membership.key === "active" ? "" : membership.label,
    user?.accountStatus && user.accountStatus !== "active" ? uiText("admin.platform.school.accountStatus",{status:String(statusLabel(user.accountStatus).toLocaleLowerCase("hy"))},adminTextHy) : ""].filter(Boolean);
  return trouble.length ? `<b class="admin-bad">${esc(trouble.join(" · "))}</b>` : "";
}
// The service turns these characters into spaces before it compares, so an address that has one would
// never match. The part after the last of them still does; it can also bring up similar addresses.
function accountQuery(value) {
  const text = value.trim(), rest = text.split(/[%_,()]/).pop();
  return rest.includes("@") ? rest : text;
}
// An archived account is on its own list.
const openAccount = (user, className, content) => `<a class="${className}" href="${user.accountStatus === "archived" ? "#archiveSection" : "#accountsSection"}" data-accounts-search="${esc(user.email || user.displayName || "")}">${content}</a>`;

function renderSchoolDetail(data) {
  const target = $("schoolDetail");
  const school = data.school;
  if (!school) return target.replaceChildren();
  actor = data.actor || actor;
  cacheUsers([...(data.admins || []), ...(data.teachers || [])]);
  const admins = data.admins || [];
  const teachers = data.teachers || [];
  $("schoolTitle").textContent = school.name;
  $("schoolCode").textContent = school.schoolCode ? uiText("admin.platform.school.code",{code:String(school.schoolCode)},adminTextHy) : "";
  $("schoolCode").textContent = [$("schoolCode").textContent, uiText("admin.platform.school.facts",{classes:String(data.classCount || 0),students:String(data.studentCount || 0)},adminTextHy)].filter(Boolean).join(" · ");
  $("schoolTeachersCount").textContent = countText(teachers.length);
  $("schoolAdminsCount").textContent = countText(admins.length);
  $("schoolNoAdmin").hidden = admins.length > 0;
  target.innerHTML = `<section class="card sa-card" data-testid="admin-school-admins" data-school-panel="admins" hidden><h2>${esc(uiText("admin.platform.school.admins",undefined,adminTextHy))} ${countText(admins.length)}</h2>
    ${admins.length ? `<ul class="sa-rows">${admins.map((user) => `<li>${openAccount(user, "sa-row", `<div><strong>${esc(displayUser(user))}</strong><span>${esc(user.email || uiText("admin.platform.noEmail",undefined,adminTextHy))}</span></div><em>${schoolTrouble(user) || esc(statusLabel("active"))}</em><i aria-hidden="true">›</i>`)}</li>`).join("")}</ul>` : `<p class="admin-bad">${esc(uiText("admin.platform.school.noAdmin",undefined,adminTextHy))}</p>`}
    <ul id="schoolAdminInvites" class="sa-invites" data-school="${esc(school.id)}" hidden></ul>
    <p id="schoolAdminMessage" class="message" role="status" aria-live="polite"></p>
    <button type="button" class="ghost" data-invite-admin data-testid="admin-school-invite-open" aria-expanded="false" aria-controls="schoolAdminForm">${esc(admins.length ? uiText("admin.platform.school.inviteAdmin",undefined,adminTextHy) : uiText("admin.platform.school.inviteFirstAdmin",undefined,adminTextHy))}</button>
    <form id="schoolAdminForm" class="sa-form" data-testid="admin-school-invite-form" hidden>
      <label class="form-field sa-form-wide"><span>${esc(uiText("admin.platform.school.newAdminEmail",undefined,adminTextHy))}</span><input type="email" required autocomplete="off" inputmode="email" /></label>
      <p class="sa-muted sa-form-wide">${esc(uiText("admin.platform.school.inviteDays",undefined,adminTextHy))}${admins.length ? ` ${esc(uiText("admin.platform.school.inviteAdminHelp",undefined,adminTextHy))}` : ""}</p>
      <div class="sa-actions sa-form-wide"><button type="submit">${esc(uiText("admin.platform.school.sendInvite",undefined,adminTextHy))}</button><button type="button" class="ghost sa-link" data-close-invite>${esc(uiText("control.close"))}</button></div>
    </form>
  </section>
  <section class="card sa-card" data-testid="admin-school-teachers" data-school-panel="teachers" hidden><h2>${esc(uiText("admin.platform.home.teachers",undefined,adminTextHy))} ${countText(teachers.length)}</h2>
    ${teachers.length ? `<ul class="admin-people">${teachers.map((teacher, index) => {
      const classes = teacher.classes || [], active = classes.filter((klass) => klass.active !== false).length;
      return `<li${index >= firstTeachers ? " hidden" : ""}><details><summary class="sa-row"><div><strong>${esc(displayUser(teacher))}</strong><span>${esc((teacher.subjects || []).join(", ") || uiText("admin.platform.school.noSubject",undefined,adminTextHy))} · ${schoolTrouble(teacher) || `${active} ${esc(uiText("admin.platform.school.classLower",undefined,adminTextHy))}`}</span></div><i aria-hidden="true">›</i></summary><div class="admin-classes">${renderTeacherClasses(classes, school.id)}</div>${openAccount(teacher, "admin-open-account", esc(uiText("admin.platform.school.openAccount",undefined,adminTextHy)))}</details></li>`;
    }).join("")}</ul>${teachers.length > firstTeachers ? `<button type="button" class="ghost" data-more-teachers>${esc(uiText("admin.platform.school.more",{count:String(teachers.length - firstTeachers)},adminTextHy))}</button>` : ""}` : `<p class="sa-muted">${esc(uiText("admin.platform.school.noTeachers",undefined,adminTextHy))}</p>`}
  </section>`;
  bindAccountLinks(target);
  bindAdminInvite(target, school.id);
  renderSchoolInvites();
  target.querySelector("[data-more-teachers]")?.addEventListener("click", (event) => {
    const hidden = [...target.querySelectorAll(".admin-people > li[hidden]")];
    hidden.forEach((item) => { item.hidden = false; });
    event.currentTarget.remove();
    hidden[0]?.querySelector("summary").focus();
  });
  target.querySelectorAll("[data-load-roster]").forEach((fold) => fold.addEventListener("toggle", () => {
    if (fold.open && !fold.dataset.loaded) void loadClassStudents(fold, fold.dataset.school, fold.dataset.loadRoster);
  }));
}

// The three parts of a school's page. The results are a large reply, so they are read when that part is first shown.
function showSchoolTab() {
  const tab = requestedSchoolTab(), address = schoolAddress(shownSchoolId);
  document.querySelectorAll("[data-school-tab]").forEach((link) => {
    const own = link.dataset.schoolTab;
    link.setAttribute("href", own === "results" ? address : `${address}/${own}`);
    if (own === tab) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  $("schoolResults").hidden = tab !== "results";
  $("schoolDetail").querySelectorAll("[data-school-panel]").forEach((panel) => { panel.hidden = panel.dataset.schoolPanel !== tab; });
  if (tab === "results" && !$("schoolResultsBody").childElementCount) disposeSchoolAnalytics = mountSchoolAnalytics($("schoolResultsBody"), supabase, shownSchoolId);
}

function renderTeacherClasses(classes, schoolId) {
  if (!classes.length) return `<p class="sa-muted">${esc(uiText("admin.platform.school.noClasses",undefined,adminTextHy))}</p>`;
  return classHistoryMarkup(classes,(klass) => `<details data-load-roster="${esc(klass.id)}" data-school="${esc(schoolId)}"><summary class="sa-row"><div><strong>${esc(klass.name)}</strong><span>${esc([klass.subjectName, klass.academicYear].filter(Boolean).join(" · "))}</span></div><em>${esc(klass.studentCount || 0)} ${esc(uiText("admin.platform.studentLower",undefined,adminTextHy))}</em><i aria-hidden="true">›</i></summary><div class="admin-roster" role="status"></div></details>`,{isActive:klass=>klass.active!==false});
}

function renderAccounts(data, archived = false) {
  actor = data.actor;
  const users = data.users || [];
  cacheUsers(users);
  const target = archived ? $("archiveRows") : $("userRows");
  const heads = [uiText("admin.platform.accounts.name",undefined,adminTextHy), uiText("admin.platform.accounts.role",undefined,adminTextHy), archived ? "" : uiText("admin.platform.accounts.status",undefined,adminTextHy),
    archived ? uiText("admin.platform.accounts.archived",undefined,adminTextHy) : uiText("admin.platform.accounts.signedIn",undefined,adminTextHy)].filter(Boolean);
  target.innerHTML = users.length ? `<table class="admin-table admin-accounts"><thead><tr>${heads.map((label) => `<th scope="col">${esc(label)}</th>`).join("")}<th scope="col"><span class="sr-only">${esc(uiText("admin.platform.accounts.actions",undefined,adminTextHy))}</span></th></tr></thead><tbody>${users.map((user) => {
    const when = archived ? fmtDate(user.statusChangedAt) : user.lastSignInAt ? fmtDate(user.lastSignInAt) : uiText("admin.platform.accounts.neverSignedIn",undefined,adminTextHy);
    const look = user.accountStatus === "active" ? " is-good" : user.accountStatus === "suspended" ? " is-bad" : "";
    return `<tr data-testid="admin-account-row"><th scope="row">${esc(user.displayName || uiText("admin.regions.unnamed",undefined,adminTextHy))}<small>${esc(user.email || uiText("admin.platform.noEmail",undefined,adminTextHy))}</small></th><td>${esc(roleLabel(user.role))}</td>${archived ? "" : `<td><span class="admin-tag${look}">${esc(statusLabel(user.accountStatus))}</span></td>`}<td data-label="${esc(heads.at(-1))}">${esc(when)}</td><td class="is-wide"><div class="sa-actions">${actionButtons(user)}</div></td></tr>`;
  }).join("")}</tbody></table>` : `<p class="admin-empty">${esc(uiText("admin.platform.accounts.empty",undefined,adminTextHy))}</p>`;
  bindAccountActions(target);
  renderPager(archived ? "archivePager" : "accountPager", data.page || 1, data.total || 0, (next) => {
    if (archived) archivePage = next; else accountPage = next;
    void loadCurrentView();
  });
}

function rejectionLabel(code) {
  return ({ not_verified:uiText("admin.platform.reject.notVerified",undefined,adminTextHy), duplicate_request:uiText("admin.platform.reject.duplicate",undefined,adminTextHy), legal_hold:uiText("admin.platform.reject.legalHold",undefined,adminTextHy), staff_offboarding_required:uiText("admin.platform.reject.staff",undefined,adminTextHy) })[code] || "";
}

function countDeletions(requests) {
  const open = requests.filter((request) => ["pending", "processing"].includes(request.status)).length;
  $("deletionTabCount").textContent = open ? countText(open) : "";
}

function renderDeletionRequests(data) {
  actor = data.actor;
  cacheUsers(data.users || []);
  const requests = data.deletionRequests || [];
  const waiting = requests.filter((request) => ["pending", "processing"].includes(request.status)), done = requests.filter((request) => !waiting.includes(request));
  const row = (request, state, actions = "") => {
    const user = accountCache.get(request.user_id);
    return `<li data-testid="admin-deletion-row"><div><strong>${esc(user ? displayUser(user) : uiText("admin.platform.deletedAccount",undefined,adminTextHy))}</strong>${user?.email && user.email !== displayUser(user) ? `<span>${esc(user.email)}</span>` : ""}<span>${esc(uiText("admin.platform.deletions.asked",{date:String(fmtDate(request.requested_at))},adminTextHy))} · ${esc(state)}</span></div>${actions ? `<div class="sa-actions">${actions}</div>` : ""}</li>`;
  };
  const reject = (request) => `<button type="button" class="ghost sa-link" data-delete-reject="${esc(request.id)}" data-user="${esc(request.user_id)}">${esc(uiText("admin.platform.deletions.reject",undefined,adminTextHy))}</button>`;
  countDeletions(requests);
  $("deletionsCount").textContent = waiting.length ? countText(waiting.length) : "";
  $("deletionRows").innerHTML = waiting.length ? waiting.map((request) => {
    const user = accountCache.get(request.user_id), staff = Boolean(user?.role && user.role !== "student");
    // The service never erases a staff account, so the page does not offer that step.
    if (request.status === "pending") return row(request, staff ? uiText("admin.platform.deletions.staff",undefined,adminTextHy) : statusLabel("pending"),
      (staff ? "" : `<button type="button" class="ghost" data-delete-approve="${esc(request.id)}">${esc(uiText("admin.platform.deletions.approve",undefined,adminTextHy))}</button>`) + reject(request));
    const state = erasurePresentation(request);
    return row(request, state.started ? uiText("admin.platform.deletions.started",undefined,adminTextHy) : statusLabel("processing"),
      `<button type="button" class="ghost danger-ghost" data-delete-execute="${esc(request.id)}" data-user="${esc(request.user_id)}" data-delete-started="${state.started}"${pendingDeletionIds.has(request.id) ? " disabled" : ""}>${esc(state.action)}</button>${state.canReject ? reject(request) : ""}`);
  }).join("") : emptyRow(uiText("admin.platform.deletions.empty",undefined,adminTextHy));
  $("deletionsDone").hidden = !done.length;
  $("deletionsDoneCount").textContent = countText(done.length);
  $("deletionsDoneRows").innerHTML = done.map((request) => row(request, [statusLabel(request.status), request.status === "rejected" && rejectionLabel(request.resolution_code)].filter(Boolean).join(" · "))).join("");
  $("deletionRows").querySelectorAll("[data-delete-approve]").forEach((button) => button.addEventListener("click", () => approveDeletion(button.dataset.deleteApprove)));
  $("deletionRows").querySelectorAll("[data-delete-execute]").forEach((button) => button.addEventListener("click", () => executeDeletion(button.dataset.deleteExecute,button.dataset.deleteStarted==='true')));
  $("deletionRows").querySelectorAll("[data-delete-reject]").forEach((button) => button.addEventListener("click", () => rejectDeletion(button.dataset.deleteReject)));
}

function eventTitle(action) {
  return ({
    "admin.account_suspended": uiText("admin.platform.event.suspended",undefined,adminTextHy), "admin.account_activated": uiText("admin.platform.event.activated",undefined,adminTextHy),
    "admin.account_archived": uiText("admin.platform.event.archived",undefined,adminTextHy), "admin.account_unarchived": uiText("admin.platform.event.unarchived",undefined,adminTextHy),
    "admin.role_changed": uiText("admin.platform.event.role",undefined,adminTextHy), "admin.class_reassigned": uiText("admin.platform.event.class",undefined,adminTextHy),
    "admin.deletion_approved": uiText("admin.platform.event.deletionApproved",undefined,adminTextHy), "admin.deletion_rejected": uiText("admin.platform.event.deletionRejected",undefined,adminTextHy),
    "admin.student_account_erased": uiText("admin.platform.event.erased",undefined,adminTextHy), "privacy.deletion_requested": uiText("admin.platform.event.deletionRequested",undefined,adminTextHy),
    "privacy.deletion_cancelled": uiText("admin.platform.event.deletionCancelled",undefined,adminTextHy), "privacy.preferences_updated": uiText("admin.platform.event.preferences",undefined,adminTextHy),
    "admin.region_created": uiText("admin.regions.event.created",undefined,adminTextHy), "admin.region_renamed": uiText("admin.regions.event.renamed",undefined,adminTextHy),
    "admin.region_removed": uiText("admin.regions.event.removed",undefined,adminTextHy), "admin.region_school_changed": uiText("admin.regions.event.school",undefined,adminTextHy),
    "admin.region_viewer_added": uiText("admin.regions.event.viewerAdded",undefined,adminTextHy), "admin.region_viewer_removed": uiText("admin.regions.event.viewerRemoved",undefined,adminTextHy),
    "admin.region_report_published": uiText("admin.regions.event.published",undefined,adminTextHy),
    "profile.display_name_updated": uiText("admin.platform.event.name",undefined,adminTextHy),
  })[action] || uiText("admin.platform.event.other",undefined,adminTextHy);
}

function dayTitle(value) {
  const months = [uiText("admin.platform.month.1",undefined,adminTextHy), uiText("admin.platform.month.2",undefined,adminTextHy), uiText("admin.platform.month.3",undefined,adminTextHy), uiText("admin.platform.month.4",undefined,adminTextHy), uiText("admin.platform.month.5",undefined,adminTextHy), uiText("admin.platform.month.6",undefined,adminTextHy), uiText("admin.platform.month.7",undefined,adminTextHy), uiText("admin.platform.month.8",undefined,adminTextHy), uiText("admin.platform.month.9",undefined,adminTextHy), uiText("admin.platform.month.10",undefined,adminTextHy), uiText("admin.platform.month.11",undefined,adminTextHy), uiText("admin.platform.month.12",undefined,adminTextHy)];
  const [day, month, year] = (numericDate(value) ?? "").split(".").map(Number);
  return year ? `${day} ${months[month - 1]} ${year}` : "—";
}

// The part of the history an action belongs to. One that belongs to none is listed only among all.
const auditGroups = [["regions", /^admin\.region_/], ["privacy", /^privacy\.|deletion|erased$/], ["accounts", /^admin\.(account_|role_|class_|auth_)|^profile\./]];
const auditGroupOf = (action) => auditGroups.find(([, pattern]) => pattern.test(action || ""))?.[0];
// The stored name of the region or school, as it was at the time.
function regionSubject(event) {
  const details = event.details || {}, moved = (from, to) => uiText("admin.platform.history.moved",{from:String(from),to:String(to)},adminTextHy);
  const nowhere = uiText("admin.regions.noRegion",undefined,adminTextHy);
  if (event.action === "admin.region_school_changed") return [details.school, moved(details.from || nowhere, details.to || nowhere)].filter(Boolean).join(" · ");
  return details.oldName && details.name ? moved(details.oldName, details.name) : details.name || "";
}

function renderAudit(data) {
  actor = data.actor;
  auditData = data;
  cacheUsers(data.users || []);
  document.querySelectorAll("[data-audit]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.audit === auditGroup)));
  const rows = (data.auditEvents || []).filter((event) => !auditGroup || auditGroupOf(event.action) === auditGroup), days = new Map();
  for (const event of rows) {
    const day = dayTitle(event.created_at);
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(event);
  }
  const person = (id, missing) => id && id === actor?.id ? uiText("admin.platform.history.you",undefined,adminTextHy) : accountCache.has(id) ? displayUser(accountCache.get(id)) : missing;
  const line = (event) => {
    // The link to an account is emptied when the account is deleted, so an action on an account without one is about a deleted account.
    const onAccount = event.target_user_id || ["user", "profile", "deletion_request"].includes(event.target_type) || /region_viewer_/.test(event.action);
    const about = person(event.target_user_id, onAccount ? uiText("admin.platform.deletedAccount",undefined,adminTextHy) : "") || regionSubject(event);
    const role = event.action === "admin.role_changed" && event.details?.newRole ? uiText("admin.platform.history.newRole",{role:String(roleLabel(event.details.newRole))},adminTextHy) : "";
    const by = person(event.actor_user_id, event.actor_role ? roleLabel(event.actor_role) : uiText("admin.platform.history.system",undefined,adminTextHy));
    const failed = event.outcome && event.outcome !== "success" ? ` <b class="admin-tag is-bad">${esc(uiText("admin.platform.history.failed",undefined,adminTextHy))}</b>` : "";
    return `<li data-testid="admin-event"><time>${esc((numericDateTime(event.created_at) ?? "—").split(" ").at(-1))}</time><strong>${esc(eventTitle(event.action))}</strong><span>${esc([about, role].filter(Boolean).join(" · "))}${failed}</span><span>${esc(uiText("admin.platform.history.by",{name:String(by)},adminTextHy))}</span></li>`;
  };
  const technical = (event) => [numericDateTime(event.created_at) ?? "—", event.action, event.outcome, event.target_type, event.target_key, ...Object.entries(event.details || {}).slice(0, 4).map(([key, value]) => `${key}: ${String(value)}`)].filter(Boolean).join(" · ");
  $("auditRows").innerHTML = rows.length ? [...days].map(([day, events]) => `<section class="card sa-card"><h2>${esc(day)}</h2><ul class="admin-events">${events.map(line).join("")}</ul></section>`).join("")
    + `<details class="sa-fold"><summary>${esc(uiText("admin.platform.history.technical",undefined,adminTextHy))}</summary><div class="sa-fold-body">${rows.map((event) => `<p class="admin-technical">${esc(technical(event))}</p>`).join("")}</div></details>` : `<section class="card sa-card"><p class="sa-muted">${esc(auditGroup ? uiText("admin.platform.history.none",undefined,adminTextHy) : uiText("admin.platform.history.empty",undefined,adminTextHy))}</p></section>`;
}

async function ensureMfa(session) {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel(session.access_token);
  if (error) throw error;
  return data?.currentLevel === "aal2";
}

async function loadOverview(isCurrent = () => true) {
  void loadInvitations();
  const data = await invoke("get-admin-dashboard", { view: "overview" });
  if (isCurrent()) renderOverview(data);
}

async function loadSchools(isCurrent = () => true, arrived = true) {
  const reading = arrived ? loadInvitations() : null;
  const data = await invoke("get-admin-dashboard", { view: "schools", page: schoolPage, pageSize, search: $("schoolSearch").value.trim(), sort: $("schoolSort").value });
  if (!isCurrent()) return;
  renderSchools(data);
  if (!reading || window.location.hash !== "#invitesPanel") return;
  // The browser's own jump to the address ends with the page load and would take the focus back.
  const loaded = document.readyState === "complete" ? null : new Promise((resolve) => window.addEventListener("load", resolve, { once:true }));
  void Promise.all([reading, loaded]).then(() => requestAnimationFrame(() => {
    if (!isCurrent() || $("invitesPanel").hidden) return;
    $("invitesTitle").focus({ preventScroll:true });
    $("invitesPanel").scrollIntoView({ block:"start" });
  }));
}

async function loadSchoolDetail(isCurrent = () => true, arrived = true) {
  const schoolId = requestedSchoolId();
  shownSchoolId = null;
  disposeSchoolAnalytics();
  disposeSchoolAnalytics = () => {};
  $("schoolDetail").replaceChildren();
  $("schoolTitle").textContent = uiText("admin.platform.school.title",undefined,adminTextHy);
  for (const id of ["schoolCode", "schoolTeachersCount", "schoolAdminsCount"]) $(id).textContent = "";
  $("schoolNoAdmin").hidden = true;
  $("schoolSection").dataset.state = "loading";
  const data = await invoke("get-admin-dashboard", { view: "school_detail", schoolId });
  if (!isCurrent()) return;
  shownSchoolId = schoolId;
  renderSchoolDetail(data);
  showSchoolTab();
  if (arrived) void loadInvitations();
}

async function loadClassStudents(fold, schoolId, classId, page = 1) {
  const epoch = adminSessionEpoch, request = String(++rosterVersion), target = fold.querySelector(".admin-roster");
  const current = () => epoch === adminSessionEpoch && fold.isConnected && fold.dataset.request === request;
  fold.dataset.request = request;
  fold.dataset.loaded = "true";
  target.textContent = uiText("admin.platform.roster.loading",undefined,adminTextHy);
  try {
    const data = await invoke("get-admin-dashboard", { view: "class_students", schoolId, classId, page, pageSize });
    if (!current()) return;
    const students = data.students || [];
    target.innerHTML = `${students.length ? `<ul>${students.map((student) => `<li><strong>${esc(displayUser(student))}</strong><span class="sa-muted">${esc(student.email || uiText("admin.platform.noEmail",undefined,adminTextHy))}</span></li>`).join("")}</ul>` : `<p class="sa-muted">${esc(uiText("admin.platform.roster.empty",undefined,adminTextHy))}</p>`}<div class="admin-pager">${page > 1 ? `<button type="button" class="ghost" data-roster-page="${page - 1}">${esc(uiText("admin.platform.pager.previous",undefined,adminTextHy))}</button>` : ""}${page * pageSize < (data.total || 0) ? `<button type="button" class="ghost" data-roster-page="${page + 1}">${esc(uiText("admin.platform.pager.next",undefined,adminTextHy))}</button>` : ""}</div>`;
    target.querySelectorAll("[data-roster-page]").forEach((button) => button.addEventListener("click", () => loadClassStudents(fold, schoolId, classId, Number(button.dataset.rosterPage))));
  } catch (error) {
    if (!current()) return;
    // Opening the class again tries again.
    delete fold.dataset.loaded;
    target.textContent = friendlyError(error);
  }
}

async function loadAccounts(isCurrent = () => true, arrived = true) {
  if (arrived) void loadDeletionCount();
  const data = await invoke("get-admin-dashboard", { view: "accounts", page: accountPage, pageSize, search: accountQuery($("accountSearch").value), role: $("accountRole").value, status: $("accountStatus").value, archived: false });
  if (isCurrent()) renderAccounts(data, false);
}

async function loadArchive(isCurrent = () => true, arrived = true) {
  if (arrived) void loadDeletionCount();
  const data = await invoke("get-admin-dashboard", { view: "accounts", page: archivePage, pageSize, search: accountQuery($("archiveSearch").value), archived: true });
  if (isCurrent()) renderAccounts(data, true);
}

// The number on the tab. Without it the tab still works, so a failure stays quiet.
async function loadDeletionCount() {
  const version = ++deletionsVersion, epoch = adminSessionEpoch;
  try {
    const data = await invoke("get-admin-dashboard", { view: "deletions" });
    if (version === deletionsVersion && epoch === adminSessionEpoch) countDeletions(data.deletionRequests || []);
  } catch {}
}

async function loadDeletions(isCurrent=async()=>true) {
  const version=++deletionsVersion;
  const data=await invoke("get-admin-dashboard", { view: "deletions" });
  if(await isCurrent()&&version===deletionsVersion)renderDeletionRequests(data);
  return data;
}

async function loadAudit(isCurrent = () => true) {
  const data = await invoke("get-admin-dashboard", { view: "audit" });
  if (isCurrent()) renderAudit(data);
}

// Reads the view named by the address. A search or another page of the same list passes arrived = false.
async function loadCurrentView({ allowed, arrived = false } = {}) {
  const epoch = adminSessionEpoch, version = ++viewVersion;
  const current = () => epoch === adminSessionEpoch && version === viewVersion && (!allowed || allowed());
  if (!current()) return;
  showView(requestedView());
  const loading = { overview:uiText("admin.platform.loading.overview",undefined,adminTextHy), schools:uiText("admin.platform.loading.schools",undefined,adminTextHy), school:uiText("admin.platform.loading.school",undefined,adminTextHy), accounts:uiText("admin.platform.loading.accounts",undefined,adminTextHy), archive:uiText("admin.platform.loading.archive",undefined,adminTextHy), deletions:uiText("admin.platform.loading.deletions",undefined,adminTextHy), audit:uiText("admin.platform.loading.audit",undefined,adminTextHy) };
  setMessage(loading[currentView], false, true);
  try {
    const loaders = { overview:loadOverview, schools:loadSchools, school:loadSchoolDetail, accounts:loadAccounts, archive:loadArchive, deletions:loadDeletions, audit:loadAudit, regions:regions.loadRegions, region:regions.loadRegion };
    await loaders[currentView](current, arrived);
    if (!current()) return;
    $(sectionByView[currentView]).dataset.state = "ready";
    setMessage("");
  } catch (error) {
    if (!current()) return;
    setMessage("");
    if (String(error?.message) === "mfa_required") {
      hideConsole();
      $("mfaPanel").classList.remove("hidden");
      return;
    }
    showProblem(error);
  }
}

async function handleUserAction(action, userId, role) {
  if (!userId) return;
  const user = accountCache.get(userId), epoch = adminSessionEpoch;
  try {
    if (action === "set_role") {
      if (!role || !confirm(uiText("admin.platform.confirm.role",{value1:String(displayUser(user)),value2:String(roleLabel(role))},adminTextHy))) return;
      setMessage(uiText("admin.platform.saving.role",undefined,adminTextHy), false, true);
      await invoke("manage-admin-account", { action, targetUserId: userId, role });
    } else {
      const prompts = {
        suspend: uiText("admin.platform.confirm.suspend",{value1:String(displayUser(user))},adminTextHy),
        activate: uiText("admin.platform.confirm.activate",{value1:String(displayUser(user))},adminTextHy),
        archive: uiText("admin.platform.confirm.archive",{value1:String(displayUser(user))},adminTextHy),
        unarchive: uiText("admin.platform.confirm.restore",{value1:String(displayUser(user))},adminTextHy),
      };
      if (!prompts[action] || !confirm(prompts[action])) return;
      setMessage(uiText("admin.platform.saving.status",undefined,adminTextHy), false, true);
      await invoke("manage-admin-account", { action, targetUserId: userId });
    }
    if (epoch !== adminSessionEpoch) return;
    await loadCurrentView();
    if (epoch === adminSessionEpoch) setMessage(uiText("admin.platform.saved",undefined,adminTextHy));
  } catch (error) { if (epoch === adminSessionEpoch) setMessage((rateLimitMessage(error) ?? (friendlyError(error))), true); }
}

const regions = createAdminRegions({
  invoke, ask: askInDialog, say: setMessage, explain: (error) => rateLimitMessage(error) ?? friendlyError(error),
  session: () => adminSessionEpoch, pager: renderPager, reload: () => loadCurrentView(),
});

// Asks for more than yes or no. The answer is read by `answer`; closing the window in any way gives none.
function askInDialog({ title, body, submit, answer }) {
  closeDialog();
  const dialog = $("adminDialog"), form = $("adminDialogForm"), button = $("adminDialogSubmit");
  $("adminDialogTitle").textContent = title;
  $("adminDialogBody").innerHTML = body;
  button.textContent = submit;
  const update = () => { button.disabled = answer(form) == null; };
  update();
  return new Promise((resolve) => {
    let open = true;
    const finish = (value) => {
      if (!open) return;
      open = false;
      dialog.close();
      $("adminDialogBody").replaceChildren();
      resolve(value);
    };
    form.oninput = update;
    form.onsubmit = (event) => { event.preventDefault(); const value = answer(form); if (value != null) finish(value); };
    $("adminDialogClose").onclick = () => finish(null);
    dialog.oncancel = () => finish(null);
    closeDialog = () => finish(null);
    dialog.showModal();
  });
}

const requestPerson = (user) => `<p><strong>${esc(user ? displayUser(user) : uiText("admin.platform.deletedAccount",undefined,adminTextHy))}</strong>${user?.email ? ` · ${esc(user.email)}` : ""}</p>`;

// One decision about one request at a time; the list is read again before the result is reported.
async function decideDeletion(requestId, body, done) {
  if (pendingDeletionIds.has(requestId)) return;
  const epoch = adminSessionEpoch, current = () => epoch === adminSessionEpoch;
  pendingDeletionIds.add(requestId);
  setMessage(uiText("admin.platform.saving.request",undefined,adminTextHy), false, true);
  try {
    await invoke("manage-admin-account", { ...body, requestId });
    if (!current()) return;
    await loadDeletions(async () => current());
    if (current()) setMessage(done);
  } catch (error) { if (current()) setMessage((rateLimitMessage(error) ?? (friendlyError(error))), true); }
  finally { pendingDeletionIds.delete(requestId); }
}

async function approveDeletion(requestId) {
  if (!confirm(uiText("admin.platform.deletions.approveConfirm",undefined,adminTextHy))) return;
  await decideDeletion(requestId, { action:"approve_deletion" }, uiText("admin.platform.deletions.approved",undefined,adminTextHy));
}

async function executeDeletion(requestId,started=false) {
  if(pendingDeletionIds.has(requestId))return;
  if(!started){
    const button=[...document.querySelectorAll('[data-delete-execute]')].find(b=>b.dataset.deleteExecute===requestId),user=accountCache.get(button?.dataset.user);
    const expected=(user?.email||user?.displayName||"DELETE").trim().toLowerCase();
    // Typing the student's own address makes it hard to erase the wrong account.
    const typed=await askInDialog({title:uiText("admin.platform.erase.title",undefined,adminTextHy),submit:uiText("admin.platform.erase.submit",undefined,adminTextHy),
      body:`${requestPerson(user)}<p>${esc(uiText("admin.platform.erase.text",undefined,adminTextHy))}</p><label>${esc(user?.email?uiText("admin.platform.erase.email",undefined,adminTextHy):user?.displayName?uiText("admin.platform.erase.name",undefined,adminTextHy):uiText("admin.platform.erase.word",undefined,adminTextHy))}<input type="text" name="typed" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`,
      answer:form=>form.querySelector('input[name=typed]').value.trim().toLowerCase()===expected?true:null});
    if(!typed||pendingDeletionIds.has(requestId))return;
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
    setMessage(result.completed===false?(result.erasure?.retryAfterSeconds>0?uiText("admin.platform.erase.wait",{value1:String(Math.ceil(result.erasure.retryAfterSeconds/60))},adminTextHy):uiText("admin.platform.erase.files",{value1:String(result.erasure?.pendingFiles??0)},adminTextHy)):uiText("admin.platform.erase.done",undefined,adminTextHy));
  } catch(error){if(await current()){
    const readback=await loadDeletions(current).catch(()=>null);
    if(await current()){
      const completed=readback?.deletionRequests?.some(r=>r.id===requestId&&r.status==='completed');
      setMessage((rateLimitMessage(error) ?? (completed?uiText("admin.platform.erase.done",undefined,adminTextHy):friendlyError(error))),!completed);
    }
  }}
  finally{pendingDeletionIds.delete(requestId);if(await current())document.querySelectorAll('[data-delete-execute],[data-delete-reject]').forEach(b=>{if(b.dataset.deleteExecute===requestId||b.dataset.deleteReject===requestId)b.disabled=false;});}
}

async function rejectDeletion(requestId) {
  const user = accountCache.get([...document.querySelectorAll("[data-delete-reject]")].find((button) => button.dataset.deleteReject === requestId)?.dataset.user);
  // One account cannot have two open requests, and only staff have classes or materials to hand over.
  const reasons = ["not_verified", "legal_hold", ...(user?.role === "student" ? [] : ["staff_offboarding_required"])];
  const resolutionCode = await askInDialog({
    title: uiText("admin.platform.reject.title",undefined,adminTextHy), submit: uiText("admin.platform.reject.submit",undefined,adminTextHy),
    body: `${requestPerson(user)}<p>${esc(uiText("admin.platform.reject.text",undefined,adminTextHy))}</p>${reasons.map((code) => `<label class="admin-choice"><input type="radio" name="reason" value="${code}"><span><strong>${esc(rejectionLabel(code))}</strong><small>${esc(uiText("admin.platform.reject.reads",{text:String(deletionRejection(code).reason)},adminTextHy))}</small></span></label>`).join("")}`,
    answer: (form) => form.querySelector("input[name=reason]:checked")?.value ?? null,
  });
  if (resolutionCode) await decideDeletion(requestId, { action:"reject_deletion", resolutionCode }, uiText("admin.platform.deletions.rejected",undefined,adminTextHy));
}

function hideConsole() {
  $("console").classList.add("hidden");
  $("entryHeader").classList.remove("hidden");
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
  overviewData = null;
  invitations = null;
  invitationsFailed = false;
  schoolPage = accountPage = archivePage = 1;
  regions.forget();
  closeDialog();
  shownSchoolId = auditData = null;
  auditGroup = "";
  disposeSchoolAnalytics();
  disposeSchoolAnalytics = () => {};
  // Nothing about the previous account stays on the page, including what was typed.
  for (const id of ["stats", "attentionList", "weeksChart", "participationRows", "schoolInvites", "teacherInvites", "schoolDirectory", "schoolPager", "schoolDetail", "userRows", "accountPager", "archiveRows", "archivePager", "deletionRows", "deletionsDoneRows", "auditRows"]) $(id)?.replaceChildren();
  for (const id of ["invitesCount", "teacherInvitesCount", "invitesMessage", "schoolMessage", "directoryCount", "schoolTitle", "schoolCode", "schoolTeachersCount", "schoolAdminsCount", "participationTotal", "deletionTabCount", "deletionsCount", "deletionsDoneCount", "viewProblemText"]) $(id).textContent = "";
  for (const id of ["schoolSearch", "accountSearch", "accountRole", "accountStatus", "archiveSearch", "schoolName", "schoolAdminEmail"]) $(id).value = "";
  $("schoolSort").value = "name";
  for (const id of ["invitesPanel", "schoolInvitePanel", "deletionsDone", "viewProblem", "schoolNoAdmin", "schoolLearningNote", "participationMore"]) $(id).hidden = true;
  for (const id of Object.values(sectionByView)) delete $(id).dataset.state;
  $("inviteSchoolBtn").hidden = false;
  hideConsole();
  $("mfaPanel").classList.add("hidden");
  $("authMessage").textContent = "";
  setMessage("");
}

async function enterConsole(session, isCurrent = () => true) {
  if (!isCurrent()) return;
  $("authPanel").classList.add("hidden");
  $("mfaPanel").classList.add("hidden");
  hideConsole();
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
    $("authMessage").textContent = uiText("admin.platform.error.notAdmin",undefined,adminTextHy);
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
  $("entryHeader").classList.add("hidden");
  $("signOutBtn").classList.remove("hidden");
  await loadCurrentView({ allowed: isCurrent, arrived: true });
}

$("signOutBtn").addEventListener("click", () => signOutAccount(supabase, { scope: "global", redirect: "./account-access.html" }));
$("viewRetry").addEventListener("click", () => loadCurrentView({ arrived: true }));
$("invitesRetry").addEventListener("click", loadInvitations);
$("inviteSchoolBtn").addEventListener("click", () => { openInviteForm(true); $("schoolName").focus(); });
$("closeSchoolInviteBtn").addEventListener("click", () => { openInviteForm(false); $("inviteSchoolBtn").focus(); });
$("schoolForm").addEventListener("submit", inviteSchool);
// A search starts by itself after a short pause in typing, or at once with Enter.
function bindSearch(formId, inputId, resetPage) {
  let timer;
  const search = () => { clearTimeout(timer); resetPage(); void loadCurrentView(); };
  $(formId).addEventListener("submit", (event) => { event.preventDefault(); search(); });
  $(inputId).addEventListener("input", () => {
    const epoch = adminSessionEpoch, view = currentView;
    clearTimeout(timer);
    timer = setTimeout(() => { if (epoch === adminSessionEpoch && view === currentView) search(); }, 450);
  });
}
bindSearch("schoolSearchForm", "schoolSearch", () => { schoolPage = 1; });
bindSearch("regionFreeForm", "regionFreeSearch", () => regions.firstFreePage());
bindSearch("accountFilterForm", "accountSearch", () => { accountPage = 1; });
bindSearch("archiveFilterForm", "archiveSearch", () => { archivePage = 1; });
for (const id of ["accountRole", "accountStatus"]) $(id).addEventListener("change", () => { accountPage = 1; void loadCurrentView(); });
$("schoolSort").addEventListener("change", () => { schoolPage = 1; void loadCurrentView(); });
document.querySelectorAll("[data-audit]").forEach((button) => button.addEventListener("click", () => {
  auditGroup = button.dataset.audit;
  if (auditData) renderAudit(auditData);
}));
window.addEventListener("hashchange", () => { closeDialog();
  // Another tab of the school that is already shown.
  if (currentView === "school" && requestedView() === "school" && shownSchoolId && requestedSchoolId() === shownSchoolId) return showSchoolTab();
  if (!$("console").classList.contains("hidden")) void loadCurrentView({ arrived: true }); });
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
    hideConsole();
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
