import { showSignOutNotice } from './account-signout.mjs';
import {uiText} from './interface-locale.mjs';
function ensurePlatformFavicon() {
  if (typeof document === "undefined") return;
  if (document.querySelector('link[data-haiedu-platform-favicon="true"]')) return;
  const existing = document.querySelector('link[rel~="icon"]');
  if (existing) {
    existing.dataset.haieduPlatformFavicon = "true";
    return;
  }
  const icon = document.createElement("link");
  icon.rel = "icon";
  icon.type = "image/svg+xml";
  icon.sizes = "any";
  icon.href = "/assets/haiedu-icon.svg?v=20260928";
  icon.dataset.haieduPlatformFavicon = "true";
  document.head.appendChild(icon);
}

ensurePlatformFavicon();
showSignOutNotice();

import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

let uxClientPromise = null;
async function getUxSupabase() {
  if (window.__haieduSupabaseClient) return window.__haieduSupabaseClient;
  if (!uxClientPromise) uxClientPromise = import("./supabase-browser.bundle.mjs")
    .then(({ createClient }) => window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY))
    .finally(() => { uxClientPromise = null; });
  return uxClientPromise;
}
const terminalAuthMessageKey = "amp-terminal-auth-message";

function ensureSkipLink() {
  const main = document.querySelector("main");
  if (!main) return;
  if (!main.id) main.id = "mainContent";
  if (!main.hasAttribute("tabindex")) main.tabIndex = -1;
  if (document.querySelector(".skip-link")) return;
  const link = document.createElement("a");
  link.className = "skip-link";
  link.href = `#${main.id}`;
  link.textContent = uiText('a11y.skipToContent');
  document.body.prepend(link);
}

function ensureGlobalStatus() {
  let status = document.getElementById("uxGlobalStatus");
  if (!status) {
    status = document.createElement("div");
    status.id = "uxGlobalStatus";
    status.className = "ux-status hidden";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    document.body.appendChild(status);
  }
  return status;
}

function announce(text, error = false) {
  const status = ensureGlobalStatus();
  status.textContent = text;
  status.classList.toggle("error", error);
  status.classList.remove("hidden");
  clearTimeout(announce.timer);
  announce.timer = setTimeout(() => status.classList.add("hidden"), 5000);
}

function isTerminalAuthError(error) {
  // A network failure, timeout, rate limit or unknown server error is not proof
  // that a stored session is invalid. Keep authorization decisions on the server.
  return new Set([
    "user_not_found", "user_banned", "session_not_found", "session_expired",
    "refresh_token_not_found", "refresh_token_already_used", "bad_jwt",
  ]).has(error?.code);
}

async function handleTerminalAuthFailure() {
  let session;
  let error;
  let uxSupabase;
  try {
    uxSupabase = await getUxSupabase();
    const { data: sessionData } = await uxSupabase.auth.getSession();
    session = sessionData?.session;
    if (!session) return false;

    const result = await uxSupabase.auth.getUser();
    if (!result.error && result.data?.user) return false;
    error = result.error;
    if (!isTerminalAuthError(error)) {
      announce(uiText('ux.authCheckUnavailable'), true);
      return false;
    }

    // A delayed failure for an older token must not erase a refreshed session
    // or another account that signed in while this request was pending.
    const { data: current } = await uxSupabase.auth.getSession();
    if (!current?.session || current.session.user?.id !== session.user?.id
      || current.session.access_token !== session.access_token) return false;
  } catch {
    announce(uiText('ux.authCheckUnavailable'), true);
    return false;
  }

  try {
    // The SDK may clear locally even when it returns a remote error. A fresh
    // session (or unreadable state) must never be treated as signed out.
    await uxSupabase.auth.signOut({ scope: "local" });
    const result = await uxSupabase.auth.getSession();
    if (result.error || !result.data || !Object.hasOwn(result.data, "session")) throw Error("session_unavailable");
    if (result.data.session) return false;
  } catch {
    announce(uiText('ux.signOutUnconfirmed'), true);
    return false;
  }

  sessionStorage.setItem(terminalAuthMessageKey, error.code === "user_not_found"
    ? uiText('ux.accountUnavailable')
    : uiText('ux.sessionInvalid'));
  if (!location.pathname.endsWith("/index.html") && location.pathname !== "/") {
    location.replace("./index.html");
  } else {
    location.reload();
  }
  return true;
}

function showTerminalAuthMessage() {
  const message = sessionStorage.getItem(terminalAuthMessageKey);
  if (!message) return;
  sessionStorage.removeItem(terminalAuthMessageKey);
  const authMessage = document.getElementById("authMessage");
  if (authMessage) {
    authMessage.textContent = message;
    authMessage.style.color = "#8a3342";
    authMessage.setAttribute("role", "alert");
    return;
  }
  announce(message, true);
}

