import {uiText} from './interface-locale.mjs';
import {accessTextHy} from './access-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import { showSignOutNotice } from './account-signout.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { roleDestination, studentDestination, studentJoinRequest } from "./account-roles.js";
import { newPasswordProblem, authErrorMessage } from "./auth-feedback.mjs";
import { AUTH_CHALLENGE } from "./auth-challenge-config.mjs";
import { createAuthChallenge, markChallengePrompt } from "./auth-challenge.mjs";

showSignOutNotice();

const hashParams = new URLSearchParams(location.hash.slice(1));
const searchParams = new URLSearchParams(location.search);
const flowHint = hashParams.get("type") || searchParams.get("type");
const linkError = hashParams.get("error_code") || searchParams.get("error_code") ||
  (hashParams.get("error") === "access_denied" || searchParams.get("error") === "access_denied"
    ? "access_denied" : null);
const resetView = searchParams.get("view") === "reset";
const registerView = searchParams.get("view") === "register";
const studentInvitationFromUrl = searchParams.get("student_invitation");
const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
const authChallenge = createAuthChallenge(AUTH_CHALLENGE, { document, window });
let initialAuthReady = false;
window.addEventListener("pagehide", () => authChallenge.destroy());
window.addEventListener("pageshow", (event) => {
  if (!event.persisted || !initialAuthReady) return;
  const panel = ["loginPanel", "registerPanel", "studentInvitePanel", "resetPanel", "passwordPanel"]
    .find(id => !$(id).classList.contains("hidden"));
  if (panel) show(panel);
});
const redirect = `${location.origin}/account-access`;
const studentInvitationKey = "haiedu:student-invitation";
// Keep a pending school token out of the address before loading any challenge.
// Preserve the Auth fragment until the SDK has established its session.
if (studentInvitationFromUrl) {
  sessionStorage.setItem(studentInvitationKey, studentInvitationFromUrl);
  const clean = new URL(location.href);
  clean.searchParams.delete("student_invitation");
  history.replaceState(null, "", `${clean.pathname}${clean.search}${clean.hash}`);
}
if (linkError) {
  sessionStorage.removeItem(studentInvitationKey);
  messageForLinkError();
  // Drop the one-time error fragment without retaining or exposing any link tokens.
  history.replaceState(null, "", location.pathname);
}
function accountViewPath(view) {
  const params = new URLSearchParams({ ...(view ? { view } : {}), ...studentJoinRequest(location.search) });
  return location.pathname + (params.size ? "?" + params : "");
}
$("showRegisterLink").href = accountViewPath("register");

function messageForLinkError() {
  const notice = $("linkErrorMessage");
  notice.textContent = linkError === "otp_expired"
    ? uiText('access.link.expired', undefined, accessTextHy)
    : uiText('access.link.failed', undefined, accessTextHy);
  notice.classList.remove("hidden");
}
function show(panel) {
  for (const id of ["loginPanel", "registerPanel", "studentInvitePanel", "resetPanel", "passwordPanel"])
    $(id).classList.toggle("hidden", id !== panel);
  const form = ({ loginPanel: $("loginForm"), registerPanel: $("registerForm"), resetPanel: $("resetForm") })[panel];
  if (form && initialAuthReady) {
    authChallenge.mount(form, {
      before: form.querySelector(".auth-actions"),
      messageElement: $(form.id.replace(/Form$/, "Message")),
    });
  } else authChallenge.destroy();
}
function message(id, text, error = false, cause) {
  markChallengePrompt($(id), cause);
  $(id).textContent = text;
  $(id).style.color = error ? "#8a3342" : "#356246";
}
async function routeByRole(messageId = "loginMessage") {
  const { data: auth, error: authError } = await supabase.auth.getUser();
  const id = auth.user?.id;
  if (authError || !id) { show("loginPanel"); return message("loginMessage", (rateLimitMessage(authError) ?? (uiText('access.session.failed', undefined, accessTextHy))), true); }
  const { data: profile, error: profileError } = await supabase.from("profiles")
    .select("role,account_status").eq("id", id).maybeSingle();
  if (profileError || !profile || !roleDestination(profile.role)) {
    message(messageId, uiText('access.role.failed', undefined, accessTextHy), true); return;
  }
  if (profile.account_status !== "active") {
    message(messageId, uiText('access.account.inactive', undefined, accessTextHy), true); return;
  }
  location.replace(profile.role === "student" ? studentDestination(location.search) : roleDestination(profile.role));
}

