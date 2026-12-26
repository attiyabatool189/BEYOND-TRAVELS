/* ==========================================================================
   BEYOND TRAVELS - photo loader
   Fills every .media-box[data-wiki] with a freely licensed photo taken from
   Wikipedia / Wikimedia Commons. Candidate article titles are tried in order
   (see BT.wikiDestinations / wikiHotels / wikiAttractions in data.js).
   One batched API request serves many cards. If nothing loads, the styled
   placeholder underneath stays visible, so the layout never breaks.
   ========================================================================== */
(function () {
  "use strict";
  const API = "https://en.wikipedia.org/w/api.php";
  const THUMB = 960;
  const BAD = /\.svg$|\.gif$|map|flag|logo|locator|coat[_ ]of[_ ]arms|emblem|diagram|chart|seal[_ .]/i;

  const cache = new Map();                 // normalised title -> {src, file, page} | null
  const k = (t) => String(t).replace(/_/g, " ").trim().toLowerCase();
  const strip = (t) => t.replace(/^\*/, "");
  let queue = new Set();
  let timer = null;
  const waiters = [];

  /* ---- one batched request for up to 50 titles ---- */
  async function fetchBatch(titles) {
    const params = new URLSearchParams({
      action: "query", format: "json", origin: "*", redirects: "1",
      prop: "pageimages", piprop: "thumbnail|name", pithumbsize: String(THUMB),
      titles: titles.join("|")
    });
    try {
      const res = await fetch(`${API}?${params}`);
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      const q = data.query || {};
      const norm = {}, redir = {};
      (q.normalized || []).forEach((n) => (norm[n.from] = n.to));
      (q.redirects || []).forEach((r) => (redir[r.from] = r.to));
      const byTitle = {};
      Object.values(q.pages || {}).forEach((p) => (byTitle[p.title] = p));
      titles.forEach((t) => {
        let name = norm[t] || t;
        name = redir[name] || name;
        const p = byTitle[name];
        const file = p && p.pageimage;
        if (p && p.thumbnail && file && !BAD.test(file)) {
          cache.set(k(t), { src: p.thumbnail.source, file, page: p.title });
        } else {
          cache.set(k(t), null);
        }
      });
    } catch (e) {
      titles.forEach((t) => cache.set(k(t), null));   // offline / blocked: keep placeholder
    }
  }

  function request(titles) {
    return new Promise((resolve) => {
      const need = titles.filter((t) => !cache.has(k(t)));
      if (!need.length) return resolve();
      need.forEach((t) => queue.add(t));
      waiters.push(resolve);
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const list = [...queue]; queue = new Set();
        const ws = waiters.splice(0);
        const chunks = [];
        for (let i = 0; i < list.length; i += 40) chunks.push(list.slice(i, i + 40));
        await Promise.all(chunks.map(fetchBatch));
        ws.forEach((w) => w());
      }, 40);
    });
  }

  /* ---- build the <img> for one box ---- */
  function loadImage(box, results) {
    return new Promise((resolve) => {
      let i = 0;
      const next = () => {
        if (i >= results.length) return resolve(false);
        const r = results[i++];
        const img = new Image();
        img.alt = box.dataset.alt || "";
        img.decoding = "async";
        img.referrerPolicy = "no-referrer";
        img.className = "is-loading";
        img.onload = () => {
          img.classList.remove("is-loading");
          box.classList.add("has-img");
          box.classList.toggle("area-photo", box.dataset.hotel === "1" && !r.property);
          const credit = document.createElement("a");
          credit.className = "photo-credit";
          credit.href = "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(r.file.replace(/ /g, "_"));
          credit.target = "_blank"; credit.rel = "noopener noreferrer";
          credit.textContent = "Photo: Wikimedia Commons";
          credit.setAttribute("aria-label", "Photo source: Wikimedia Commons file page (opens in a new tab)");
          box.appendChild(credit);
          resolve(true);
        };
        img.onerror = () => { img.remove(); next(); };
        img.src = r.src;
        box.appendChild(img);
      };
      next();
    });
  }

  async function hydrate(box) {
    box.dataset.wdone = "1";
    const raw = (box.dataset.wiki || "").split("|").filter(Boolean);
    if (!raw.length) return;
    await request(raw.map(strip));
    const seen = new Set();
    const results = [];
    raw.forEach((t) => {
      const hit = cache.get(k(strip(t)));
      if (hit && !seen.has(hit.src)) { seen.add(hit.src); results.push({ ...hit, property: t.startsWith("*") }); }
    });
    const ok = results.length ? await loadImage(box, results) : false;
    if (!ok) {
      const tile = box.closest("[data-photo-tile]");
      if (tile && box.dataset.hideEmpty === "1") tile.hidden = true;
    }
  }

  function scan(root) {
    (root || document).querySelectorAll(".media-box[data-wiki]:not([data-wdone])").forEach((box) => {
      const existing = box.querySelector("img");
      if (existing && existing.complete && existing.naturalWidth > 0 && existing.style.visibility !== "hidden") {
        box.dataset.wdone = "1";        // a supplied photo (e.g. BT.images) already works
        return;
      }
      if (existing) {
        // supplied photo still loading: wait for it, fall back to Wikipedia if it fails
        box.dataset.wdone = "1";
        existing.addEventListener("error", () => { existing.remove(); hydrate(box); }, { once: true });
        return;
      }
      hydrate(box);
    });
  }

  /* ---- hero: keep the Commons photo, fall back to the Wikipedia lead photo ---- */
  function heroFallback() {
    const hero = document.getElementById("heroImage");
    if (!hero) return;
    hero.addEventListener("error", async () => {
      if (hero.dataset.fallback) return;
      hero.dataset.fallback = "1";
      const titles = ["Attabad Lake", "Hunza Valley", "Karimabad, Hunza"];
      await request(titles);
      const hit = titles.map((t) => cache.get(k(t))).find(Boolean);
      if (hit) { hero.src = hit.src; hero.style.visibility = "visible"; }
    });
  }

  let pending = null;
  const observer = new MutationObserver(() => {
    clearTimeout(pending);
    pending = setTimeout(() => scan(document), 30);
  });

  function start() {
    scan(document);
    heroFallback();
    observer.observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  window.BT = window.BT || {};
  BT.images_loader = { scan };
})();
