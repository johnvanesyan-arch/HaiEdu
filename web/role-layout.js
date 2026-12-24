import {uiText} from './interface-locale.mjs';
import {escapeHtml as esc} from './text-safety.mjs';
import { installNavigationFocus } from './navigation-focus.mjs';
installNavigationFocus();

/* Navigation only: visibility follows each dashboard's existing role check.
   Never use a hidden link or this menu as an authorization decision. */
const page = document.body.dataset.roleWorkspace;
const configs = {
  teacher: {
    gate: "dashboardPanel", label: "Ուսուցիչ", displayLabel: uiText('roles.teacher'), links: [
      [uiText('nav.home'), "./teacher.html?view=home", "home"],
      [uiText('nav.classes'), "./teacher.html?view=classes"],
      [uiText('nav.teacherReview'), "./teacher.html?view=review&queue=course"],
      [uiText('nav.assignments'), "./teacher.html?view=assignments&tab=drafts"],
      [uiText('nav.materialsLibrary'), "./teacher.html?view=library"],
      [uiText('nav.guide'), "./teacher-workflows.html"],
      [uiText('nav.profile'), "./teacher.html?view=profile"]
    ]
  },
  school: {
    gate: "overviewPanel", label: "Դպրոցի ադմին", displayLabel: uiText('roles.schoolAdmin'), compact: true, links: [
      [uiText('nav.home'), "./school-admin.html", "home", "home"],
      [uiText('nav.teachers'), "#teachersPanel", "", "people"],
      [uiText('nav.schoolResults'), "#resultsPanel", "", "chart"],
      [uiText('nav.academicYear'), "#yearPanel", "", "calendar"]
    ]
  },
  schoolTeacher: {
    gate: "teacherDetailPanel", label: "Դպրոցի ադմին", displayLabel: uiText('roles.schoolAdmin'), compact: true, links: [
      [uiText('nav.home'), "./school-admin.html", "", "home"],
      [uiText('nav.teachers'), "./school-admin.html#teachersPanel", "home", "people"],
      [uiText('nav.schoolResults'), "./school-admin.html#resultsPanel", "", "chart"],
      [uiText('nav.academicYear'), "./school-admin.html#yearPanel", "", "calendar"]
    ]
  },
  platformSchools: {
    gate: "masterPanel", label: "Հարթակի ադմին", displayLabel: uiText('roles.platformAdmin'), links: [
      [uiText('nav.home'), "./admin.html"],
      [uiText('nav.schoolInvite'), "./school-admin.html", "home"],
      [uiText('nav.schools'), "./admin.html#schoolsSection"],
      [uiText('nav.accountsRoles'), "./admin.html#accountsSection"],
      [uiText('nav.archive'), "./admin.html#archiveSection"],
      [uiText('nav.deletionRequests'), "./admin.html#deletionsSection"],
      [uiText('nav.audit'), "./admin.html#auditSection"],
      [uiText('nav.security'), "./admin-security.html"]
    ]
  },
  platform: {
    gate: "console", label: "Հարթակի ադմին", displayLabel: uiText('roles.platformAdmin'), links: [
      [uiText('nav.home'), "./admin.html", "home"],
      [uiText('nav.schoolInvite'), "./school-admin.html"],
      [uiText('nav.schools'), "#schoolsSection"],
      [uiText('nav.accountsRoles'), "#accountsSection"],
      [uiText('nav.archive'), "#archiveSection"],
      [uiText('nav.deletionRequests'), "#deletionsSection"],
      [uiText('nav.audit'), "#auditSection"],
      [uiText('nav.security'), "./admin-security.html"]
    ]
  },
  platformSecurity: {
    gate: "securityConsole", label: "Հարթակի ադմին", displayLabel: uiText('roles.platformAdmin'), links: [
      [uiText('nav.home'), "./admin.html"],
      [uiText('nav.schoolInvite'), "./school-admin.html"],
      [uiText('nav.schools'), "./admin.html#schoolsSection"],
      [uiText('nav.accountsRoles'), "./admin.html#accountsSection"],
      [uiText('nav.archive'), "./admin.html#archiveSection"],
      [uiText('nav.deletionRequests'), "./admin.html#deletionsSection"],
      [uiText('nav.audit'), "./admin.html#auditSection"],
      [uiText('nav.security'), "./admin-security.html", "home"]
    ]
  },
  content: {
    gate: "console", label: "Բովանդակության թիմ", displayLabel: uiText('roles.contentTeam'), links: [
      [uiText('nav.home'), "./content.html", "home"],
      [uiText('nav.contentReviewQueue'), "./content-review.html"],
      [uiText('nav.itemBank'), "./content-bank.html"],
      [uiText('nav.curriculum'), "./content-curriculum.html"],
      [uiText('nav.pilotEvidence'), "./content-evidence.html"],
      [uiText('nav.learningMaterials'), "./content-materials.html"],
      [uiText('nav.materialsLibrary'), "./resource-library.html"],
      [uiText('nav.helpGuides'), "./content-guides.html"],
      [uiText('nav.misconceptions'), "./content-misconceptions.html"]
    ]
  },
  contentReview: {
    gate: "console", label: "Բովանդակության թիմ", displayLabel: uiText('roles.contentTeam'), links: [
      [uiText('nav.home'), "./content.html"],
      [uiText('nav.contentReviewQueue'), "./content-review.html", "home"],
      [uiText('nav.itemBank'), "./content-bank.html"],
      [uiText('nav.curriculum'), "./content-curriculum.html"],
      [uiText('nav.pilotEvidence'), "./content-evidence.html"],
      [uiText('nav.learningMaterials'), "./content-materials.html"],
      [uiText('nav.materialsLibrary'), "./resource-library.html"],
      [uiText('nav.helpGuides'), "./content-guides.html"],
      [uiText('nav.misconceptions'), "./content-misconceptions.html"]
    ]
  },
  contentBank: {
    gate: "console", label: "Բովանդակության թիմ", displayLabel: uiText('roles.contentTeam'), links: [
      [uiText('nav.home'), "./content.html"],
      [uiText('nav.contentReviewQueue'), "./content-review.html"],
      [uiText('nav.itemBank'), "./content-bank.html", "home"],
      [uiText('nav.curriculum'), "./content-curriculum.html"],
      [uiText('nav.pilotEvidence'), "./content-evidence.html"],
      [uiText('nav.learningMaterials'), "./content-materials.html"],
      [uiText('nav.materialsLibrary'), "./resource-library.html"],
      [uiText('nav.helpGuides'), "./content-guides.html"],
      [uiText('nav.misconceptions'), "./content-misconceptions.html"]
    ]
  },
  contentItem: {
    gate: "console", label: "Բովանդակության թիմ", displayLabel: uiText('roles.contentTeam'), links: [
      [uiText('nav.home'), "./content.html"],
      [uiText('nav.contentReviewQueue'), "./content-review.html"],
      [uiText('nav.itemBank'), "./content-bank.html", "home"],
      [uiText('nav.curriculum'), "./content-curriculum.html"],
      [uiText('nav.pilotEvidence'), "./content-evidence.html"],
      [uiText('nav.learningMaterials'), "./content-materials.html"],
      [uiText('nav.materialsLibrary'), "./resource-library.html"],
      [uiText('nav.helpGuides'), "./content-guides.html"],
      [uiText('nav.misconceptions'), "./content-misconceptions.html"]
    ]
  },
  contentCurriculum: {
    gate: "console", label: "Բովանդակության թիմ", displayLabel: uiText('roles.contentTeam'), links: [
      [uiText('nav.home'), "./content.html"],
      [uiText('nav.contentReviewQueue'), "./content-review.html"],
      [uiText('nav.itemBank'), "./content-bank.html"],
      [uiText('nav.curriculum'), "./content-curriculum.html", "home"],
      [uiText('nav.pilotEvidence'), "./content-evidence.html"],
      [uiText('nav.learningMaterials'), "./content-materials.html"],
      [uiText('nav.materialsLibrary'), "./resource-library.html"],
      [uiText('nav.helpGuides'), "./content-guides.html"],
      [uiText('nav.misconceptions'), "./content-misconceptions.html"]
    ]
  },
  contentEvidence: {
    gate: "console", label: "Բովանդակության թիմ", displayLabel: uiText('roles.contentTeam'), links: [
      [uiText('nav.home'), "./content.html"],
      [uiText('nav.contentReviewQueue'), "./content-review.html"],
      [uiText('nav.itemBank'), "./content-bank.html"],
      [uiText('nav.curriculum'), "./content-curriculum.html"],
      [uiText('nav.pilotEvidence'), "./content-evidence.html", "home"],
      [uiText('nav.learningMaterials'), "./content-materials.html"],
      [uiText('nav.materialsLibrary'), "./resource-library.html"],
      [uiText('nav.helpGuides'), "./content-guides.html"],
      [uiText('nav.misconceptions'), "./content-misconceptions.html"]
    ]
  },
  contentMisconceptions: {
    gate: "console", label: "Բովանդակության թիմ", displayLabel: uiText('roles.contentTeam'), links: [
      [uiText('nav.home'), "./content.html"],
      [uiText('nav.contentReviewQueue'), "./content-review.html"],
      [uiText('nav.itemBank'), "./content-bank.html"],
      [uiText('nav.curriculum'), "./content-curriculum.html"],
      [uiText('nav.pilotEvidence'), "./content-evidence.html"],
      [uiText('nav.learningMaterials'), "./content-materials.html"],
      [uiText('nav.materialsLibrary'), "./resource-library.html"],
      [uiText('nav.helpGuides'), "./content-guides.html"],
      [uiText('nav.misconceptions'), "./content-misconceptions.html", "home"]
    ]
  },
  contentGuides: {
    gate: "guideConsole", label: "Բովանդակության թիմ", displayLabel: uiText('roles.contentTeam'), links: [
      [uiText('nav.home'), "./content.html"],
      [uiText('nav.contentReviewQueue'), "./content-review.html"],
      [uiText('nav.itemBank'), "./content-bank.html"],
      [uiText('nav.curriculum'), "./content-curriculum.html"],
      [uiText('nav.pilotEvidence'), "./content-evidence.html"],
      [uiText('nav.learningMaterials'), "./content-materials.html"],
      [uiText('nav.materialsLibrary'), "./resource-library.html"],
      [uiText('nav.helpGuides'), "./content-guides.html", "home"],
      [uiText('nav.misconceptions'), "./content-misconceptions.html"]
    ]
  },
  contentMaterials: {
    gate: "console", label: "Բովանդակության թիմ", displayLabel: uiText('roles.contentTeam'), links: [
      [uiText('nav.home'), "./content.html"],
      [uiText('nav.contentReviewQueue'), "./content-review.html"],
      [uiText('nav.itemBank'), "./content-bank.html"],
      [uiText('nav.curriculum'), "./content-curriculum.html"],
      [uiText('nav.pilotEvidence'), "./content-evidence.html"],
      [uiText('nav.learningMaterials'), "./content-materials.html", "home"],
      [uiText('nav.helpGuides'), "./content-guides.html"],
      [uiText('nav.misconceptions'), "./content-misconceptions.html"]
    ]
  }
};