function storeAndHideStudentInvitation() {
  if (studentInvitationFromUrl) sessionStorage.setItem(studentInvitationKey, studentInvitationFromUrl);
  const clean = new URL(location.href);
  clean.searchParams.delete("student_invitation");
  clean.hash = "";
  history.replaceState(null, "", `${clean.pathname}${clean.search}`);
}

async function prepareStudentInvitation() {
  const enrollmentToken = studentInvitationFromUrl || sessionStorage.getItem(studentInvitationKey);
  if (!enrollmentToken) return false;
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return false;
  const { data: profile, error: profileError } = await supabase.from("profiles")
    .select("role,account_status,display_name").eq("id", auth.user.id).maybeSingle();
  if (profileError || profile?.role !== "student" || profile.account_status !== "active") {
    show("loginPanel");
    message("loginMessage", uiText('access.invitation.studentOnly', undefined, accessTextHy), true);
    return true;
  }
  storeAndHideStudentInvitation();
  $("studentDisplayName").value = profile.display_name || "";
  const requiresPassword = flowHint === "invite";
  $("studentPasswordFields").classList.toggle("hidden", !requiresPassword);
  $("studentPassword").required = requiresPassword;
  $("studentPasswordConfirm").required = requiresPassword;
  show("studentInvitePanel");
  return true;
}

