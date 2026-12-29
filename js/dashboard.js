/* ==========================================================================
   BEYOND TRAVELS - "My Travel" dashboard
   Renders the dashboard sections from real data only: the site's own packages,
   destinations and hotels (data.js) plus what the signed-in user saved
   (store.js, from the backend). No bookings, statuses, reviews or statistics are invented, and
   empty sections show an honest empty state.
   ========================================================================== */
(function () {
  "use strict";
  const BT = (window.BT = window.BT || {});
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  const store = () => BT.store;
  const pkgById = (id) => BT.packages.find((p) => p.id === id) || null;
  const destById = (id) => BT.destinations.find((d) => d.id === id) || null;
  const hotelById = (id) => BT.hotels.find((h) => h.id === id) || null;
  const fmt = (n) => BT.pricing.formatPKR(n);
  const toast = (m, v) => BT.ui && BT.ui.showToast(m, v);
  const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const dateText = (iso) => {
    if (!iso) return "";
    const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  };

  /* ------------------------------------------------------------ fragments */
  const empty = (icon, title, text, actions = "") => `
    <div class="dash-empty">
      <i class="bi ${icon}" aria-hidden="true"></i>
      <h3 class="h6 fw-bold mb-1">${esc(title)}</h3>
      <p class="small text-muted mb-3">${esc(text)}</p>
      ${actions}
    </div>`;
  const panel = (title, body, { link = "", icon = "" } = {}) => `
    <section class="dash-panel" aria-label="${esc(title)}">
      <div class="dash-panel-head"><h2 class="h6 fw-bold mb-0">${icon ? `<i class="bi ${icon} me-2" aria-hidden="true"></i>` : ""}${esc(title)}</h2>${link}</div>
      ${body}
    </section>`;
  const pageHead = (title, lead) => `
    <header class="dash-page-head"><h1 class="h3 fw-bold" tabindex="-1">${esc(title)}</h1>${lead ? `<p class="text-muted mb-0">${esc(lead)}</p>` : ""}</header>
    ${store().persistent ? "" : `<div class="alert alert-warning small" role="note">Your browser is blocking local storage, so anything you save is kept only until you close this tab.</div>`}`;
 const goto = (hash, text, cls = "btn btn-sm btn-outline-emerald") => {
  const pages = {
    "#home": "/",
    "#destinations": "/destinations",
    "#packages": "/packages",
    "#hotels": "/hotels",
    "#planner": "/planner",
    "#about": "/about",
    "#contact": "/contact"
  };

  const href = pages[hash] || hash;

  return `<a class="${cls}" href="${href}">${text}</a>`;
};  
/* --- small cards --- */
  const destRow = (d) => `
    <li class="dash-row">
      <span><strong>${esc(d.name)}</strong><br><small class="text-muted">${esc(d.region)}</small></span>
      <button type="button" class="btn btn-sm btn-outline-emerald" data-action="view-destination" data-id="${esc(d.id)}">View</button>
    </li>`;
  const stayRow = (h) => `
    <li class="dash-row">
      <span><strong>${esc(h.name)}</strong><br><small class="text-muted">${esc(h.destination)} · ${esc(h.accommodationType)} · <span class="text-warning-emphasis">unverified</span></small></span>
      <button type="button" class="btn btn-sm btn-outline-emerald" data-action="view-hotel" data-id="${esc(h.id)}">View</button>
    </li>`;
  /** "12 Jun 2026 - 14 Jun 2026 · 2 guests" / "Departing 5 Jul 2026 · 4 travelers" for a recorded inquiry */
  function recTravel(r) {
    if (r.type === "hotel" && r.hotel) return `${dateText(r.hotel.checkIn)} to ${dateText(r.hotel.checkOut)} · ${plural(Number(r.hotel.guests) || 0, "guest")}`;
    if (r.tour) return `${r.tour.travelDate ? dateText(r.tour.travelDate) : "Date not chosen"} · ${plural(Number(r.tour.travelers) || 0, "traveler")}`;
    return "";
  }
  const inquiryRow = (q) => `
    <li class="dash-row">
      <span><strong>${esc(q.packageName || "Custom itinerary")}</strong><br><small class="text-muted">Prepared ${esc(dateText(q.createdAt))} · not sent</small></span>
      <a class="btn btn-sm btn-outline-emerald" href="#dashboard/inquiries">Open</a>
    </li>`;

  const recordRow = (r) => `
    <li class="dash-row">
      <span><strong>${esc(r.subject.name)}</strong><br><small class="text-muted">${esc(dateText(r.createdAt))} · ${esc(r.status)}</small></span>
      <a class="btn btn-sm btn-outline-emerald" href="#dashboard/inquiries">Open</a>
    </li>`;

  function planSummary(plan) {
    const pkg = pkgById(plan.packageId);
    const est = plan.estimate || {};
    const price = est.status === "estimate" ? `Estimate ${fmt(est.total)} (not a quote)` : "Custom quote needed";
    return { pkg, price };
  }

  /* ----------------------------------------------------------------- views */
  const views = {
    overview() {
      const s = store(), profile = s.profile(), prefs = s.prefs(), counts = s.counts();
      const plans = s.plans();
      const dests = s.list("destination").map(destById).filter(Boolean);
      const stays = s.list("stay").map(hotelById).filter(Boolean);
      const inquiries = s.inquiries();
      const upcoming = plans.filter((p) => p.date && p.date >= todayISO()).sort((a, b) => a.date.localeCompare(b.date));
      const latest = plans[0];
      const user = (BT.auth && BT.auth.currentUser()) || {};
      const name = (user.name || profile.name || "").trim();

      const tile = (n, label, id, icon) => `<a class="dash-tile" href="#dashboard/${id}"><i class="bi ${icon}" aria-hidden="true"></i><strong>${n}</strong><span>${label}</span></a>`;

      const start = panel("Start planning a trip", `
        <p class="small text-muted">Pick a destination, compare packages and see an estimate. Estimates are not quotes or bookings.</p>
        <div class="d-flex flex-wrap gap-2">
          <a class="btn btn-accent" href="#planner"><i class="bi bi-compass me-1" aria-hidden="true"></i>Plan Your Trip</a>
          <a class="btn btn-outline-emerald" href="#destinations">Explore destinations</a>
          <a class="btn btn-outline-emerald" href="#packages">Tour packages</a>
        </div>
        ${prefs.budgetMax ? `<button type="button" class="btn btn-link px-0 mt-2" data-action="apply-budget" data-max="${esc(prefs.budgetMax)}">Show packages up to ${esc(fmt(Number(prefs.budgetMax)))} per person</button>` : ""}`, { icon: "bi-signpost-split" });

      const cont = panel("Continue planning", latest ? (() => {
        const { pkg, price } = planSummary(latest);
        return `<p class="mb-1"><strong>${esc(pkg ? pkg.name : "Saved plan")}</strong></p>
          <p class="small text-muted mb-3">${plural(Number(latest.travelers) || 0, "traveler")}${latest.date ? " · " + esc(dateText(latest.date)) : ""} · ${esc(price)}</p>
          <button type="button" class="btn btn-emerald btn-sm" data-action="load-plan" data-id="${esc(latest.id)}">Open in planner</button>`;
      })() : empty("bi-pencil-square", "No saved plans yet", "Build an estimate in the planner and choose Save this plan to pick it up here later.", goto("#planner", "Open the planner")), { icon: "bi-arrow-repeat" });

      const savedD = panel("My saved destinations", dests.length
        ? `<ul class="dash-rows">${dests.slice(0, 4).map(destRow).join("")}</ul>`
        : empty("bi-heart", "No saved destinations yet", "Tap the heart on a destination to keep it here.", goto("#destinations", "Explore destinations")),
        { icon: "bi-heart", link: dests.length > 4 ? goto("#dashboard/saved-destinations", "See all") : "" });

      const savedS = panel("My saved stays", stays.length
        ? `<ul class="dash-rows">${stays.slice(0, 4).map(stayRow).join("")}</ul>`
        : empty("bi-bookmark-heart", "No saved stays yet", "Save properties from the directory to compare later.", goto("#hotels", "Browse stays")),
        { icon: "bi-bookmark-heart", link: stays.length > 4 ? goto("#dashboard/saved-stays", "See all") : "" });

      const recent = s.records().map(recordRow).concat(inquiries.map(inquiryRow));
      const inq = panel("Recent trip inquiries", recent.length
        ? `<ul class="dash-rows">${recent.slice(0, 3).join("")}</ul><p class="small text-muted mb-0 mt-2">An inquiry is not a confirmed booking.</p>`
        : empty("bi-chat-left-text", "No inquiries yet", "When you submit a booking inquiry, it is kept here.", goto("#planner", "Start an inquiry")),
        { icon: "bi-chat-left-text", link: recent.length > 3 ? goto("#dashboard/inquiries", "See all") : "" });

      const up = upcoming.length ? panel("Upcoming planned trips", `<ul class="dash-rows">${upcoming.slice(0, 3).map((p) => {
        const { pkg } = planSummary(p);
        return `<li class="dash-row"><span><strong>${esc(pkg ? pkg.name : "Saved plan")}</strong><br><small class="text-muted">${esc(dateText(p.date))} · planned, not booked</small></span>
          <button type="button" class="btn btn-sm btn-outline-emerald" data-action="load-plan" data-id="${esc(p.id)}">Open</button></li>`;
      }).join("")}</ul>`, { icon: "bi-calendar-event" }) : "";

      const quick = panel("Quick links", `<div class="dash-quick">
          <a href="#destinations"><i class="bi bi-geo-alt" aria-hidden="true"></i>Destinations</a>
          <a href="#packages"><i class="bi bi-backpack2" aria-hidden="true"></i>Tour Packages</a>
          <a href="#group-tours"><i class="bi bi-people" aria-hidden="true"></i>Weekly group tours</a>
          <a href="#hotels"><i class="bi bi-building" aria-hidden="true"></i>Hotels &amp; Stays</a>
        </div>`, { icon: "bi-lightning-charge" });

      return `
        ${pageHead(name ? `Welcome, ${name}` : "Welcome to My Travel", "Your saved destinations, stays, plans and inquiries live here, tied to your signed-in account. Inquiries are received by BEYOND TRAVELS; nothing is forwarded to hotels or tour operators automatically.")}
        <div class="dash-tiles mb-4">
          ${tile(counts.plans, "Saved plans", "trips", "bi-suitcase2")}
          ${tile(counts.destinations, "Saved destinations", "saved-destinations", "bi-heart")}
          ${tile(counts.stays, "Saved stays", "saved-stays", "bi-bookmark-heart")}
          ${tile(counts.inquiries, "Inquiries", "inquiries", "bi-chat-left-text")}
        </div>
        <div class="row g-3">
          <div class="col-12 col-xl-6">${start}</div>
          <div class="col-12 col-xl-6">${cont}</div>
          <div class="col-12 col-xl-6">${savedD}</div>
          <div class="col-12 col-xl-6">${savedS}</div>
          <div class="col-12 col-xl-6">${inq}</div>
          ${up ? `<div class="col-12 col-xl-6">${up}</div>` : ""}
          <div class="col-12 ${up ? "" : "col-xl-6"}">${quick}</div>
        </div>`;
    },

    trips() {
      const plans = store().plans();
      const list = plans.map((p) => {
        const { pkg, price } = planSummary(p);
        const acc = (BT.accommodationOptions.find((o) => o.value === p.accommodation) || {}).title || "";
        return `
        <article class="dash-card">
          <div class="d-flex flex-wrap justify-content-between gap-2 mb-2">
            <h3 class="h6 fw-bold mb-0">${esc(pkg ? pkg.name : "Saved plan (package no longer listed)")}</h3>
            <span class="chip chip-sage">Planned · not booked</span>
          </div>
          <dl class="dash-dl">
            ${pkg ? `<div><dt>Duration</dt><dd>${esc(plural(pkg.durationDays, "day"))}</dd></div>` : ""}
            <div><dt>Travelers</dt><dd>${esc(plural(Number(p.travelers) || 0, "traveler"))}${p.category === "couple" ? " (couples)" : ""}</dd></div>
            ${p.city ? `<div><dt>Departure city</dt><dd>${esc(p.city)}</dd></div>` : ""}
            <div><dt>Preferred date</dt><dd>${p.date ? esc(dateText(p.date)) : "Not chosen"}</dd></div>
            ${acc ? `<div><dt>Accommodation</dt><dd>${esc(acc)}</dd></div>` : ""}
            <div><dt>Price</dt><dd>${esc(price)}</dd></div>
          </dl>
          <p class="small text-muted mb-3">Saved ${esc(dateText(p.createdAt))}. Prices are estimates from the supplied package data and may change.</p>
          <div class="d-flex flex-wrap gap-2">
            <button type="button" class="btn btn-sm btn-emerald" data-action="load-plan" data-id="${esc(p.id)}">Open in planner</button>
            <button type="button" class="btn btn-sm btn-outline-emerald" data-action="book-plan" data-id="${esc(p.id)}">Prepare inquiry</button>
            ${pkg ? `<button type="button" class="btn btn-sm btn-outline-emerald" data-action="view-package" data-id="${esc(pkg.id)}">Package details</button>` : ""}
            <button type="button" class="btn btn-sm btn-outline-danger" data-dash="remove-plan" data-id="${esc(p.id)}"><i class="bi bi-trash3 me-1" aria-hidden="true"></i>Remove</button>
          </div>
        </article>`;
      }).join("");
      return `${pageHead("My Trips", "Plans you saved from the trip planner. They are estimates and drafts, not confirmed bookings.")}
        ${plans.length ? `<div class="dash-cards">${list}</div>` : empty("bi-suitcase2", "No saved trips yet", "Use the planner, then choose Save this plan.", goto("#planner", "Plan Your Trip", "btn btn-accent"))}`;
    },

    itineraries() {
      const plans = store().plans();
      const list = plans.map((p) => {
        const pkg = pkgById(p.packageId);
        if (!pkg) return "";
        const deps = pkg.departureSchedule.length
          ? `<ul class="detail-list">${pkg.departureSchedule.map((d) => `<li>${esc(d.city ? d.city + ": " : "")}${esc(d.days.join(" & "))} ${esc(d.time)}${d.city ? "" : " (departure city to be confirmed)"}</li>`).join("")}</ul>`
          : `<p class="small mb-2">Contact for details.</p>`;
        return `
        <article class="dash-card">
          <h3 class="h6 fw-bold">${esc(pkg.name)} <small class="text-muted fw-normal">· ${esc(plural(pkg.durationDays, "day"))}</small></h3>
          <p class="small fw-semibold mb-1">Places on this tour</p>
          <div class="dep-list mb-3">${pkg.attractions.map((a) => `<span class="chip">${esc(a)}</span>`).join("")}</div>
          <p class="small fw-semibold mb-1">Listed departures</p>
          ${deps}
          <p class="small text-muted">A day-by-day schedule has not been supplied for this package. Ask the operator to confirm it before you book.</p>
          <button type="button" class="btn btn-sm btn-outline-emerald" data-action="view-package" data-id="${esc(pkg.id)}">Package details</button>
        </article>`;
      }).join("");
      return `${pageHead("My Itineraries", "The places and listed departures for the tours in your saved plans.")}
        ${list.trim() ? `<div class="dash-cards">${list}</div>` : empty("bi-map", "No itineraries yet", "Itineraries appear here for the tours you save from the planner.", goto("#packages", "Browse tour packages"))}`;
    },

    "saved-destinations"() {
      const dests = store().list("destination").map(destById).filter(Boolean);
      return `${pageHead("Saved Destinations", "Places you marked with the heart.")}
        ${dests.length ? `<div class="dash-cards">${dests.map((d) => `
          <article class="dash-card">
            <h3 class="h6 fw-bold mb-0">${esc(d.name)}</h3>
            <p class="small text-muted mb-2">${esc(d.region)}</p>
            <p class="small">${esc(d.description)}</p>
            <div class="d-flex flex-wrap gap-2">
              <button type="button" class="btn btn-sm btn-emerald" data-action="view-destination" data-id="${esc(d.id)}">View details</button>
              <button type="button" class="btn btn-sm btn-outline-emerald" data-action="plan-destination" data-id="${esc(d.id)}">Plan a trip here</button>
              <button type="button" class="btn btn-sm btn-outline-danger" data-dash="remove-destination" data-id="${esc(d.id)}"><i class="bi bi-heartbreak me-1" aria-hidden="true"></i>Remove</button>
            </div>
          </article>`).join("")}</div>`
        : empty("bi-heart", "No saved destinations yet", "Tap the heart on any destination card to save it.", goto("#destinations", "Explore destinations", "btn btn-accent"))}`;
    },

    "saved-stays"() {
      const stays = store().list("stay").map(hotelById).filter(Boolean);
      return `${pageHead("Saved Hotels & Stays", "Properties you saved. Listings are unverified: confirm rates and availability with the property.")}
        ${stays.length ? `<div class="dash-cards">${stays.map((h) => `
          <article class="dash-card">
            <div class="d-flex flex-wrap gap-1 mb-2"><span class="chip chip-dark">${esc(h.accommodationType)}</span><span class="chip chip-warn"><i class="bi bi-patch-question" aria-hidden="true"></i>Unverified</span></div>
            <h3 class="h6 fw-bold mb-0">${esc(h.name)}</h3>
            <p class="small text-muted mb-2">${esc(h.destination)}</p>
            <p class="small">Contact the property for rates and availability. This site does not check live availability.</p>
            <div class="d-flex flex-wrap gap-2">
              <button type="button" class="btn btn-sm btn-emerald" data-action="view-hotel" data-id="${esc(h.id)}">View details</button>
              <button type="button" class="btn btn-sm btn-outline-emerald" data-action="ask-hotel" data-id="${esc(h.id)}">Ask About Availability</button>
              <button type="button" class="btn btn-sm btn-outline-danger" data-dash="remove-stay" data-id="${esc(h.id)}"><i class="bi bi-trash3 me-1" aria-hidden="true"></i>Remove</button>
            </div>
          </article>`).join("")}</div>`
        : empty("bi-bookmark-heart", "No saved stays yet", "Use the bookmark on a stay to keep it here.", goto("#hotels", "Browse hotels & stays", "btn btn-accent"))}`;
    },

    inquiries() {
      const recs = store().records();
      const list = store().inquiries();
      const cfg = BT.config.contact;
      const I = BT.inquiries;
      const dests = [...new Set(recs.map((r) => r.subject.destination))].sort();
      const statuses = [...new Set(recs.map((r) => r.status))].sort();
      const table = recs.length ? `
        <form class="filter-bar mb-3" id="dqFilters" role="search" aria-label="Filter inquiries" onsubmit="return false">
          <div class="row g-2 align-items-end">
            <div class="col-12 col-md-4"><label class="form-label" for="dqSearch">Search</label><input id="dqSearch" data-dq type="search" class="form-control" placeholder="Reference, traveler or property"></div>
            <div class="col-6 col-md-2"><label class="form-label" for="dqType">Type</label><select id="dqType" data-dq class="form-select"><option value="">All</option><option value="hotel">Hotel</option><option value="tour">Tour</option></select></div>
            <div class="col-6 col-md-3"><label class="form-label" for="dqStatus">Status</label><select id="dqStatus" data-dq class="form-select"><option value="">All</option>${statuses.map((x) => `<option>${esc(x)}</option>`).join("")}</select></div>
            <div class="col-6 col-md-3"><label class="form-label" for="dqDest">Destination</label><select id="dqDest" data-dq class="form-select"><option value="">All</option>${dests.map((x) => `<option>${esc(x)}</option>`).join("")}</select></div>
            <div class="col-6 col-md-3"><label class="form-label" for="dqFrom">Submitted on/after</label><input id="dqFrom" data-dq type="date" class="form-control"></div>
          </div>
        </form>
        <p class="small text-muted" id="dqCount" role="status" aria-live="polite">Showing ${recs.length} of ${recs.length}</p>
        <div class="table-responsive dash-panel p-0"><table class="table table-hover align-middle mb-0 inq-table">
          <thead><tr><th>Reference</th><th>Type</th><th>Traveler</th><th>Property / package</th><th>Submitted</th><th>Inquiry status</th><th>Delivery</th><th>Price status</th><th class="text-end">Actions</th></tr></thead>
          <tbody>${recs.map((r) => `
            <tr data-dq-row data-type="${esc(r.type)}" data-status="${esc(r.status)}" data-dest="${esc(r.subject.destination)}" data-date="${esc(r.createdAt.slice(0, 10))}" data-hay="${esc((r.ref + " " + r.traveler.name + " " + r.subject.name).toLowerCase())}">
              <td class="text-nowrap"><strong class="inq-ref">${esc(r.ref)}</strong></td>
              <td>${esc(r.type === "hotel" ? "Hotel" : "Tour")}</td>
              <td>${esc(r.traveler.name)}</td>
              <td>${esc(r.subject.name)}<br><small class="text-muted">${esc(r.subject.destination)}</small><br><small class="text-muted">${esc(recTravel(r))}</small></td>
              <td>${esc(I.dateText(r.createdAt))}</td>
              <td><span class="chip ${I.chipClass(r.status)}">${esc(r.status)}</span></td>
              <td class="small">${esc(r.deliveryStatus)}</td>
              <td class="small">${esc(r.price ? r.price.status : "N/A")}${r.price && r.price.total != null ? `<br><strong>${esc(fmt(r.price.total))}</strong>` : ""}</td>
              <td class="text-end">
                <button type="button" class="btn btn-sm btn-outline-emerald" data-inq="details" data-ref="${esc(r.ref)}">View Details</button>
                <button type="button" class="btn btn-sm btn-emerald" data-inq="pdf" data-ref="${esc(r.ref)}" aria-label="Download PDF receipt for ${esc(r.ref)}"><i class="bi bi-file-earmark-pdf" aria-hidden="true"></i> PDF</button>
                <button type="button" class="btn btn-sm btn-outline-danger" data-dash="remove-record" data-id="${esc(r.ref)}" aria-label="Delete inquiry ${esc(r.ref)}"><i class="bi bi-trash3" aria-hidden="true"></i></button>
              </td>
            </tr>`).join("")}</tbody></table></div>
        <div id="dqEmpty" class="small text-muted mt-3 d-none">No inquiries match these filters.</div>`
        : empty("bi-chat-left-text", "No inquiries yet", "After you submit a hotel availability inquiry or a tour inquiry, it is recorded here with a reference number and a PDF receipt.", goto("#hotels", "Browse stays", "btn btn-accent"));
      const legacy = list.length ? `<h2 class="h6 fw-bold mt-4">Earlier prepared inquiries (not recorded)</h2><div class="dash-cards">${list.map((q) => `
          <article class="dash-card">
            <div class="d-flex flex-wrap justify-content-between gap-2 mb-1">
              <h3 class="h6 fw-bold mb-0">${esc(q.packageName || "Custom itinerary")}</h3>
              <span class="chip chip-muted">Prepared ${esc(dateText(q.createdAt))} · not sent</span>
            </div>
            <details class="mb-3"><summary class="small fw-semibold">Show inquiry details</summary>
              <dl class="dash-dl mt-2">${(q.rows || []).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
            </details>
            <div class="d-flex flex-wrap gap-2">
              <button type="button" class="btn btn-sm btn-emerald" data-dash="copy-inquiry" data-id="${esc(q.id)}"><i class="bi bi-clipboard me-1" aria-hidden="true"></i>Copy text</button>
              <button type="button" class="btn btn-sm btn-outline-danger" data-dash="remove-inquiry" data-id="${esc(q.id)}"><i class="bi bi-trash3 me-1" aria-hidden="true"></i>Delete</button>
            </div>
          </article>`).join("")}</div>` : "";
      return `${pageHead("My Bookings & Inquiries", "Hotel and tour inquiries submitted from your account.")}
        <div class="alert alert-info small" role="note">Inquiries are saved to your account and received by BEYOND TRAVELS. The status column shows the latest update. Submitted inquiries are not confirmed bookings.</div>
        ${table}${legacy}`;
    },

    preferences() {
      const p = store().prefs();
      const cities = BT.config.departureCities;
      return `${pageHead("Travel Preferences", "Defaults used to pre-fill the search, planner and inquiry forms.")}
        <form id="dashPrefsForm" class="dash-panel" novalidate>
          <div class="row g-3">
            <div class="col-md-6"><label class="form-label" for="prefCity">Usual departure city</label>
              <select id="prefCity" class="form-select"><option value="">No preference</option>${cities.map((c) => `<option value="${esc(c)}" ${p.departureCity === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
            <div class="col-md-6"><label class="form-label" for="prefTravelers">Usual number of travelers</label>
              <input id="prefTravelers" type="number" min="1" max="${BT.config.maxTravelers}" inputmode="numeric" class="form-control" value="${esc(p.travelers || "")}" placeholder="e.g. 2"><div class="invalid-feedback">Enter a whole number from 1 to ${BT.config.maxTravelers}.</div></div>
            <div class="col-md-6"><label class="form-label" for="prefAcc">Accommodation preference</label>
              <select id="prefAcc" class="form-select"><option value="">No preference</option>${BT.accommodationOptions.map((o) => `<option value="${o.value}" ${p.accommodation === o.value ? "selected" : ""}>${esc(o.title)}</option>`).join("")}</select></div>
            <div class="col-md-6"><label class="form-label" for="prefBudget">Budget per person (PKR, optional)</label>
              <input id="prefBudget" type="number" min="1000" step="500" inputmode="numeric" class="form-control" value="${esc(p.budgetMax || "")}" placeholder="e.g. 30000"><div class="invalid-feedback">Enter an amount of at least 1,000.</div>
              <div class="form-text">Used for a quick "packages within budget" shortcut. It never changes prices.</div></div>
            <div class="col-12 d-flex flex-wrap gap-2"><button type="submit" class="btn btn-emerald">Save preferences</button><button type="button" class="btn btn-outline-secondary" data-dash="clear-prefs">Clear preferences</button></div>
          </div>
        </form>`;
    },

    help() {
      const c = BT.config.contact;
      const items = [];
      if (c.email) items.push(`<li><i class="bi bi-envelope" aria-hidden="true"></i><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>`);
      if (c.phone) items.push(`<li><i class="bi bi-telephone" aria-hidden="true"></i><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></li>`);
      if (c.whatsapp) items.push(`<li><i class="bi bi-whatsapp" aria-hidden="true"></i><a href="https://wa.me/${esc(c.whatsapp.replace(/\D/g, ""))}" target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a></li>`);
      return `${pageHead("Help & FAQs", "Answers to common questions about packages, hotels and pricing.")}
        <div class="accordion bt-accordion mb-4" id="dashFaq">${BT.faqs.map((f, i) => `
          <div class="accordion-item"><h2 class="accordion-header"><button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#dfaq${i}" aria-expanded="false" aria-controls="dfaq${i}">${esc(f.q)}</button></h2>
          <div id="dfaq${i}" class="accordion-collapse collapse" data-bs-parent="#dashFaq"><div class="accordion-body">${esc(f.a)}</div></div></div>`).join("")}</div>
        ${panel("Still need help?", `${items.length ? `<ul class="contact-list list-unstyled mb-3">${items.join("")}</ul>` : `<p class="small text-muted">Verified phone, email and WhatsApp details haven't been published yet. Use the contact form instead.</p>`}
          <a class="btn btn-emerald" href="#contact"><i class="bi bi-send me-1" aria-hidden="true"></i>Go to the contact form</a>`, { icon: "bi-life-preserver" })}`;
    },

    profile() {
      const p = store().profile();
      return `${pageHead("My Profile", "Your account details. Name and phone are used to pre-fill inquiry forms.")}
        <form id="dashProfileForm" class="dash-panel" novalidate>
          <div class="row g-3">
            <div class="col-md-6"><label class="form-label" for="prName">Full name</label><input id="prName" class="form-control" autocomplete="name" value="${esc(p.name || "")}"></div>
            <div class="col-md-6"><label class="form-label" for="prEmail">Email address</label><input id="prEmail" type="email" class="form-control" autocomplete="email" value="${esc((BT.auth.currentUser() || {}).email || p.email || "")}" readonly aria-describedby="prEmailHelp"><div class="form-text" id="prEmailHelp">This is your sign-in email and cannot be changed here.</div></div>
            <div class="col-md-6"><label class="form-label" for="prPhone">Phone or WhatsApp</label><input id="prPhone" type="tel" class="form-control" autocomplete="tel" value="${esc(p.phone || "")}"><div class="invalid-feedback">Enter a valid phone number (7-15 digits).</div></div>
            <div class="col-12 d-flex flex-wrap gap-2"><button type="submit" class="btn btn-emerald">Save profile</button><button type="button" class="btn btn-outline-secondary" data-dash="clear-profile">Clear phone</button></div>
          </div>
        </form>`;
    },

    settings() {
      const c = store().counts();
      const row = (label, n, what) => `<li class="dash-row"><span><strong>${label}</strong><br><small class="text-muted">${plural(n, "item")} saved</small></span>
        <button type="button" class="btn btn-sm btn-outline-danger" data-dash="clear" data-what="${what}" ${n ? "" : "disabled"}>Clear</button></li>`;
      return `${pageHead("Settings", "Manage the data saved in your account.")}
        ${panel("Saved data in your account", `
          <p class="small text-muted">Stored in your BEYOND TRAVELS account, so it is available wherever you sign in.</p>
          <ul class="dash-rows">
            ${row("Saved destinations", c.destinations, "destinations")}
            ${row("Saved stays", c.stays, "stays")}
            ${row("Saved trip plans", c.plans, "plans")}
            ${row("Prepared inquiries", c.inquiries, "inquiries")}
          </ul>
          <button type="button" class="btn btn-danger mt-3" data-dash="clear" data-what="all"><i class="bi bi-trash3 me-1" aria-hidden="true"></i>Clear everything, including profile and preferences</button>`, { icon: "bi-hdd" })}
        <div class="mt-3">${panel("Your account", `<p class="small text-muted">Signed in as <strong>${esc((BT.auth.currentUser() || {}).email || "")}</strong>. Signing out ends your session only: your saved bookings, inquiries and plans stay in your account for the next time you sign in.</p>
          <a class="btn btn-outline-emerald me-2" href="#home"><i class="bi bi-arrow-left me-1" aria-hidden="true"></i>Back to website</a>
          <button type="button" class="btn btn-emerald" data-auth="signout"><i class="bi bi-box-arrow-right me-1" aria-hidden="true"></i>Sign Out</button>`, { icon: "bi-shield-check" })}</div>`;
    }
  };

  /* ---------------------------------------------------------------- engine */
  const Dashboard = {
    current: "overview",
    render(section) {
      if (!BT.auth || !BT.auth.isSignedIn()) { $("#dashMain").innerHTML = ""; return; }     // never render private data when signed out
      this.current = views[section] ? section : "overview";
      $("#dashMain").innerHTML = `<div class="dash-view">${views[this.current]()}</div>`;
    },
    refresh() {
      if (BT.router && BT.router.isDashboard()) {
        const y = window.scrollY;
        this.render(this.current);
        window.scrollTo(0, y);
      }
    },
    focusHeading() { const h = $("#dashMain h1"); if (h) h.focus({ preventScroll: true }); }
  };
  BT.dashboard = Dashboard;

  function validateTravelers(input) {
    if (input.value === "") { input.setCustomValidity(""); return true; }
    const n = Number(input.value), ok = Number.isInteger(n) && n >= 1 && n <= BT.config.maxTravelers;
    input.setCustomValidity(ok ? "" : "invalid"); return ok;
  }

  function wire() {
    const main = $("#dashMain");
    main.addEventListener("click", (e) => {
      const b = e.target.closest("[data-dash]");
      if (!b) return;
      const s = store(), { dash: act, id, what } = b.dataset;
      switch (act) {
        case "remove-destination": s.remove("destination", id); toast("Removed from saved destinations."); Dashboard.focusHeading(); break;
        case "remove-stay": s.remove("stay", id); toast("Removed from saved stays."); Dashboard.focusHeading(); break;
        case "remove-plan": s.removePlan(id); toast("Saved plan removed."); Dashboard.focusHeading(); break;
        case "remove-record": if (window.confirm("Delete this inquiry? Its PDF can no longer be regenerated.")) { s.removeRecord(id); toast("Inquiry deleted."); Dashboard.focusHeading(); } break;
        case "remove-inquiry": s.removeInquiry(id); toast("Inquiry deleted from this device."); Dashboard.focusHeading(); break;
        case "copy-inquiry": {
          const q = s.inquiries().find((x) => x.id === id);
          if (q && navigator.clipboard) navigator.clipboard.writeText(q.text || "").then(() => toast("Inquiry text copied."), () => toast("Copy isn't available in this browser.", "warning"));
          else toast("Copy isn't available in this browser.", "warning");
          break;
        }
        case "clear-prefs": s.setPrefs({}).then(() => { toast("Preferences cleared."); Dashboard.refresh(); }, (err) => toast(err.message, "warning")); break;
        case "clear-profile": s.setProfile({ phone: "" }).then(() => { toast("Phone cleared."); Dashboard.refresh(); }, (err) => toast(err.message, "warning")); break;
        case "clear": {
          const label = what === "all" ? "all saved data in your account" : `your ${what}`;
          if (window.confirm(`Clear ${label}? This cannot be undone.`)) { s.clear(what); toast("Cleared."); }
          break;
        }
        default: break;
      }
    });

    const applyDq = () => {
      const v = (id) => ($("#" + id) ? $("#" + id).value : "");
      const q = v("dqSearch").trim().toLowerCase(), type = v("dqType"), st = v("dqStatus"), de = v("dqDest"), from = v("dqFrom");
      let shown = 0, total = 0;
      main.querySelectorAll("[data-dq-row]").forEach((tr) => {
        total++;
        const ok = (!q || tr.dataset.hay.includes(q)) && (!type || tr.dataset.type === type) && (!st || tr.dataset.status === st) && (!de || tr.dataset.dest === de) && (!from || tr.dataset.date >= from);
        tr.hidden = !ok; if (ok) shown++;
      });
      const c = $("#dqCount"); if (c) c.textContent = `Showing ${shown} of ${total}`;
      const e = $("#dqEmpty"); if (e) e.classList.toggle("d-none", shown > 0);
    };
    main.addEventListener("input", (e) => { if (e.target.matches("[data-dq]")) applyDq(); });
    main.addEventListener("change", (e) => { if (e.target.matches("[data-dq]")) applyDq(); });

    main.addEventListener("submit", (e) => {
      const form = e.target;
      if (form.id === "dashPrefsForm") {
        e.preventDefault();
        const t = $("#prefTravelers", form), bud = $("#prefBudget", form);
        const okT = validateTravelers(t);
        const okB = bud.value === "" || Number(bud.value) >= 1000;
        bud.setCustomValidity(okB ? "" : "invalid");
        form.classList.add("was-validated");
        if (!okT || !okB) { (okT ? bud : t).focus(); return; }
        store().setPrefs({
          departureCity: $("#prefCity", form).value || undefined,
          travelers: t.value ? Number(t.value) : undefined,
          accommodation: $("#prefAcc", form).value || undefined,
          budgetMax: bud.value ? Number(bud.value) : undefined
        }).then(() => toast("Preferences saved."), (err) => toast(err.message, "warning"));
      } else if (form.id === "dashProfileForm") {
        e.preventDefault();
        const email = $("#prEmail", form), phone = $("#prPhone", form);
        email.setCustomValidity(!email.value.trim() || EMAIL_RE.test(email.value.trim()) ? "" : "invalid");
        const digits = phone.value.replace(/\D/g, "");
        phone.setCustomValidity(!phone.value.trim() || (/^\+?[0-9\s\-().]+$/.test(phone.value.trim()) && digits.length >= 7 && digits.length <= 15) ? "" : "invalid");
        form.classList.add("was-validated");
        if (!form.checkValidity()) { const first = form.querySelector(":invalid"); if (first) first.focus(); return; }
        store().setProfile({ name: $("#prName", form).value.trim(), email: email.value.trim(), phone: phone.value.trim() })
          .then(() => toast("Profile saved."), (err) => toast(err.message, "warning"));
      }
    });

    // pick up changes made elsewhere (for example an inquiry status set by an administrator)
    window.addEventListener("hashchange", () => { if (location.hash.startsWith("#dashboard")) store().load(); });

    // re-render the visible section whenever saved data changes
    document.addEventListener("bt:store", (e) => {
      const k = e.detail && e.detail.key;
      if (k === "ui") return;
      // never redraw a form while the visitor may be typing in it (background refreshes would wipe it)
      if (Dashboard.current === "preferences" || Dashboard.current === "profile") return;
      Dashboard.refresh();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire); else wire();
})();