// This destination shares the existing content/admin authority boundary. The
// page and API verify that authority; navigation never grants it.
for (const [name, config] of Object.entries(configs)) {
  if (name.startsWith('content') || ['platform', 'platformSchools', 'platformSecurity'].includes(name)) {
    const afterCurriculum = config.links.findIndex(link => link[1] === './content-curriculum.html');
    config.links.splice(afterCurriculum >= 0 ? afterCurriculum + 1 : config.links.length - 1, 0,
      [uiText('nav.curriculumChanges'), './curriculum-transition.html']);
  }
}
configs.curriculumTransition = {
  gate: 'console', label: 'Ծրագրի փոփոխություններ', displayLabel: uiText('nav.curriculumChanges'), links: [
    [uiText('nav.curriculumChanges'), './curriculum-transition.html', 'home'],
    [uiText('nav.contentWorkspace'), './content.html'],
    [uiText('nav.curriculum'), './content-curriculum.html'],
    [uiText('nav.materialsLibrary'), './resource-library.html'],
  ],
};

// Decorative menu icons for the four-item shell. The link text stays the name.
const compactIcons = {
  home: '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6"/><path d="M16 5.500a3 3 0 0 1 0 5.500M18 14.500c2 .8 3.200 2.700 3.500 5.500"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
};
function fillCompactLink(link, label, icon) {
  const picture = document.createElement("span");
  picture.className = "hm-nav-icon";
  picture.setAttribute("aria-hidden", "true");
  picture.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">${compactIcons[icon]}</svg>`;
  const text = document.createElement("span");
  text.textContent = label;
  link.append(picture, text);
}

