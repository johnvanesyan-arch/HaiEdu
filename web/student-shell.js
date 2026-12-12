import { installNavigationFocus } from './navigation-focus.mjs';
import {uiText} from './interface-locale.mjs';
import {escapeHtml as esc} from './text-safety.mjs';
installNavigationFocus();

/* Sprint 10.5B–11G — authenticated student navigation shell.
   Presentation/navigation only. It does not own authentication, mastery,
   recommendation, grading, session eligibility, or authorization truth. */

import { studentIcon } from './student-visuals.mjs';
import { signOutStudent } from './student-signout.mjs';
import { installStudentMobileNavigation } from './student-mobile-navigation.mjs';
const page = document.body.dataset.studentPage || "";
const focusedByPage = document.body.dataset.focusedTask === "true";

const destinations = [
  { key: "home", href: "./index.html", label: uiText('nav.student.home'), icon: "⌂", enabled: true }
];

function ensureBrandAssets() {
  if (!document.querySelector('link[rel~="icon"]')) {
    const icon = document.createElement("link");
    icon.rel = "icon";
    icon.type = "image/svg+xml";
    icon.sizes = "any";
    icon.href = "/assets/haiedu-icon.svg?v=20260928";
    icon.dataset.haieduFavicon = "true";
    document.head.appendChild(icon);
  }
}

function ensurePublicBrand() {
  if (page !== "home") return;
  const topbarCopy = document.querySelector(".topbar > div:first-child");
  if (!topbarCopy || topbarCopy.querySelector(".haiedu-public-brand")) return;

  const brand = document.createElement("a");
  brand.className = "haiedu-public-brand";
  brand.href = "./index.html";
  brand.setAttribute("aria-label", uiText('shell.student.brandHomeAria'));
  brand.innerHTML = '<img src="./assets/haiedu-primary.svg" alt="HaiEdu" />';
  topbarCopy.prepend(brand);
}

function ensureQaStylesheet() {
  if (document.querySelector('link[data-amp-responsive-qa="true"]')) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "./responsive-qa.css";
  link.dataset.ampResponsiveQa = "true";
  document.head.appendChild(link);
}

