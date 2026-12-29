/* ==========================================================================
   BEYOND TRAVELS - application behaviour (vanilla ES6+)
   Data lives in data.js, pricing rules in pricing.js, contact/promo settings
   in config.js. This file only wires the interface together.
   ========================================================================== */
(function () {
  "use strict";

  const BT = window.BT;
  const { config, promotions, destinations, packages, hotels, pricing, UNAVAILABLE } = BT;
  const hasBootstrap = typeof window.bootstrap !== "undefined";

  /* ------------------------------------------------------------------ utils */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = pricing.formatPKR;
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const byId = (list, id) => list.find((x) => x.id === id) || null;
  const destById = (id) => byId(destinations, id);
  const pkgById = (id) => byId(packages, id);
  const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const CONTACT_FALLBACK = "Contact for details";

  function todayISO() {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  function humanDate(iso) {
    if (!iso) return "";
    const d = new Date(iso + "T00:00:00");
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  function safeStorage(action, key, value) {
    try {
      if (action === "get") return window.localStorage.getItem(key);
      if (action === "set") window.localStorage.setItem(key, value);
    } catch (_) { /* storage blocked: ignore, demo preference only */ }
    return null;
  }
  function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (v !== undefined && v !== null) node.setAttribute(k, v);
    });
    [].concat(children).forEach((c) => c && node.append(c));
    return node;
  }
  const inBucket = (n, bucket) => {
    if (!bucket) return true;
    const [lo, hi] = bucket.split("-").map(Number);
    return n >= lo && n <= hi;
  };

  /* ------------------------------------------------------------------ state */
  const state = {
    accommodationPref: "hotel",
    travelerCategory: "individual",
    destinationId: null,         // set by the hero search
    searchCriteria: null,
    hotelLimit: 12,
    currentPackageId: null,
    currentHotelId: null,
    bookingContext: {}
  };
  const savedPref = safeStorage("get", "bt.accommodationPref");
  if (BT.accommodationOptions.some((o) => o.value === savedPref)) state.accommodationPref = savedPref;

  /* -------------------------------------------------------- bootstrap helpers */
  function getModal(id) { return hasBootstrap ? window.bootstrap.Modal.getOrCreateInstance(document.getElementById(id)) : null; }

  /** Shows a modal; if another one is open, closes it first so they don't stack. */
  function showModal(id) {
    const target = document.getElementById(id);
    if (!target && BT.sectionUrls[id]) { window.location.assign(BT.sectionUrls[id]); return; }
    const open = $$(".modal.show").filter((m) => m.id !== id);
    if (!hasBootstrap) return;
    if (!open.length) { getModal(id).show(); return; }
    const current = open[0];
    current.addEventListener("hidden.bs.modal", () => getModal(target.id).show(), { once: true });
    getModal(current.id).hide();
  }
  function hideModal(id) { const m = getModal(id); if (m) m.hide(); }

  function showToast(message, variant = "emerald") {
    const host = $("#toastHost");
    if (!host) return;
    const toast = el("div", { class: `toast align-items-center text-bg-${variant === "warning" ? "warning" : "success"} border-0`, role: "status", "aria-live": "polite", "aria-atomic": "true" });
    const flex = el("div", { class: "d-flex" }, [
      el("div", { class: "toast-body", text: message }),
      el("button", { type: "button", class: "btn-close btn-close-white me-2 m-auto", "data-bs-dismiss": "toast", "aria-label": "Close" })
    ]);
    toast.append(flex);
    host.append(toast);
    toast.addEventListener("hidden.bs.toast", () => toast.remove());
    if (hasBootstrap) window.bootstrap.Toast.getOrCreateInstance(toast, { delay: 4500 }).show();
    else { toast.classList.add("show"); setTimeout(() => toast.remove(), 4500); }
  }

  function initTooltips(root = document) {
    if (!hasBootstrap) return;
    $$('[data-bs-toggle="tooltip"]', root).forEach((n) => window.bootstrap.Tooltip.getOrCreateInstance(n));
  }

  function scrollToSection(id) {
    if (BT.router && BT.router.isDashboard()) { BT.router.goPublic(id); return; }   // leave the dashboard first
    const target = document.getElementById(id);
    if (target) target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }

  /* ------------------------------------------------------------- image blocks */
  function mediaBox(key, alt, label, { icon = "bi-image", extra = "", lazy = true, wiki = "", hotel = false, hideEmpty = false } = {}) {
    const url = key ? BT.images[key] : null;
    const wikiAttrs = wiki ? ` data-wiki="${esc(wiki)}" data-alt="${esc(alt)}"${hotel ? ' data-hotel="1"' : ""}${hideEmpty ? ' data-hide-empty="1"' : ""}` : "";
    const img = url ? `<img src="${esc(url)}" alt="${esc(alt)}" width="800" height="500" ${lazy ? 'loading="lazy"' : ""} decoding="async">` : "";
    return `<div class="media-box ${extra}"${wikiAttrs}><div class="ph" aria-hidden="true"><i class="bi ${icon}"></i><span>${esc(label)}</span></div>${img}</div>`;
  }
  // Failed remote images fall back to the styled placeholder underneath.
  document.addEventListener("error", (e) => {
    if (e.target && e.target.tagName === "IMG") e.target.style.visibility = "hidden";
  }, true);

  /* ---------------------------------------------------------- save buttons */
  const SAVE_META = {
    destination: { on: "bi-heart-fill", off: "bi-heart", noun: "destination" },
    stay: { on: "bi-bookmark-heart-fill", off: "bi-bookmark-heart", noun: "stay" }
  };
  function saveButton(kind, id, name, { text = false } = {}) {
    const m = SAVE_META[kind], on = BT.store.has(kind, id);
    return `<button type="button" class="${text ? "btn btn-outline-emerald" : "btn-save"}" data-save="${kind}" data-id="${esc(id)}" data-name="${esc(name)}" data-variant="${text ? "text" : "icon"}" aria-pressed="${on}" ${text ? "" : `aria-label="${on ? "Remove" : "Save"} ${esc(name)} ${on ? "from" : "to"} My Travel"`}><i class="bi ${on ? m.on : m.off}" aria-hidden="true"></i>${text ? `<span class="save-text ms-1">${on ? "Saved" : "Save"} ${m.noun}</span>` : ""}</button>`;
  }
  function syncSaveButtons() {
    $$("[data-save]").forEach((b) => {
      const kind = b.dataset.save, m = SAVE_META[kind], on = BT.store.has(kind, b.dataset.id);
      b.setAttribute("aria-pressed", String(on));
      b.querySelector("i").className = "bi " + (on ? m.on : m.off);
      if (b.dataset.variant === "text") b.querySelector(".save-text").textContent = `${on ? "Saved" : "Save"} ${m.noun}`;
      else b.setAttribute("aria-label", `${on ? "Remove" : "Save"} ${b.dataset.name} ${on ? "from" : "to"} My Travel`);
    });
  }
  function toggleSaved(btn) {
    const { save: kind, id, name } = btn.dataset;
    const saved = BT.store.toggle(kind, id);
    showToast(saved ? `${name} saved to My Travel.` : `${name} removed from My Travel.`);
  }

  /* ------------------------------------------------------- package utilities */
  const durationText = (n) => plural(n, "day");
  const pkgDestNames = (pkg) => pkg.destinationIds.map((id) => destById(id)?.name).filter(Boolean);

  function departureLabel(d) { return d.city ? `${d.city}: ${d.label}` : `${d.label} (departure city to be confirmed)`; }

  function departureChips(pkg) {
    if (!pkg.departureSchedule.length) return `<span class="chip chip-muted"><i class="bi bi-calendar2-x" aria-hidden="true"></i>Departure: ${CONTACT_FALLBACK.toLowerCase()}</span>`;
    return pkg.departureSchedule.map((d) =>
      `<span class="chip chip-teal"><i class="bi bi-bus-front-fill" aria-hidden="true"></i>${esc(departureLabel(d))}</span>`).join("");
  }

  function accommodationChip(pkg) {
    if (pkg.accommodationStatus === "included") {
      return `<span class="chip chip-dark"><i class="bi bi-building-check" aria-hidden="true"></i>Hotel included · ${plural(pkg.hotelNights, "night")}</span>`;
    }
    return `<span class="chip chip-muted" tabindex="0" data-bs-toggle="tooltip" title="Hotel terms were not specified for this package. Ask before booking."><i class="bi bi-question-circle" aria-hidden="true"></i>Accommodation: to confirm</span>`;
  }

  function priceBlock(pkg, { detailed = false } = {}) {
    const promo = pricing.getEligiblePromotion(pkg, promotions);
    let main;
    if (!pricing.hasPersonPrice(pkg)) {
      main = `<div class="price-main">Request a custom quote</div>`;
    } else if (promo) {
      const final = pricing.finalPrice(pkg.pricePerPerson, promo.percentage);
      main = `<div><span class="price-old">${fmt(pkg.pricePerPerson)}</span><span class="price-main">${fmt(final)} <small>/ person</small></span></div>
              <div class="small fw-semibold text-success">Save ${fmt(pricing.discountAmount(pkg.pricePerPerson, promo.percentage))} (${promo.percentage}% off)</div>`;
    } else {
      main = `<div class="price-main"><small>From</small> ${fmt(pkg.pricePerPerson)} <small>/ person</small></div>`;
    }
    const couple = pricing.hasCouplePrice(pkg)
      ? `<div class="price-couple">Couple: <strong>${fmt(pkg.couplePrice)}</strong>${promo ? ` <span class="text-success">(${promo.percentage}% off applies at checkout estimate)</span>` : ""}</div>`
      : (detailed ? `<div class="price-couple">Couple rate: ${CONTACT_FALLBACK}</div>` : "");
    const occ = pkg.occupancy !== UNAVAILABLE ? `<div class="price-couple">${esc(pkg.occupancy)}</div>` : "";
    return main + couple + occ;
  }

  /* ----------------------------------------------------------- package cards */
  function packageCard(pkg, { col = "col-md-6 col-xl-4", idPrefix = "pk" } = {}) {
    const promo = pricing.getEligiblePromotion(pkg, promotions);
    const destNames = pkgDestNames(pkg);
    const group = BT.packageGroups[pkg.group];
    const ownNote = state.accommodationPref !== "hotel"
      ? `<p class="small text-muted mb-0 mt-2"><i class="bi bi-info-circle me-1" aria-hidden="true"></i>You chose your own accommodation: the listed price is not a hotel-free rate. Request a custom quote.</p>` : "";
    const flag = pkg.flags.length ? `<span class="chip chip-warn" tabindex="0" data-bs-toggle="tooltip" title="${esc(pkg.flags[0])}"><i class="bi bi-exclamation-triangle" aria-hidden="true"></i>Needs confirmation</span>` : "";
    return `
    <div class="${col}">
      <article class="card bt-card card-lift d-flex flex-column" aria-labelledby="${idPrefix}-${esc(pkg.id)}">
        <div class="position-relative">
          ${mediaBox(pkg.destinationIds[0], `${destNames[0] || "Pakistan"} landscape`, destNames[0] || "Pakistan", { icon: "bi-image-alt", wiki: BT.wikiFor.package(pkg) })}
          <span class="dur-badge">${durationText(pkg.durationDays)}</span>
          ${promo ? `<span class="promo-flag">${promo.percentage}% OFF</span>` : ""}
        </div>
        <div class="card-body d-flex flex-column p-4">
          <div class="d-flex flex-wrap gap-1 mb-2"><span class="chip">${esc(group.short)}</span>${flag}</div>
          <h3 class="card-title-sm mb-1" id="${idPrefix}-${esc(pkg.id)}">${esc(pkg.name)}</h3>
          <p class="small text-muted mb-2"><i class="bi bi-geo-alt me-1" aria-hidden="true"></i>${esc(pkg.destinations.join(" · "))}</p>
          <p class="small mb-3">${esc(pkg.description)}</p>
          <div class="mb-3">${priceBlock(pkg)}</div>
          <div class="dep-list mb-2">${departureChips(pkg)}</div>
          <div class="dep-list">${accommodationChip(pkg)}</div>
          ${ownNote}
          <div class="d-flex gap-2 mt-auto pt-3">
            <button type="button" class="btn btn-outline-emerald flex-fill" data-action="view-package" data-id="${esc(pkg.id)}">View Details</button>
            <button type="button" class="btn btn-accent flex-fill" data-action="book-package" data-id="${esc(pkg.id)}">Book Now</button>
          </div>
        </div>
      </article>
    </div>`;
  }

  /* ----------------------------------------------------------- featured grid */
  const FEATURED_IDS = ["skardu-explorer", "hunza-skardu-explorer", "hunza-khunjerab-5d", "fairy-meadows-nanga-parbat-5d", "neelum-valley-3d", "weekly-naran-shogran-babusar-saif-3d"];
  function renderFeatured() {
    if (!document.getElementById("featuredGrid")) return;
    const grid = $("#featuredGrid");
    grid.innerHTML = FEATURED_IDS.map(pkgById).filter(Boolean).map((p) => packageCard(p, { col: "col-md-6 col-lg-4", idPrefix: "pkf" })).join("");
    initTooltips(grid);
  }

  /* ---------------------------------------------------------- package catalog */
  const DEFAULT_PKG_FILTERS = { q: "", duration: "", category: "", min: "", max: "", city: "", day: "", accommodation: "", priceType: "", sort: "price-asc" };

  function readPackageFilters() {
    return {
      q: $("#pkgSearch").value.trim(), duration: $("#pkgDuration").value, category: $("#pkgCategory").value,
      min: $("#pkgMinBudget").value, max: $("#pkgMaxBudget").value, city: $("#pkgCity").value, day: $("#pkgDay").value,
      accommodation: $("#pkgAccommodation").value, priceType: $("#pkgPriceType").value, sort: $("#pkgSort").value,
      destinationId: state.destinationId
    };
  }

  function packageHaystack(pkg) {
    const destInfo = pkg.destinationIds.map((id) => { const d = destById(id); return d ? `${d.name} ${d.region}` : ""; }).join(" ");
    return [pkg.name, pkg.description, pkg.destinations.join(" "), pkg.attractions.join(" "), destInfo].join(" ").toLowerCase();
  }

  function filterPackages(list, f) {
    const tokens = f.q ? f.q.toLowerCase().split(/\s+/).filter(Boolean) : [];
    const min = f.min === "" ? null : Number(f.min);
    const max = f.max === "" ? null : Number(f.max);
    return list.filter((p) => {
      if (f.destinationId && !p.destinationIds.includes(f.destinationId)) return false;
      if (tokens.length) { const hay = packageHaystack(p); if (!tokens.every((t) => hay.includes(t))) return false; }
      if (!inBucket(p.durationDays, f.duration)) return false;
      if (f.category && p.group !== f.category) return false;
      if (min !== null || max !== null) {
        if (!pricing.hasPersonPrice(p)) return false;
        if (min !== null && p.pricePerPerson < min) return false;
        if (max !== null && p.pricePerPerson > max) return false;
      }
      if (f.city) {
        const s = p.departureSchedule;
        if (s.length && !s.some((d) => d.city === f.city || d.city === null)) return false;
      }
      if (f.day && !p.departureSchedule.some((d) => d.days.includes(f.day))) return false;
      if (f.accommodation === "hotel-confirmed" && p.accommodationStatus !== "included") return false;
      if (f.accommodation === "unspecified" && p.accommodationStatus !== "unspecified") return false;
      if (f.priceType === "couple" && !pricing.hasCouplePrice(p)) return false;
      return true;
    });
  }

  function sortPackages(list, sort) {
    const price = (p) => pricing.sortablePrice(p);
    const copy = [...list];
    const cmp = {
      "price-asc": (a, b) => (price(a) === price(b) ? 0 : price(a) < price(b) ? -1 : 1),
      "price-desc": (a, b) => {
        if (price(a) === Infinity && price(b) !== Infinity) return 1;
        if (price(b) === Infinity && price(a) !== Infinity) return -1;
        return price(b) - price(a) || 0;
      },
      "duration-asc": (a, b) => a.durationDays - b.durationDays,
      "duration-desc": (a, b) => b.durationDays - a.durationDays,
      "name-asc": (a, b) => (a.destinations[0] + a.name).localeCompare(b.destinations[0] + b.name)
    }[sort] || (() => 0);
    return copy.sort(cmp);
  }

  function renderPackages() {
    if (!document.getElementById("pkgGrid")) return;
    const f = readPackageFilters();
    const result = sortPackages(filterPackages(packages, f), f.sort);
    $("#pkgGrid").innerHTML = result.map((p) => packageCard(p)).join("");
    $("#pkgCount").textContent = `Showing ${result.length} of ${packages.length} tour packages`;
    $("#pkgEmpty").classList.toggle("d-none", result.length > 0);
    initTooltips($("#pkgGrid"));
  }

  function resetPackageFilters({ keepScroll = true } = {}) {
    Object.entries({ pkgSearch: "", pkgDuration: "", pkgCategory: "", pkgMinBudget: "", pkgMaxBudget: "", pkgCity: "", pkgDay: "", pkgAccommodation: "", pkgPriceType: "", pkgSort: DEFAULT_PKG_FILTERS.sort })
      .forEach(([id, v]) => { $("#" + id).value = v; });
    state.destinationId = null;
    state.searchCriteria = null;
    $("#searchSummary").classList.add("d-none");
    renderPackages();
    if (!keepScroll) scrollToSection("packages");
  }

  /* ------------------------------------------------------------ group tours */
  function renderGroupTable() {
    if (!document.getElementById("groupTableBody")) return;
    const rows = packages.filter((p) => p.group === "weekly-group");
    $("#groupTableBody").innerHTML = rows.map((p) => {
      const cell = (city) => {
        const d = p.departureSchedule.find((x) => x.city === city);
        return d ? esc(d.label) : `<span class="text-mint">${CONTACT_FALLBACK}</span>`;
      };
      const flag = p.flags.length ? ` <span class="badge text-bg-warning" tabindex="0" data-bs-toggle="tooltip" title="${esc(p.flags[0])}">Confirm</span>` : "";
      return `<tr>
        <th scope="row" class="fw-semibold">${esc(p.name)}${flag}</th>
        <td>${p.durationDays}</td>
        <td class="price-cell">${fmt(p.pricePerPerson)}</td>
        <td>${cell("Lahore")}</td><td>${cell("Islamabad")}</td>
        <td class="text-end text-nowrap">
          <button type="button" class="btn btn-sm btn-outline-light" data-action="view-package" data-id="${esc(p.id)}">Details</button>
          <button type="button" class="btn btn-sm btn-accent" data-action="book-package" data-id="${esc(p.id)}">Book</button>
        </td></tr>`;
    }).join("");
    initTooltips($("#groupTableBody"));
  }

  /* ----------------------------------------------------------- destinations */
  function destinationStats(d) {
    const related = packages.filter((p) => p.destinationIds.includes(d.id));
    const prices = related.filter(pricing.hasPersonPrice).map((p) => p.pricePerPerson);
    const days = related.map((p) => p.durationDays);
    return {
      related, count: related.length,
      minPrice: prices.length ? Math.min(...prices) : null,
      minDays: days.length ? Math.min(...days) : null,
      maxDays: days.length ? Math.max(...days) : null
    };
  }
  const durationRange = (s) => (s.minDays === null ? "" : s.minDays === s.maxDays ? durationText(s.minDays) : `${s.minDays}-${s.maxDays} days`);

  function destinationCard(d) {
    const s = destinationStats(d);
    const meta = s.count
      ? `<span class="chip chip-teal"><i class="bi bi-calendar3" aria-hidden="true"></i>${esc(durationRange(s))}</span>
         <span class="chip">${plural(s.count, "package")}${s.minPrice ? ` · from ${fmt(s.minPrice)}` : ""}</span>`
      : `<span class="chip chip-muted">No listed package yet · ask for a custom plan</span>`;
    return `
    <div class="col-sm-6 col-lg-4">
      <article class="card bt-card card-lift d-flex flex-column" aria-labelledby="ds-${esc(d.id)}">
        ${saveButton("destination", d.id, d.name)}
        ${mediaBox(d.id, `${d.name}, ${d.region}`, d.name, { icon: "bi-image-alt", wiki: BT.wikiFor.destination(d.id) })}
        <div class="card-body d-flex flex-column p-4">
          <p class="small text-muted mb-1"><i class="bi bi-geo-alt me-1" aria-hidden="true"></i>${esc(d.region)}</p>
          <h3 class="card-title-sm" id="ds-${esc(d.id)}">${esc(d.name)}</h3>
          <p class="small mb-3">${esc(d.description)}</p>
          <div class="dep-list mb-2">${d.attractions.slice(0, 4).map((a) => `<span class="chip chip-muted">${esc(a)}</span>`).join("")}</div>
          <div class="dep-list mb-3">${meta}</div>
          <button type="button" class="btn btn-emerald mt-auto" data-action="view-destination" data-id="${esc(d.id)}">Explore Destination</button>
        </div>
      </article>
    </div>`;
  }

  function filterDestinations() {
    const q = $("#destSearch").value.trim().toLowerCase();
    const region = $("#destRegion").value, type = $("#destType").value;
    const dur = $("#destDuration").value, budget = $("#destBudget").value;
    return destinations.filter((d) => {
      if (q) {
        const hay = [d.name, d.region, d.description, d.attractions.join(" "), d.adventure.join(" ")].join(" ").toLowerCase();
        if (!q.split(/\s+/).every((t) => hay.includes(t))) return false;
      }
      if (region && d.region !== region) return false;
      if (type && !d.adventure.includes(type)) return false;
      const s = destinationStats(d);
      if (dur && !s.related.some((p) => inBucket(p.durationDays, dur))) return false;
      if (budget) { if (s.minPrice === null || !inBucket(s.minPrice, budget)) return false; }
      return true;
    });
  }

  function renderDestinations() {
    if (!document.getElementById("destGrid")) return;
    const list = filterDestinations();
    $("#destGrid").innerHTML = list.map(destinationCard).join("");
    $("#destCount").textContent = `Showing ${list.length} of ${destinations.length} destinations`;
    $("#destEmpty").classList.toggle("d-none", list.length > 0);
  }

  function renderDestinationCarousel() {
    const $ = (s) => document.querySelector(s) || document.createElement("input"); // element may be on another page
    const picks = ["hunza", "skardu", "fairy-meadows", "neelum"].map(destById).filter(Boolean);
    $("#destCarouselIndicators").innerHTML = picks.map((d, i) =>
      `<button type="button" data-bs-target="#destCarousel" data-bs-slide-to="${i}" ${i === 0 ? 'class="active" aria-current="true"' : ""} aria-label="Slide ${i + 1}: ${esc(d.name)}"></button>`).join("");
    $("#destCarouselInner").innerHTML = picks.map((d, i) => `
      <div class="carousel-item ${i === 0 ? "active" : ""}">
        ${mediaBox(d.id, `${d.name}, ${d.region}`, d.name, { icon: "bi-image-alt", lazy: i > 0, wiki: BT.wikiFor.destination(d.id) })}
        <div class="carousel-caption">
          <h3 class="fw-bold">${esc(d.name)}</h3>
          <p class="mb-2">${esc(d.description)}</p>
          <button type="button" class="btn btn-accent btn-sm" data-action="view-destination" data-id="${esc(d.id)}">Explore ${esc(d.name)}</button>
        </div>
      </div>`).join("");
  }

  function openDestination(id) {
    const d = destById(id);
    if (!d) { showToast("That destination could not be found.", "warning"); return; }
    const s = destinationStats(d);
    $("#destinationModalTitle").textContent = d.name;
    $("#destinationModalBody").innerHTML = `
      ${mediaBox(d.id, `${d.name}, ${d.region}`, d.name, { extra: "ratio-wide mb-3", icon: "bi-image-alt", lazy: false, wiki: BT.wikiFor.destination(d.id) })}
      <p class="text-muted mb-2"><i class="bi bi-geo-alt me-1" aria-hidden="true"></i>${esc(d.region)}</p>
      <p>${esc(d.description)}</p>
      <h3 class="h6 fw-bold">Places to see</h3>
      <div class="row g-2 mb-3 photo-gallery">${d.attractions.filter((n) => BT.wikiFor.attraction(n)).map((n) => `
        <div class="col-6 col-md-4" data-photo-tile>${mediaBox(null, n, n, { extra: "gallery-tile", icon: "bi-image", wiki: BT.wikiFor.attraction(n), hideEmpty: true })}<p class="small fw-semibold mt-1 mb-0">${esc(n)}</p></div>`).join("")}</div>
      <h3 class="h6 fw-bold">Relevant attractions</h3>
      <div class="dep-list mb-3">${d.attractions.map((a) => `<span class="chip">${esc(a)}</span>`).join("")}</div>
      <div class="dep-list mb-3">${d.adventure.map((a) => `<span class="chip chip-teal">${esc(a)}</span>`).join("")}</div>
      <p class="small text-muted">Suggested trip length: ${s.count ? esc(durationRange(s)) + " (based on listed packages)" : "no confirmed suggestion yet"}. Access conditions and travel times are not published here: ask the operator.</p>
      <h3 class="h6 fw-bold mt-4">Tour packages covering ${esc(d.name)}</h3>
      ${s.count ? `<ul class="list-group mb-3">${s.related.map((p) => `
        <li class="list-group-item d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span><strong>${esc(p.name)}</strong><br><small class="text-muted">${durationText(p.durationDays)} · ${pricing.hasPersonPrice(p) ? "from " + fmt(p.pricePerPerson) : "custom quote"}</small></span>
          <button type="button" class="btn btn-sm btn-outline-emerald" data-action="view-package" data-id="${esc(p.id)}">View Details</button>
        </li>`).join("")}</ul>`
      : `<p>No package is listed for this destination yet. Send a custom inquiry and we'll help plan a trip.</p>`}
      <div class="d-flex flex-wrap gap-2">
        <button type="button" class="btn btn-emerald" data-action="plan-destination" data-id="${esc(d.id)}">Plan a trip here</button>
        ${saveButton("destination", d.id, d.name, { text: true })}
        <button type="button" class="btn btn-accent" data-action="open-custom-inquiry">Send an inquiry</button>
      </div>`;
    showModal("destinationModal");
  }

  /* ------------------------------------------------------------ hotels */
  const VERIFY = {
    verified:   { label: "Verified",           cls: "chip-sage", icon: "bi-patch-check-fill",   tip: "Identity and listing details were checked against reliable sources." },
    partial:    { label: "Partially verified", cls: "chip-teal", icon: "bi-patch-exclamation", tip: "Identity or location was checked; other details are still unconfirmed." },
    unverified: { label: "Unverified",         cls: "chip-warn", icon: "bi-patch-question",    tip: "Operating status, rates and availability have not been verified." }
  };
  const verOf = (h) => VERIFY[h.verificationStatus] || VERIFY.unverified;
  const FIELD_LABELS = { identity: "Identity", location: "Location", price: "Nightly rate", rating: "Rating", amenities: "Amenities", availability: "Availability", operating: "Operating status" };
  const hasRating = (h) => typeof h.rating === "number" && Number.isFinite(h.rating) && !!h.ratingSource;
  const hasAmenities = (h) => Array.isArray(h.amenities) && h.amenities.length > 0 && (h.verifiedFields || []).includes("amenities");
  const dateText = (iso) => (iso ? humanDate(iso) : null);

  function ratingLine(h) {
    if (!hasRating(h)) return `<span class="text-muted">No verified rating available.</span>`;
    const n = typeof h.reviewCount === "number" ? ` · ${h.reviewCount.toLocaleString("en-US")} reviews` : "";
    return `<span class="rating-line"><i class="bi bi-star-fill" aria-hidden="true"></i> <strong>${h.rating.toFixed(1)}</strong>${n}<span class="text-muted"> · ${esc(h.ratingSource)}</span></span>`;
  }
  function priceLine(h) {
    if (!pricing.isNum(h.pricePerNight)) return `<span class="price-fallback">Contact property for current rates</span>`;
    const basis = [h.priceBasis, h.priceCategory].filter(Boolean).join(" · ");
    return `<span class="price-main">${esc(fmt(h.pricePerNight))}</span> <span class="small text-muted">per night${basis ? ` (${esc(basis)})` : ""}</span>`;
  }

  function hotelCard(h) {
    const v = verOf(h);
    const am = hasAmenities(h)
      ? `<ul class="list-unstyled d-flex flex-wrap gap-1 mb-3" aria-label="Verified amenities">${h.amenities.slice(0, 4).map((a) => `<li class="chip chip-muted">${esc(a)}</li>`).join("")}${h.amenities.length > 4 ? `<li class="chip chip-muted">+${h.amenities.length - 4} more</li>` : ""}</ul>`
      : `<p class="small text-muted mb-3">Amenities not verified.</p>`;
    return `
    <div class="col-sm-6 col-lg-4">
      <article class="card bt-card card-lift d-flex flex-column hotel-card" aria-labelledby="ht-${esc(h.id)}">
        ${saveButton("stay", h.id, h.name)}
        ${mediaBox(null, `${h.name}, ${h.destination}`, h.name, { icon: "bi-building", hotel: true, wiki: BT.wikiFor.hotel(h) })}
        <div class="card-body d-flex flex-column p-4">
          <div class="d-flex flex-wrap gap-1 mb-2">
            <span class="chip chip-dark">${esc(h.accommodationType)}</span>
            <span class="chip ${v.cls}" tabindex="0" data-bs-toggle="tooltip" title="${esc(v.tip)}"><i class="bi ${v.icon}" aria-hidden="true"></i>${v.label}</span>
            ${h.isDemo ? `<span class="chip chip-warn"><i class="bi bi-flask" aria-hidden="true"></i>Demo listing</span>` : ""}
          </div>
          <h3 class="card-title-sm" id="ht-${esc(h.id)}">${esc(h.name)}</h3>
          <p class="small text-muted mb-2"><i class="bi bi-geo-alt me-1" aria-hidden="true"></i>${esc(h.location || h.destination)}</p>
          <p class="small mb-2">${ratingLine(h)}</p>
          <p class="mb-2 hotel-price">${priceLine(h)}</p>
          ${am}
          <div class="d-flex gap-2 mt-auto">
            <button type="button" class="btn btn-outline-emerald flex-fill" data-action="view-hotel" data-id="${esc(h.id)}">View Details</button>
            <button type="button" class="btn btn-emerald flex-fill" data-action="ask-hotel" data-id="${esc(h.id)}">Ask About Availability</button>
          </div>
        </div>
      </article>
    </div>`;
  }

  function verifiedAmenityList() {
    return [...new Set(hotels.filter(hasAmenities).flatMap((h) => h.amenities))].sort();
  }
  function selectedAmenities() { return $$("#hotelAmenities input:checked").map((i) => i.value); }

  function filteredHotels() {
    const q = $("#hotelSearch").value.trim().toLowerCase();
    const region = $("#hotelRegion").value, type = $("#hotelType").value;
    const ver = $("#hotelVerify").value, minRating = $("#hotelRating").value === "" ? null : Number($("#hotelRating").value);
    const budgetRaw = $("#hotelBudget").value;
    const budget = budgetRaw === "" ? null : Number(budgetRaw);
    const wantAm = selectedAmenities();
    const list = hotels.filter((h) => {
      if (q && !`${h.name} ${h.destination} ${h.location || ""} ${h.accommodationType}`.toLowerCase().includes(q)) return false;
      if (region && h.region !== region) return false;
      if (type && h.accommodationType !== type) return false;
      if (ver && (h.verificationStatus || "unverified") !== ver) return false;
      if (minRating !== null && !(hasRating(h) && h.rating >= minRating)) return false;
      if (budget !== null && !(pricing.isNum(h.pricePerNight) && h.pricePerNight <= budget)) return false;
      if (wantAm.length && !(hasAmenities(h) && wantAm.every((a) => h.amenities.includes(a)))) return false;
      return true;
    });
    const sort = $("#hotelSort").value;
    const num = (v, dir) => (v === null || v === undefined ? Infinity : dir * v);
    if (sort === "name") list.sort((x, y) => x.name.localeCompare(y.name));
    else if (sort === "price-asc") list.sort((x, y) => num(pricing.isNum(x.pricePerNight) ? x.pricePerNight : null, 1) - num(pricing.isNum(y.pricePerNight) ? y.pricePerNight : null, 1));
    else if (sort === "price-desc") list.sort((x, y) => num(pricing.isNum(x.pricePerNight) ? x.pricePerNight : null, -1) - num(pricing.isNum(y.pricePerNight) ? y.pricePerNight : null, -1));
    else if (sort === "rating") list.sort((x, y) => num(hasRating(x) ? x.rating : null, -1) - num(hasRating(y) ? y.rating : null, -1));
    return list;
  }

  function renderHotels() {
    if (!document.getElementById("hotelGrid")) return;
    const all = filteredHotels();
    const visible = all.slice(0, state.hotelLimit);
    $("#hotelGrid").innerHTML = visible.map(hotelCard).join("");
    $("#hotelCount").textContent = `Showing ${visible.length} of ${all.length} listed stays`;
    $("#hotelEmpty").classList.toggle("d-none", all.length > 0);
    $("#hotelMore").classList.toggle("d-none", all.length <= visible.length);
    initTooltips($("#hotelGrid"));
  }

  function openHotel(id) {
    const h = byId(hotels, id);
    if (!h) { showToast("That property could not be found.", "warning"); return; }
    state.currentHotelId = id;
    const v = verOf(h);
    const vf = (h.verifiedFields || []).map((k) => FIELD_LABELS[k] || k);
    const pending = Object.keys(FIELD_LABELS).filter((k) => !(h.verifiedFields || []).includes(k)).map((k) => FIELD_LABELS[k]);
    const priceRow = pricing.isNum(h.pricePerNight)
      ? `${fmt(h.pricePerNight)} per night${h.priceBasis ? `, ${h.priceBasis}` : ""}${h.priceCategory ? ` (${h.priceCategory})` : ""}${h.priceUpdatedAt ? `. Last updated ${dateText(h.priceUpdatedAt)}` : ""}${h.priceSource ? `. Source: ${h.priceSource}` : ""}`
      : "Contact property for current rates.";
    const ratingRow = hasRating(h)
      ? `${h.rating.toFixed(1)} / 5${typeof h.reviewCount === "number" ? ` from ${h.reviewCount.toLocaleString("en-US")} reviews` : ""}. Source: ${h.ratingSource}${h.ratingCheckedAt ? `, checked ${dateText(h.ratingCheckedAt)}` : ""}`
      : "No verified rating available.";
    const rows = [
      ["Accommodation type", h.accommodationType], ["Destination", h.destination], ["Location", h.location || h.destination],
      ["Price per night", priceRow], ["Rating", ratingRow],
      ["Amenities", hasAmenities(h) ? h.amenities.join(", ") : "Amenities not verified."],
      ["Verification status", v.label]
    ];
    if (h.verifiedAt) rows.push(["Verified on", dateText(h.verifiedAt)]);
    if (h.verificationSource) rows.push(["Verification source", h.verificationSource]);
    if (h.lastAvailabilityConfirmedAt) rows.push(["Availability last confirmed", dateText(h.lastAvailabilityConfirmedAt)]);
    rows.push(["Contact status", h.contactStatus || "Contact details unavailable until verified"]);
    if (h.isDemo) {
      rows.push(["Contact person", h.contactPerson], ["Contact email", h.contact.email], ["Contact phone", h.contact.phone]);
    }
    rows.push(["Inquiry delivery mode", h.isDemo ? "Demo listing: recorded by BEYOND TRAVELS, never sent to a property" : "Recorded by BEYOND TRAVELS; not forwarded to the property automatically"]);
    rows.push(["Details verified", vf.length ? vf.join(", ") : "None yet"]);
    rows.push(["Awaiting confirmation", pending.length ? pending.join(", ") : "None"]);
    const links = [];
    if (h.officialUrl) links.push(`<a class="btn btn-sm btn-outline-emerald" href="${esc(h.officialUrl)}" target="_blank" rel="noopener noreferrer">Official website</a>`);
    if (!h.isDemo && h.contact.phone) links.push(`<a class="btn btn-sm btn-outline-emerald" href="tel:${esc(h.contact.phone)}">Call property</a>`);
    if (!h.isDemo && h.contact.email) links.push(`<a class="btn btn-sm btn-outline-emerald" href="mailto:${esc(h.contact.email)}">Email property</a>`);
    $("#hotelModalTitle").textContent = h.name;
    $("#hotelModalBody").innerHTML = `
      ${mediaBox(null, `${h.name}, ${h.destination}`, h.name, { extra: "ratio-wide mb-3", icon: "bi-building", lazy: false, hotel: true, wiki: BT.wikiFor.hotel(h) })}
      <div class="d-flex flex-wrap gap-1 mb-2"><span class="chip chip-dark">${esc(h.accommodationType)}</span><span class="chip ${v.cls}"><i class="bi ${v.icon}" aria-hidden="true"></i>${v.label}</span></div>
      <p>${esc(h.description)}</p>
      <dl class="row mb-3">${rows.map(([k, val]) => `<dt class="col-sm-4">${esc(k)}</dt><dd class="col-sm-8">${esc(val)}</dd>`).join("")}</dl>
      <div class="alert alert-warning small mb-3" role="note">${h.verificationStatus === "verified" ? "" : "Details marked as awaiting confirmation have not been checked, so do not assume this property is operating, that listed features exist or that rates are current. "}BEYOND TRAVELS does not provide live hotel reservations. Property rates and availability must be confirmed directly.</div>
      <div class="d-flex flex-wrap gap-2">${links.join("") || '<span class="text-muted small">${h.isDemo ? "Demo contact data is fictional and is never used to send traveler details." : "No verified contact details are available yet."}</span>'}${saveButton("stay", h.id, h.name, { text: true })}</div>`;
    showModal("hotelModal");
  }

  /* ---- hotel availability inquiry: validated, recorded, receipt generated ---- */
  function fillHotelProperty(selectedId) {
    const sel = $("#hiProperty");
    sel.innerHTML = `<option value="">Choose a property</option>` + hotels.map((h) => `<option value="${esc(h.id)}">${esc(h.name)}${h.isDemo ? " (demo listing)" : ""}</option>`).join("");
    sel.value = selectedId || "";
    syncHotelDestination();
  }
  function syncHotelDestination() {
    const h = byId(hotels, $("#hiProperty").value);
    $("#hiDestination").value = h ? h.destination : "";
  }

  function askHotel(id, opts = {}) {
    const h = byId(hotels, id);
    if (!h) return;
    // Sign-in is required before a hotel inquiry can be sent (js/auth.js).
    if (!BT.auth.requireAuth({ kind: "hotel", id: h.id, keep: !!opts.keep })) return;
    const form = $("#hotelInquiryForm");
    if (!opts.keep) {
      form.reset();
      $("#hiGuests").value = 2;
    }
    form.classList.remove("was-validated");
    $$("input, select, textarea", form).forEach((n) => n.setCustomValidity && n.setCustomValidity(""));
    fillHotelProperty(h.id);
    $("#hiCheckIn").min = todayISO();
    $("#hiCheckOut").min = todayISO();
    const prof = BT.store.profile();
    [["#hiName", "name"], ["#hiEmail", "email"], ["#hiPhone", "phone"]].forEach(([sel, k]) => { if (prof[k] && !(opts.keep && $(sel).value)) $(sel).value = prof[k]; });
    $("#hiResult").classList.add("d-none");
    $("#hiResult").innerHTML = "";
    $("#hiFormWrap").classList.remove("d-none");
    setBusy("#hiSubmit", false);
    showModal("hotelInquiryModal");
  }

  function setBusy(sel, busy) {
    const b = $(sel);
    if (!b) return;
    b.disabled = busy;
    const sp = b.querySelector(".spinner-border");
    if (sp) sp.classList.toggle("d-none", !busy);
    const lab = b.querySelector(".hi-label, .bk-label");
    if (lab) {
      if (busy) { lab.dataset.idle = lab.textContent; lab.textContent = "Submitting…"; }
      else if (lab.dataset.idle) lab.textContent = lab.dataset.idle;
    }
  }

  /** Shows why the server refused an inquiry; an ended session goes back to Sign In with the form kept. */
  async function inquiryFailed(err, action) {
    if (err.status === 401) {
      await BT.auth.revalidate("expired");
      BT.auth.requireAuth(action, "Your session has expired. Please sign in again; your form will be waiting for you to review.");
      return;
    }
    showToast("Your inquiry could not be saved. " + err.message, "warning");
  }

  let hotelSubmitting = false;
  async function handleHotelInquiry(e) {
    e.preventDefault();
    if (hotelSubmitting) return;
    // the session may have expired while the form was open: sign in again, then review and resubmit
    if (!BT.auth.requireAuth({ kind: "hotel", id: $("#hiProperty").value, keep: true }, "Your session has expired. Please sign in again; your form will be waiting for you to review.")) return;
    const form = e.currentTarget;
    const name = $("#hiName"), email = $("#hiEmail"), phone = $("#hiPhone"), prop = $("#hiProperty"), inD = $("#hiCheckIn"), outD = $("#hiCheckOut"), guests = $("#hiGuests");
    name.setCustomValidity(name.value.trim().length >= 2 ? "" : "Please enter your name.");
    email.setCustomValidity(EMAIL_RE.test(email.value.trim()) ? "" : "Enter a valid email address.");
    setValidity(phone, phone.value.trim() === "" ? "Phone number is required." : phoneValid(phone.value) ? "" : "Enter a valid phone number (7-15 digits, optional +).");
    prop.setCustomValidity(byId(hotels, prop.value) ? "" : "Choose a property.");
    const today = todayISO();
    $("#hiInFeedback").textContent = !inD.value ? "Choose a check-in date." : "Check-in cannot be in the past.";
    inD.setCustomValidity(inD.value && inD.value >= today ? "" : "invalid");
    $("#hiOutFeedback").textContent = !outD.value ? "Choose a check-out date." : "Check-out must be after check-in.";
    outD.setCustomValidity(outD.value && inD.value && outD.value > inD.value ? "" : "invalid");
    const g = Number(guests.value);
    guests.setCustomValidity(Number.isInteger(g) && g >= 1 && g <= config.maxTravelers ? "" : "invalid");
    form.classList.add("was-validated");
    if (!form.checkValidity()) { const first = $(":invalid", form); if (first) first.focus(); showToast("Please fix the highlighted fields.", "warning"); return; }

    const h = byId(hotels, prop.value);
    hotelSubmitting = true;
    setBusy("#hiSubmit", true);
    try {
      const rec = await BT.inquiries.submit({
        type: "hotel",
        traveler: { name: name.value.trim(), email: email.value.trim(), phone: phone.value.trim() },
        subject: { id: h.id, name: h.name, destination: h.destination, isDemo: !!h.isDemo },
        hotel: { checkIn: inD.value, checkOut: outD.value, guests: g, roomPrefs: $("#hiRooms").value.trim(), requirements: $("#hiMessage").value.trim() },
        price: null
      });
      $("#hiResult").innerHTML = BT.inquiries.outcomeHtml(rec);
      $("#hiResult").classList.remove("d-none");
      $("#hiFormWrap").classList.add("d-none");
      $("#hotelInquiryModal .modal-body").scrollTop = 0;
      showToast(`Inquiry ${rec.ref} recorded.`);
    } catch (err) {
      await inquiryFailed(err, { kind: "hotel", id: h.id, keep: true });
    } finally {
      hotelSubmitting = false;
      setBusy("#hiSubmit", false);
    }
  }

  /* ------------------------------------------------------- accommodation UI */
  function renderAccommodationRadios(containerId, name) {
    const box = $("#" + containerId);
    if (!box) return;
    box.innerHTML = BT.accommodationOptions.map((o) => `
      <div class="col-sm-6">
        <div class="acc-option">
          <input type="radio" name="${name}" id="${name}-${o.value}" value="${o.value}" ${o.value === state.accommodationPref ? "checked" : ""}>
          <label for="${name}-${o.value}"><i class="bi ${o.icon}" aria-hidden="true"></i>
            <span><span class="acc-title">${esc(o.title)}</span><span class="acc-text">${esc(o.text)}</span></span></label>
        </div>
      </div>`).join("");
  }

  function setAccommodationPref(value) {
    const $ = (s) => document.querySelector(s) || document.createElement("input"); // element may be on another page
    if (!BT.accommodationOptions.some((o) => o.value === value)) return;
    state.accommodationPref = value;
    safeStorage("set", "bt.accommodationPref", value);
    ["plAcc", "bkAcc"].forEach((name) => { const r = $(`input[name="${name}"][value="${value}"]`); if (r) r.checked = true; });
    $("#hsAccommodation").value = value;
    $("#plRoomWrap").classList.toggle("d-none", value !== "hotel");
    $("#bkRoomWrap").classList.toggle("d-none", value !== "hotel");
    renderPlannerSummary();
    updateBookingSummary();
    renderPackages();
    renderFeatured();
  }

  function accommodationStatusText(pkg, pref) {
    if (pref === "hotel") {
      return pkg.accommodationStatus === "included"
        ? `Hotel included (${plural(pkg.hotelNights, "night")}${pkg.breakfastIncluded === true ? ", breakfast" : ""})`
        : "Hotel terms not specified: confirm with the operator";
    }
    return { transport: "Transport & sightseeing only: custom quote", own: "Own cottage / accommodation: custom quote", help: "Hotel arranged separately: custom quote" }[pref];
  }

  /* --------------------------------------------------------------- planner */
  function populatePlannerPackages() {
    if (!document.getElementById("plannerForm")) return;
    const destId = $("#plDestination").value;
    const list = sortPackages(packages.filter((p) => !destId || p.destinationIds.includes(destId)), "name-asc");
    const current = $("#plPackage").value;
    $("#plPackage").innerHTML = `<option value="">Select a package</option>` +
      list.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} (${durationText(p.durationDays)})</option>`).join("");
    if (list.some((p) => p.id === current)) $("#plPackage").value = current;
  }

  function syncCategoryAvailability(pkg) {
    const couple = $("#plCatCouple");
    const ok = !!pkg && pricing.hasCouplePrice(pkg);
    couple.disabled = !ok;
    const label = $('label[for="plCatCouple"]');
    label.title = ok ? "" : "No couple rate was supplied for the selected package";
    if (!ok && couple.checked) { $("#plCatIndividual").checked = true; }
    state.travelerCategory = $('input[name="plCategory"]:checked').value;
  }

  function departureForCity(pkg, city) {
    if (!pkg.departureSchedule.length) return CONTACT_FALLBACK;
    const base = city ? city.split(" ")[0] : "";
    const match = pkg.departureSchedule.filter((d) => d.city === base);
    return (match.length ? match : pkg.departureSchedule).map(departureLabel).join("; ");
  }

  function summaryRow(label, value) { return `<div class="sum-row"><span>${esc(label)}</span><span>${value}</span></div>`; }

  function renderPlannerSummary() {
    if (!document.getElementById("plannerForm")) return;
    const box = $("#plSummary");
    const pkg = pkgById($("#plPackage").value);
    syncCategoryAvailability(pkg);
    $("#plContinue").disabled = !pkg;
    $("#plSave").disabled = !pkg;
    if (!pkg) { box.innerHTML = `<p class="text-muted mb-0">Choose a package to see its price, departure information and an estimate.</p>`; return; }

    const travelers = Number($("#plTravelers").value);
    const est = pricing.computeEstimate({ pkg, travelers, travelerCategory: state.travelerCategory, accommodationPref: state.accommodationPref, promotions });
    const city = $("#plCity").value;
    const date = $("#plDate").value;
    let html = summaryRow("Package", esc(pkg.name)) + summaryRow("Duration", esc(durationText(pkg.durationDays)))
      + summaryRow("Listed price", pricing.hasPersonPrice(pkg) ? `${fmt(pkg.pricePerPerson)} / person` : "Custom quote")
      + (pricing.hasCouplePrice(pkg) ? summaryRow("Couple price", fmt(pkg.couplePrice)) : "")
      + summaryRow("Travelers", Number.isInteger(travelers) && travelers > 0 ? String(travelers) : "-")
      + summaryRow("Accommodation", esc(accommodationStatusText(pkg, state.accommodationPref)))
      + summaryRow("Departure", esc(departureForCity(pkg, city)))
      + (date ? summaryRow("Travel date", esc(humanDate(date))) : "");

    if (est.status === "estimate") {
      html += summaryRow("Rate used", esc(est.rateLabel)) + summaryRow("Subtotal", fmt(est.subtotal));
      if (est.promotion) html += summaryRow(`Discount (${est.promotion.percentage}%)`, `<span class="text-success">- ${fmt(est.discount)}</span>`);
      html += `<div class="sum-total"><span class="fw-semibold">Estimated total</span><strong>${fmt(est.total)}</strong></div>`;
      est.notes.forEach((n) => { html += `<p class="small text-muted mt-2 mb-0">${esc(n)}</p>`; });
      if (state.travelerCategory === "couple") html += `<p class="small text-muted mt-2 mb-0">A couple rate can differ from two per-person rates. Confirm what it covers.</p>`;
    } else if (est.status === "custom_quote") {
      html += `<div class="quote-box mt-3"><strong>Custom quote needed.</strong><br>${esc(est.reason)}</div>`;
    } else {
      html += `<div class="quote-box mt-3">${esc(est.reason)}</div>`;
    }
    box.innerHTML = html;
  }

  /* ---- saved plans (account or this device, never bookings) ---- */
  const SERVICE_IDS = ["svcTransport", "svcSightseeing", "svcTransfers"];
  function currentPlan() {
    const pkg = pkgById($("#plPackage").value);
    if (!pkg) return null;
    const travelers = Number($("#plTravelers").value);
    const est = pricing.computeEstimate({ pkg, travelers, travelerCategory: state.travelerCategory, accommodationPref: state.accommodationPref, promotions });
    const date = $("#plDate").value;
    return {
      packageId: pkg.id, destinationId: $("#plDestination").value, city: $("#plCity").value,
      date: date && date >= todayISO() ? date : "", travelers, category: state.travelerCategory,
      accommodation: state.accommodationPref, room: $("#plRoomSharing").value,
      services: SERVICE_IDS.filter((id) => $("#" + id).checked),
      estimate: { status: est.status, total: est.status === "estimate" ? est.total : null }
    };
  }
  async function savePlan() {
    const plan = currentPlan();
    if (!plan) { showToast("Select a package first.", "warning"); return; }
    if (!validateTravelers($("#plTravelers"))) { showToast(`Enter a whole number of travelers from 1 to ${config.maxTravelers}.`, "warning"); $("#plTravelers").focus(); return; }
    const button = $("#plSave");
    button.disabled = true;                     // no double saves while the request is running
    try {
      await BT.store.addPlan(plan);
      showToast(BT.auth.isSignedIn() ? "Plan saved to your account. Find it under My Travel > My Trips." : "Plan saved on this device. Sign in to keep plans in your account.");
    } catch (err) {
      showToast("Your plan could not be saved. " + err.message, "warning");
    } finally { button.disabled = false; }
  }
  function loadPlan(id) {
    const p = BT.store.plans().find((x) => x.id === id);
    if (!p || !pkgById(p.packageId)) { showToast("That saved plan's package is no longer listed.", "warning"); return false; }
    const pkg = pkgById(p.packageId);
    $("#plDestination").value = p.destinationId || "";
    if ($("#plDestination").value !== (p.destinationId || "")) $("#plDestination").value = "";
    populatePlannerPackages();
    if (!$("#plPackage").querySelector(`option[value="${p.packageId}"]`)) { $("#plDestination").value = ""; populatePlannerPackages(); }
    $("#plPackage").value = p.packageId;
    $("#plCity").value = p.city || "";
    $("#plDate").min = todayISO();
    $("#plDate").value = p.date && p.date >= todayISO() ? p.date : "";
    $("#plTravelers").value = p.travelers || 2;
    setAccommodationPref(p.accommodation || "hotel");
    syncCategoryAvailability(pkg);
    const wantCouple = p.category === "couple" && pricing.hasCouplePrice(pkg);
    $(wantCouple ? "#plCatCouple" : "#plCatIndividual").checked = true;
    state.travelerCategory = wantCouple ? "couple" : "individual";
    if (p.room && $("#plRoomSharing").querySelector(`option[value="${p.room}"]`)) $("#plRoomSharing").value = p.room;
    SERVICE_IDS.forEach((sid) => { $("#" + sid).checked = (p.services || []).includes(sid); });   // plans store the checkbox ids
    renderPlannerSummary();
    return true;
  }

  /* ---- preferences & profile (set in My Travel, applied as form defaults) ---- */
  function applyPreferences() {
    const p = BT.store.prefs();
    if (p.accommodation) setAccommodationPref(p.accommodation);
    if (p.departureCity) ["hsCity", "plCity", "bkCity"].forEach((id) => { const s = $("#" + id); if (s && s.querySelector(`option[value="${p.departureCity}"]`)) s.value = p.departureCity; });
    if (p.travelers) ["hsTravelers", "plTravelers", "bkTravelers"].forEach((id) => { const n = $("#" + id); if (n) n.value = p.travelers; });
    renderPlannerSummary();
    updateBookingSummary();
  }
  function prefillProfile() {
    const prof = BT.store.profile();
    [["#bkName", "name"], ["#bkEmail", "email"], ["#bkPhone", "phone"], ["#ctName", "name"], ["#ctEmail", "email"]].forEach(([sel, k]) => {
      const n = $(sel);
      if (n && !n.value && prof[k]) n.value = prof[k];
    });
  }

  function resetPlanner() {
    $("#plannerForm").reset();
    $("#plDestination").value = "";
    populatePlannerPackages();
    $("#plPackage").value = "";
    $("#plTravelers").value = 2;
    $("#plDate").min = todayISO();
    state.travelerCategory = "individual";
    setAccommodationPref("hotel");
    renderPlannerSummary();
  }

  /* --------------------------------------------------------- validation */
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function phoneValid(v) {
    const digits = v.replace(/\D/g, "");
    return /^\+?[0-9\s\-().]+$/.test(v.trim()) && digits.length >= 7 && digits.length <= 15;
  }
  function setValidity(input, message) {
    input.setCustomValidity(message || "");
    const fb = input.parentElement.querySelector(".invalid-feedback");
    if (fb && message) fb.textContent = message;
  }
  function validateDate(input, feedbackSel) {
    const v = input.value;
    let msg = "";
    if (!v) msg = "Choose a travel date.";
    else if (Number.isNaN(new Date(v + "T00:00:00").getTime())) msg = "Enter a valid date.";
    else if (v < todayISO()) msg = "Travel date can't be in the past.";
    input.setCustomValidity(msg);
    const fb = feedbackSel ? $(feedbackSel) : null;
    if (fb) fb.textContent = msg || "Choose a date today or later.";
    return !msg;
  }
  function validateTravelers(input) {
    const n = Number(input.value);
    const ok = input.value !== "" && Number.isInteger(n) && n >= 1 && n <= config.maxTravelers;
    input.setCustomValidity(ok ? "" : `Enter a whole number from 1 to ${config.maxTravelers}.`);
    return ok;
  }

  /* ---------------------------------------------------------- hero search */
  function populateHeroSearch() {
    const $ = (s) => document.querySelector(s) || document.createElement("input"); // element may be on another page
    $("#hsDestination").innerHTML = `<option value="">Select destination</option><option value="all">All destinations</option>` +
      destinations.map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join("");
    $("#hsCity").innerHTML = `<option value="">Any city</option>` + config.departureCities.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    $("#hsAccommodation").innerHTML = BT.accommodationOptions.map((o) => `<option value="${o.value}">${esc(o.title)}</option>`).join("");
    $("#hsAccommodation").value = state.accommodationPref;
    $("#hsDate").min = todayISO();
  }

  function handleHeroSearch(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const dest = $("#hsDestination"), date = $("#hsDate"), trav = $("#hsTravelers");
    validateDate(date, "#hsDateFeedback");
    validateTravelers(trav);
    form.classList.add("was-validated");
    if (!form.checkValidity()) { const first = $(":invalid", form); if (first) first.focus(); return; }

    if (!document.getElementById("pkgGrid")) {           // results are shown on the Tour Packages page
      const values = ["hsDestination", "hsDuration", "hsCity", "hsDate", "hsTravelers", "hsAccommodation"].map((i) => [i, $("#" + i).value]);
      sessionStorage.setItem("bt.search", JSON.stringify(values));
      window.location.assign("/packages");
      return;
    }
    applySearch((i) => $("#" + i));
  }
  function applySearch(field) {
    const dest = field("hsDestination"), date = field("hsDate"), trav = field("hsTravelers");
    const city = field("hsCity").value;
    const baseCity = city.split(" ")[0];
    const filterCity = ["Lahore", "Islamabad"].includes(baseCity) ? baseCity : "";
    const destObj = dest.value === "all" ? null : destById(dest.value);
    state.destinationId = destObj ? destObj.id : null;

    resetFilterControlsOnly();
    $("#pkgDuration").value = field("hsDuration").value;
    $("#pkgCity").value = filterCity;
    const pref = field("hsAccommodation").value;
    setAccommodationPref(pref);
    $("#pkgAccommodation").value = pref === "hotel" ? "" : "custom";

    // carry the criteria into the planner and booking form
    if ($("#plDestination")) $("#plDestination").value = destObj ? destObj.id : "";
    populatePlannerPackages();
    if ($("#plDate")) $("#plDate").value = date.value; if ($("#plTravelers")) $("#plTravelers").value = trav.value; if ($("#plCity")) $("#plCity").value = city;
    state.bookingContext = { city, date: date.value, travelers: trav.value };

    state.searchCriteria = {
      destination: destObj ? destObj.name : "All destinations", duration: (field("hsDuration").value ? field("hsDuration").value.replace("-99", "+") + " days" : "Any length"),
      city: city || "Any city", date: humanDate(date.value), travelers: trav.value, accommodation: (BT.accommodationOptions.find((o) => o.value === pref) || {}).title
    };
    renderSearchSummary(city, filterCity);
    renderPackages();
    renderPlannerSummary();
    scrollToSection("packages");
  }

  function resetFilterControlsOnly() {
    ["pkgSearch", "pkgDay", "pkgMinBudget", "pkgMaxBudget", "pkgCategory", "pkgPriceType"].forEach((id) => { $("#" + id).value = ""; });
    $("#pkgSort").value = DEFAULT_PKG_FILTERS.sort;
  }

  function renderSearchSummary(city, filterCity) {
    const c = state.searchCriteria;
    const box = $("#searchSummary");
    box.textContent = "";
    const parts = [c.destination, c.duration === "Any length" ? null : c.duration, c.city, c.date, plural(Number(c.travelers), "traveler"), c.accommodation].filter(Boolean);
    box.append(el("strong", { text: "Your search: " }), document.createTextNode(parts.join(" · ")));
    if (city && !filterCity) box.append(el("div", { class: "small mt-1", text: `Pickup from ${city} depends on the operator's arrangements, so the departure-city filter is not applied.` }));
    const clear = el("button", { type: "button", class: "btn btn-sm btn-outline-emerald ms-2", "data-action": "clear-search", text: "Clear search" });
    box.append(clear);
    box.classList.remove("d-none");
  }

  /* ------------------------------------------------------------- booking */
  function populateBookingSelects() {
    const $ = (s) => document.querySelector(s) || document.createElement("input"); // element may be on another page
    $("#bkPackage").innerHTML = `<option value="">Select a package</option>` +
      sortPackages(packages, "name-asc").map((p) => `<option value="${esc(p.id)}">${esc(p.name)} (${durationText(p.durationDays)})</option>`).join("") +
      `<option value="custom">Custom itinerary / not sure yet</option>`;
    $("#bkCity").innerHTML = `<option value="">Select city</option>` + config.departureCities.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    $("#bkDate").min = todayISO();
  }

  function updateBookingSummary() {
    const box = $("#bookingSummary");
    if (!box) return;
    const id = $("#bkPackage").value;
    const pkg = pkgById(id);
    if ($("#bkDestination")) $("#bkDestination").value = id ? tourDestination(pkg) : "";
    if (!pkg) {
      box.innerHTML = id === "custom"
        ? `<strong>Custom itinerary</strong><div class="small">No price is shown for a custom itinerary. The operator will reply with a quote.</div>`
        : `<strong>Selected package</strong><div class="small text-muted">Choose a package to see its summary.</div>`;
      return;
    }
    const travelers = Number($("#bkTravelers").value) || 1;
    let est = pricing.computeEstimate({ pkg, travelers, travelerCategory: state.travelerCategory, accommodationPref: state.accommodationPref, promotions });
    if (est.status === "unavailable") est = pricing.computeEstimate({ pkg, travelers, travelerCategory: "individual", accommodationPref: state.accommodationPref, promotions });
    const priceLine = est.status === "estimate"
      ? `Estimated total: <strong>${fmt(est.total)}</strong> (${esc(est.rateLabel)}${est.promotion ? `, ${est.promotion.percentage}% discount applied` : ""})`
      : `<strong>Custom quote needed.</strong> ${esc(est.reason)}`;
    box.innerHTML = `<strong>${esc(pkg.name)}</strong> · ${esc(durationText(pkg.durationDays))}
      <div class="small mt-1">${priceLine}</div>
      <div class="small">${esc(accommodationStatusText(pkg, state.accommodationPref))}</div>
      <div class="small text-muted">Departure: ${esc(departureForCity(pkg, $("#bkCity").value))}</div>
      <div class="small text-muted">An estimate is not a quote or a confirmed price.</div>`;
  }

  function openBooking(ctx = {}) {
    // Sign-in is required before a tour booking / inquiry can be sent (js/auth.js).
    if (!BT.auth.requireAuth({ kind: "booking", ctx })) return;
    const form = $("#bookingForm");
    form.classList.remove("was-validated");
    $("#bookingResult").classList.add("d-none");
    $("#bookingResult").textContent = "";
    $("#bookingFormWrap").classList.remove("d-none");
    $("#bkDate").min = todayISO();
    if (ctx.packageId !== undefined) $("#bkPackage").value = ctx.packageId || "";
    if (ctx.city !== undefined && ctx.city !== null) $("#bkCity").value = ctx.city;
    if (ctx.date) $("#bkDate").value = ctx.date;
    if (ctx.travelers) $("#bkTravelers").value = ctx.travelers;
    if (ctx.room !== undefined) $("#bkRoomSharing").value = ctx.room;
    if (ctx.pref) setAccommodationPref(ctx.pref);
    $("#bkRoomWrap").classList.toggle("d-none", state.accommodationPref !== "hotel");
    $$("input, select, textarea", form).forEach((n) => n.setCustomValidity && n.setCustomValidity(""));
    prefillProfile();
    updateBookingSummary();
    showModal("bookingModal");
  }

  function buildInquiry() {
    const pkg = pkgById($("#bkPackage").value);
    const pref = BT.accommodationOptions.find((o) => o.value === state.accommodationPref);
    const travelers = Number($("#bkTravelers").value);
    let est = pkg ? pricing.computeEstimate({ pkg, travelers, travelerCategory: state.travelerCategory, accommodationPref: state.accommodationPref, promotions }) : null;
    if (est && est.status === "unavailable") est = pricing.computeEstimate({ pkg, travelers, travelerCategory: "individual", accommodationPref: state.accommodationPref, promotions });
    const room = $("#bkRoomSharing");
    return [
      ["Name", $("#bkName").value.trim()], ["Email", $("#bkEmail").value.trim()], ["Phone / WhatsApp", $("#bkPhone").value.trim()],
      ["Package", pkg ? pkg.name : "Custom itinerary / not sure yet"],
      ["Departure city", $("#bkCity").value], ["Preferred date", humanDate($("#bkDate").value)], ["Travelers", String(travelers)],
      ["Accommodation", pref.title],
      ...(state.accommodationPref === "hotel" && room.value ? [["Room sharing", room.selectedOptions[0].textContent]] : []),
      ["Price status", !est ? "Custom quote needed" : est.status === "estimate" ? `Estimate ${fmt(est.total)} (not a confirmed price)` : "Custom quote needed"],
      ["Additional requirements", $("#bkRequirements").value.trim() || "-"], ["Questions", $("#bkQuestions").value.trim() || "-"]
    ];
  }

  function inquiryText(rows) { return `Booking inquiry - ${config.brandName}\n` + rows.map(([k, v]) => `${k}: ${v}`).join("\n"); }
  const whatsappLink = (text) => `https://wa.me/${config.contact.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

  function tourPrice() {
    const pkg = pkgById($("#bkPackage").value);
    const P = BT.inquiries.PRICE;
    if (!pkg) return { status: P.CUSTOM, total: null, rateLabel: null, perPerson: null, note: "No package selected: the operator will reply with a quote." };
    const travelers = Number($("#bkTravelers").value);
    let est = pricing.computeEstimate({ pkg, travelers, travelerCategory: state.travelerCategory, accommodationPref: state.accommodationPref, promotions });
    if (est.status === "unavailable") est = pricing.computeEstimate({ pkg, travelers, travelerCategory: "individual", accommodationPref: state.accommodationPref, promotions });
    if (est.status !== "estimate") return { status: P.CUSTOM, total: null, rateLabel: null, perPerson: null, note: est.reason };
    const perPerson = /^Per-person/.test(est.rateLabel) ? est.unitPrice : null;
    return { status: P.ESTIMATE, total: est.total, rateLabel: est.rateLabel + (est.promotion ? `, ${est.promotion.percentage}% promotion applied` : ""), perPerson, note: null };
  }
  function tourDestination(pkg) {
    if (!pkg) return "To be discussed (custom itinerary)";
    return pkg.destinationIds.map((d) => (byId(destinations, d) || {}).name).filter(Boolean).join(", ") || "-";
  }

  let bookingSubmitting = false;
  async function handleBookingSubmit(e) {
    e.preventDefault();
    if (bookingSubmitting) return;
    if (!BT.auth.requireAuth({ kind: "booking", ctx: {} }, "Your session has expired. Please sign in again; your form will be waiting for you to review.")) return;
    const form = e.currentTarget;
    const name = $("#bkName"), email = $("#bkEmail"), phone = $("#bkPhone");
    name.setCustomValidity(name.value.trim().length >= 2 ? "" : "Please enter your full name.");
    email.setCustomValidity(EMAIL_RE.test(email.value.trim()) ? "" : "Enter a valid email address.");
    setValidity(phone, phone.value.trim() === "" ? "Phone number is required." : phoneValid(phone.value) ? "" : "Enter a valid phone number (7-15 digits, optional +).");
    validateDate($("#bkDate"), "#bkDateFeedback");
    validateTravelers($("#bkTravelers"));
    form.classList.add("was-validated");
    if (!form.checkValidity()) { const first = $(":invalid", form); if (first) first.focus(); showToast("Please fix the highlighted fields.", "warning"); return; }

    const pkg = pkgById($("#bkPackage").value);
    const pref = BT.accommodationOptions.find((o) => o.value === state.accommodationPref);
    const room = $("#bkRoomSharing");
    bookingSubmitting = true;
    setBusy("#bkSubmit", true);
    try {
      const rec = await BT.inquiries.submit({
        type: "tour",
        traveler: { name: name.value.trim(), email: email.value.trim(), phone: phone.value.trim() },
        subject: { id: pkg ? pkg.id : "custom", name: pkg ? pkg.name : "Custom itinerary / not sure yet", destination: tourDestination(pkg) },
        tour: {
          departureCity: $("#bkCity").value, travelDate: $("#bkDate").value, travelers: Number($("#bkTravelers").value),
          travelerCategory: state.travelerCategory, accommodation: pref.title,
          roomSharing: state.accommodationPref === "hotel" && room.value ? room.selectedOptions[0].textContent : "",
          services: $$(".bk-service:checked").map((c) => c.value),
          requirements: $("#bkRequirements").value.trim(), questions: $("#bkQuestions").value.trim()
        },
        price: tourPrice()
      });
      const result = $("#bookingResult");
      result.innerHTML = BT.inquiries.outcomeHtml(rec);
      $("#bookingFormWrap").classList.add("d-none");
      result.classList.remove("d-none");
      $("#bookingModal .modal-body").scrollTop = 0;
      showToast(`Inquiry ${rec.ref} recorded.`);
    } catch (err) {
      await inquiryFailed(err, { kind: "booking", ctx: {} });
    } finally {
      bookingSubmitting = false;
      setBusy("#bkSubmit", false);
    }
  }

  async function copyInquiry() {
    const text = $("#bookingResult").dataset.text || "";
    try { await navigator.clipboard.writeText(text); showToast("Inquiry text copied."); }
    catch (_) { showToast("Copy isn't available in this browser. Select the text manually.", "warning"); }
  }

  /* -------------------------------------------------------------- contact */
  let contactSubmitting = false;
  async function handleContactSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const name = $("#ctName"), email = $("#ctEmail"), msg = $("#ctMessage");
    name.setCustomValidity(name.value.trim().length >= 2 ? "" : "Please enter your name.");
    email.setCustomValidity(EMAIL_RE.test(email.value.trim()) ? "" : "Enter a valid email address.");
    msg.setCustomValidity(msg.value.trim().length >= 10 ? "" : "Please write at least 10 characters.");
    form.classList.add("was-validated");
    if (!form.checkValidity()) { const first = $(":invalid", form); if (first) first.focus(); return; }
    if (contactSubmitting) return;
    const text = `Message from ${name.value.trim()} (${email.value.trim()}):\n${msg.value.trim()}`;
    const box = $("#contactResult");
    const button = $('button[type="submit"]', form);
    box.textContent = "";
    contactSubmitting = true;
    button.disabled = true;
    let sent = false, problem = "";
    try {
      await BT.api("/contact", { method: "POST", body: { name: name.value.trim(), email: email.value.trim(), message: msg.value.trim() } });
      sent = true;
    } catch (err) { problem = err.message; }
    contactSubmitting = false;
    button.disabled = false;
    const alert = el("div", { class: `alert alert-${sent ? "success" : "warning"} mb-0` }, [
      el("strong", { text: sent ? "Message sent. " : "Message not sent. " }),
      document.createTextNode(sent ? "BEYOND TRAVELS has received your message. " : problem + " ")
    ]);
    if (config.contact.whatsapp) alert.append(el("a", { href: whatsappLink(text), target: "_blank", rel: "noopener noreferrer", text: "Send it on WhatsApp" }), document.createTextNode(" "));
    if (config.contact.email) alert.append(el("a", { href: `mailto:${config.contact.email}?body=${encodeURIComponent(text)}`, text: "or send it by email." }));
    box.append(alert);
    if (sent) { msg.value = ""; form.classList.remove("was-validated"); }
    showToast(sent ? "Message sent." : "Your message was not sent.", sent ? "emerald" : "warning");
  }

  function renderContactInfo() {
    const $ = (s) => document.querySelector(s) || document.createElement("input"); // element may be on another page
    const c = config.contact;
    const items = [];
    if (c.email) items.push(["bi-envelope", `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`]);
    if (c.phone) items.push(["bi-telephone", `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>`]);
    if (c.whatsapp) items.push(["bi-whatsapp", `<a href="${esc(whatsappLink("Hello BEYOND TRAVELS, I have a question about a tour."))}" target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a>`]);
    if (c.address) items.push(["bi-geo-alt", esc(c.address)]);
    if (c.businessHours) items.push(["bi-clock", esc(c.businessHours)]);
    $("#contactInfo").innerHTML = items.length
      ? items.map(([i, t]) => `<li><i class="bi ${i}" aria-hidden="true"></i><span>${t}</span></li>`).join("")
      : `<li><i class="bi bi-info-circle" aria-hidden="true"></i><span>Direct phone, email and WhatsApp details will be published here once verified. Until then, please use the form or send a booking inquiry.</span></li>`;
    const social = Object.entries(c.social || {}).filter(([, url]) => url);
    $("#socialLinks").innerHTML = social.map(([name, url]) =>
      `<a class="btn btn-outline-emerald btn-sm" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(name)}"><i class="bi bi-${esc(name)}" aria-hidden="true"></i></a>`).join("");
    if (c.whatsapp) { const wa = $("#waFloat"); wa.href = whatsappLink("Hello BEYOND TRAVELS, I'd like to ask about a tour."); wa.classList.remove("d-none"); }
  }

  /* ------------------------------------------------------ package details */
  function departureTable(pkg) {
    if (!pkg.departureSchedule.length) return `<p class="mb-0">${CONTACT_FALLBACK}. No departure schedule was supplied for this package.</p>`;
    return `<div class="table-responsive"><table class="table table-sm align-middle mb-2"><thead><tr><th scope="col">From</th><th scope="col">Day(s)</th><th scope="col">Time</th></tr></thead><tbody>
      ${pkg.departureSchedule.map((d) => `<tr><td>${esc(d.city || "City to be confirmed")}</td><td>${esc(d.days.join(" & "))}</td><td>${esc(d.time)}</td></tr>`).join("")}</tbody></table></div>
      <p class="small text-muted mb-0">Schedules may require confirmation before booking.</p>`;
  }

  function accordionItem(id, title, body, open = false) {
    return `<div class="accordion-item">
      <h3 class="accordion-header"><button class="accordion-button ${open ? "" : "collapsed"}" type="button" data-bs-toggle="collapse" data-bs-target="#${id}" aria-expanded="${open}" aria-controls="${id}">${esc(title)}</button></h3>
      <div id="${id}" class="accordion-collapse collapse ${open ? "show" : ""}"><div class="accordion-body">${body}</div></div></div>`;
  }

  const list = (items) => `<ul class="detail-list">${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;

  function openPackage(id) {
    const pkg = pkgById(id);
    if (!pkg) { showToast("That package could not be found.", "warning"); return; }
    state.currentPackageId = id;
    const promo = pricing.getEligiblePromotion(pkg, promotions);
    const destNames = pkgDestNames(pkg);

    const accommodationBody = pkg.accommodationStatus === "included"
      ? `<ul class="detail-list">
          <li><strong>${plural(pkg.hotelNights, "hotel night")}</strong> within a ${durationText(pkg.durationDays)} tour</li>
          <li>Category: ${esc(pkg.hotelCategory)}</li>
          <li>Breakfast: ${pkg.breakfastIncluded === true ? "included daily at the hotel restaurant" : CONTACT_FALLBACK}</li>
          <li>Occupancy: ${esc(pkg.occupancy)}</li></ul>
         <p class="mt-2 mb-2">${esc(pkg.roomNote)}</p>`
      : `<p>Accommodation terms were not specified for this package. Ask the operator what the listed price covers.</p>`;
    const independent = `<div class="quote-box">Staying in your own cottage or arranging a hotel yourself? No hotel-free or transport-only rate has been confirmed for this package. <strong>Request a custom quote</strong> instead of assuming a discount.</div>`;

    const body = `
    <div class="row g-4">
      <div class="col-lg-5">
        ${mediaBox(pkg.destinationIds[0], `${destNames[0] || "Pakistan"} landscape`, destNames[0] || "Pakistan", { extra: "ratio-wide mb-3", icon: "bi-image-alt", lazy: false, wiki: BT.wikiFor.package(pkg) })}
        <div class="bt-card p-3 mb-3">
          ${priceBlock(pkg, { detailed: true })}
          ${promo ? `<span class="chip chip-warn mt-2">${esc(promo.title)}: ${promo.percentage}% off</span>` : ""}
        </div>
        <div class="dep-list mb-3"><span class="chip chip-dark">${esc(durationText(pkg.durationDays))}</span><span class="chip">${esc(BT.packageGroups[pkg.group].label)}</span>${accommodationChip(pkg)}</div>
        <div class="dep-list">${departureChips(pkg)}</div>
      </div>
      <div class="col-lg-7">
        <p class="lead fs-6">${esc(pkg.description)}</p>
        ${pkg.flags.map((f) => `<div class="flag-note mb-3"><i class="bi bi-exclamation-triangle-fill me-1" aria-hidden="true"></i>${esc(f)}</div>`).join("")}
        ${pkg.group === "reference" ? `<p class="small text-muted">Reference offer supplied by Arshyan Travels &amp; Tours. BEYOND TRAVELS is not affiliated with that company.</p>` : ""}
        <div class="accordion bt-accordion" id="pkgDetailAccordion">
          ${accordionItem("pd-overview", "Overview & sightseeing", `<p><strong>Destinations covered:</strong> ${esc(pkg.destinations.join(", "))}</p><p class="mb-1"><strong>Sightseeing list</strong></p>${list(pkg.attractions)}${pkg.notes.length ? `<p class="small text-muted mt-2 mb-0">${esc(pkg.notes.join(" "))}</p>` : ""}`, true)}
          ${accordionItem("pd-itinerary", "Day-by-day itinerary", `<p class="mb-1">A confirmed day-by-day itinerary has not been supplied for this package, so none is shown. ${pkg.group === "detailed" ? "The sightseeing list above is the program the operator will arrange; ask for the day order." : "Ask the operator for the planned day order."}</p>`)}
          ${accordionItem("pd-accommodation", "Accommodation", accommodationBody + independent)}
          ${accordionItem("pd-inclusions", "Inclusions", pkg.inclusions.length ? list(pkg.inclusions) : `<p class="mb-0">${CONTACT_FALLBACK}. The supplied information did not list inclusions for this package.</p>`)}
          ${accordionItem("pd-exclusions", "Exclusions", pkg.exclusions.length ? list(pkg.exclusions) : `<p class="mb-0">${CONTACT_FALLBACK}. Exclusions were not supplied.</p>`)}
          ${accordionItem("pd-transport", "Transportation", pkg.transport !== UNAVAILABLE ? `<p class="mb-0">${esc(pkg.transport)}.</p>` : `<p class="mb-0">${CONTACT_FALLBACK}. Vehicle and transport arrangements were not specified.</p>`)}
          ${accordionItem("pd-departure", "Departure schedule & pickup", departureTable(pkg) + `<p class="mt-3 mb-1"><strong>Reference pickup locations:</strong> ${esc(config.pickupLocations.join(", "))}.</p><p class="small text-muted mb-0">${esc(config.pickupNote)}</p>`)}
          ${accordionItem("pd-pricing", "Pricing & promotions", `<ul class="detail-list"><li>Per person: ${pricing.hasPersonPrice(pkg) ? fmt(pkg.pricePerPerson) : "Custom quote"}</li><li>Couple: ${pricing.hasCouplePrice(pkg) ? fmt(pkg.couplePrice) : CONTACT_FALLBACK}</li>${pkg.occupancy !== UNAVAILABLE ? `<li>${esc(pkg.occupancy)}</li>` : ""}<li>Promotion: ${promo ? `${esc(promo.title)} (${promo.percentage}% off)` : "none active for this package"}</li></ul>`)}
          ${accordionItem("pd-notes", "Booking requirements & travel notes", `<ul class="detail-list"><li>Submit a booking inquiry. It is not a confirmed reservation and no payment is taken on this site.</li><li>Mountain routes can be affected by weather or road conditions. Seasonal restrictions have not been verified here, so ask the operator.</li><li>Check ID and travel-document requirements with the operator.</li></ul>`)}
        </div>
      </div>
    </div>`;
    $("#packageModalTitle").textContent = pkg.name;
    $("#packageModalBody").innerHTML = body;
    initTooltips($("#packageModalBody"));
    showModal("packageModal");
  }

  /* --------------------------------------------------------- static content */
  function renderStatic() {
    const $ = (s) => document.querySelector(s) || document.createElement("input"); // element may be on another page
    const why = [
      ["bi-map", "Personalized trip planning", "Tell us your dates, group and budget, and we help shape the trip."],
      ["bi-house-heart", "Flexible accommodation choices", "Hotel-inclusive, own cottage, or separate stay: you decide."],
      ["bi-card-checklist", "Clear package information", "Inclusions, schedules and prices are shown, and unknowns are marked."],
      ["bi-compass", "Destination-focused experiences", "Journeys built around specific valleys, lakes and viewpoints."],
      ["bi-chat-dots", "Convenient inquiry process", "One short form with a package summary, no payment details."],
      ["bi-wallet2", "Support for different budgets", "From one-day outings to multi-day northern tours."]
    ];
    $("#whyGrid").innerHTML = why.map(([i, t, d]) => `<div class="col-md-6 col-lg-4"><div class="bt-card feature-card"><div class="feature-icon"><i class="bi ${i}" aria-hidden="true"></i></div><h3 class="h5 fw-bold">${esc(t)}</h3><p class="mb-0 text-muted">${esc(d)}</p></div></div>`).join("");

    const steps = ["Discover destinations.", "Choose a tour.", "Select accommodation preferences.", "Review the estimated cost.", "Submit a booking inquiry.", "Confirm final arrangements with the tour operator."];
    $("#stepsList").innerHTML = steps.map((s, i) => `<li class="col-md-6 col-lg-4"><div class="step-card"><div class="step-num" aria-hidden="true">${i + 1}</div><h3 class="h6 fw-bold mb-0"><span class="visually-hidden">Step ${i + 1}: </span>${esc(s)}</h3></div></li>`).join("");

    $("#articleGrid").innerHTML = BT.articles.map((a) => {
      const live = a.publicationStatus === "published" && a.articleUrl;
      return `
      <div class="col-md-6 col-lg-4"><article class="card bt-card card-lift article-card d-flex flex-column h-100" aria-labelledby="ar-${esc(a.id)}">
        ${mediaBox(null, a.imageAlt || a.title, a.title, { icon: a.icon, wiki: BT.wikiFor.article(a.id), extra: "guide-img" })}
        <div class="card-body d-flex flex-column p-4">
          <div class="d-flex gap-1 mb-2"><span class="chip">${esc(a.tag)}</span><span class="chip ${live ? "chip-sage" : "chip-warn"}">${live ? "Published" : "Coming soon"}</span></div>
          <h3 class="card-title-sm" id="ar-${esc(a.id)}">${esc(a.title)}</h3>
          <p class="small text-muted clamp-2">${esc(a.teaser)}</p>
          ${live
            ? `<a class="btn btn-emerald mt-auto" href="${esc(a.articleUrl)}">Read Guide</a>`
            : `<button type="button" class="btn btn-outline-secondary mt-auto" disabled aria-disabled="true">Coming Soon</button>`}
        </div></article></div>`;
    }).join("");

    const expect = [
      ["bi-card-list", "Transparent package details", "See durations, listed prices, attractions and departure days side by side."],
      ["bi-shield-check", "Honest pricing status", "Confirmed prices are shown as prices. Missing ones become a custom-quote request."],
      ["bi-house-door", "Your choice of stay", "Pick a hotel-inclusive package or tell us you'll use your own accommodation."],
      ["bi-envelope-check", "Inquiry before commitment", "You submit an inquiry first. Final arrangements are confirmed with the operator."]
    ];
    $("#expectGrid").innerHTML = expect.map(([i, t, d]) => `<div class="col-md-6 col-lg-3"><div class="bt-card feature-card"><div class="feature-icon"><i class="bi ${i}" aria-hidden="true"></i></div><h3 class="h6 fw-bold">${esc(t)}</h3><p class="small text-muted mb-0">${esc(d)}</p></div></div>`).join("");

    $("#faqAccordion").innerHTML = BT.faqs.map((f, i) => `
      <div class="accordion-item"><h3 class="accordion-header"><button class="accordion-button ${i ? "collapsed" : ""}" type="button" data-bs-toggle="collapse" data-bs-target="#faq-${i}" aria-expanded="${i === 0}" aria-controls="faq-${i}">${esc(f.q)}</button></h3>
      <div id="faq-${i}" class="accordion-collapse collapse ${i === 0 ? "show" : ""}" data-bs-parent="#faqAccordion"><div class="accordion-body">${esc(f.a)}</div></div></div>`).join("");

    $("#pickupList").innerHTML = config.pickupLocations.map((c) => `<li><i class="bi bi-pin-map-fill" aria-hidden="true"></i>${esc(c)}</li>`).join("");
    $("#pickupNote").textContent = config.pickupNote;

    $("#statPackages").textContent = packages.length;
    $("#statDestinations").textContent = destinations.length;
    $("#statStays").textContent = hotels.length;
    $("#statPickups").textContent = config.pickupLocations.length;
   $("#footerDestinations").innerHTML = destinations.slice(0, 8).map((d) => `<li><a href="/destinations" data-action="view-destination" data-id="${esc(d.id)}">${esc(d.name)}</a></li>`).join("");
    $("#year").textContent = new Date().getFullYear();
  }

  function renderDepartureBoard() {
    if (!document.getElementById("departureBoard")) return;
    const count = (day, city) => packages.filter((p) => p.departureSchedule.some((d) => d.city === city && d.days.includes(day))).length;
    $("#departureBoard").innerHTML = WEEKDAYS.map((day) => {
      const cell = (city) => {
        const n = count(day, city);
        return n ? `<button type="button" class="btn btn-outline-emerald day-btn" data-action="filter-day" data-day="${day}" data-city="${city || ""}" aria-label="${n} package${n === 1 ? "" : "s"} departing ${day}${city ? " from " + city : ", city not specified"}">${n}</button>` : `<span class="text-muted" aria-label="none">-</span>`;
      };
      return `<tr><th scope="row">${day}</th><td>${cell("Lahore")}</td><td>${cell("Islamabad")}</td><td>${cell(null)}</td></tr>`;
    }).join("");
  }

  function renderPromotions() {
    const $ = (s) => document.querySelector(s) || document.createElement("input"); // element may be on another page
    const live = promotions.filter((p) => p.eligiblePackageIds.some((id) => pricing.getEligiblePromotion(pkgById(id), [p])));
    const badge = $("#heroPromoBadge");
    const offer = $("#promoOffer");
    if (!live.length) {
      badge.classList.add("d-none");
      offer.textContent = "Special offers will appear here whenever one is active.";
      return;
    }
    const p = live[0];
    badge.textContent = `${p.percentage}% OFF selected tours`;
    badge.classList.remove("d-none");
    const names = p.eligiblePackageIds.map((id) => pkgById(id)?.name).filter(Boolean);
    offer.innerHTML = `<strong>${p.percentage}% OFF</strong> on selected packages${p.endDate ? ` until ${esc(humanDate(p.endDate))}` : ""}.<div class="small mt-1">${esc(names.join(", "))}</div>`;
  }

  function renderLegal(kind) {
    const titles = { privacy: "Privacy Policy (draft)", terms: "Terms and Conditions (draft)" };
    const bodies = {
      privacy: ["When you create an account we store your name, email address, a one-way hash of your password, and anything you add: phone number, travel preferences, saved items, trip plans and inquiries. Messages sent through the contact form are stored too.",
        "A single cookie keeps you signed in. It cannot be read by scripts and expires after 12 hours. Your browser also keeps display preferences, and, if you are signed out, the items you save.",
        "Payment card details are never requested.", "This is placeholder text. Have it replaced with a policy reviewed by a qualified advisor before launch."],
      terms: ["Package prices, departure schedules and inclusions shown here come from the supplied package data and may change. Submitting an inquiry does not create a booking or reserve a price.",
        "Hotel listings are unverified seed content. Availability and rates must be confirmed with the property or the tour operator.",
        "Estimates are informational and are not quotes. Modified itineraries, own-accommodation requests and transport-only trips are priced separately.",
        "This is placeholder text. Have it replaced with terms reviewed by a qualified advisor before launch."]
    };
    $("#legalModalTitle").textContent = titles[kind];
    $("#legalModalBody").innerHTML = bodies[kind].map((t) => `<p>${esc(t)}</p>`).join("");
    showModal("legalModal");
  }

  /* ---------------------------------------------------------- populate selects */
  function populateFilterSelects() {
    const $ = (s) => document.querySelector(s) || document.createElement("input"); // element may be on another page
    const opts = (items, first) => `<option value="">${first}</option>` + items.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join("");
    $("#destRegion").innerHTML = opts([...new Set(destinations.map((d) => d.region))].sort(), "All regions");
    $("#destType").innerHTML = opts([...new Set(destinations.flatMap((d) => d.adventure))].sort(), "All types");
    $("#pkgCity").innerHTML = `<option value="">Any city</option><option value="Lahore">Lahore</option><option value="Islamabad">Islamabad</option>`;
    $("#pkgDay").innerHTML = opts(WEEKDAYS, "Any day");
    $("#hotelRegion").innerHTML = `<option value="">All destinations</option>` + Object.entries(BT.hotelRegions).map(([k, r]) => `<option value="${k}">${esc(r.label)}</option>`).join("");
    $("#hotelType").innerHTML = opts([...new Set(hotels.map((h) => h.accommodationType))].sort(), "All types");
    $("#hotelBudgetWrap").classList.toggle("d-none", !hotels.some((h) => pricing.isNum(h.pricePerNight)));
    const ams = verifiedAmenityList();
    $("#hotelAmenityWrap").classList.toggle("d-none", !ams.length);
    $("#hotelAmenities").innerHTML = ams.map((a, i) => `<div class="form-check form-check-inline m-0"><input class="form-check-input" type="checkbox" id="hotelAm${i}" value="${esc(a)}"><label class="form-check-label small" for="hotelAm${i}">${esc(a)}</label></div>`).join("");

    $("#plDestination").innerHTML = `<option value="">All destinations</option>` +
      destinations.filter((d) => packages.some((p) => p.destinationIds.includes(d.id))).map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join("");
    $("#plCity").innerHTML = `<option value="">Select city</option>` + config.departureCities.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    $("#plDate").min = todayISO();
  }

  /* ------------------------------------------------------------ event wiring */
  function handleAction(btn, e) {
    const { action, id } = btn.dataset;
    const needs = { "plan-destination": "planner", "load-plan": "planner", "filter-day": "packages", "apply-budget": "packages" }[action];
    if (needs && !document.getElementById(needs)) {      // finish this on the page that has the section
      sessionStorage.setItem("bt.pending", JSON.stringify({ ...btn.dataset }));
      window.location.assign("/" + needs);
      return;
    }
    switch (action) {
      case "view-package": openPackage(id); break;
      case "book-package": {
        const pkg = pkgById(id);
        openBooking({ packageId: id, ...state.bookingContext, pref: undefined });
        if (!pkg) showToast("Package not found.", "warning");
        break;
      }
      case "view-destination": e.preventDefault(); openDestination(id); break;
      case "plan-destination": {
        $("#plDestination").value = id; populatePlannerPackages(); renderPlannerSummary();
        const open = $$(".modal.show")[0];
        const go = () => scrollToSection("planner");
        if (open && hasBootstrap) { open.addEventListener("hidden.bs.modal", go, { once: true }); getModal(open.id).hide(); } else go();
        break;
      }
      case "view-hotel": openHotel(id); break;
      case "ask-hotel": askHotel(id || state.currentHotelId); break;
      case "view-article": {
        const a = byId(BT.articles, id);
        if (!a) break;
        $("#articleModalTitle").textContent = a.title;
        $("#articleModalBody").innerHTML = `<span class="chip chip-warn mb-2">Editorial preview</span><p>${esc(a.teaser)}</p><p class="small text-muted mb-0">The full article hasn't been written yet. For current conditions on this topic, ask the operator in an inquiry.</p>`;
        showModal("articleModal");
        break;
      }
      case "reset-destinations": resetDestinations(); break;
      case "reset-packages": resetPackageFilters(); break;
      case "reset-hotels": resetHotels(); break;
      case "clear-search": resetPackageFilters(); break;
      case "open-custom-inquiry": openBooking({ packageId: "custom" }); break;
      case "filter-day": {
        state.destinationId = null;
        $("#searchSummary").classList.add("d-none");
        resetFilterControlsOnly();
        $("#pkgDay").value = btn.dataset.day;
        $("#pkgCity").value = btn.dataset.city || "";
        renderPackages();
        scrollToSection("packages");
        showToast(`Showing packages departing on ${btn.dataset.day}.`);
        break;
      }
      case "copy-inquiry": copyInquiry(); break;
      case "load-plan": if (loadPlan(id)) { scrollToSection("planner"); showToast("Plan loaded in the planner."); } break;
      case "book-plan": {
        const p = BT.store.plans().find((x) => x.id === id);
        if (!p || !pkgById(p.packageId)) { showToast("That saved plan's package is no longer listed.", "warning"); break; }
        state.travelerCategory = p.category === "couple" ? "couple" : "individual";
        openBooking({ packageId: p.packageId, city: p.city, date: p.date && p.date >= todayISO() ? p.date : "", travelers: p.travelers, room: p.room, pref: p.accommodation });
        break;
      }
      case "apply-budget": {
        state.destinationId = null;
        $("#searchSummary").classList.add("d-none");
        resetFilterControlsOnly();
        $("#pkgMaxBudget").value = btn.dataset.max;
        renderPackages();
        scrollToSection("packages");
        showToast(`Showing packages up to ${fmt(Number(btn.dataset.max))} per person.`);
        break;
      }
      case "open-dashboard": {
        const go = () => BT.router.goDashboard(btn.dataset.section);
        const open = $$(".modal.show")[0];
        if (open && hasBootstrap) { open.addEventListener("hidden.bs.modal", go, { once: true }); getModal(open.id).hide(); } else go();
        break;
      }
      case "new-inquiry": {
        $("#bookingForm").reset(); $("#bookingForm").classList.remove("was-validated");
        $("#bookingResult").classList.add("d-none"); $("#bookingFormWrap").classList.remove("d-none");
        $("#bkDate").min = todayISO(); $("#bkTravelers").value = 2; updateBookingSummary();
        break;
      }
      default: break;
    }
  }

  function resetInquiryForms() {
    const bf = $("#bookingForm"), hf = $("#hotelInquiryForm");
    if (bf) { bf.reset(); bf.classList.remove("was-validated"); $("#bookingResult").classList.add("d-none"); $("#bookingResult").innerHTML = ""; $("#bookingFormWrap").classList.remove("d-none"); $("#bkTravelers").value = 2; updateBookingSummary(); }
    if (hf) { hf.reset(); hf.classList.remove("was-validated"); $("#hiResult").classList.add("d-none"); $("#hiResult").innerHTML = ""; $("#hiFormWrap").classList.remove("d-none"); $("#hiGuests").value = 2; }
  }

  function resetDestinations() {
    ["destSearch", "destRegion", "destType", "destDuration", "destBudget"].forEach((id) => { $("#" + id).value = ""; });
    renderDestinations();
  }
  function resetHotels() {
    ["hotelSearch", "hotelRegion", "hotelType", "hotelBudget", "hotelVerify", "hotelRating", "hotelSort"].forEach((id) => { $("#" + id).value = ""; });
    $$("#hotelAmenities input").forEach((i) => { i.checked = false; });
    state.hotelLimit = 12;
    renderHotels();
  }

  function debounce(fn, ms = 180) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

  function wireEvents() {
    const $ = (s) => document.querySelector(s) || document.createElement("input"); // element may be on another page
    // one delegated handler for every data-action control, including re-rendered ones
    document.addEventListener("click", (e) => {
      const legal = e.target.closest("[data-legal]");
      if (legal) { renderLegal(legal.dataset.legal); return; }
      const save = e.target.closest("[data-save]");
      if (save) { e.preventDefault(); toggleSaved(save); return; }
      const btn = e.target.closest("[data-action]");
      if (btn) handleAction(btn, e);
    });
    document.addEventListener("bt:store", (e) => {
      const k = e.detail && e.detail.key;
      if (k === "destinations" || k === "stays") syncSaveButtons();
      if (k === "prefs") applyPreferences();
    });
    $("#plSave").addEventListener("click", savePlan);

    // never leave one traveler's typed details (or receipt) in the forms for the next person
    let formsOwner = (BT.auth.currentUser() || {}).id || null;
    document.addEventListener("bt:auth", (e) => {
      const { user, reason } = e.detail || {};
      if (reason === "signout" || (user && formsOwner && formsOwner !== user.id)) resetInquiryForms();
      if (user) formsOwner = user.id;
    });

    // keep filter forms from reloading the page on Enter
    ["destFilters", "pkgFilters", "hotelFilters"].forEach((id) => $("#" + id).addEventListener("submit", (e) => e.preventDefault()));

    // destinations
    const rd = debounce(renderDestinations);
    $("#destSearch").addEventListener("input", rd);
    ["destRegion", "destType", "destDuration", "destBudget"].forEach((id) => $("#" + id).addEventListener("change", renderDestinations));
    $("#destReset").addEventListener("click", resetDestinations);

    // packages
    const rp = debounce(renderPackages);
    ["pkgSearch", "pkgMinBudget", "pkgMaxBudget"].forEach((id) => $("#" + id).addEventListener("input", rp));
    ["pkgDuration", "pkgCategory", "pkgCity", "pkgDay", "pkgPriceType", "pkgSort"].forEach((id) => $("#" + id).addEventListener("change", renderPackages));
    $("#pkgAccommodation").addEventListener("change", (e) => {
      if (e.target.value === "custom" && state.accommodationPref === "hotel") setAccommodationPref("own");
      else if (e.target.value !== "custom" && state.accommodationPref !== "hotel" && e.target.value !== "") setAccommodationPref("hotel");
      renderPackages();
    });
    $("#pkgReset").addEventListener("click", () => resetPackageFilters());

    // hotels
    const rh = debounce(() => { state.hotelLimit = 12; renderHotels(); });
    ["hotelSearch", "hotelBudget"].forEach((id) => $("#" + id).addEventListener("input", rh));
    $("#hiProperty").addEventListener("change", syncHotelDestination);
    ["hotelRegion", "hotelType", "hotelVerify", "hotelRating", "hotelSort"].forEach((id) => $("#" + id).addEventListener("change", () => { state.hotelLimit = 12; renderHotels(); }));
    $("#hotelAmenities").addEventListener("change", () => { state.hotelLimit = 12; renderHotels(); });
    $("#hotelInquiryForm").addEventListener("submit", handleHotelInquiry);
    $("#hotelReset").addEventListener("click", resetHotels);
    $("#hotelMore").addEventListener("click", () => { state.hotelLimit += 12; renderHotels(); });
    $("#hotelModalAsk").addEventListener("click", () => askHotel(state.currentHotelId));

    // hero search
    $("#heroSearchForm").addEventListener("submit", handleHeroSearch);
    $("#hsAccommodation").addEventListener("change", (e) => setAccommodationPref(e.target.value));

    // planner
    $("#plDestination").addEventListener("change", () => { populatePlannerPackages(); renderPlannerSummary(); });
    ["plPackage", "plCity", "plDate", "plRoomSharing"].forEach((id) => $("#" + id).addEventListener("change", renderPlannerSummary));
    $("#plTravelers").addEventListener("input", renderPlannerSummary);
    $$('input[name="plCategory"]').forEach((r) => r.addEventListener("change", () => { state.travelerCategory = r.value; renderPlannerSummary(); }));
    $("#plannerForm").addEventListener("submit", (e) => { e.preventDefault(); renderPlannerSummary(); if (!$("#plPackage").value) { showToast("Select a package first.", "warning"); $("#plPackage").focus(); } else showToast("Estimate updated."); });
    $("#plReset").addEventListener("click", () => { resetPlanner(); showToast("Planner reset."); });
    $("#plContinue").addEventListener("click", () => {
      const date = $("#plDate").value;
      openBooking({ packageId: $("#plPackage").value, city: $("#plCity").value, date: date && date >= todayISO() ? date : "", travelers: $("#plTravelers").value, room: $("#plRoomSharing").value });
    });

    // accommodation radio groups (event delegation: they are rendered by JS)
    ["plAccommodation", "bkAccommodation"].forEach((id) => $("#" + id).addEventListener("change", (e) => { if (e.target.name) setAccommodationPref(e.target.value); }));

    // booking
    $("#bookingForm").addEventListener("submit", handleBookingSubmit);
    ["bkPackage", "bkCity"].forEach((id) => $("#" + id).addEventListener("change", updateBookingSummary));
    $("#bkTravelers").addEventListener("input", updateBookingSummary);
    $("#packageModalBook").addEventListener("click", () => openBooking({ packageId: state.currentPackageId, ...state.bookingContext }));
    $("#contactForm").addEventListener("submit", handleContactSubmit);
  }

  /* -------------------------------------------------------------------- init */
  /** Finish a search or button press that started on a different page. */
  function resumeFromOtherPage() {
    const take = (key) => { const v = sessionStorage.getItem(key); sessionStorage.removeItem(key); return v && JSON.parse(v); };
    const search = take("bt.search");
    if (search && document.getElementById("pkgGrid")) {
      const values = Object.fromEntries(search);
      applySearch((i) => ({ value: values[i] }));
      scrollToSection("packages");
    }
    const pending = take("bt.pending");
    if (pending) handleAction({ dataset: pending }, new Event("click"));
  }

  function init() {
    populateFilterSelects();
    populateHeroSearch();
    populateBookingSelects();
    renderAccommodationRadios("plAccommodation", "plAcc");
    renderAccommodationRadios("bkAccommodation", "bkAcc");
    renderStatic();
    renderPromotions();
    renderFeatured();
    renderDestinationCarousel();
    renderDestinations();
    renderPackages();
    renderGroupTable();
    renderHotels();
    renderDepartureBoard();
    renderContactInfo();
    populatePlannerPackages();
    $("#plRoomWrap")?.classList.toggle("d-none", state.accommodationPref !== "hotel");
    $("#bkRoomWrap").classList.toggle("d-none", state.accommodationPref !== "hotel");
    renderPlannerSummary();
    updateBookingSummary();
    wireEvents();
    initTooltips();
    applyPreferences();
    prefillProfile();
    resumeFromOtherPage();
  }

  // small API for the navigation and dashboard modules
  /** Re-open the form the visitor wanted once they have signed in. It is never submitted automatically. */
  function resume(action) {
    if (!action) return;
    if (action.kind === "booking") openBooking({ ...(action.ctx || {}) });
    else if (action.kind === "hotel" && action.id) askHotel(action.id, { keep: !!action.keep });
  }
  BT.ui = { showToast, setAccommodationPref, resume };

  BT.ready.then(init);        // after the catalogue and session are loaded (js/api.js)

  // small test surface for the QA script (does not affect the page)
  BT._test = { filterPackages, sortPackages, readPackageFilters, state };
})();