function currentConfig() {
  if (page === "school") {
    const master = document.getElementById("masterPanel");
    if (master && !master.classList.contains("hidden")) return configs.platformSchools;
  }
  return configs[page];
}

function visibleElement(id) {
  const element = document.getElementById(id);
  return Boolean(element && !element.classList.contains("hidden") && !element.hidden);
}

function hasTerminalAuthSurface() {
  return ["authPanel", "denied", "signedOut", "mfaPanel"].some(visibleElement);
}

function removeWorkspaceLoading() {
  document.querySelector(".hm-workspace-loading")?.remove();
  document.body.classList.remove("hm-workspace-booting");
}

function ensureWorkspaceLoading() {
  if (hasTerminalAuthSurface()) {
    removeWorkspaceLoading();
    return;
  }
  if (!document.querySelector(".hm-role-sidebar")) {
    const sidebar = document.createElement("aside");
    sidebar.className = "hm-role-sidebar hm-role-sidebar-loading";
    sidebar.dataset.workspace = "loading";
    sidebar.innerHTML = `
      <div class="hm-role-brand"><img src="./assets/haiedu-primary.svg" alt="HaiEdu"></div>
      <span class="hm-workspace-label">${esc(uiText('shell.workspace'))}</span>
      <div class="hm-loading-nav" aria-hidden="true">
        <span></span><span></span><span></span><span></span><span></span>
      </div>`;
    document.body.prepend(sidebar);
  }
  document.body.classList.add("hm-has-role-sidebar", "hm-workspace-booting");
  const main = document.querySelector("main");
  if (!main || document.querySelector(".hm-workspace-loading")) return;
  const loading = document.createElement("section");
  loading.className = "hm-workspace-loading";
  loading.setAttribute("role", "status");
  loading.setAttribute("aria-live", "polite");
  loading.innerHTML = `
    <span class="sr-only">${esc(uiText('shell.loadingData'))}</span>
    <div class="hm-loading-card hm-loading-card-wide"><span></span><span></span><span></span></div>
    <div class="hm-loading-grid"><div class="hm-loading-card"></div><div class="hm-loading-card"></div><div class="hm-loading-card"></div></div>`;
  const topbar = main.querySelector(".teacher-topbar, .school-admin-header, .admin-topbar, .content-topbar, .guide-topbar");
  if (topbar) topbar.insertAdjacentElement("afterend", loading);
  else main.prepend(loading);
}

