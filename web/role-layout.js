import { installNavigationFocus } from './navigation-focus.mjs';
installNavigationFocus();

/* Navigation only: visibility follows each dashboard's existing role check.
   Never use a hidden link or this menu as an authorization decision. */
const page = document.body.dataset.roleWorkspace;
const configs = {
  teacher: {
    gate: "dashboardPanel", label: "Ուսուցիչ", links: [
      ["Գլխավոր", "./teacher.html?view=home", "home"],
      ["Դասարաններ", "./teacher.html?view=classes"],
      ["Ստուգում", "./teacher.html?view=review&queue=course"],
      ["Առաջադրանքներ", "./teacher.html?view=assignments&tab=drafts"],
      ["Նյութերի գրադարան", "./teacher.html?view=library"],
      ["Ուղեցույց", "./teacher-workflows.html"],
      ["Իմ պրոֆիլը", "./teacher.html?view=profile"],
      ["Արխիվացված դասարաններ", "./teacher.html?view=archive"]
    ]
  },
  school: {
    gate: "overviewPanel", label: "Դպրոցի ադմին", links: [
      ["Գլխավոր", "./school-admin.html", "home"],
      ["Ուսումնական տարի", "#yearPanel"],
      ["Ուսուցիչներ", "#teachersPanel"],
      ["Ուսուցչի հրավեր", "#teacherPanel"],
      ["Սպասվող հրավերներ", "#pendingPanel"]
    ]
  },
  schoolTeacher: {
    gate: "teacherDetailPanel", label: "Դպրոցի ադմին", links: [
      ["Գլխավոր", "./school-admin.html"],
      ["Ուսումնական տարի", "./school-admin.html#yearPanel"],
      ["Ուսուցիչներ", "./school-admin.html#teachersPanel", "home"],
      ["Ուսուցչի հրավեր", "./school-admin.html#teacherPanel"],
      ["Սպասվող հրավերներ", "./school-admin.html#pendingPanel"]
    ]
  },
  platformSchools: {
    gate: "masterPanel", label: "Հարթակի ադմին", links: [
      ["Գլխավոր", "./admin.html"],
      ["Դպրոցի հրավեր", "./school-admin.html", "home"],
      ["Դպրոցների կառավարում", "./admin.html#schoolsSection"],
      ["Հաշիվներ և դերեր", "./admin.html#accountsSection"],
      ["Արխիվ", "./admin.html#archiveSection"],
      ["Ջնջման հարցումներ", "./admin.html#deletionsSection"],
      ["Աուդիտ", "./admin.html#auditSection"],
      ["Անվտանգություն", "./admin-security.html"]
    ]
  },
  platform: {
    gate: "console", label: "Հարթակի ադմին", links: [
      ["Գլխավոր", "./admin.html", "home"],
      ["Դպրոցի հրավեր", "./school-admin.html"],
      ["Դպրոցների կառավարում", "#schoolsSection"],
      ["Հաշիվներ և դերեր", "#accountsSection"],
      ["Արխիվ", "#archiveSection"],
      ["Ջնջման հարցումներ", "#deletionsSection"],
      ["Աուդիտ", "#auditSection"],
      ["Անվտանգություն", "./admin-security.html"]
    ]
  },
  platformSecurity: {
    gate: "securityConsole", label: "Հարթակի ադմին", links: [
      ["Գլխավոր", "./admin.html"],
      ["Դպրոցի հրավեր", "./school-admin.html"],
      ["Դպրոցների կառավարում", "./admin.html#schoolsSection"],
      ["Հաշիվներ և դերեր", "./admin.html#accountsSection"],
      ["Արխիվ", "./admin.html#archiveSection"],
      ["Ջնջման հարցումներ", "./admin.html#deletionsSection"],
      ["Աուդիտ", "./admin.html#auditSection"],
      ["Անվտանգություն", "./admin-security.html", "home"]
    ]
  },
  content: {
    gate: "console", label: "Բովանդակության թիմ", links: [
      ["Գլխավոր", "./content.html", "home"],
      ["Ստուգման հերթ", "./content-review.html"],
      ["Հարցերի բանկ", "./content-bank.html"],
      ["Ուսումնական ծրագիր", "./content-curriculum.html"],
      ["Փորձնական տվյալներ", "./content-evidence.html"],
      ["Ուսումնական նյութեր", "./content-materials.html"],
      ["Նյութերի գրադարան", "./resource-library.html"],
      ["Օգնության ուղեցույցներ", "./content-guides.html"],
      ["Թյուր պատկերացումներ", "./content-misconceptions.html"]
    ]
  },
  contentReview: {
    gate: "console", label: "Բովանդակության թիմ", links: [
      ["Գլխավոր", "./content.html"],
      ["Ստուգման հերթ", "./content-review.html", "home"],
      ["Հարցերի բանկ", "./content-bank.html"],
      ["Ուսումնական ծրագիր", "./content-curriculum.html"],
      ["Փորձնական տվյալներ", "./content-evidence.html"],
      ["Ուսումնական նյութեր", "./content-materials.html"],
      ["Նյութերի գրադարան", "./resource-library.html"],
      ["Օգնության ուղեցույցներ", "./content-guides.html"],
      ["Թյուր պատկերացումներ", "./content-misconceptions.html"]
    ]
  },
  contentBank: {
    gate: "console", label: "Բովանդակության թիմ", links: [
      ["Գլխավոր", "./content.html"],
      ["Ստուգման հերթ", "./content-review.html"],
      ["Հարցերի բանկ", "./content-bank.html", "home"],
      ["Ուսումնական ծրագիր", "./content-curriculum.html"],
      ["Փորձնական տվյալներ", "./content-evidence.html"],
      ["Ուսումնական նյութեր", "./content-materials.html"],
      ["Նյութերի գրադարան", "./resource-library.html"],
      ["Օգնության ուղեցույցներ", "./content-guides.html"],
      ["Թյուր պատկերացումներ", "./content-misconceptions.html"]
    ]
  },
  contentItem: {
    gate: "console", label: "Բովանդակության թիմ", links: [
      ["Գլխավոր", "./content.html"],
      ["Ստուգման հերթ", "./content-review.html"],
      ["Հարցերի բանկ", "./content-bank.html", "home"],
      ["Ուսումնական ծրագիր", "./content-curriculum.html"],
      ["Փորձնական տվյալներ", "./content-evidence.html"],
      ["Ուսումնական նյութեր", "./content-materials.html"],
      ["Նյութերի գրադարան", "./resource-library.html"],
      ["Օգնության ուղեցույցներ", "./content-guides.html"],
      ["Թյուր պատկերացումներ", "./content-misconceptions.html"]
    ]
  },
  contentCurriculum: {
    gate: "console", label: "Բովանդակության թիմ", links: [
      ["Գլխավոր", "./content.html"],
      ["Ստուգման հերթ", "./content-review.html"],
      ["Հարցերի բանկ", "./content-bank.html"],
      ["Ուսումնական ծրագիր", "./content-curriculum.html", "home"],
      ["Փորձնական տվյալներ", "./content-evidence.html"],
      ["Ուսումնական նյութեր", "./content-materials.html"],
      ["Նյութերի գրադարան", "./resource-library.html"],
      ["Օգնության ուղեցույցներ", "./content-guides.html"],
      ["Թյուր պատկերացումներ", "./content-misconceptions.html"]
    ]
  },
  contentEvidence: {
    gate: "console", label: "Բովանդակության թիմ", links: [
      ["Գլխավոր", "./content.html"],
      ["Ստուգման հերթ", "./content-review.html"],
      ["Հարցերի բանկ", "./content-bank.html"],
      ["Ուսումնական ծրագիր", "./content-curriculum.html"],
      ["Փորձնական տվյալներ", "./content-evidence.html", "home"],
      ["Ուսումնական նյութեր", "./content-materials.html"],
      ["Նյութերի գրադարան", "./resource-library.html"],
      ["Օգնության ուղեցույցներ", "./content-guides.html"],
      ["Թյուր պատկերացումներ", "./content-misconceptions.html"]
    ]
  },
  contentMisconceptions: {
    gate: "console", label: "Բովանդակության թիմ", links: [
      ["Գլխավոր", "./content.html"],
      ["Ստուգման հերթ", "./content-review.html"],
      ["Հարցերի բանկ", "./content-bank.html"],
      ["Ուսումնական ծրագիր", "./content-curriculum.html"],
      ["Փորձնական տվյալներ", "./content-evidence.html"],
      ["Ուսումնական նյութեր", "./content-materials.html"],
      ["Նյութերի գրադարան", "./resource-library.html"],
      ["Օգնության ուղեցույցներ", "./content-guides.html"],
      ["Թյուր պատկերացումներ", "./content-misconceptions.html", "home"]
    ]
  },
  contentGuides: {
    gate: "guideConsole", label: "Բովանդակության թիմ", links: [
      ["Գլխավոր", "./content.html"],
      ["Ստուգման հերթ", "./content-review.html"],
      ["Հարցերի բանկ", "./content-bank.html"],
      ["Ուսումնական ծրագիր", "./content-curriculum.html"],
      ["Փորձնական տվյալներ", "./content-evidence.html"],
      ["Ուսումնական նյութեր", "./content-materials.html"],
      ["Նյութերի գրադարան", "./resource-library.html"],
      ["Օգնության ուղեցույցներ", "./content-guides.html", "home"],
      ["Թյուր պատկերացումներ", "./content-misconceptions.html"]
    ]
  },
  contentMaterials: {
    gate: "console", label: "Բովանդակության թիմ", links: [
      ["Գլխավոր", "./content.html"],
      ["Ստուգման հերթ", "./content-review.html"],
      ["Հարցերի բանկ", "./content-bank.html"],
      ["Ուսումնական ծրագիր", "./content-curriculum.html"],
      ["Փորձնական տվյալներ", "./content-evidence.html"],
      ["Ուսումնական նյութեր", "./content-materials.html", "home"],
      ["Օգնության ուղեցույցներ", "./content-guides.html"],
      ["Թյուր պատկերացումներ", "./content-misconceptions.html"]
    ]
  }
};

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
      <span class="hm-workspace-label">Աշխատասեղան</span>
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
    <span class="sr-only">Տվյալները բեռնվում են</span>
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
  more.textContent = "Ավելին";
  more.dataset.testid = "teacher-nav-more";
  more.setAttribute("aria-controls", panel.id);
  more.setAttribute("aria-expanded", "false");
  const keys = {home:"home", classes:"classes", review:"review", assignments:"assignments", "assign-writing":"assignments", assign:"assignments", tasks:"assignments", sent:"assignments", profile:"profile", archive:"archive", library:"library"};
  const desktopLinks = [...nav.querySelectorAll("a")];
  for (const link of desktopLinks) {
    const url = new URL(link.href, window.location.href);
    const view = url.searchParams.get("view");
    const key = keys[view] || (url.pathname.endsWith("resource-library.html") ? "library" : "guide");
    link.dataset.testid = `teacher-nav-${key}`;
    primary.append(link);
  }
  const compactLinks = ["home", "assignments", "review"].map(key => desktopLinks.find(link => link.dataset.testid === `teacher-nav-${key}`));
  primary.append(more);
  panel.append(secondary, footer);
  nav.append(primary, panel);
  const header = document.createElement("div");
  header.className = "hm-teacher-nav-header";
  caption.textContent = "Աշխատասեղան · Ուսուցիչ";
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
    more.scrollIntoView({block:"nearest", inline:"nearest", behavior:"instant"});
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
      // when the compact menu groups its existing three primary destinations.
      for (const link of compact ? compactLinks : desktopLinks) primary.insertBefore(link, more);
      if (compact) for (const link of desktopLinks) if (!compactLinks.includes(link)) secondary.append(link);
    }
    setClass(sidebar, "hm-teacher-compact", compact);
    setClass(sidebar, "hm-teacher-reflow", compact && window.innerWidth < 24 * fontSize);
    setClass(document.body, "hm-teacher-compact-shell", compact);
    setClass(document.body, "hm-teacher-reflow-shell", compact && window.innerWidth < 24 * fontSize);
    const label = compact ? "Ուսուցիչ" : "Աշխատասեղան · Ուսուցիչ";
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
    const selected = [...secondary.querySelectorAll("a")].some(link => link.getAttribute("aria-current") === "page");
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
    ? (params.get("source") === "archive" ? "archive" : "classes")
    : requested === "create" ? "classes"
    : (["home", "profile", "classes", "archive", "review", "assign", "tasks", "sent", "assign-writing", "assignments", "library"].includes(requested) ? (["assign-writing","assign","tasks","sent"].includes(requested)?"assignments":requested) : "home");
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
  const views = ["overviewPanel", "yearPanel", "teachersPanel", "teacherPanel", "pendingPanel"];
  const requested = window.location.hash.slice(1);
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
    if (current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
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
  let breadcrumb = main.querySelector(".hm-role-breadcrumb");
  if (!breadcrumb) {
    breadcrumb = document.createElement("nav");
    breadcrumb.className = "hm-role-breadcrumb";
    breadcrumb.setAttribute("aria-label", "Էջի ուղի");
    main.prepend(breadcrumb);
  }
  const current = page === "teacher" && new URLSearchParams(location.search).get("view") === "class"
    ? "Ընտրված դասարան"
    : sidebar.querySelector('.hm-role-nav [aria-current="page"]')?.textContent || config.links[0][0];
  // Only rebuild when the presentation changes; never observe or change auth state.
  if (breadcrumb.dataset.current === `${config.label}:${current}`) return;
  breadcrumb.dataset.current = `${config.label}:${current}`;
  const list = document.createElement("ol");
  const home = document.createElement("li");
  const link = document.createElement("a");
  link.href = config.links[0][1];
  link.textContent = config.label;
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
  brand.setAttribute("aria-label", `${config.label}՝ գլխավոր էջ`);
  const logo = document.createElement("img");
  logo.src = "./assets/haiedu-primary.svg";
  logo.alt = "HaiEdu";
  brand.append(logo);
  const caption = document.createElement("span");
  caption.className = "hm-workspace-label";
  caption.textContent = "Աշխատասեղան";
  const nav = document.createElement("nav");
  nav.className = "hm-role-nav";
  nav.setAttribute("aria-label", "Աշխատասեղանի նավարկություն");
  config.links.forEach(([label, href, home]) => {
    const link = document.createElement("a");
    link.href = href;
    link.textContent = label;
    if (home) link.setAttribute("aria-current", "page");
    nav.append(link);
  });
  const footer = document.createElement("div");
  footer.className = "hm-role-foot";
  const pilot = document.createElement("span");
  pilot.textContent = "Փորձնական տարբերակ";
  const account = document.createElement("a");
  account.href = "./privacy.html";
  account.textContent = "Հաշիվ և գաղտնիություն";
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
      signOut.textContent = "Դուրս գալ";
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
  chip.textContent = config.label;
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