function ensureStudentStylesheet() {
  if (document.querySelector('link[data-student-forest]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = './student-forest.css'; link.dataset.studentForest = 'true';
  document.head.appendChild(link);
}

function ensureAccountEntry() {
  const topbar = document.querySelector('main.shell .topbar');
  if (!topbar || topbar.querySelector('.student-account-link')) return;
  let actions = topbar.querySelector(':scope > .row');
  if (!actions) { actions = document.createElement('div'); actions.className = 'row'; topbar.append(actions); }
  const account = actions.querySelector('a[href="./privacy.html"]') || document.createElement('a');
  account.href = './privacy.html';
  account.className = 'student-account-link';
  account.setAttribute('aria-label', uiText('nav.student.account'));
  account.innerHTML = studentIcon('account') + `<span>${esc(uiText('nav.student.account'))}</span>`;
  actions.append(account);
}

function navItem(item, mobile = false) {
  const current = item.key === page ? ' aria-current="page"' : "";
  const className = mobile ? "amp-mobile-link" : "amp-nav-link";
  const contents = `<span class="amp-nav-icon" aria-hidden="true">${item.icon}</span><span>${esc(item.label)}</span>`;

  if (!item.enabled) {
    return `<span class="${className} amp-nav-disabled" aria-disabled="true">${contents}</span>`;
  }

  return `<a class="${className}" href="${item.href}"${current}>${contents}</a>`;
}

function ensureNavigation() {
  if (document.querySelector(".amp-side-nav")) return;

  const side = document.createElement("nav");
  side.className = "amp-side-nav";
  side.setAttribute("aria-label", uiText('shell.student.primaryNavigationAria'));
  side.innerHTML = `
    <div class="amp-nav-brand">
      <a class="amp-brand-link" href="./index.html" aria-label="${esc(uiText('shell.student.brandHomeAria'))}">
        <img src="./assets/haiedu-primary.svg" alt="HaiEdu" />
      </a>
      <span>${esc(uiText('shell.student.curriculumCaption'))}</span>
    </div>
    <div class="amp-nav-list">
      ${destinations.map((item) => navItem(item)).join("")}
    </div>
    <div class="amp-nav-utility">
      <a href="./join.html">${esc(uiText('nav.student.joinByCode'))}</a>
      <a href="./privacy.html">${esc(uiText('nav.student.account'))}</a>
      <button type="button" data-student-signout>${studentIcon('logout')}<span>${esc(uiText('control.signOut'))}</span></button>
    </div>`;

  const mobile = document.createElement("nav");
  mobile.className = "amp-mobile-nav";
  mobile.dataset.layout = 'flow';
  mobile.setAttribute("aria-label", uiText('shell.student.mobileNavigationAria'));
  mobile.innerHTML = destinations.map((item) => navItem(item, true)).join("");

  document.body.prepend(side);
  const main = document.querySelector('main.shell');
  if (main) main.before(mobile); else document.body.append(mobile);
  installStudentMobileNavigation(mobile);
  side.querySelector('[data-student-signout]').addEventListener('click', async () => {
    const existing = document.getElementById('signOutBtn');
    if (existing) { existing.click(); return; }
    const { createClient } = await import('./supabase-browser.bundle.mjs');
    const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = await import('./config.js');
    const client = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
    await signOutStudent(client);
  });
}

function inferAuthenticated() {
  if (document.body.dataset.shellAuth === "always") return true;

  const authPanel = document.getElementById("authPanel");
  if (!authPanel) return true;

  return authPanel.classList.contains("hidden");
}

function inferFocusedTask() {
  if (focusedByPage) return true;

  const practice = document.getElementById("practicePanel");
  if (practice && !practice.classList.contains("hidden")) return true;

  const questionPanel = document.getElementById("questionPanel");
  if (questionPanel && !questionPanel.classList.contains("hidden")) return true;

  return false;
}

function syncHomeHeader(authenticated) {
  if (page !== "home") return;
  const skip = document.querySelector('.skip-link');
  const target = authenticated ? '#mainContent' : '#publicEntry';
  if (skip && skip.getAttribute('href') !== target) skip.setAttribute('href', target);
  document.getElementById('mainContent')?.setAttribute('tabindex', '-1');
  const heading = document.querySelector(".topbar h1");
  const subtitle = document.querySelector(".topbar p.subtle");
  const view = new URLSearchParams(location.search).get('view');
  const titles = { courses: uiText('nav.student.courses'), work: uiText('nav.student.work') };
  // Home greets the student by the display name from their own profile (role check request).
  const name = window.HaiEduStudentProfile?.displayName;
  if (heading) heading.textContent = !authenticated ? uiText('shell.student.publicTitle') : titles[view] || (name ? uiText('shell.student.greeting', {name}) : uiText('nav.student.home'));
  // 16.5B review, Phase 3 (S2): signed-in pages drop the generic tagline under the title.
  if (subtitle) {
    subtitle.textContent = !authenticated ? uiText('shell.student.publicSubtitle') : "";
    subtitle.hidden = authenticated;
  }
}

function syncShellState() {
  const authenticated = inferAuthenticated();
  document.body.classList.toggle("amp-student-shell-active", authenticated);
  document.body.toggleAttribute('data-haiedu-student', authenticated);
  document.documentElement.toggleAttribute('data-haiedu-student-root', authenticated);
  document.body.classList.toggle("amp-focused-task", authenticated && inferFocusedTask());
  const publicEntry = document.getElementById("publicEntry");
  if (publicEntry) publicEntry.classList.toggle("hidden", authenticated);
  syncHomeHeader(authenticated);
}

ensureBrandAssets();
ensurePublicBrand();
ensureQaStylesheet();
ensureStudentStylesheet();
ensureNavigation();
ensureAccountEntry();
syncShellState();

const observed = [
  document.getElementById("authPanel"),
  document.getElementById("modePanel"),
  document.getElementById("practicePanel"),
  document.getElementById("questionPanel"),
  document.getElementById("resultPanel"),
  document.getElementById("subjectPanel"),
  document.getElementById("assessmentContent"),
  document.getElementById("progressContent")
].filter(Boolean);

if (observed.length) {
  const observer = new MutationObserver(syncShellState);
  observed.forEach((node) => observer.observe(node, { attributes: true, attributeFilter: ["class"] }));
}

window.addEventListener("haiedu-course-access", syncShellState);
window.addEventListener("haiedu-student-profile", syncShellState);
window.addEventListener("pageshow", syncShellState);
window.addEventListener("DOMContentLoaded", syncShellState);

import("./student-courses.js").then(() => import("./course-gate.js"));