function prefetchWorkspaceLinks(sidebar) {
  if (!sidebar || sidebar.dataset.prefetchReady === "true") return;
  sidebar.dataset.prefetchReady = "true";
  const prefetch = (href) => {
    if (!href || href.startsWith("#")) return;
    const url = new URL(href, location.href);
    if (url.origin !== location.origin || url.pathname === location.pathname) return;
    if ([...document.querySelectorAll('link[rel="prefetch"]')].some((link) => link.href === url.href)) return;
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.as = "document";
    link.href = url.href;
    document.head.append(link);
  };
  sidebar.querySelectorAll(".hm-role-nav a").forEach((link) => {
    link.addEventListener("pointerenter", () => prefetch(link.href), { once: true });
  });
  const schedule = window.requestIdleCallback
    ? (callback) => window.requestIdleCallback(callback, { timeout: 1800 })
    : (callback) => window.setTimeout(callback, 700);
  schedule(() => {
    [...sidebar.querySelectorAll(".hm-role-nav a")].slice(0, 4).forEach((link) => prefetch(link.href));
  });
}

// A single teacher menu changes presentation, never authorization.
// Its listeners and root-font observer live only as long as the authorized shell.
let teacherNavigation = null;
function installTeacherNavigation(sidebar, brand, caption, nav, footer) {
  sidebar.classList.add("hm-teacher-navigation");
  const primary = document.createElement("div");
  primary.className = "hm-teacher-primary";
  const secondary = document.createElement("div");
  secondary.className = "hm-teacher-secondary";
  const panel = document.createElement("div");
  panel.id = "teacherMorePanel";
  panel.className = "hm-teacher-more-panel";
  const more = document.createElement("button");
  more.type = "button";
  more.className = "ghost hm-teacher-more";
  more.textContent = uiText('shell.more');
  more.dataset.testid = "teacher-nav-more";
  more.setAttribute("aria-controls", panel.id);
  more.setAttribute("aria-expanded", "false");
  const keys = {home:"home", classes:"classes", review:"review", assignments:"assignments", "assign-writing":"assignments", assign:"assignments", tasks:"assignments", sent:"assignments", profile:"profile", library:"library"};
  const links = [...nav.querySelectorAll("a")], supportLinks = [];
  for (const link of links) {
    const url = new URL(link.href, window.location.href);
    const view = url.searchParams.get("view");
    const key = keys[view] || (url.pathname.endsWith("resource-library.html") ? "library" : "guide");
    link.dataset.testid = `teacher-nav-${key}`;
    // Daily destinations lead; the guide and profile join the account area.
    if (["guide", "profile"].includes(key)) supportLinks.push(link);
    else primary.append(link);
  }
  footer.prepend(...supportLinks);
  const desktopLinks = links.filter(link => !supportLinks.includes(link));
  const compactLinks = ["home", "classes", "review", "assignments"].map(key => desktopLinks.find(link => link.dataset.testid === `teacher-nav-${key}`));
  primary.append(more);
  // The count supplements the link: its name stays "Review" and the number is its description.
  const reviewLink = desktopLinks.find(link => link.dataset.testid === "teacher-nav-review");
  const reviewCount = document.createElement("span");
  reviewCount.className = "hm-teacher-review-count";
  reviewCount.dataset.testid = "teacher-nav-review-count";
  reviewCount.setAttribute("aria-hidden", "true");
  const reviewCountText = document.createElement("span");
  reviewCountText.id = "teacherReviewCountText";
  reviewCountText.hidden = true;
  function syncReviewCount() {
    const waiting = document.body.dataset.teacherReviewWaiting || "";
    reviewCount.textContent = waiting;
    reviewCount.hidden = !waiting;
    reviewCountText.textContent = waiting ? `${waiting} աշխատանք է սպասում ստուգման` : "";
    if (waiting) reviewLink?.setAttribute("aria-describedby", reviewCountText.id);
    else reviewLink?.removeAttribute("aria-describedby");
  }
  reviewLink?.append(reviewCount);
  panel.append(secondary, footer);
  nav.append(primary, panel, reviewCountText);
  syncReviewCount();
  window.addEventListener("haiedu:teacher-review-waiting", syncReviewCount);
  const header = document.createElement("div");
  header.className = "hm-teacher-nav-header";
  caption.textContent = uiText('shell.workspaceTeacher');
  header.append(brand, caption);
  sidebar.append(header, nav);

  const pilot = document.querySelector(".teacher-pilot-notice");
  const originalPilotParent = pilot?.parentNode;
  const originalPilotNext = pilot?.nextSibling;
  if (pilot) {
    footer.querySelector("span")?.remove();
    footer.prepend(pilot);
  }
  let compact = null, open = false, route = window.location.href, layoutSize = "";
  const setClass = (element, name, enabled) => {
    if (element.classList.contains(name) === enabled) return;
    if (enabled) element.classList.add(name); else element.classList.remove(name);
  };
  function focusMore() {
    more.focus({preventScroll:true});
    const reveal = () => more.scrollIntoView({block:"nearest", inline:"nearest", behavior:"instant"});
    reveal();
    // A smooth scroll that had just started can still move the page by a frame
    // after this call. Check once more when it has stopped.
    requestAnimationFrame(() => requestAnimationFrame(() => { if (document.activeElement === more) reveal(); }));
  }
  function setOpen(value, restoreFocus = false) {
    open = compact && value;
    if (panel.hidden !== (compact && !open)) panel.hidden = compact && !open;
    more.setAttribute("aria-expanded", String(open));
    if (restoreFocus && compact) focusMore();
  }
  function layout() {
    const fontSize = parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
    const nextSize = `${window.innerWidth}:${window.innerHeight}:${fontSize}`;
    const resized = nextSize !== layoutSize;
    layoutSize = nextSize;
    const nextCompact = window.innerWidth < 56.25 * fontSize;
    const focused = document.activeElement;
    const focusOnMore = focused === more;
    if (nextCompact !== compact) {
      compact = nextCompact; open = false;
      // Keep desktop reading and Tab order together. Reuse the same anchors
      // when the compact menu groups its four primary destinations.
      for (const link of compact ? compactLinks : desktopLinks) primary.insertBefore(link, more);
      if (compact) for (const link of desktopLinks) if (!compactLinks.includes(link)) secondary.append(link);
    }
    setClass(sidebar, "hm-teacher-compact", compact);
    setClass(sidebar, "hm-teacher-reflow", compact && window.innerWidth < 24 * fontSize);
    setClass(document.body, "hm-teacher-compact-shell", compact);
    setClass(document.body, "hm-teacher-reflow-shell", compact && window.innerWidth < 24 * fontSize);
    const label = compact ? uiText('roles.teacher') : uiText('shell.workspaceTeacher');
    if (caption.textContent !== label) caption.textContent = label;
    more.hidden = !compact;
    setOpen(open);
    if (compact && !open && panel.contains(focused)) focusMore();
    else if (!compact && focusOnMore) primary.querySelector("a")?.focus({preventScroll:true});
    else if (desktopLinks.includes(focused) && document.activeElement !== focused) focused.focus({preventScroll:true});
    // A fixed control can move above the scrolled page, or into a clipped More
    // panel, without receiving another focus event when the layout changes.
    if (resized && document.activeElement === focused && sidebar.contains(focused) && focused.matches(":focus-visible")) {
      focused.scrollIntoView({block:"nearest", inline:"nearest", behavior:"instant"});
    }
  }
  function toggle() { setOpen(!open); }
  function escape(event) {
    if (event.key !== "Escape" || !open) return;
    event.preventDefault();
    setOpen(false, true);
  }
  function outside(event) {
    if (open && !nav.contains(event.target)) setOpen(false, panel.contains(document.activeElement));
  }
  function outsideFocus(event) {
    if (open && !nav.contains(event.target)) setOpen(false);
  }
  function revealUtility(event) {
    const control = event.target.closest?.("button, summary");
    if (control?.matches(":focus-visible")) control.scrollIntoView({block:"nearest", inline:"nearest", behavior:"instant"});
  }
  function syncRoute() {
    if (route !== window.location.href) {
      route = window.location.href;
      setOpen(false, panel.contains(document.activeElement));
    }
    const selected = [...panel.querySelectorAll("a")].some(link => link.getAttribute("aria-current") === "page");
    setClass(more, "hm-teacher-more-current", selected);
  }
  panel.addEventListener("focusin", revealUtility);
  more.addEventListener("click", toggle);
  sidebar.addEventListener("keydown", escape);
  document.addEventListener("click", outside);
  document.addEventListener("focusin", outsideFocus);
  window.addEventListener("resize", layout);
  const fontObserver = new MutationObserver(layout);
  fontObserver.observe(document.documentElement, {attributes:true, attributeFilter:["style", "class"]});
  document.body.classList.add("hm-teacher-shell");
  layout();
  teacherNavigation = {syncRoute, dispose() {
    panel.removeEventListener("focusin", revealUtility);
    more.removeEventListener("click", toggle);
    sidebar.removeEventListener("keydown", escape);
    document.removeEventListener("click", outside);
    document.removeEventListener("focusin", outsideFocus);
    window.removeEventListener("resize", layout);
    window.removeEventListener("haiedu:teacher-review-waiting", syncReviewCount);
    fontObserver.disconnect();
    if (pilot && originalPilotParent?.isConnected) originalPilotParent.insertBefore(pilot, originalPilotNext?.parentNode === originalPilotParent ? originalPilotNext : null);
    document.body.classList.remove("hm-teacher-shell", "hm-teacher-compact-shell", "hm-teacher-reflow-shell");
    teacherNavigation = null;
  }};
}

