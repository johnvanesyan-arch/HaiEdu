import {uiText} from './interface-locale.mjs';
import {privacyTextHy} from './privacy-copy.hy.mjs';
import {escapeHtml} from './text-safety.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {taskPrivacyRows,erasurePresentation} from './task-privacy-view.mjs';
import { signOutAccount, showSessionReadFailure, clearSessionReadFailure } from './account-signout.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { authErrorMessage } from "./auth-feedback.mjs";
import {errorTextHy,ownErrorLabel} from './interface-errors.hy.mjs';
import { AUTH_CHALLENGE } from "./auth-challenge-config.mjs";
import { createAuthChallenge, markChallengePrompt } from "./auth-challenge.mjs";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
const passwordChallenge = createAuthChallenge(AUTH_CHALLENGE, { document, window });
window.addEventListener("pagehide", () => passwordChallenge.destroy());
let state = null;
let accountEpoch = 0;
let accountRequest = 0;
let accountActor;
const accountHomes = {student:"./index.html",teacher:"./teacher.html?view=home",school_admin:"./school-admin.html",admin:"./admin.html",content_admin:"./content.html"};

function clearAccount(signedOut = false) {
  passwordChallenge.destroy();
  clearSessionReadFailure();
  state = null;
  for (const id of ['displayNameInput', 'newEmailInput']) $(id).value = '';
  for (const id of ['analyticsOptIn', 'researchOptIn']) $(id).checked = false;
  for (const id of ['accountTitle', 'accountRole', 'accountStatus', 'accountEmail', 'inventory',
    'nameMessage', 'emailChangeMessage', 'passwordChangeMessage', 'privacyMessage', 'deletionMessage']) $(id).textContent = '';
  document.body.removeAttribute("data-haiedu-student");
  document.body.removeAttribute("data-staff-account");
  document.documentElement.removeAttribute("data-haiedu-student-root");
  document.body.toggleAttribute("data-forest-surface", signedOut);
  document.body.toggleAttribute("data-account-pending", !signedOut);
  $("accountHomeLink").href = "./index.html";
  $("content").classList.add("hidden");
  $("signOutBtn").classList.add("hidden");
  $("signedOut").classList.toggle("hidden", !signedOut);
  $("loading").classList.toggle("hidden", signedOut);
  $("loading").textContent = uiText('privacy.loading', undefined, privacyTextHy);
}


function setMessage(id, text, bad = false, cause) {
  if (text === 'account_session_changed') return;
  const el = $(id);
  markChallengePrompt(el, cause);
  el.textContent = text || "";
  el.style.color = bad ? "#8a3342" : "#356246";
}

function privacyErrorText(error) {
  if (error?.message === 'account_session_changed') return 'account_session_changed';
  const labels = {
    deletion_execution_started: uiText('privacy.deletion.executionStarted', undefined, privacyTextHy),
  };
  return rateLimitMessage(error) ?? ownErrorLabel(labels,error?.code)
    ?? ownErrorLabel(labels,error?.message) ?? errorTextHy.operationRetry;
}

async function withinAccount(action) {
  const epoch = accountEpoch, actor = accountActor;
  const changed = () => epoch !== accountEpoch || actor !== accountActor;
  try {
    const result = await action();
    if (changed()) throw Error('account_session_changed');
    return result;
  } catch (error) {
    if (changed()) throw Error('account_session_changed');
    throw error;
  }
}

async function invoke(name, body = {}) {
  return withinAccount(async () => {
    const { data, error, response: resultResponse } = await invokeRateAware(supabase,name, { body });
    if (error) {
      if (rateLimitMessage(error)) throw error;
      const response = error.context ?? resultResponse;
      const payload = response instanceof Response ? await response.clone().json().catch(() => null) : null;
      const problem = new Error(data?.detail || data?.error || error.message);
      problem.code = payload?.error ?? data?.error ?? error.code;
      problem.status = response?.status ?? error.status ?? 0;
      problem.detail = payload?.detail ?? data?.detail ?? '';
      throw problem;
    }
    if (data?.error) {
      if (rateLimitMessage(data.error)) throw data.error;
      const problem = new Error(data.detail || data.error);
      problem.code = data.error; problem.status = resultResponse?.status ?? 200; problem.detail = data.detail ?? '';
      throw problem;
    }
    return data;
  });
}