$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  if (button.disabled) return;
  button.disabled = true;
  let challenge;
  try {
    challenge = authChallenge.take();
    message("loginMessage", uiText('access.login.pending', undefined, accessTextHy));
    const { error } = await supabase.auth.signInWithPassword({
      email: $("loginEmail").value.trim(), password: $("loginPassword").value,
      ...(challenge.token ? { options: { captchaToken: challenge.token } } : {}),
    });
    if (error) throw error;
    await routeByRole();
  } catch (error) {
    message("loginMessage", (rateLimitMessage(error) ?? (authErrorMessage(error, "login"))), true, error);
  } finally { challenge?.finish(); button.disabled = false; }
});
$("registerForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = $("registerPassword").value;
  const problem = newPasswordProblem(password, $("registerConfirm").value);
  if (problem) return message("registerMessage", problem, true);
  const button = event.currentTarget.querySelector('button[type="submit"]');
  if (button.disabled) return;
  button.disabled = true;
  let challenge;
  try {
    challenge = authChallenge.take();
    const { data, error } = await supabase.auth.signUp({
      email: $("registerEmail").value.trim(), password,
      options: { emailRedirectTo: redirect, ...(challenge.token ? { captchaToken: challenge.token } : {}) },
    });
    if (error) throw error;
    if (!data.session) return message("registerMessage", uiText('access.register.checkEmail', undefined, accessTextHy));
    await routeByRole("registerMessage");
  } catch (error) {
    message("registerMessage", (rateLimitMessage(error) ?? (authErrorMessage(error, "register"))), true, error);
  } finally { challenge?.finish(); button.disabled = false; }
});
function returnToLogin(messageId) {
  if (!initialAuthReady) return message(messageId, uiText('access.login.pending', undefined, accessTextHy));
  history.replaceState(null, "", accountViewPath());
  show("loginPanel");
  $("loginEmail").focus();
}
$("registerBackBtn").addEventListener("click", () => returnToLogin("registerMessage"));
$("studentInviteForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const enrollmentToken = sessionStorage.getItem(studentInvitationKey);
  const displayName = $("studentDisplayName").value.trim().replace(/\s+/g, " ");
  if (!enrollmentToken || displayName.length < 2 || displayName.length > 80 || !$("studentConsent").checked) {
    return message("studentInviteMessage", uiText('access.invitation.details', undefined, accessTextHy), true);
  }
  const requiresPassword = !$("studentPasswordFields").classList.contains("hidden");
  if (requiresPassword) {
    const password = $("studentPassword").value;
    const problem = newPasswordProblem(password, $("studentPasswordConfirm").value);
    if (problem) return message("studentInviteMessage", problem, true);
  }
  const button = event.currentTarget.querySelector('button[type="submit"]');
  if (button.disabled) return;
  button.disabled = true;
  message("studentInviteMessage", uiText('access.invitation.pending', undefined, accessTextHy));
  let stage = "password";
  try {
    if (requiresPassword) {
      const { error: passwordError } = await supabase.auth.updateUser({ password: $("studentPassword").value });
      if (passwordError) throw passwordError;
    }
    stage = "invitation";
    const { data, error } = await invokeRateAware(supabase,"complete-student-invitation", {
      body: { token: enrollmentToken, displayName, acceptanceVersion: "student-school-access-v1" },
    });
    if (error || data?.completed !== true) {
      return message("studentInviteMessage", (rateLimitMessage(error) ?? (uiText('access.invitation.unavailable', undefined, accessTextHy))), true);
    }
    sessionStorage.removeItem(studentInvitationKey);
    await routeByRole("studentInviteMessage");
  } catch (error) {
    message("studentInviteMessage", (rateLimitMessage(error) ?? (authErrorMessage(error, stage))), true);
  } finally { button.disabled = false; }
});
$("showResetBtn").addEventListener("click", () => {
  if (!initialAuthReady) return message("loginMessage", uiText('access.login.pending', undefined, accessTextHy));
  $("resetEmail").value = $("loginEmail").value;
  history.replaceState(null, "", accountViewPath("reset"));
  show("resetPanel");
  $("resetEmail").focus();
});
$("backBtn").addEventListener("click", () => returnToLogin("resetMessage"));
$("resetForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  if (button.disabled) return;
  button.disabled = true;
  let challenge;
  try {
    challenge = authChallenge.take();
    const { error } = await supabase.auth.resetPasswordForEmail($("resetEmail").value.trim(), {
      redirectTo: redirect, ...(challenge.token ? { captchaToken: challenge.token } : {}),
    });
    if (error) throw error;
    message("resetMessage", uiText('access.recovery.checkEmail', undefined, accessTextHy));
  } catch (error) {
    message("resetMessage", (rateLimitMessage(error) ?? (authErrorMessage(error, "reset"))), true, error);
  } finally { challenge?.finish(); button.disabled = false; }
});
$("passwordForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = $("newPassword").value;
  const problem = newPasswordProblem(password, $("confirmPassword").value);
  if (problem) return message("passwordMessage", problem, true);
  const button = event.currentTarget.querySelector('button[type="submit"]');
  if (button.disabled) return;
  button.disabled = true;
  try {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    const { error: activationError } = await invokeRateAware(supabase,"accept-staff-account", { body: {} });
    if (activationError) {
      const { data: auth } = await supabase.auth.getUser();
      const { data: profile } = await supabase.from("profiles").select("role")
        .eq("id", auth.user?.id ?? "00000000-0000-0000-0000-000000000000").maybeSingle();
      if (flowHint === "invite" || (flowHint !== "recovery" && profile?.role === "student")) {
        return message("passwordMessage", (rateLimitMessage(activationError) ?? (uiText('access.invitation.activationFailed', undefined, accessTextHy))), true);
      }
    }
    await routeByRole("passwordMessage");
  } catch (error) {
    message("passwordMessage", (rateLimitMessage(error) ?? (authErrorMessage(error, "password"))), true);
  } finally { button.disabled = false; }
});

supabase.auth.onAuthStateChange((event, session) => {
  if (!linkError && session) {
    if (studentInvitationFromUrl || sessionStorage.getItem(studentInvitationKey)) {
      setTimeout(() => prepareStudentInvitation(), 0);
    } else if (event === "PASSWORD_RECOVERY" || flowHint === "invite" || flowHint === "recovery") {
      show("passwordPanel");
    }
  }
});
const { data: initial } = await supabase.auth.getSession();
initialAuthReady = true;
if (linkError) show("loginPanel");
else if (initial.session && (studentInvitationFromUrl || sessionStorage.getItem(studentInvitationKey))) await prepareStudentInvitation();
else if (initial.session && (flowHint === "invite" || flowHint === "recovery")) show("passwordPanel");
else if (resetView && !flowHint) show("resetPanel");
else if (initial.session) await routeByRole();
else if (registerView && !flowHint) show("registerPanel");
else show("loginPanel");
