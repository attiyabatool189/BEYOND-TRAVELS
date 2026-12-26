/* ==========================================================================
   BEYOND TRAVELS - authentication
   --------------------------------------------------------------------------
   Accounts live in MongoDB and are checked by the backend (backend/). The
   password is hashed on the server and the session is an HTTP-only cookie, so
   no password or session token is ever kept in this browser's storage.

   What this module provides
     - Sign Up, Sign In, Sign Out through /api/auth
     - Route guard helpers used by js/nav.js (My Travel is protected)
     - "Pending action": a visitor who clicks Book / Send Hotel Inquiry while
       signed out is sent to Sign In, then returned to the same place with the
       form re-opened for review (never auto-submitted)
   ========================================================================== */
(function () {
  "use strict";
  const BT = (window.BT = window.BT || {});
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const K_PENDING = "bt.auth.pending", K_PING = "bt.auth.ping";
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  /* ------------------------------------------------------------- storage */
  // Only the "what was the visitor doing" note is kept, for the current tab.
  const mem = {};
  function load(key, fallback) {
    try { const raw = sessionStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (_) { return mem[key] || fallback; }
  }
  function save(key, value) { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch (_) { mem[key] = value; } }
  function drop(key) { try { sessionStorage.removeItem(key); } catch (_) { /* ignore */ } delete mem[key]; }
  // remove the accounts and sessions that the old browser-only version stored
  try { ["bt.auth.users", "bt.auth.session", "bt.auth.fails"].forEach((k) => localStorage.removeItem(k)); } catch (_) { /* ignore */ }

  /* ------------------------------------------------------------- session */
  let user = null;                   // cached copy of GET /api/auth/me
  const publicUser = (u) => (u ? { id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone || "", preferences: u.preferences || {} } : null);
  const currentUser = () => user;
  const normEmail = (e) => String(e || "").trim().toLowerCase();

  function setUser(next, reason) {
    const prev = user ? user.id : null;
    user = publicUser(next);
    const id = user ? user.id : null;
    const changed = id !== prev;
    if (BT.store) BT.store.setScope(id);
    updateChrome();
    if (changed) document.dispatchEvent(new CustomEvent("bt:auth", { detail: { user, previous: prev, reason } }));
    return { changed, prev, user };
  }
  /** Tell other open tabs to check the session again (no user data is written). */
  const ping = () => { try { localStorage.setItem(K_PING, String(Date.now())); } catch (_) { /* ignore */ } };

  /** Called once at start-up (see js/api.js). */
  async function restore() {
    try {
      const { user: found } = await BT.api("/auth/me", { timeout: 8000 });
      setUser(found, "init");
      if (found) await BT.store.load();
    } catch (_) { setUser(null, "init"); }
  }

  /* ----------------------------------------------------------- public API */
  class AuthError extends Error { constructor(msg, field) { super(msg); this.field = field || null; } }

  function validatePassword(pw) {
    if (pw.length < 8) return "Use at least 8 characters.";
    if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return "Include at least one letter and one number.";
    return "";
  }

  const fail = (err) => { throw err.status ? new AuthError(err.message, err.field) : new AuthError(err.message); };

  async function adopt(found, reason) {
    setUser(found, reason);
    await BT.store.load();
    ping();
    return user;
  }

  async function signUp({ name, email, password, confirm }) {
    name = String(name || "").trim(); email = normEmail(email);
    if (name.length < 2) throw new AuthError("Please enter your full name.", "name");
    if (!EMAIL_RE.test(email)) throw new AuthError("Enter a valid email address.", "email");
    const pwErr = validatePassword(password || "");
    if (pwErr) throw new AuthError(pwErr, "password");
    if (password !== confirm) throw new AuthError("The two passwords do not match.", "confirm");
    const data = await BT.api("/auth/register", { method: "POST", body: { name, email, password } }).catch(fail);
    return adopt(data.user, "signup");
  }

  async function signIn({ email, password }) {
    email = normEmail(email);
    if (!EMAIL_RE.test(email)) throw new AuthError("Enter a valid email address.", "email");
    if (!password) throw new AuthError("Enter your password.", "password");
    const data = await BT.api("/auth/login", { method: "POST", body: { email, password } }).catch(fail);
    return adopt(data.user, "signin");
  }

  async function signOut({ silent } = {}) {
    try { await BT.api("/auth/logout", { method: "POST" }); }
    catch (err) {                                  // never claim to be signed out while the session is alive
      if (BT.ui) BT.ui.showToast("Sign out failed. " + err.message, "warning");
      return;
    }
    drop(K_PENDING);
    setUser(null, "signout");
    ping();
    const main = $("#dashMain"); if (main) main.innerHTML = "";     // nothing private stays in the DOM
    if (BT.router) { history.replaceState(null, "", "#home"); BT.router.apply(); }
    if (!silent && BT.ui) BT.ui.showToast("You have signed out successfully.");
  }

  /* ------------------------------------------------- pending action / flash */
  let flash = null;
  let expired = false;               // the server ended a session that this page was using
  const setFlash = (text, type) => { flash = text ? { text, type: type || "info" } : null; };
  const setPending = (p) => save(K_PENDING, p);
  const takePending = () => { const p = load(K_PENDING, null); drop(K_PENDING); return p; };
  const peekPending = () => load(K_PENDING, null);

  function closeOpenModals() {
    if (!window.bootstrap) return;
    $$(".modal.show").forEach((m) => window.bootstrap.Modal.getOrCreateInstance(m).hide());
  }

  /** Go to Sign In and remember what the visitor wanted to do. */
  function redirectToSignIn(pending, message, type) {
    setPending({ ...pending, scrollY: Math.round(window.scrollY || 0) });
    setFlash(message || "Please sign in to continue with your booking or inquiry.", type || "info");
    closeOpenModals();
    if (location.hash === "#signin") BT.router.apply(); else location.hash = "#signin";
  }

  /**
   * Gate for a protected ACTION (booking / hotel inquiry).
   * Returns true when signed in. Otherwise stores `action` (e.g. {kind:"booking", ctx}),
   * redirects to Sign In and returns false.
   */
  function requireAuth(action, message) {
    if (currentUser()) return true;
    const wasActive = expired;
    redirectToSignIn({ type: "action", action, returnHash: location.hash && !/^#(signin|signup)/.test(location.hash) ? location.hash : "#home" },
      message || (wasActive ? "Your session has expired. Please sign in again to continue." : null), wasActive ? "warning" : "info");
    return false;
  }

  /** After a successful sign-in / sign-up: go back to where the visitor was heading. */
  function afterAuth() {
    const p = takePending();
    const go = (hash) => { history.replaceState(null, "", hash); BT.router.apply(); };
    if (p && p.type === "action") {
      go(p.returnHash || "#home");
      requestAnimationFrame(() => {
        if (typeof p.scrollY === "number") window.scrollTo(0, p.scrollY);
        setTimeout(() => {
          if (BT.ui && BT.ui.resume) BT.ui.resume(p.action);
          BT.ui && BT.ui.showToast("Signed in. Please review the form and submit when you are ready.");
        }, 120);
      });
    } else if (p && p.type === "route" && p.returnHash) {
      go(p.returnHash);
    } else {
      go("#dashboard/overview");
    }
  }

  /* ---------------------------------------------------------- page render */
  const passwordField = (id, label, autocomplete, extra = "") => `
    <div class="mb-3">
      <label class="form-label" for="${id}">${label}</label>
      <div class="input-group">
        <input id="${id}" name="${id}" type="password" class="form-control" autocomplete="${autocomplete}" required ${extra}>
        <button class="btn btn-outline-secondary" type="button" data-auth-toggle="${id}" aria-label="Show password" aria-pressed="false"><i class="bi bi-eye" aria-hidden="true"></i></button>
        <div class="invalid-feedback" id="${id}Err"></div>
      </div>
    </div>`;
  const submitBtn = (id, label) => `<button type="submit" class="btn btn-emerald w-100" id="${id}"><span class="spinner-border spinner-border-sm me-2 d-none" aria-hidden="true"></span><span class="auth-label">${label}</span></button>`;

  function renderPage(mode) {
    const host = $("#authMain");
    if (!host) return;
    const pending = peekPending();
    const notice = flash ? `<div class="alert alert-${flash.type === "warning" ? "warning" : "info"} small" role="status">${esc(flash.text)}</div>`
      : pending ? `<div class="alert alert-info small" role="status">Please sign in to continue with your booking or inquiry.</div>` : "";
    const signup = mode === "signup";
    host.innerHTML = `
      <div class="auth-card dash-panel">
        <div class="text-center mb-3">
          <span class="auth-icon" aria-hidden="true"><i class="bi ${signup ? "bi-person-plus" : "bi-person-circle"}"></i></span>
          <h1 class="h4 fw-bold mb-1" tabindex="-1" id="authTitle">${signup ? "Create your account" : "Sign in to BEYOND TRAVELS"}</h1>
          <p class="text-muted small mb-0">${signup ? "Create an account to send hotel and tour inquiries and keep them in My Travel." : "Sign in to send inquiries and open your My Travel dashboard."}</p>
        </div>
        ${notice}
        <div class="alert alert-danger small d-none" id="authError" role="alert"></div>
        ${signup ? `
        <form id="signUpForm" novalidate>
          <div class="mb-3"><label class="form-label" for="suName">Full name</label><input id="suName" class="form-control" autocomplete="name" required><div class="invalid-feedback" id="suNameErr"></div></div>
          <div class="mb-3"><label class="form-label" for="suEmail">Email address</label><input id="suEmail" type="email" class="form-control" autocomplete="email" required><div class="invalid-feedback" id="suEmailErr"></div></div>
          ${passwordField("suPassword", "Password", "new-password", 'aria-describedby="suPwHelp"')}
          <div class="form-text mb-3 mt-n2" id="suPwHelp">At least 8 characters, with a letter and a number.</div>
          ${passwordField("suConfirm", "Confirm password", "new-password")}
          ${submitBtn("suSubmit", "Create Account")}
        </form>
        <p class="text-center small mt-3 mb-0">Already have an account? <a href="#signin">Sign In</a></p>` : `
        <form id="signInForm" novalidate>
          <div class="mb-3"><label class="form-label" for="siEmail">Email address</label><input id="siEmail" type="email" class="form-control" autocomplete="email" required><div class="invalid-feedback" id="siEmailErr"></div></div>
          ${passwordField("siPassword", "Password", "current-password")}
          ${submitBtn("siSubmit", "Sign In")}
        </form>
        <p class="text-center small mt-3 mb-2">New to BEYOND TRAVELS? <a href="#signup">Create an Account</a></p>`}
      </div>`;
    flash = null;
  }

  const busy = (btn, on, label) => {
    btn.disabled = on;
    const sp = btn.querySelector(".spinner-border"), lab = btn.querySelector(".auth-label");
    if (sp) sp.classList.toggle("d-none", !on);
    if (lab && label) lab.textContent = on ? label : lab.dataset.idle || lab.textContent;
  };
  function showError(msg) { const n = $("#authError"); if (!n) return; n.textContent = msg || ""; n.classList.toggle("d-none", !msg); }
  function fieldError(inputId, msg) {
    const i = $("#" + inputId), e = $("#" + inputId + "Err");
    if (!i) return;
    i.classList.toggle("is-invalid", !!msg);
    i.setAttribute("aria-invalid", msg ? "true" : "false");
    if (e) e.textContent = msg || "";
    if (i.closest(".input-group") && e) e.style.display = msg ? "block" : "none";
  }
  const FIELD_MAP = { signin: { email: "siEmail", password: "siPassword" }, signup: { name: "suName", email: "suEmail", password: "suPassword", confirm: "suConfirm" } };

  let submitting = false;
  async function onSubmit(mode, form) {
    if (submitting) return;                       // ignore duplicate submissions
    showError("");
    const ids = FIELD_MAP[mode];
    Object.values(ids).forEach((id) => fieldError(id, ""));
    const val = (k) => $("#" + ids[k]).value;
    const btn = $(mode === "signup" ? "#suSubmit" : "#siSubmit");
    const lab = btn.querySelector(".auth-label"); lab.dataset.idle = lab.textContent;
    // quick client-side checks so people see which field is wrong
    const local = mode === "signin"
      ? { email: !val("email").trim() ? "Enter your email address." : !EMAIL_RE.test(val("email").trim()) ? "Enter a valid email address." : "", password: val("password") ? "" : "Enter your password." }
      : { name: val("name").trim().length < 2 ? "Please enter your full name." : "", email: !EMAIL_RE.test(val("email").trim()) ? "Enter a valid email address." : "", password: validatePassword(val("password")), confirm: val("confirm") !== val("password") ? "The two passwords do not match." : "" };
    const bad = Object.entries(local).filter(([, m]) => m);
    if (bad.length) { bad.forEach(([k, m]) => fieldError(ids[k], m)); $("#" + ids[bad[0][0]]).focus(); return; }
    submitting = true; busy(btn, true, mode === "signup" ? "Creating account…" : "Signing in…");
    try {
      if (mode === "signup") await signUp({ name: val("name"), email: val("email"), password: val("password"), confirm: val("confirm") });
      else await signIn({ email: val("email"), password: val("password") });
      afterAuth();
    } catch (err) {
      if (err instanceof AuthError) {
        if (err.field && ids[err.field]) { fieldError(ids[err.field], err.message); $("#" + ids[err.field]).focus(); } else showError(err.message);
      } else showError("Something went wrong. Please try again.");
    } finally { submitting = false; busy(btn, false); }
  }

  function wirePage() {
    const host = $("#authMain");
    host.addEventListener("submit", (e) => {
      e.preventDefault();
      if (e.target.id === "signInForm") onSubmit("signin", e.target);
      else if (e.target.id === "signUpForm") onSubmit("signup", e.target);
    });
    host.addEventListener("click", (e) => {
      const t = e.target.closest("[data-auth-toggle]");
      if (t) {
        const i = $("#" + t.dataset.authToggle), show = i.type === "password";
        i.type = show ? "text" : "password";
        t.setAttribute("aria-pressed", String(show)); t.setAttribute("aria-label", show ? "Hide password" : "Show password");
        t.querySelector("i").className = "bi " + (show ? "bi-eye-slash" : "bi-eye");
      }
    });
    host.addEventListener("input", (e) => { if (e.target.matches("input")) { fieldError(e.target.id, ""); showError(""); } });
  }

  /* ------------------------------------------------------ site chrome */
  function updateChrome() {
    const u = currentUser();
    document.body.dataset.auth = u ? "in" : "out";
    const set = (sel, hide) => { const n = $(sel); if (n) n.hidden = hide; };
    set("#navSignIn", !!u); set("#navProfile", !u); set("#navSignOut", !u);
    const prof = $("#navProfile"); if (prof && u) prof.setAttribute("title", "My Travel · " + u.name);
    const dn = $("#dashUser"); if (dn) dn.textContent = u ? u.name : "";
    const side = $("#dashSideUser"); if (side) side.textContent = u ? u.email : "";
    const acct = $("#drawerAccount");
    if (acct) {
      acct.innerHTML = u
        ? `<a class="bt-drawer-dash" href="#dashboard"><i class="bi bi-person-circle" aria-hidden="true"></i><span><strong>My Travel</strong><small>${esc(u.name)}</small></span></a>
           <button type="button" class="btn btn-outline-emerald w-100 mb-3" data-auth="signout"><i class="bi bi-box-arrow-right me-2" aria-hidden="true"></i>Sign Out</button>`
        : `<a class="bt-drawer-dash" href="#signin"><i class="bi bi-box-arrow-in-right" aria-hidden="true"></i><span><strong>Sign In</strong><small>Required to send inquiries and open My Travel</small></span></a>`;
    }
  }

  let checking = null;               // the check in progress, shared by simultaneous callers
  /** Ask the server whether the session is still valid, and update the page if not. */
  function revalidate(reason) {
    if (!checking) checking = runCheck(reason).finally(() => { checking = null; });
    return checking;
  }
  async function runCheck(reason) {
    let found;
    try { ({ user: found } = await BT.api("/auth/me")); }
    catch (_) { return; }                            // offline: keep what we have
    const r = setUser(found, reason);
    if (r.changed && r.prev && !r.user) {            // was signed in, now isn't (expired / signed out elsewhere)
      expired = true;
      const main = $("#dashMain"); if (main) main.innerHTML = "";
      if (BT.router && BT.router.view !== "auth") {
        if (BT.router.isDashboard()) { setFlash(reason === "storage" ? "You were signed out in another tab. Please sign in again." : "Your session has expired. Please sign in again.", "warning"); BT.router.apply(); }
        else if (BT.ui) BT.ui.showToast(reason === "storage" ? "You were signed out in another tab." : "Your session has expired. Please sign in again to continue.", "warning");
      }
    } else if (r.changed && r.user) {
      await BT.store.load();
      if (BT.router) BT.router.apply();
    }
    if (r.user) expired = false;
  }

  function init() {
    wirePage();
    updateChrome();
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-auth='signout']");
      if (b) { e.preventDefault(); signOut(); }
    });
    window.addEventListener("storage", (e) => { if (e.key === K_PING) revalidate("storage"); });
    window.addEventListener("pageshow", (e) => { if (e.persisted) revalidate("pageshow").then(() => BT.router && BT.router.apply()); });
    window.addEventListener("focus", () => revalidate("focus"));
    document.addEventListener("bt:unauthorized", () => revalidate("expired"));
    setInterval(() => { if (user) revalidate("timer"); }, 60000);
  }

  BT.auth = {
    AuthError,
    currentUser, isSignedIn: () => !!currentUser(),
    signUp, signIn, signOut, requireAuth, redirectToSignIn, afterAuth, renderPage, setFlash, setPending, peekPending, takePending,
    restore, revalidate, hasFlash: () => !!flash,
    /* used by the store after a profile update */
    updateUser: (next) => setUser(next, "profile")
  };

  BT.ready.then(init);
})();