function setFieldError(input, message) {
  input.setAttribute("aria-invalid", "true");
  let error = input.parentElement?.querySelector(":scope > .field-error");
  if (!error && input.parentElement) {
    error = document.createElement("span");
    error.className = "field-error";
    error.id = `${input.id || "field"}-error`;
    input.parentElement.appendChild(error);
  }
  if (error) {
    error.textContent = message;
    input.setAttribute("aria-describedby", error.id);
  }
}

function clearFieldError(input) {
  input.removeAttribute("aria-invalid");
  const error = input.parentElement?.querySelector(":scope > .field-error");
  if (error) error.remove();
  if (input.getAttribute("aria-describedby")?.endsWith("-error")) input.removeAttribute("aria-describedby");
}

function configureInput(input) {
  if (!(input instanceof HTMLInputElement)) return;
  if (input.type === "email") {
    input.required = true;
    input.autocapitalize = "none";
    input.spellcheck = false;
    input.inputMode = "email";
  }
  if (input.type === "password") {
    input.required = true;
    input.minLength = 6;
  }
  if (["joinCode", "joinClassCode"].includes(input.id)) {
    input.required = true;
    input.minLength = 8;
    input.maxLength = 8;
    input.pattern = "[A-Za-z0-9]{8}";
    input.autocapitalize = "characters";
    input.spellcheck = false;
    input.setAttribute("aria-label", uiText('ux.joinCodeLabel'));
    if (!input.dataset.uxJoinBound) {
      input.dataset.uxJoinBound = "true";
      input.addEventListener("input", () => {
        input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
        clearFieldError(input);
      });
    }
  }
  if (input.id === "numericAnswer") {
    input.required = true;
    input.inputMode = "decimal";
    input.autocomplete = "off";
    input.placeholder = uiText('ux.numericPlaceholder');
    input.setAttribute("aria-label", uiText('ux.numericLabel'));
    if (!input.dataset.uxNumericBound) {
      input.dataset.uxNumericBound = "true";
      input.addEventListener("input", () => {
        clearFieldError(input);
        syncAnswerSubmit();
      });
    }
  }
  if (input.id === "unitAnswer") {
    input.required = true;
    input.autocomplete = "off";
    input.placeholder = uiText('ux.unitPlaceholder');
    input.setAttribute("aria-label", uiText('ux.unitLabel'));
    if (!input.dataset.uxUnitBound) {
      input.dataset.uxUnitBound = "true";
      input.addEventListener("input", () => {
        input.value = input.value.trimStart();
        clearFieldError(input);
        syncAnswerSubmit();
      });
    }
  }
}

function validateKnownInput(input) {
  clearFieldError(input);
  if (input.type === "email" && !input.validity.valid) {
    setFieldError(input, uiText('ux.emailInvalid'));
    return false;
  }
  if (input.type === "password" && input.value.length < 6) {
    setFieldError(input, uiText('ux.passwordMinimum'));
    return false;
  }
  if (["joinCode", "joinClassCode"].includes(input.id) && !/^[A-Z0-9]{8}$/.test(input.value.trim().toUpperCase())) {
    setFieldError(input, uiText('ux.joinCodeInvalid'));
    return false;
  }
  if (input.id === "unitAnswer" && !input.value.trim()) {
    setFieldError(input, uiText('ux.unitRequired'));
    return false;
  }
  return true;
}

function syncAnswerSubmit() {
  const form = document.getElementById("answerForm");
  const submit = document.getElementById("submitBtn");
  if (!form || !submit) return;
  // Input validity must not override the page's active answer request.
  if (form.dataset.answerSubmitting === "true") {
    submit.disabled = true;
    return;
  }
  if (form.dataset.answerUncertain === "true" || form.dataset.answerBlocked === "true") return;
  const next = document.getElementById("nextBtn");
  const responseAccepted = next && !next.classList.contains("hidden") && next.disabled === false;
  if (responseAccepted) return;

  const radios = [...form.querySelectorAll('input[type="radio"][name="answer"]')];
  if (radios.length) {
    submit.disabled = !radios.some((radio) => radio.checked);
    return;
  }
  const numeric = document.getElementById("numericAnswer");
  const unit = document.getElementById("unitAnswer");
  if (numeric) {
    // The server validates decimal syntax without rewriting the entered value.
    const numericOk = Boolean(numeric.value.trim());
    const unitOk = !unit || Boolean(unit.value.trim());
    submit.disabled = !(numericOk && unitOk);
  }
}

function configureAnswerArea() {
  const area = document.getElementById("answerArea");
  if (!area) return;
  if (area.querySelector('input[type="radio"]')) {
    area.setAttribute("role", "radiogroup");
    area.setAttribute("aria-label", uiText('ux.answerOptionsLabel'));
  } else {
    area.removeAttribute("role");
    area.removeAttribute("aria-label");
  }
  area.querySelectorAll("input").forEach(configureInput);
  syncAnswerSubmit();
}