function roleLabel(role) {
  return ({
    student: uiText('privacy.role.student', undefined, privacyTextHy),
    teacher: uiText('privacy.role.teacher', undefined, privacyTextHy),
    school_admin: uiText('privacy.role.school_admin', undefined, privacyTextHy),
    content_admin: uiText('privacy.role.content_admin', undefined, privacyTextHy),
    admin: uiText('privacy.role.admin', undefined, privacyTextHy),
    parent: uiText('privacy.role.parent', undefined, privacyTextHy),
  })[role] || role;
}

function statusLabel(status) {
  return ({
    active: uiText('privacy.status.active', undefined, privacyTextHy),
    suspended: uiText('privacy.status.suspended', undefined, privacyTextHy),
    deletion_pending: uiText('privacy.status.deletion_pending', undefined, privacyTextHy),
  })[status] || status;
}

function inventoryPresentation(role, inventory) {
  const minimization = uiText('privacy.minimization', undefined, privacyTextHy);
  const views = {
    student: {
      title: uiText('privacy.student.title', undefined, privacyTextHy),
      description: uiText('privacy.student.description', undefined, privacyTextHy),
      rows: [
        [uiText('privacy.row.classMemberships', undefined, privacyTextHy), inventory.classMemberships ?? 0],
        [uiText('privacy.row.invitationsReceived', undefined, privacyTextHy), inventory.invitationsReceived ?? 0],
        [uiText('privacy.row.materialAssignmentsReceived', undefined, privacyTextHy), inventory.materialAssignmentsReceived ?? 0],
        [uiText('privacy.row.writingAssignmentsReceived', undefined, privacyTextHy), inventory.writingAssignmentsReceived ?? 0],
        [uiText('privacy.row.attempts', undefined, privacyTextHy), inventory.attempts ?? 0],
        [uiText('privacy.row.learningSessions', undefined, privacyTextHy), inventory.learningSessions ?? 0],
        [uiText('privacy.row.masteryRows', undefined, privacyTextHy), inventory.masteryRows ?? 0],
        [uiText('privacy.row.remediationEvents', undefined, privacyTextHy), inventory.remediationEvents ?? 0],
        [uiText('privacy.row.writtenWork', undefined, privacyTextHy), inventory.writtenWork ?? 0],
        [uiText('privacy.row.responseDrafts', undefined, privacyTextHy), inventory.responseDrafts ?? 0],
        [uiText('privacy.row.audioDeliveries', undefined, privacyTextHy), inventory.audioDeliveries ?? 0],
        [uiText('privacy.row.assessedAudioRecordings', undefined, privacyTextHy), inventory.assessedAudioRecordings ?? 0],
        [uiText('privacy.row.sourceFamilyExposures', undefined, privacyTextHy), inventory.sourceFamilyExposures ?? 0],
      ],
    },
    teacher: {
      title: uiText('privacy.teacher.title', undefined, privacyTextHy),
      description: uiText('privacy.teacher.description', undefined, privacyTextHy),
      rows: [
        [uiText('privacy.row.institutionalMemberships', undefined, privacyTextHy), inventory.institutionalMemberships ?? 0],
        [uiText('privacy.row.teachingAssignments', undefined, privacyTextHy), inventory.teachingAssignments ?? 0],
        [uiText('privacy.row.materialAssignmentsSent', undefined, privacyTextHy), inventory.materialAssignmentsSent ?? 0],
        [uiText('privacy.row.writingAssignmentsSent', undefined, privacyTextHy), inventory.writingAssignmentsSent ?? 0],
        [uiText('privacy.row.writtenReviews', undefined, privacyTextHy), inventory.writtenReviews ?? 0],
        [uiText('privacy.row.feedbackDrafts', undefined, privacyTextHy), inventory.feedbackDrafts ?? 0],
        [uiText('privacy.row.feedbackSnippets', undefined, privacyTextHy), inventory.feedbackSnippets ?? 0],
        [uiText('privacy.row.feedbackReceipts', undefined, privacyTextHy), inventory.feedbackReceipts ?? 0],
        [uiText('privacy.row.createdInvitations', undefined, privacyTextHy), inventory.invitationRecords ?? 0],
        [uiText('privacy.row.auditEvents', undefined, privacyTextHy), inventory.auditEvents ?? 0],
      ],
    },
    school_admin: {
      title: uiText('privacy.schoolAdmin.title', undefined, privacyTextHy),
      description: uiText('privacy.schoolAdmin.description', undefined, privacyTextHy),
      rows: [
        [uiText('privacy.row.institutionalMemberships', undefined, privacyTextHy), inventory.institutionalMemberships ?? 0],
        [uiText('privacy.row.sentInvitations', undefined, privacyTextHy), inventory.invitationRecords ?? 0],
        [uiText('privacy.row.auditEvents', undefined, privacyTextHy), inventory.auditEvents ?? 0],
      ],
    },
    content_admin: {
      title: uiText('privacy.contentAdmin.title', undefined, privacyTextHy),
      description: uiText('privacy.contentAdmin.description', undefined, privacyTextHy),
      rows: [
        [uiText('privacy.row.contentReviews', undefined, privacyTextHy), inventory.contentReviews ?? 0],
        [uiText('privacy.row.writtenTaskReviews', undefined, privacyTextHy), inventory.writtenTaskReviews ?? 0],
        [uiText('privacy.row.materialVersions', undefined, privacyTextHy), inventory.materialVersions ?? 0],
        [uiText('privacy.row.materialReviews', undefined, privacyTextHy), inventory.materialReviews ?? 0],
        [uiText('privacy.row.materialEvents', undefined, privacyTextHy), inventory.materialEvents ?? 0],
        [uiText('privacy.row.auditEvents', undefined, privacyTextHy), inventory.auditEvents ?? 0],
      ],
    },
    admin: {
      title: uiText('privacy.admin.title', undefined, privacyTextHy),
      description: uiText('privacy.admin.description', undefined, privacyTextHy),
      rows: [[uiText('privacy.row.writtenTaskReviews', undefined, privacyTextHy), inventory.writtenTaskReviews ?? 0],
        [uiText('privacy.row.materialVersions', undefined, privacyTextHy), inventory.materialVersions ?? 0],
        [uiText('privacy.row.materialReviews', undefined, privacyTextHy), inventory.materialReviews ?? 0],
        [uiText('privacy.row.materialEvents', undefined, privacyTextHy), inventory.materialEvents ?? 0], [uiText('privacy.row.auditEvents', undefined, privacyTextHy), inventory.auditEvents ?? 0]],
    },
  };
  return views[role] || {
    title: uiText('privacy.generic.title', undefined, privacyTextHy),
    description: uiText('privacy.generic.description', undefined, privacyTextHy),
    rows: [[uiText('privacy.row.auditEvents', undefined, privacyTextHy), inventory.auditEvents ?? 0]],
    minimization,
  };
}