function syncTeacherSections() {
  if (page !== "teacher") return;
  const sidebar = document.querySelector(".hm-role-sidebar");
  if (sidebar?.dataset.workspace !== configs.teacher.label) return;
  const params = new URLSearchParams(window.location.search);
  const requested = params.get("view");
  const selected = requested === "class"
    ? "classes"
    : ["create", "archive"].includes(requested) ? "classes"
    : (["home", "profile", "classes", "review", "assign", "tasks", "sent", "assign-writing", "assignments", "library"].includes(requested) ? (["assign-writing","assign","tasks","sent"].includes(requested)?"assignments":requested) : "home");
  for (const link of sidebar.querySelectorAll(".hm-role-nav a")) {
    const linkUrl = new URL(link.href, window.location.href);
    const linkView = linkUrl.searchParams.get("view") || "home";
    const samePage = linkUrl.pathname.replace(/\.html$/, "") === location.pathname.replace(/\.html$/, "");
    if (samePage && linkView === selected) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  teacherNavigation?.syncRoute();
  syncWorkspaceBreadcrumb();
}

function syncSchoolSections() {
  if (page !== "school") return;
  const sidebar = document.querySelector(".hm-role-sidebar");
  if (sidebar?.dataset.workspace !== configs.school.label) return;
  const views = ["overviewPanel", "teachersPanel", "resultsPanel", "yearPanel"];
  // Saved links to the former invitation sections open the Teachers page, which now holds them.
  const moved = { teacherPanel: "teachersPanel", pendingPanel: "teachersPanel" };
  const hash = window.location.hash.slice(1);
  const requested = moved[hash] || hash;
  const selected = views.includes(requested) ? requested : "overviewPanel";
  for (const id of views) {
    const section = document.getElementById(id);
    const shouldHide = selected !== id;
    // Rewriting an observed hidden attribute can retrigger the sidebar observer forever.
    if (section && section.hidden !== shouldHide) section.hidden = shouldHide;
  }
  for (const link of sidebar.querySelectorAll(".hm-role-nav a")) {
    const current = selected === "overviewPanel"
      ? link.getAttribute("href") === "./school-admin.html"
      : link.getAttribute("href") === `#${selected}`;
    if (current) {
      link.setAttribute("aria-current", "page");
      const title = `${link.textContent.trim()} — HaiEdu`;
      if (document.title !== title) document.title = title;
    } else link.removeAttribute("aria-current");
  }
  syncWorkspaceBreadcrumb();
}

function syncPlatformSections() {
  if (page !== "platform") return;
  const sidebar = document.querySelector(".hm-role-sidebar");
  if (sidebar?.dataset.workspace !== configs.platform.label) return;
  const views = ["overviewSection", "schoolsSection", "accountsSection", "archiveSection", "deletionsSection", "auditSection"];
  const requested = window.location.hash.slice(1);
  const selected = views.includes(requested) ? requested : "overviewSection";
  for (const id of views) {
    const section = document.getElementById(id);
    const shouldHide = selected !== id;
    if (section && section.hidden !== shouldHide) section.hidden = shouldHide;
  }
  for (const link of sidebar.querySelectorAll(".hm-role-nav a")) {
    const href = link.getAttribute("href");
    const current = selected === "overviewSection" ? href === "./admin.html" : href === `#${selected}`;
    if (current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  syncWorkspaceBreadcrumb();
}

function syncWorkspaceBreadcrumb() {
  const sidebar = document.querySelector(".hm-role-sidebar:not(.hm-role-sidebar-loading)");
  const config = currentConfig();
  const main = document.querySelector("main");
  if (!sidebar || !config || !main) return;
  // Four menu items with the current one marked already say where the reader is.
  if (config.compact) return;
  let breadcrumb = main.querySelector(".hm-role-breadcrumb");
  if (!breadcrumb) {
    breadcrumb = document.createElement("nav");
    breadcrumb.className = "hm-role-breadcrumb";
    breadcrumb.setAttribute("aria-label", uiText('shell.breadcrumbAria'));
    main.prepend(breadcrumb);
  }
  const current = page === "teacher" && new URLSearchParams(location.search).get("view") === "class"
    ? uiText('shell.selectedClass')
    : sidebar.querySelector('.hm-role-nav [aria-current="page"]')?.firstChild?.textContent || config.links[0][0];
  // Only rebuild when the presentation changes; never observe or change auth state.
  if (breadcrumb.dataset.current === `${config.label}:${current}`) return;
  breadcrumb.dataset.current = `${config.label}:${current}`;
  const list = document.createElement("ol");
  const home = document.createElement("li");
  const link = document.createElement("a");
  link.href = config.links[0][1];
  link.textContent = config.displayLabel;
  home.append(link);
  const here = document.createElement("li");
  here.textContent = current;
  here.setAttribute("aria-current", "page");
  list.append(home, here);
  breadcrumb.replaceChildren(list);
}

function syncRoleSidebar() {
  const config = currentConfig();
  const gate = config && document.getElementById(config.gate);
  const authorized = gate && !gate.classList.contains("hidden");
  let sidebar = document.querySelector(".hm-role-sidebar");
  if (!authorized) {
    teacherNavigation?.dispose();
    document.querySelector(".hm-role-chip")?.remove();
    document.querySelector(".hm-role-breadcrumb")?.remove();
    if (hasTerminalAuthSurface()) {
      sidebar?.remove();
      document.body.classList.remove("hm-has-role-sidebar", "hm-workspace-booting");
      removeWorkspaceLoading();
    } else {
      if (sidebar && !sidebar.classList.contains("hm-role-sidebar-loading")) sidebar.remove();
      ensureWorkspaceLoading();
    }
    return;
  }
  if (sidebar?.dataset.workspace === config.label) {
    syncTeacherSections();
    syncSchoolSections();
    syncPlatformSections();
    return;
  }
  teacherNavigation?.dispose();
  sidebar?.remove();
  removeWorkspaceLoading();
  document.querySelector(".hm-role-chip")?.remove();
  sidebar = document.createElement("aside");
  sidebar.className = "hm-role-sidebar";
  sidebar.dataset.workspace = config.label;
  const brand = document.createElement("a");
  brand.className = "hm-role-brand";
  // Staff logos return to the same workspace without loading the student entry page.
  brand.href = config.links[0][1];
  brand.setAttribute("aria-label", uiText('shell.workspaceHomeAria', {workspace: config.displayLabel}));
  const logo = document.createElement("img");
  logo.src = "./assets/haiedu-primary.svg";
  logo.alt = "HaiEdu";
  brand.append(logo);
  const caption = document.createElement("span");
  caption.className = "hm-workspace-label";
  caption.textContent = uiText('shell.workspace');
  const nav = document.createElement("nav");
  nav.className = "hm-role-nav";
  nav.setAttribute("aria-label", uiText('shell.navigationAria'));
  if (config.compact) sidebar.classList.add("hm-nav-compact");
  config.links.forEach(([label, href, home, icon]) => {
    const link = document.createElement("a");
    link.href = href;
    if (config.compact) fillCompactLink(link, label, icon);
    else link.textContent = label;
    if (home) link.setAttribute("aria-current", "page");
    nav.append(link);
  });
  const footer = document.createElement("div");
  footer.className = "hm-role-foot";
  const pilot = document.createElement("span");
  pilot.textContent = uiText('shell.pilotVersion');
  const account = document.createElement("a");
  account.href = "./privacy.html";
  if (config.compact) {
    // Phones show the short name; both open the same account page, which holds Sign out.
    const full = document.createElement("span"), short = document.createElement("span");
    full.className = "hm-account-full"; short.className = "hm-account-short";
    full.textContent = uiText('shell.accountPrivacy'); short.textContent = uiText('shell.accountShort');
    account.append(full, short);
    account.dataset.testid = "school-nav-account";
  } else account.textContent = uiText('shell.accountPrivacy');
  if (page === "teacher") account.dataset.testid = "teacher-nav-privacy";
  footer.append(pilot, account);
  const existingSignOut = document.getElementById("signOutBtn");
  if (existingSignOut) {
    if (page === "platform") {
      existingSignOut.classList.add("hm-sidebar-signout");
      footer.append(existingSignOut);
    } else {
      const signOut = document.createElement("button");
      signOut.type = "button";
      signOut.className = "ghost hm-sidebar-signout";
      signOut.textContent = uiText('control.signOut');
      if (page === "teacher") signOut.dataset.testid = "teacher-nav-signout";
      signOut.addEventListener("click", () => existingSignOut.click());
      footer.append(signOut);
    }
  }
  if (page === "teacher") installTeacherNavigation(sidebar, brand, caption, nav, footer);
  else sidebar.append(brand, caption, nav, footer);
  document.body.prepend(sidebar);
  document.body.classList.add("hm-has-role-sidebar");
  document.body.classList.remove("hm-workspace-booting");
  prefetchWorkspaceLinks(sidebar);
  const chip = document.createElement("span");
  chip.className = "hm-role-chip";
  chip.textContent = config.displayLabel;
  const topbar = document.querySelector(".teacher-topbar, .school-admin-header, .admin-topbar, .content-topbar, .guide-topbar");
  if (page !== "teacher") topbar?.append(chip);
  syncTeacherSections();
  syncSchoolSections();
  syncPlatformSections();
  syncWorkspaceBreadcrumb();
}

const observedShellElements = [
  "dashboardPanel", "masterPanel", "overviewPanel", "teacherPanel", "teacherDetailPanel",
  "console", "guideConsole", "securityConsole", "authPanel", "denied", "signedOut", "mfaPanel",
].map(id => document.getElementById(id)).filter(Boolean);
const observer = new MutationObserver(syncRoleSidebar);
observedShellElements.forEach((element) => observer.observe(element, { attributes: true, attributeFilter: ["class", "hidden"] }));
ensureWorkspaceLoading();
syncRoleSidebar();
window.addEventListener("haiedu:teacher-view", syncTeacherSections);
window.addEventListener("popstate", syncTeacherSections);
window.addEventListener("hashchange", () => {
  syncSchoolSections();
  syncPlatformSections();
  if (page === "school" && document.querySelector(".hm-role-sidebar")?.dataset.workspace === configs.school.label) {
    window.scrollTo({ top: 0, behavior: "auto" });
  }
  if (page === "platform") window.scrollTo({ top: 0, behavior: "auto" });
});
