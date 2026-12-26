/* ==========================================================================
   BEYOND TRAVELS - API client
   One place for every request to the backend (backend/). It also loads the
   destinations, packages, hotels and promotions from MongoDB into the same
   BT arrays that data.js defines, so the rest of the site reads them as before.
   ========================================================================== */
(function () {
  "use strict";
  const BT = (window.BT = window.BT || {});
  const BASE = (BT.config && BT.config.apiBase) || "/api";
  const OFFLINE = "Could not reach the server. Please check your connection and try again.";

  class ApiError extends Error {
    constructor(message, status, field) { super(message); this.status = status; this.field = field || null; }
  }

  async function api(path, { method = "GET", body, timeout = 15000 } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    let res, data = null;
    try {
      res = await fetch(BASE + path, {
        method,
        credentials: "include",
        headers: body ? { "Content-Type": "application/json", Accept: "application/json" } : { Accept: "application/json" },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal
      });
      data = await res.json().catch(() => null);
    } catch (_) {
      throw new ApiError(OFFLINE, 0);
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok || !data) {
      if (res.status === 401 && !path.startsWith("/auth/")) document.dispatchEvent(new CustomEvent("bt:unauthorized"));
      const error = (data && data.error) || {};
      throw new ApiError(error.message || OFFLINE, res.status, error.field);
    }
    return data;
  }

  /* Replace the contents of the existing arrays: other scripts already hold references to them. */
  const fill = (target, items) => target.splice(0, target.length, ...items);

  async function loadCatalog() {
    try {
      const get = (path) => api(path, { timeout: 8000 });
      const [d, p, h, pr] = await Promise.all([get("/destinations"), get("/packages"), get("/hotels"), get("/promotions")]);
      if (!d.destinations.length) throw new Error("the database is empty (run: npm run seed)");
      fill(BT.destinations, d.destinations);
      fill(BT.packages, p.packages);
      fill(BT.hotels, h.hotels);
      fill(BT.promotions, pr.promotions);
      d.destinations.forEach((x) => { if (x.images && x.images[0]) BT.images[x.id] = x.images[0]; });
      BT.catalogSource = "database";
    } catch (err) {
      // the pages stay readable with the copy bundled in data.js; accounts and saving need the server
      BT.catalogSource = "bundled";
      console.warn("Using the bundled catalogue:", err.message);
    }
  }

  BT.api = api;
  BT.ApiError = ApiError;
  /* Resolves once the catalogue and the signed-in user (if any) are loaded. */
  BT.ready = new Promise((resolve) => document.addEventListener("DOMContentLoaded", resolve, { once: true }))
    .then(() => Promise.all([loadCatalog(), BT.auth.restore()]));
})();