function deletionLabel(request) {
  if (!request) return uiText('privacy.deletion.none', undefined, privacyTextHy);
  if(request.status==="processing"&&erasurePresentation(request).started)return erasurePresentation(request).progress;
  const labels = {
    pending: uiText('privacy.deletion.pending', undefined, privacyTextHy),
    processing: uiText('privacy.deletion.processing', undefined, privacyTextHy),
    completed: uiText('privacy.deletion.completed', undefined, privacyTextHy),
    rejected: uiText('privacy.deletion.rejected', undefined, privacyTextHy),
    cancelled: uiText('privacy.deletion.cancelled', undefined, privacyTextHy),
  };
  return labels[request.status] || request.status;
}

function render(data) {
  clearSessionReadFailure();
  state = data;
  document.body.removeAttribute("data-account-pending");
  document.body.removeAttribute("data-forest-surface");
  $("accountHomeLink").href = accountHomes[data.account.role] || "./index.html";
  document.body.toggleAttribute("data-haiedu-student", data.account.role === "student");
  document.body.toggleAttribute("data-staff-account", Object.hasOwn(accountHomes, data.account.role) && data.account.role !== "student");
  document.documentElement.toggleAttribute("data-haiedu-student-root", data.account.role === "student");
  $("loading").classList.add("hidden");
  $("signedOut").classList.add("hidden");
  $("content").classList.remove("hidden");
  $("signOutBtn").classList.remove("hidden");

  $("accountTitle").textContent = data.account.displayName || uiText('privacy.account.title', undefined, privacyTextHy);
  $("accountRole").textContent = roleLabel(data.account.role);
  $("accountStatus").textContent = erasurePresentation(data.latestDeletionRequest).started && data.account.status === "deletion_pending"
    ? uiText('privacy.deletion.inProgress', undefined, privacyTextHy) : statusLabel(data.account.status);
  $("accountEmail").textContent = data.account.email || "—";
  $("displayNameInput").value = data.account.displayName || "";

  $("analyticsOptIn").checked = data.preferences?.product_analytics_opt_in === true;
  $("researchOptIn").checked = data.preferences?.research_use_opt_in === true;

  const inventory = data.dataInventory || {};
  const presentation = inventoryPresentation(data.account.role, inventory);
  $("inventoryTitle").textContent = presentation.title;
  $("inventoryDescription").textContent = presentation.description;
  $("inventoryMinimization").textContent = presentation.minimization || uiText('privacy.minimization', undefined, privacyTextHy);
  $("inventory").innerHTML = [...presentation.rows,...taskPrivacyRows(inventory.teacherTasks)].map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("");

  const request = data.latestDeletionRequest;
  $("deletionState").textContent = deletionLabel(request);
  const deletion=erasurePresentation(request);
  $("requestDeletionBtn").classList.toggle("hidden",deletion.open);
  $("cancelDeletionBtn").classList.toggle("hidden",!deletion.canCancel);

  const deletionPending = data.account.status === "deletion_pending";
  $("displayNameInput").disabled = deletionPending;
  $("saveNameBtn").disabled = deletionPending;
  $("analyticsOptIn").disabled = deletionPending;
  $("researchOptIn").disabled = deletionPending;
  $("savePrivacyBtn").disabled = deletionPending;
  $("newEmailInput").disabled = deletionPending;
  $("changeEmailBtn").disabled = deletionPending;
  $("changePasswordBtn").disabled = deletionPending;
}

