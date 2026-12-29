/* ==========================================================================
   BEYOND TRAVELS - hybrid navigation
   Three independent, reusable pieces share one navigation config:
     1. PublicNav   - sticky top navbar + slide-in drawer (tablet / mobile)
     2. Sidebar     - collapsible dashboard sidebar (+ drawer on mobile)
     3. Router      - hash routes: #home ... #contact (public), #dashboard/<section> (protected),
                    #signin / #signup (see js/auth.js)
   A generic Drawer class (focus trap, Escape, scroll lock, inert background)
   powers both slide-in menus.
   ========================================================================== */
(function () {
  "use strict";
  const BT = (window.BT = window.BT || {});
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hasBootstrap = () => typeof window.bootstrap !== "undefined";
  const mqDesktop = window.matchMedia("(min-width: 1024px)");
  const mqMobile = window.matchMedia("(max-width: 767.98px)");
  const NAV_H = 72;

  // where each section lives, for old "#section" links and buttons
  BT.sectionUrls = {"home": "/", "destinations": "/destinations", "packages": "/packages", "hotels": "/hotels", "planner": "/planner", "about": "/about", "contact": "/contact", "group-tours": "/packages#group-tours", "pickup": "/packages#pickup", "how-it-works": "/planner#how-it-works", "stories": "/destinations#stories", "inspiration": "/destinations#inspiration", "faq": "/contact#faq"};

  /* ------------------------------------------- single URL: one view at a time */
  const VIEWS = {
    home: ["home", "offers", "featured", "why"],
    destinations: ["destinations", "inspiration", "stories"],
    packages: ["packages", "group-tours", "pickup"],
    hotels: ["hotels"],
    planner: ["planner", "how-it-works"],
    about: ["about"],
    contact: ["contact", "faq"]
  };
  const viewOf = (id) => Object.keys(VIEWS).find((v) => VIEWS[v].includes(id));
  let currentView = "home";
  /** Show the view that holds a section. The address stays "/"; history remembers the view. */
  BT.showView = function (id, { push = true, scroll = true } = {}) {
    const view = viewOf(id) || "home";
    const changed = view !== currentView;
    currentView = view;
    document.body.dataset.page = view;
    $$("#main > section").forEach((s) => { s.hidden = !VIEWS[view].includes(s.id); });
    history[push && changed ? "pushState" : "replaceState"]({ view }, "", "/");
    PublicNav.setActive(view);
    const target = id !== view && document.getElementById(id);
    if (scroll && target) target.scrollIntoView();
    else if (scroll) window.scrollTo({ top: 0, behavior: "instant" });
  };

  /* ---------------------------------------------------------------- config */
  const NAV = {
    /* spy = page sections that should highlight this item while scrolling */
  primary: [
  { id: "home", label: "Home", href: "/", icon: "bi-house-door" },
  { id: "destinations", label: "Destinations", href: "/destinations", icon: "bi-geo-alt" },
  { id: "packages", label: "Tour Packages", href: "/packages", icon: "bi-backpack2" },
  { id: "hotels", label: "Hotels & Stays", href: "/hotels", icon: "bi-building" },
  { id: "planner", label: "Plan Your Trip", href: "/planner", icon: "bi-compass", cta: true },
  { id: "about", label: "About Us", href: "/about", icon: "bi-info-circle", secondary: true },
  { id: "contact", label: "Contact", href: "/contact", icon: "bi-envelope", secondary: true }
],

   more: [
  { label: "Weekly group tours", href: "/packages#group-tours", icon: "bi-people" },
  { label: "Pickup & departures", href: "/packages#pickup", icon: "bi-bus-front" },
  { label: "How it works", href: "/planner#how-it-works", icon: "bi-list-check" },
  { label: "Stories & guides", href: "/destinations#stories", icon: "bi-journal-richtext" },
  { label: "FAQs", href: "/contact#faq", icon: "bi-patch-question" }
],
    dashboard: [
      { group: "My Travel", items: [
        { id: "overview", label: "Dashboard", icon: "bi-grid-1x2" },
        { id: "trips", label: "My Trips", icon: "bi-suitcase2" },
        { id: "itineraries", label: "My Itineraries", icon: "bi-map" },
        { id: "saved-destinations", label: "Saved Destinations", icon: "bi-heart" },
        { id: "saved-stays", label: "Saved Hotels & Stays", icon: "bi-bookmark-heart" }
      ] },
      { group: "Planning & Support", items: [
        { id: "inquiries", label: "My Bookings & Inquiries", icon: "bi-chat-left-text" },
        { id: "preferences", label: "Travel Preferences", icon: "bi-sliders" },
        { id: "help", label: "Help & FAQs", icon: "bi-question-circle" }
      ] },
      { group: "Account", items: [
        { id: "profile", label: "My Profile", icon: "bi-person-circle" },
        { id: "settings", label: "Settings", icon: "bi-gear" }
      ] }
    ]
  };
  const DASH_IDS = NAV.dashboard.flatMap((g) => g.items.map((i) => i.id));
  BT.navigation = NAV;

  const BRAND_MARK = `<svg class="brand-mark" viewBox="0 0 64 64" width="36" height="36" aria-hidden="true" focusable="false"><rect width="64" height="64" rx="14" fill="#0B6973"/><path d="M6 50 24 20l9 14 7-9 18 25z" fill="#EAF1EF"/><path d="m24 20 4.6 7.4L24 25l-4.6 2.4z" fill="#6B9CA2"/><circle cx="47" cy="17" r="4" fill="#C5A46D"/></svg>`;
  const BRAND_TEXT = `<span class="brand-text">BEYOND <span>TRAVELS</span></span>`;

  /* ---------------------------------------------------------------- Drawer */
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  class Drawer {
    constructor({ panel, backdrop, toggles = [], inertTargets = () => [] }) {
      this.panel = panel; this.backdrop = backdrop; this.toggles = toggles; this.inertTargets = inertTargets;
      this.isOpen = false; this.active = true; this.lastFocus = null;
      this.onKey = this.onKey.bind(this);
      toggles.forEach((t) => t.addEventListener("click", () => (this.isOpen ? this.close() : this.open())));
      if (backdrop) backdrop.addEventListener("click", () => this.close());
      panel.addEventListener("click", (e) => {
        if (e.target.closest("[data-drawer-close]")) this.close();
        else if (e.target.closest("a[href]")) this.close({ restoreFocus: false });   // let the link move focus
      });
      this.setActive(true);
    }
    setActive(on) {                       // inactive = panel is a normal static element (not a drawer)
      this.active = on;
      if (!on && this.isOpen) this.close({ restoreFocus: false });
      this.panel.inert = on && !this.isOpen;
    }
    open() {
      if (this.isOpen || !this.active) return;
      this.isOpen = true;
      this.lastFocus = document.activeElement;
      this.panel.inert = false;
      this.panel.classList.add("open");
      if (this.backdrop) this.backdrop.classList.add("open");
      document.body.classList.add("bt-scroll-lock");
      this.toggles.forEach((t) => t.setAttribute("aria-expanded", "true"));
      this.inertTargets().forEach((n) => n && (n.inert = true));
      document.addEventListener("keydown", this.onKey);
      requestAnimationFrame(() => { const first = $("[data-drawer-close]", this.panel) || $(FOCUSABLE, this.panel); if (first) first.focus(); });
    }
    close({ restoreFocus = true } = {}) {
      if (!this.isOpen) return;
      this.isOpen = false;
      this.panel.classList.remove("open");
      if (this.backdrop) this.backdrop.classList.remove("open");
      document.body.classList.remove("bt-scroll-lock");
      this.toggles.forEach((t) => t.setAttribute("aria-expanded", "false"));
      this.inertTargets().forEach((n) => n && (n.inert = false));
      document.removeEventListener("keydown", this.onKey);
      this.panel.inert = this.active;
      if (restoreFocus && this.lastFocus && document.contains(this.lastFocus)) this.lastFocus.focus();
    }
    onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); this.close(); return; }
      if (e.key !== "Tab") return;
      const nodes = $$(FOCUSABLE, this.panel).filter((n) => !n.closest("[hidden]") && n.getAttribute("aria-hidden") !== "true");
      if (!nodes.length) return;
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }
  BT.Drawer = Drawer;

  /* ------------------------------------------------------------- PublicNav */
  const PublicNav = {
    drawer: null,
    render() {
      const link = (i, cls) => `<a class="${cls}" href="${i.href}" data-nav="${i.id}">${esc(i.label)}</a>`;
      const inline = NAV.primary.filter((i) => !i.cta);
      $("#navList").innerHTML =
        inline.map((i) => `<li class="bt-nav-item${i.secondary ? " bt-nav-secondary" : ""}">${link(i, "bt-nav-link")}</li>`).join("") +
        `<li class="bt-nav-item bt-nav-more dropdown">
           <button class="bt-nav-link dropdown-toggle" type="button" id="navMoreBtn" data-bs-toggle="dropdown" aria-expanded="false" data-nav-group="about contact">More</button>
           <ul class="dropdown-menu dropdown-menu-end bt-dropdown" aria-labelledby="navMoreBtn">
             ${NAV.primary.filter((i) => i.secondary).map((i) => `<li><a class="dropdown-item" href="${i.href}" data-nav="${i.id}">${esc(i.label)}</a></li>`).join("")}
             <li><hr class="dropdown-divider"></li>
             ${NAV.more.map((i) => `<li><a class="dropdown-item" href="${i.href}">${esc(i.label)}</a></li>`).join("")}
           </ul>
         </li>`;

      $("#publicDrawerNav").innerHTML = NAV.primary.map((i) =>
        `<li><a class="bt-drawer-link${i.cta ? " is-cta" : ""}" href="${i.href}" data-nav="${i.id}"><i class="bi ${i.icon}" aria-hidden="true"></i><span>${esc(i.label)}</span></a></li>`).join("");
      $("#publicDrawerMore").innerHTML = NAV.more.map((i) =>
        `<li><a class="bt-drawer-link is-sub" href="${i.href}"><i class="bi ${i.icon}" aria-hidden="true"></i><span>${esc(i.label)}</span></a></li>`).join("");
    },
    initDrawer() {
      this.drawer = new Drawer({
        panel: $("#publicDrawer"), backdrop: $("#publicBackdrop"), toggles: [$("#navToggle")],
        inertTargets: () => [$("#main"), $(".bt-footer"), $("#mainNav")]
      });
      const sync = () => this.drawer.setActive(!mqDesktop.matches);
      mqDesktop.addEventListener("change", sync);
      sync();
    },
    initScrollState() {
      const nav = $("#mainNav");
      let ticking = false;
      const update = () => {
        ticking = false;
        nav.classList.toggle("scrolled", window.scrollY > 24);
        PublicNav.updateSpy();
      };
      window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
      window.addEventListener("resize", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } });
      update();
    },
    spySections: null,
    updateSpy() {
      if (Router.view !== "public") return;
      this.setActive(currentView);
    },
    setActive(id) {
      $$("#mainNav [data-nav], #publicDrawer [data-nav]").forEach((a) => {
        const on = a.dataset.nav === id;
        a.classList.toggle("active", on);
        if (on) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current");
      });
      const more = $("#navMoreBtn");
      if (more) more.classList.toggle("active", more.dataset.navGroup.split(" ").includes(id));
    },
    init() {
      this.render(); this.initDrawer(); this.initScrollState();
      // clicking the brand or "Plan Your Trip" while already there still closes menus/dropdowns
      $("#mainNav").addEventListener("click", (e) => {
        if (e.target.closest(".dropdown-item") && hasBootstrap()) {
          const t = $("#navMoreBtn"); if (t) window.bootstrap.Dropdown.getOrCreateInstance(t).hide();
        }
      });
    }
  };

  /* --------------------------------------------------------------- Sidebar */
  const Sidebar = {
    drawer: null,
    collapsed: false,
    render() {
      $("#dashNav").innerHTML = NAV.dashboard.map((g, gi) => `
        <div class="dash-group" role="group" aria-labelledby="dashGroup${gi}">
          <p class="dash-group-title" id="dashGroup${gi}">${esc(g.group)}</p>
          <ul class="dash-list">${g.items.map((i) => `
            <li><a class="dash-link" href="#dashboard/${i.id}" data-dash-link="${i.id}" data-label="${esc(i.label)}"><i class="bi ${i.icon}" aria-hidden="true"></i><span class="dash-link-text">${esc(i.label)}</span></a></li>`).join("")}
          </ul>
        </div>`).join("");
    },
    applyCollapsed(on, persist) {
      this.collapsed = on;
      $("#dashboardApp").classList.toggle("is-collapsed", on);
      const btn = $("#dashCollapse");
      btn.setAttribute("aria-expanded", String(!on));
      btn.setAttribute("aria-label", on ? "Expand sidebar" : "Collapse sidebar");
      btn.querySelector("i").className = "bi " + (on ? "bi-layout-sidebar-inset" : "bi-layout-sidebar-inset-reverse");
      this.syncTooltips();
      if (persist && BT.store) BT.store.setUi("sidebarCollapsed", on);
    },
    syncTooltips() {
      if (!hasBootstrap()) return;
      const show = this.collapsed && !mqMobile.matches;
      $$(".dash-link").forEach((a) => {
        const tip = window.bootstrap.Tooltip.getOrCreateInstance(a, { title: a.dataset.label, placement: "right", container: "body", trigger: "hover focus" });
        show ? tip.enable() : tip.disable();
      });
    },
    init() {
      this.render();
      this.drawer = new Drawer({
        panel: $("#dashSidebar"), backdrop: $("#dashBackdrop"), toggles: [$("#dashMenuBtn")],
        inertTargets: () => [$("#dashMain"), $(".dash-topbar")]
      });
      const saved = BT.store ? BT.store.ui("sidebarCollapsed") : undefined;
      this.applyCollapsed(typeof saved === "boolean" ? saved : !mqDesktop.matches, false);   // tablets start collapsed
      $("#dashCollapse").addEventListener("click", () => this.applyCollapsed(!this.collapsed, true));
      const sync = () => { this.drawer.setActive(mqMobile.matches); this.syncTooltips(); };
      mqMobile.addEventListener("change", sync);
      sync();
    },
    setActive(id) {
      $$(".dash-link").forEach((a) => {
        const on = a.dataset.dashLink === id;
        a.classList.toggle("active", on);
        if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      });
    }
  };

  /* ---------------------------------------------------------------- Router */
  const Router = {
    view: "public",
    firstRun: true,
    isDashboard() { return this.view === "dashboard"; },
    parse() {
      const h = decodeURIComponent(location.hash.replace(/^#/, ""));
      if (h === "dashboard" || h.startsWith("dashboard/")) return { view: "dashboard", section: h.split("/")[1] || "" };
      if (h === "signin" || h === "signup") return { view: "auth", mode: h };
      return { view: "public", id: h };
    },
    /** Leave the dashboard (if open) and show a public section. */
    goPublic(id) {
  const pages = {
    home: "/",
    destinations: "/destinations",
    packages: "/packages",
    hotels: "/hotels",
    planner: "/planner",
    about: "/about",
    contact: "/contact"
  };

  const target = pages[id];

  if (target) {
    window.location.href = target;
  }
},
    goDashboard(section) {
      const target = "#dashboard/" + (section || "overview");
      if (location.hash === target) this.apply(); else location.hash = target;
    },
    showPublic(id) {
      const was = this.view;
      this.view = "public";
      document.body.dataset.view = "public";
      $("#dashboardApp").hidden = true;
      const authApp = $("#authApp"); if (authApp) authApp.hidden = true;
      ["#mainHeader", "#main", ".bt-footer"].forEach((s) => { const n = $(s); if (n) n.hidden = false; });
      $("#skipLink").setAttribute("href", "#main");
      document.title = BT.baseTitle;
      // the section is on another page: go there
      if (id && id !== "home" && BT.sectionUrls[id] && !document.getElementById(id)) { window.location.assign(BT.sectionUrls[id]); return; }
      BT.showView(id || (history.state && history.state.view) || currentView, { push: !this.firstRun, scroll: !!id });
      if (this.firstRun && id) requestAnimationFrame(() => { const t = document.getElementById(id); if (t) t.scrollIntoView(); });
      if (was !== "public") {                       // browser couldn't scroll while the page was hidden
        const t = id && document.getElementById(id);
        if (t) t.scrollIntoView({ behavior: "auto", block: "start" }); else window.scrollTo(0, 0);
      }
      PublicNav.updateSpy();
    },
    showDashboard(section) {
      this.view = "dashboard";
      document.body.dataset.view = "dashboard";
      ["#mainHeader", "#main", ".bt-footer"].forEach((s) => { const n = $(s); if (n) n.hidden = true; });
      PublicNav.drawer && PublicNav.drawer.close({ restoreFocus: false });
      const authApp = $("#authApp"); if (authApp) authApp.hidden = true;
      $("#dashboardApp").hidden = false;
      $("#skipLink").setAttribute("href", "#dashMain");
      let sec = section;
      if (!DASH_IDS.includes(sec)) {
        const last = BT.store && BT.store.ui("lastSection");
        sec = DASH_IDS.includes(last) ? last : "overview";           // keep where the visitor left off
      }
      if (location.hash !== "#dashboard/" + sec) history.replaceState(null, "", "#dashboard/" + sec);
      if (BT.store) BT.store.setUi("lastSection", sec);
      Sidebar.setActive(sec);
      if (BT.dashboard) BT.dashboard.render(sec);
      const label = NAV.dashboard.flatMap((g) => g.items).find((i) => i.id === sec).label;
      document.title = `${label} · My Travel · ${BT.config.brandName}`;
      window.scrollTo(0, 0);
      if (!this.firstRun) { const h = $("#dashMain h1"); if (h) h.focus({ preventScroll: true }); }
    },
    showAuth(mode) {
      this.view = "auth";
      document.body.dataset.view = "auth";
      ["#mainHeader", "#main", ".bt-footer"].forEach((s) => { const n = $(s); if (n) n.hidden = true; });
      PublicNav.drawer && PublicNav.drawer.close({ restoreFocus: false });
      $("#dashboardApp").hidden = true;
      $("#authApp").hidden = false;
      $("#skipLink").setAttribute("href", "#authMain");
      BT.auth.renderPage(mode);
      document.title = `${mode === "signup" ? "Create Account" : "Sign In"} · ${BT.config.brandName}`;
      window.scrollTo(0, 0);
      const h = $("#authTitle"); if (h) h.focus({ preventScroll: true });
    },
    apply() {
      const r = this.parse();
      const A = BT.auth;
      if (r.view === "dashboard" && A && !A.isSignedIn()) {
        // protected route: remember where the visitor was heading, then ask them to sign in
        const wanted = location.hash;
        A.setPending({ type: "route", returnHash: wanted });
        history.replaceState(null, "", "#signin");
        r.view = "auth"; r.mode = "signin";
        if (!A.hasFlash()) A.setFlash("Please sign in to open your My Travel dashboard.");
      } else if (r.view === "auth" && A && A.isSignedIn()) {
        history.replaceState(null, "", "#dashboard/overview");     // already signed in
        r.view = "dashboard"; r.section = "overview";
      }
      if (r.view === "dashboard") this.showDashboard(r.section);
      else if (r.view === "auth") this.showAuth(r.mode);
      else this.showPublic(r.id);
      this.firstRun = false;
    },
    start() {
      BT.baseTitle = document.title;
      window.addEventListener("hashchange", () => this.apply());
      this.apply();
    }
  };

  BT.router = Router;

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || a.target === "_blank") return;
    const href = a.getAttribute("href");
    const paths = { "/": "home", "/destinations": "destinations", "/packages": "packages", "/hotels": "hotels", "/planner": "planner", "/about": "about", "/contact": "contact" };
    const id = href.startsWith("/#") ? href.slice(2) : href.startsWith("#") ? href.slice(1) : paths[href.split("#")[0]] && (href.split("#")[1] || paths[href.split("#")[0]]);
    if (!id || !viewOf(id) || Router.view !== "public") return;
    if (e.defaultPrevented) return;            // e.g. footer destination names open a pop-up
    e.preventDefault();
    BT.showView(id);
  });
  window.addEventListener("popstate", (e) => { if (e.state && e.state.view) BT.showView(e.state.view, { push: false }); });

  function init() {
    PublicNav.init();
    Sidebar.init();
    Router.start();
  }
  BT.ready.then(init);        // after the catalogue and session are loaded (js/api.js)
})();
