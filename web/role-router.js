import { signOutAccount } from './account-signout.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { roleDestination } from "./account-roles.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
let routed = false;
let routePromise = null;
let routePromiseKey = null;
let routeGeneration = 0;
let lastRouteKey = null;
let lastRouteResult = null;
let lastRouteAt = 0;

function markRoleRoutingPending() {
  document.body?.setAttribute("data-role-routing", "pending");
}

function revealStudentRoute() {
  document.getElementById("roleBlockedPanel")?.classList.add("hidden");
  document.body?.removeAttribute("data-role-routing");
}

// The signed-in student's own display name, read in the same profile request as the
// role (no extra request), for the Home greeting. Cleared on any account change.
function publishStudentProfile(profile) {
  window.HaiEduStudentProfile = profile;
  window.dispatchEvent(new CustomEvent("haiedu-student-profile", { detail: profile }));
}

function blockStudentRoute() {
  document.body?.setAttribute("data-role-routing", "blocked");
  const panel = document.getElementById("roleBlockedPanel");
  if (panel) panel.classList.remove("hidden");
}

// A caller whose own check is out of date follows the newest one. Telling it
// "blocked" would leave a correctly signed-in page closed.
function newestRoute() {
  return routePromise ?? lastRouteResult ?? { redirected: false, blocked: true, role: null };
}

export async function routeSession(session) {
  if (routed) return { redirected: true, role: null };
  const key = session?.user?.id ?? "signed-out";
  if (routePromise && routePromiseKey === key) return routePromise;
  if (!routePromise && lastRouteKey === key && lastRouteResult && Date.now() - lastRouteAt < 1500) return lastRouteResult;

  const generation = ++routeGeneration;
  lastRouteResult = null;
  routePromiseKey = key;
  if (window.HaiEduStudentProfile && window.HaiEduStudentProfile.accountId !== key) publishStudentProfile(null);
  routePromise = (async () => {
  if (!session?.user) {
    revealStudentRoute();
    return { redirected: false, role: null };
  }

  // Hide student-only content again during any authenticated role transition.
  // This also protects a later sign-in on the student entry page from flashing
  // student UI before a staff role is redirected.
  markRoleRoutingPending();

  const { data, error } = await supabase
    .from("profiles")
    .select("role, account_status, display_name")
    .eq("id", session.user.id)
    .maybeSingle();

  // A late profile belongs to the earlier session, even after switching back.
  if (generation !== routeGeneration) return newestRoute();
  if (error || !data || !roleDestination(data.role)) {
    blockStudentRoute();
    return { redirected: false, blocked: true, role: null };
  }

  if (data.account_status !== "active") {
    routed = true;
    window.location.replace("./privacy.html");
    return { redirected: true, role: String(data.role ?? "") };
  }

  const role = String(data.role ?? "");
  const destination = roleDestination(role);
  if (role !== "student") {
    routed = true;
    window.location.replace(destination);
    return { redirected: true, role };
  }

  const displayName = typeof data.display_name === "string" ? data.display_name.trim().replace(/\s+/g, " ").slice(0, 80) : "";
  publishStudentProfile({ accountId: key, displayName });
  revealStudentRoute();
  return { redirected: false, role };
  })();

  try {
    const result = await routePromise;
    if (generation === routeGeneration) {
      lastRouteKey = key;
      lastRouteResult = result;
      lastRouteAt = Date.now();
    }
    return result;
  } finally {
    if (generation === routeGeneration) {
      routePromise = null;
      routePromiseKey = null;
    }
  }
}

document.getElementById("blockedSignOutBtn")?.addEventListener("click", async () => {
  await signOutAccount(supabase, { redirect: "./account-access" });
});

supabase.auth.onAuthStateChange((event, session) => {
  if (event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION") return;
  void routeSession(session);
});

export const roleRoutingReady = (async () => {
  const generation = routeGeneration;
  const { data } = await supabase.auth.getSession();
  // A newer auth event already owns the page: a sign-in or a sign-out during boot.
  if (generation !== routeGeneration) return newestRoute();
  return routeSession(data.session);
})();