async function refresh() {
  const epoch = accountEpoch, request = ++accountRequest;
  const current = () => epoch === accountEpoch && request === accountRequest;
  try {
    const { data: sessionData, error } = await supabase.auth.getSession();
    if (!current()) return;
    if (error) throw error;
    const actor = sessionData.session?.user?.id || null;
    if (!actor) { accountActor = null; clearAccount(true); return; }
    accountActor = actor;
    const data = await invoke("get-my-privacy");
    if (current() && accountActor === actor) render(data);
  } catch (err) {
    if (!current()) return;
    clearAccount();
    $("loading").textContent = uiText('privacy.loadFailed', undefined, privacyTextHy);
    showSessionReadFailure(refresh);
  }
}

$("saveNameBtn").addEventListener("click", async () => {
  try {
    setMessage("nameMessage", uiText('privacy.saving', undefined, privacyTextHy));
    const result = await invoke("manage-my-privacy", { action: "update_display_name", displayName: $("displayNameInput").value });
    setMessage("nameMessage", uiText('privacy.name.saved', undefined, privacyTextHy));
    if (state) state.account.displayName = result.profile.display_name;
  } catch (err) { setMessage("nameMessage", privacyErrorText(err), true); }
});

$("changeEmailForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const epoch = accountEpoch;
  const email = $("newEmailInput").value.trim();
  const button = $("changeEmailBtn");
  if (!email || email.toLowerCase() === state?.account?.email?.toLowerCase()) {
    setMessage("emailChangeMessage", uiText('privacy.email.required', undefined, privacyTextHy), true);
    return;
  }
  button.disabled = true;
  setMessage("emailChangeMessage", uiText('privacy.email.sending', undefined, privacyTextHy));
  try {
    const { error } = await withinAccount(() => supabase.auth.updateUser(
      { email },
      { emailRedirectTo: `${location.origin}/account-access` },
    ));
    if (error) throw error;
    $("newEmailInput").value = "";
    setMessage("emailChangeMessage", uiText('privacy.email.sent', undefined, privacyTextHy));
  } catch (err) {
    setMessage("emailChangeMessage", (rateLimitMessage(err) ?? (authErrorMessage(err, "email"))), true);
  } finally {
    if (epoch === accountEpoch) button.disabled = false;
  }
});

