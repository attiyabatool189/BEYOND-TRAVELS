/* ==========================================================================
   BEYOND TRAVELS - store
   Signed in: saved destinations and stays, trip plans, inquiries, profile and
   preferences come from the backend (MongoDB). The copy held here is only a
   cache for this page; every change is sent to the API.
   Signed out: visitors can still save items and plans in this browser, as
   before. Interface state (such as the sidebar) always stays in the browser.
   ========================================================================== */
(function () {
  "use strict";
  const BT = (window.BT = window.BT || {});
  const PREFIX = "bt.v1.";
  const DEFAULTS = { destinations: [], stays: [], plans: [], inquiries: [], records: [], prefs: {}, profile: {}, ui: {} };
  const KIND_KEY = { destination: "destinations", stay: "stays" };
  const SERVER_KEYS = ["destinations", "stays", "plans", "records"];
  const memory = {};

  let persistent = true;
  try { localStorage.setItem(PREFIX + "probe", "1"); localStorage.removeItem(PREFIX + "probe"); }
  catch (_) { persistent = false; }

  const clone = (v) => JSON.parse(JSON.stringify(v));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const changed = (key) => document.dispatchEvent(new CustomEvent("bt:store", { detail: { key } }));
  const warn = (message) => BT.ui && BT.ui.showToast(message, "warning");

  /* current owner of the data: "guest" or a user id (set by js/auth.js) */
  let scope = "guest";
  const signedIn = () => scope !== "guest";
  const emptyCache = () => ({ destinations: [], stays: [], plans: [], records: [] });
  let cache = emptyCache();

  /* ---------------------------------------------------- browser storage */
  const fullKey = (key) => (scope === "guest" || key === "ui" ? PREFIX + key : PREFIX + "u." + scope + "." + key);
  function readLocal(key) {
    const fk = fullKey(key);
    try {
      const raw = persistent ? localStorage.getItem(fk) : memory[fk];
      return raw ? JSON.parse(raw) : clone(DEFAULTS[key]);
    } catch (_) { return clone(DEFAULTS[key]); }
  }
  function writeLocal(key, value) {
    const text = JSON.stringify(value), fk = fullKey(key);
    if (persistent) {
      try { localStorage.setItem(fk, text); }
      catch (_) { persistent = false; memory[fk] = text; }
    } else memory[fk] = text;
    changed(key);
  }

  const onServer = (key) => signedIn() && SERVER_KEYS.includes(key);
  const read = (key) => (onServer(key) ? clone(cache[key]) : readLocal(key));
  const write = (key, value) => { if (onServer(key)) { cache[key] = value; changed(key); } else writeLocal(key, value); };

  /* ------------------------------------------------------------- server */
  /** Fetch the signed-in user's data. Only sections that changed are announced. */
  async function load() {
    if (!signedIn()) return;
    const owner = scope;
    try {
      const [saved, trips, inquiries] = await Promise.all([BT.api("/saved-items"), BT.api("/trips"), BT.api("/inquiries")]);
      if (owner !== scope) return;                    // signed out while loading
      const next = {
        destinations: saved.savedItems.filter((i) => i.itemType === "destination").map((i) => i.itemId),
        stays: saved.savedItems.filter((i) => i.itemType === "stay").map((i) => i.itemId),
        plans: trips.trips,
        records: inquiries.inquiries
      };
      SERVER_KEYS.forEach((k) => {
        if (JSON.stringify(cache[k]) !== JSON.stringify(next[k])) { cache[k] = next[k]; changed(k); }
      });
    } catch (err) {
      if (err.status !== 401) warn("Your saved data could not be loaded. " + err.message);
    }
  }

  /* Changes are sent one after another, so quick clicks arrive in order. */
  let queue = Promise.resolve();
  function send(task) {
    const run = queue.then(task);
    queue = run.catch(() => {});
    return run;
  }
  /** Background change: if the server refuses it, reload the truth and say so. */
  function sync(task) {
    send(task).catch(async (err) => {
      await load();
      if (err.status !== 401) warn("That change was not saved. " + err.message);
    });
  }
  const ignore = (status) => (err) => { if (err.status !== status) throw err; };
  const addSaved = (kind, id) => sync(() => BT.api("/saved-items", { method: "POST", body: { itemType: kind, itemId: id } }).catch(ignore(409)));
  const dropSaved = (kind, id) => sync(() => BT.api(`/saved-items/${encodeURIComponent(id)}?type=${kind}`, { method: "DELETE" }).catch(ignore(404)));
  const dropPlan = (id) => sync(() => BT.api(`/trips/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(ignore(404)));
  const dropRecord = (ref) => sync(() => BT.api(`/inquiries/${encodeURIComponent(ref)}`, { method: "DELETE" }).catch(ignore(404)));

  async function saveAccount(changes) {
    const { user } = await send(() => BT.api("/users/profile", { method: "PUT", body: changes }));
    BT.auth.updateUser(user);
    return user;
  }
  const account = () => (BT.auth && BT.auth.currentUser()) || {};

  const store = {
    get persistent() { return signedIn() || persistent; },

    /* switch data owner (called by BT.auth on sign-in / sign-out / session restore) */
    get scope() { return scope; },
    setScope(id) {
      const next = id || "guest";
      if (next === scope) return;
      scope = next;
      cache = emptyCache();
      ["destinations", "stays", "plans", "inquiries", "records", "prefs", "profile"].forEach(changed);
    },
    load,

    /* saved destinations / stays (kind: "destination" | "stay") */
    list(kind) { return read(KIND_KEY[kind]); },
    has(kind, id) { return read(KIND_KEY[kind]).includes(id); },
    toggle(kind, id) {
      const list = read(KIND_KEY[kind]);
      const i = list.indexOf(id);
      if (i >= 0) list.splice(i, 1); else list.unshift(id);
      write(KIND_KEY[kind], list);
      if (signedIn()) (i < 0 ? addSaved : dropSaved)(kind, id);
      return i < 0;
    },
    remove(kind, id) {
      write(KIND_KEY[kind], read(KIND_KEY[kind]).filter((x) => x !== id));
      if (signedIn()) dropSaved(kind, id);
    },

    /* saved trip plans (planner snapshots, never bookings). addPlan returns a promise. */
    plans() { return read("plans"); },
    async addPlan(plan) {
      let saved;
      if (signedIn()) saved = (await send(() => BT.api("/trips", { method: "POST", body: plan }))).trip;
      else saved = { ...plan, id: uid(), createdAt: new Date().toISOString() };
      write("plans", [saved, ...read("plans")].slice(0, 30));
      return saved;
    },
    removePlan(id) {
      write("plans", read("plans").filter((p) => p.id !== id));
      if (signedIn()) dropPlan(id);
    },

    /* inquiries prepared by an earlier version of this site (browser only) */
    inquiries() { return read("inquiries"); },
    removeInquiry(id) { write("inquiries", read("inquiries").filter((q) => q.id !== id)); },

    /* submitted inquiries: created by js/inquiries.js through the API */
    records() { return signedIn() ? read("records") : []; },
    saveRecord(rec) {
      if (!signedIn()) return rec;
      write("records", [rec, ...read("records").filter((r) => r.ref !== rec.ref)]);
      return rec;
    },
    getRecord(ref) { return store.records().find((r) => r.ref === ref) || null; },
    removeRecord(ref) {
      if (!signedIn()) return;
      write("records", read("records").filter((r) => r.ref !== ref));
      dropRecord(ref);
    },

    /* preferences + profile: part of the account when signed in */
    prefs() { return signedIn() ? { ...(account().preferences || {}) } : readLocal("prefs"); },
    async setPrefs(p) {
      if (!signedIn()) return writeLocal("prefs", p);
      await saveAccount({ preferences: p });
      changed("prefs");
    },
    profile() {
      if (!signedIn()) return readLocal("profile");
      const { name, email, phone } = account();
      return { name, email, phone };
    },
    async setProfile(p) {
      if (!signedIn()) return writeLocal("profile", p);
      await saveAccount({ name: p.name || undefined, phone: p.phone || "" });
      changed("profile");
    },

    /* interface state */
    ui(name) { return readLocal("ui")[name]; },
    setUi(name, value) { const ui = readLocal("ui"); ui[name] = value; writeLocal("ui", ui); },

    clear(what) {
      // the "Inquiries" count includes the ones saved in the account, so clearing it removes those too
      const keys = what === "all" ? Object.keys(DEFAULTS).filter((k) => k !== "ui") : what === "inquiries" ? ["inquiries", "records"] : [what];
      keys.forEach((k) => {
        if (DEFAULTS[k] === undefined) return;
        if (signedIn() && k === "prefs") { store.setPrefs({}).catch((e) => warn(e.message)); return; }
        if (signedIn() && k === "profile") { store.setProfile({ phone: "" }).catch((e) => warn(e.message)); return; }
        const before = read(k);
        write(k, clone(DEFAULTS[k]));
        if (!signedIn()) return;
        if (k === "destinations") before.forEach((id) => dropSaved("destination", id));
        if (k === "stays") before.forEach((id) => dropSaved("stay", id));
        if (k === "plans") before.forEach((p) => dropPlan(p.id));
        if (k === "records") before.forEach((r) => dropRecord(r.ref));
      });
    },
    counts() {
      return { destinations: read("destinations").length, stays: read("stays").length, plans: read("plans").length, inquiries: read("inquiries").length + store.records().length };
    }
  };

  BT.store = store;
})();