function configureMessages() {
  document.querySelectorAll(".message, .feedback, #dashboardLoading, #stateText, #consoleMessage, #classMessage").forEach((el) => {
    if (!el.hasAttribute("aria-live")) el.setAttribute("aria-live", "polite");
    if (!el.hasAttribute("role")) el.setAttribute("role", "status");
  });
  const prompt = document.getElementById("prompt");
  if (prompt) {
    // Explicit next-question focus announces the prompt once. Feedback keeps
    // its existing status region; the prompt must not also be a live region.
    prompt.tabIndex = -1;
    prompt.removeAttribute("aria-live");
    prompt.removeAttribute("aria-atomic");
  }
}

function configureProgress() {
  document.querySelectorAll(".progress-bar, .session-progress-bar, .mini-progress-bar").forEach((bar) => {
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    const match = String(bar.style.width || "0").match(/([\d.]+)/);
    bar.setAttribute("aria-valuenow", String(Math.max(0, Math.min(100, Number(match?.[1] ?? 0)))));
  });
}

function configureInteractiveRows() {
  document.querySelectorAll("tr[data-id]").forEach((row) => {
    if (row.tabIndex < 0) row.tabIndex = 0;
    row.setAttribute("role", "button");
    if (!row.dataset.uxKeyBound) {
      row.dataset.uxKeyBound = "true";
      row.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          row.click();
        }
      });
    }
  });
}

function configureDrawer() {
  const drawer = document.getElementById("studentDrawer");
  const panel = drawer?.querySelector(".student-drawer-panel");
  if (!drawer || !panel) return;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "studentDrawerName");
  panel.tabIndex = -1;
  // The teacher controller owns closing, focus containment and restoration.
}

function configurePage() {
  document.querySelectorAll("input").forEach(configureInput);
  configureAnswerArea();
  configureMessages();
  configureProgress();
  configureInteractiveRows();
  configureDrawer();
}

function validateBeforeAction(event) {
  const target = event.target.closest("button");
  if (!target) return;
  const controlled = new Set(["signInBtn", "signUpBtn", "joinBtn", "joinClassBtn"]);
  if (!controlled.has(target.id)) return;
  const scope = target.closest("section, article, main") || document;
  const inputs = [...scope.querySelectorAll("input")].filter((input) => !input.disabled && (input.required || ["emailInput", "passwordInput", "joinCode", "joinClassCode"].includes(input.id)));
  const valid = inputs.every(validateKnownInput);
  if (!valid) {
    event.preventDefault();
    event.stopImmediatePropagation();
    inputs.find((input) => input.getAttribute("aria-invalid") === "true")?.focus();
  }
}

document.addEventListener("click", validateBeforeAction, true);
document.addEventListener("haiedu-answer-controls-refresh", syncAnswerSubmit);
document.addEventListener("change", (event) => {
  if (event.target.matches('#answerForm input[type="radio"]')) syncAnswerSubmit();
});
document.addEventListener("invalid", (event) => {
  if (event.target instanceof HTMLInputElement) {
    event.preventDefault();
    validateKnownInput(event.target);
  }
}, true);

window.addEventListener("offline", () => announce(uiText('ux.offline'), true));
window.addEventListener("online", () => announce(uiText('ux.online')));
window.addEventListener("unhandledrejection", (event) => {
  console.error("Unhandled promise rejection", event.reason);
  announce(uiText('ux.technicalProblem'), true);
});

ensureSkipLink();
ensureGlobalStatus();
configurePage();
showTerminalAuthMessage();
// Let each page initialize its own SDK first. A bounded fallback still starts
// the health check if page resources never finish; server authorization remains
// authoritative for every data request.
let authHealthStarted = false, authHealthIdle = null;
function runAuthHealthCheck() {
  if (authHealthStarted) return;
  authHealthStarted = true;
  clearTimeout(authHealthFallback);
  window.removeEventListener("load", scheduleAuthHealthCheck);
  if (authHealthIdle !== null) {
    if (window.cancelIdleCallback) window.cancelIdleCallback(authHealthIdle);
    else clearTimeout(authHealthIdle);
  }
  void handleTerminalAuthFailure();
}
function scheduleAuthHealthCheck() {
  if (authHealthStarted || authHealthIdle !== null) return;
  authHealthIdle = window.requestIdleCallback
    ? window.requestIdleCallback(runAuthHealthCheck, { timeout: 4500 })
    : window.setTimeout(runAuthHealthCheck, 2500);
}
const authHealthFallback = window.setTimeout(runAuthHealthCheck, 4500);
if (document.readyState === "complete") scheduleAuthHealthCheck();
else window.addEventListener("load", scheduleAuthHealthCheck, { once: true });

const observer = new MutationObserver((records) => {
  let shouldConfigure = false;
  for (const record of records) {
    if (record.type === "childList" || record.type === "characterData" || record.attributeName === "style" || record.attributeName === "class") {
      shouldConfigure = true;
      break;
    }
  }
  if (shouldConfigure) queueMicrotask(configurePage);
});
observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class", "style"] });