$("changePasswordBtn").addEventListener("click", async () => {
  const epoch = accountEpoch;
  const button = $("changePasswordBtn");
  if (button.disabled) return;
  button.disabled = true;
  setMessage("passwordChangeMessage", uiText('privacy.password.sending', undefined, privacyTextHy));
  let challenge;
  try {
    const feedback = $("passwordChangeMessage");
    passwordChallenge.mount(button.parentElement, { before: feedback, messageElement: feedback });
    challenge = passwordChallenge.take();
    const { data, error: userError } = await withinAccount(() => supabase.auth.getUser());
    if (userError || !data.user?.email) throw userError || new Error(uiText('privacy.password.noEmail', undefined, privacyTextHy));
    const { error } = await withinAccount(() => supabase.auth.resetPasswordForEmail(data.user.email, {
      redirectTo: `${location.origin}/account-access`,
      ...(challenge.token ? { captchaToken: challenge.token } : {}),
    }));
    if (error) throw error;
    setMessage("passwordChangeMessage", uiText('privacy.password.sent', undefined, privacyTextHy));
  } catch (err) {
    setMessage("passwordChangeMessage", (rateLimitMessage(err) ?? (authErrorMessage(err, "reset"))), true, err);
  } finally {
    challenge?.finish();
    if (epoch === accountEpoch) button.disabled = false;
  }
});

$("savePrivacyBtn").addEventListener("click", async () => {
  const preferences = { productAnalytics: $("analyticsOptIn").checked, researchUse: $("researchOptIn").checked };
  try {
    setMessage("privacyMessage", uiText('privacy.saving', undefined, privacyTextHy));
    await invoke("manage-my-privacy", {
      action: "save_preferences",
      ...preferences,
    });
    if (state) state.preferences = { ...state.preferences, product_analytics_opt_in: preferences.productAnalytics, research_use_opt_in: preferences.researchUse };
    setMessage("privacyMessage", uiText('privacy.preferences.saved', undefined, privacyTextHy));
  } catch (err) { setMessage("privacyMessage", privacyErrorText(err), true); }
});

$("requestDeletionBtn").addEventListener("click", async () => {
  if (!confirm(uiText('privacy.deletion.confirm', undefined, privacyTextHy))) return;
  try {
    setMessage("deletionMessage", uiText('privacy.deletion.sending', undefined, privacyTextHy));
    await invoke("manage-my-privacy", { action: "request_deletion" });
    setMessage("deletionMessage", uiText('privacy.deletion.sent', undefined, privacyTextHy));
    await refresh();
  } catch (err) { setMessage("deletionMessage", privacyErrorText(err), true); }
});

$("cancelDeletionBtn").addEventListener("click", async () => {
  if (!confirm(uiText('privacy.deletion.confirmCancel', undefined, privacyTextHy))) return;
  try {
    setMessage("deletionMessage", uiText('privacy.deletion.cancelling', undefined, privacyTextHy));
    await invoke("manage-my-privacy", { action: "cancel_deletion" });
    setMessage("deletionMessage", uiText('privacy.deletion.cancelledNotice', undefined, privacyTextHy));
    await refresh();
  } catch (err) { setMessage("deletionMessage", privacyErrorText(err), true); }
});

$("signOutBtn").addEventListener("click", async () => {
  await signOutAccount(supabase, { redirect: "./index.html", canLeave: () => {
    const dirty = state && ($("displayNameInput").value !== (state.account.displayName || "")
      || $("newEmailInput").value.trim() || $("analyticsOptIn").checked !== (state.preferences?.product_analytics_opt_in === true)
      || $("researchOptIn").checked !== (state.preferences?.research_use_opt_in === true));
    return !dirty || window.confirm(uiText('privacy.signOut.unsaved', undefined, privacyTextHy));
  } });
});

supabase.auth.onAuthStateChange((_event, session) => {
  const actor = session?.user?.id || null;
  if (actor === accountActor) return;
  accountActor = actor;
  accountEpoch++;
  accountRequest++;
  clearAccount(!actor);
  // Do not await Supabase methods from its authentication callback.
  if (actor) queueMicrotask(() => { void refresh(); });
});

refresh();
