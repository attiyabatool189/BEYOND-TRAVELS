/* ==========================================================================
   BEYOND TRAVELS - inquiry system
   - Sends every hotel / tour inquiry to the backend (POST /api/inquiries), which
     creates the reference number (HTL-YYYY-XXXXXX / TRP-YYYY-XXXXXX), calculates
     the estimate and saves it in MongoDB
   - Builds the confirmation screens, a print view and a real A4 PDF receipt
     (jsPDF, bundled in js/vendor/, generated from the saved record)
   ========================================================================== */
(function () {
  "use strict";
  const BT = (window.BT = window.BT || {});
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (s, r = document) => r.querySelector(s);
  const toast = (m, v) => BT.ui && BT.ui.showToast && BT.ui.showToast(m, v);
  const fmtPKR = (n) => BT.pricing.formatPKR(n);

  /* ------------------------------------------------------------ constants */
  /* set by the operator through the admin API */
  const STATUS = { PENDING: "Pending", REVIEW: "Under Review", RESPONDED: "Responded", ACCEPTED: "Accepted", REJECTED: "Rejected", CANCELLED: "Cancelled" };
  const chipClass = (status) => (status === STATUS.ACCEPTED ? "chip-sage" : status === STATUS.REJECTED || status === STATUS.CANCELLED ? "chip-warn" : "chip-teal");
  const PRICE = {
    ESTIMATE: "Estimated — Not Confirmed",
    CUSTOM: "Custom Quote Required",
    CONFIRMED: "Price Confirmed"
  };
  const TYPE_LABEL = { hotel: "Hotel Inquiry", tour: "Tour Package Inquiry" };
  const DISCLAIMER = "This document confirms the recorded inquiry submission only. It is not a hotel reservation confirmation, confirmed tour booking, payment receipt, or price guarantee unless explicitly marked and supported by actual transaction records.";
  const TAGLINE = "BEYOND TRAVELS — Discover, Compare and Plan Your Journey.";

  const store = () => BT.store;

  /* ------------------------------------------------------------ formatting */
  const dateText = (iso) => {
    if (!iso) return "-";
    const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
    return Number.isNaN(d.getTime()) ? "-" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  };
  const stampText = (iso) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + ", " +
      d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true }).toUpperCase();
  };

  const fileName = (rec) => `BEYOND-${rec.type === "hotel" ? "Hotel" : "Tour"}-Inquiry-${rec.ref}.pdf`;

  /* ---------------------------------------------------------- record content */
  /** Structured sections used by the screen, print view and PDF, so all three always agree. */
  function sections(rec) {
    const t = rec.traveler;
    const out = [{ title: "Traveler details", rows: [["Name", t.name], ["Email", t.email], ["Phone / WhatsApp", t.phone]] }];
    if (rec.type === "hotel") {
      const h = rec.hotel;
      out.push({ title: "Stay details", rows: [
        ["Property", rec.subject.name], ["Destination", rec.subject.destination],
        ["Check-in", dateText(h.checkIn)], ["Check-out", dateText(h.checkOut)],
        ["Guests", String(h.guests)], ["Room preferences", h.roomPrefs || "-"],
        ["Additional requirements", h.requirements || "-"]
      ] });
    } else {
      const o = rec.tour, p = rec.price;
      out.push({ title: "Trip details", rows: [
        ["Tour package", rec.subject.name], ["Destination", rec.subject.destination],
        ["Departure city", o.departureCity], ["Preferred travel date", dateText(o.travelDate)],
        ["Travelers", String(o.travelers)], ["Accommodation preference", o.accommodation],
        ["Room-sharing preference", o.roomSharing || "-"],
        ["Optional services", o.services.length ? o.services.join(", ") : "None selected"],
        ["Additional requirements", o.requirements || "-"], ["Questions for the operator", o.questions || "-"]
      ] });
      const priceRows = [["Price status", p.status]];
      if (p.total != null) {
        priceRows.push(["Rate basis", p.rateLabel || "-"]);
        if (p.perPerson != null) priceRows.push(["Price per person", fmtPKR(p.perPerson)]);
        priceRows.push(["Estimated group total", fmtPKR(p.total)]);
      } else priceRows.push(["Estimated price", "Not available. " + (p.note || "A custom quote is required.")]);
      priceRows.push(["Note", "An estimate is not a quote, payment receipt or confirmed price."]);
      out.push({ title: "Price estimate (shown at submission)", rows: priceRows });
    }
    out.push({ title: "Inquiry status", rows: [
      ["Reference number", rec.ref], ["Submitted", stampText(rec.createdAt)],
      ...(rec.account ? [["Account", rec.account.email]] : []),
      ["Inquiry status", rec.status], ["Delivery status", rec.deliveryStatus]
    ] });
    return out;
  }
  const dlHtml = (rows) => `<dl class="row small mb-0">${rows.map(([k, v]) => `<dt class="col-sm-4">${esc(k)}</dt><dd class="col-sm-8">${esc(v)}</dd>`).join("")}</dl>`;

  const demoLabel = () => "Demo listing — this is not a real property.";

  /* ------------------------------------------------------------ submitting */
  let lastDraft = "", lastRequestId = "";
  const newRequestId = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);

  /** Saves the inquiry on the server and returns the stored record. */
  async function submit(draft) {
    const { type, traveler, subject, hotel, tour } = draft;
    const body = { type, traveler, subjectId: subject.id, hotel, tour };
    // retrying the same form after a lost connection reuses the id, so it is stored only once
    const signature = JSON.stringify(body);
    if (signature !== lastDraft) { lastDraft = signature; lastRequestId = newRequestId(); }
    const { inquiry } = await BT.api("/inquiries", { method: "POST", body: { ...body, requestId: lastRequestId } });
    lastDraft = "";
    return store().saveRecord(inquiry);
  }

  /* ------------------------------------------------------ confirmation UI */
  const act = (kind, rec, label, cls, icon, extra = "") =>
    `<button type="button" class="btn ${cls}" data-inq="${kind}" data-ref="${esc(rec.ref)}" ${extra}><i class="bi ${icon} me-2" aria-hidden="true"></i>${label}</button>`;

  function outcomeHtml(rec, { compact = false } = {}) {
    const hotel = rec.type === "hotel";
    const head = hotel ? "Hotel Inquiry Submitted Successfully!" : "Your Trip Inquiry Has Been Submitted!";
    const msg = `BEYOND TRAVELS has received your ${hotel ? "accommodation" : "trip"} inquiry. This is not a confirmation of availability, a booking or a price.`;
    const banner = `<div class="alert alert-warning small" role="note">${rec.subject.isDemo ? `<strong>${esc(demoLabel(rec))}</strong> ` : ""}Your inquiry has not been forwarded to ${hotel ? "the hotel" : "a tour operator"} automatically. ${hotel ? "Rates and availability are not confirmed and no room is reserved." : "No price or booking is confirmed."}</div>`;
    const chipCls = chipClass(rec.status);
    return `
      <div class="inq-result" data-inq-host>
        ${compact ? `<p class="mb-3"><span class="inq-ref">${esc(rec.ref)}</span> <span class="chip ${chipCls}">${esc(rec.status)}</span></p>` : `<div class="text-center mb-3">
          <div class="inq-tick" aria-hidden="true"><i class="bi bi-check2-circle"></i></div>
          <h3 class="h4 fw-bold mb-1">${esc(head)}</h3>
          <p class="text-muted mb-2">${esc(msg)}</p>
          <p class="mb-0"><span class="inq-ref">${esc(rec.ref)}</span> <span class="chip ${chipCls}">${esc(rec.status)}</span></p>
        </div>`}
        ${banner}
        ${sections(rec).map((s) => `<h4 class="h6 fw-bold text-emerald mt-3 mb-2">${esc(s.title)}</h4>${dlHtml(s.rows)}`).join("")}
        <p class="small text-muted mt-3">${esc(DISCLAIMER)}</p>
        <div class="d-flex flex-wrap gap-2 mt-3">
          ${act("pdf", rec, "Download PDF Receipt", "btn-emerald", "bi-file-earmark-pdf")}
          ${act("print", rec, "Print Receipt", "btn-outline-emerald", "bi-printer")}
          ${act("dashboard", rec, hotel ? "View My Inquiries" : "View Inquiry Details", "btn-outline-emerald", "bi-list-check")}
          ${act("goto", rec, hotel ? "Explore More Hotels" : "Back to Tour Packages", "btn-outline-secondary", hotel ? "bi-buildings" : "bi-backpack2", `data-target="${hotel ? "hotels" : "packages"}"`)}
        </div>
        <div class="small text-danger mt-2" data-inq-error role="alert"></div>
      </div>`;
  }

  /* ---------------------------------------------------------------- print */
  function printHtml(rec) {
    return `
      <div class="pr-head"><div><strong class="pr-brand">BEYOND TRAVELS</strong><div>Discover, Compare and Plan Your Journey</div></div>
        <div class="text-end"><strong>${esc(TYPE_LABEL[rec.type])} Receipt</strong><div>${esc(rec.ref)}</div><div>${esc(stampText(rec.createdAt))}</div></div></div>
      ${sections(rec).map((s) => `<h2 class="pr-h">${esc(s.title)}</h2><table class="pr-t">${s.rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table>`).join("")}
      ${rec.subject.isDemo ? `<p class="pr-demo">${esc(demoLabel(rec))}</p>` : ""}
      <p class="pr-foot"><strong>${esc(TAGLINE)}</strong><br>${esc(DISCLAIMER)}</p>`;
  }
  function printRecord(rec) {
    let host = $("#printArea");
    if (!host) { host = document.createElement("div"); host.id = "printArea"; document.body.appendChild(host); }
    host.innerHTML = printHtml(rec);
    document.body.classList.add("printing-receipt");
    const done = () => { document.body.classList.remove("printing-receipt"); host.innerHTML = ""; window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
  }

  /* ------------------------------------------------------------------ PDF */
  // jsPDF's built-in fonts are WinAnsi: keep what it can show, mark the rest with "?".
  const safe = (v) => String(v ?? "").replace(/[^\x20-\x7E\xA0-\xFF–—‘’“”•…]/g, "?").replace(/\s+/g, " ").trim();

  function buildPdf(rec) {
    const lib = window.jspdf && window.jspdf.jsPDF;
    if (!lib) throw new Error("PDF library not loaded");
    const doc = new lib({ unit: "pt", format: "a4", compress: true });
    const W = 595.28, H = 841.89, M = 48, FOOT = 98;
    const TEAL = [8, 79, 87], INK = [32, 40, 39], MUTED = [82, 99, 95];
    let y = 0;

    // header band + text brand mark
    doc.setFillColor(...TEAL); doc.rect(0, 0, W, 92, "F");
    doc.setFillColor(255, 255, 255); doc.roundedRect(M, 24, 44, 44, 8, 8, "F");
    doc.setFillColor(...TEAL); doc.triangle(M + 8, 60, M + 22, 34, M + 36, 60, "F");
    doc.setFillColor(107, 156, 162); doc.triangle(M + 20, 60, M + 30, 44, M + 40, 60, "F");
    doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(20);
    doc.text("BEYOND TRAVELS", M + 58, 49);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.5);
    doc.text("Discover, Compare and Plan Your Journey", M + 58, 64);
    doc.setFont("helvetica", "bold"); doc.setFontSize(10);
    doc.text("INQUIRY RECEIPT", W - M, 49, { align: "right" });
    doc.setFont("helvetica", "normal"); doc.text("Not a booking or payment receipt", W - M, 64, { align: "right" });

    y = 128;
    doc.setTextColor(...INK); doc.setFont("helvetica", "bold"); doc.setFontSize(20);
    doc.text(TYPE_LABEL[rec.type] + " Receipt", M, y);
    y += 24;
    doc.setFont("helvetica", "normal"); doc.setFontSize(10.5); doc.setTextColor(...MUTED);
    doc.text("Document type: " + TYPE_LABEL[rec.type] + " Receipt", M, y); y += 15;
    doc.text("Submitted: " + safe(stampText(rec.createdAt)), M, y);
    // reference box
    doc.setDrawColor(...TEAL); doc.setLineWidth(1); doc.setFillColor(234, 241, 239);
    doc.roundedRect(W - M - 190, y - 52, 190, 56, 6, 6, "FD");
    doc.setFontSize(8.5); doc.setTextColor(...MUTED); doc.text("REFERENCE NUMBER", W - M - 178, y - 36);
    doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.setTextColor(...TEAL); doc.text(rec.ref, W - M - 178, y - 16);
    y += 30;

    const ensure = (need) => { if (y + need > H - FOOT) { doc.addPage(); y = M + 10; } };
    const LABEL_W = 150, VAL_X = M + LABEL_W + 10, VAL_W = W - M - VAL_X;

    if (rec.subject.isDemo) {
      ensure(40);
      doc.setFillColor(243, 235, 221); doc.roundedRect(M, y, W - 2 * M, 30, 5, 5, "F");
      doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(94, 74, 37);
      doc.text(safe(demoLabel(rec)), M + 12, y + 19);
      y += 46;
    }

    sections(rec).forEach((s) => {
      ensure(60);
      doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...TEAL);
      doc.text(safe(s.title), M, y);
      doc.setDrawColor(201, 220, 218); doc.setLineWidth(0.8); doc.line(M, y + 5, W - M, y + 5);
      y += 22;
      s.rows.forEach(([k, v]) => {
        const lines = doc.splitTextToSize(safe(v) || "-", VAL_W);
        ensure(lines.length * 13.5 + 4);
        doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...MUTED);
        doc.text(safe(k), M, y);
        doc.setFont("helvetica", "normal"); doc.setFontSize(10.5); doc.setTextColor(...INK);
        doc.text(lines, VAL_X, y);
        y += lines.length * 13.5 + 3;
      });
      y += 6;
    });

    // footer + page numbers on every page
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setDrawColor(201, 220, 218); doc.setLineWidth(0.8); doc.line(M, H - FOOT + 14, W - M, H - FOOT + 14);
      doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(...TEAL);
      doc.text(TAGLINE, M, H - FOOT + 30);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...MUTED);
      doc.text(doc.splitTextToSize(DISCLAIMER, W - 2 * M), M, H - FOOT + 44);
      doc.text(`Page ${i} of ${pages}`, W - M, H - 18, { align: "right" });
      doc.text(rec.ref, M, H - 18);
    }
    return doc;
  }

  /** Generates the PDF from the saved record and downloads it. Throws if generation fails. */
  function downloadPdf(rec) {
    const doc = buildPdf(rec);
    const blob = doc.output("blob");
    if (!blob || !blob.size) throw new Error("Empty PDF");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = fileName(rec);
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return blob.size;
  }

  /* ---------------------------------------------------------- detail modal */
  function openDetails(ref) {
    const rec = store().getRecord(ref);
    if (!rec) { toast("That inquiry could not be found.", "warning"); return; }
    $("#inquiryModalTitle").textContent = `${TYPE_LABEL[rec.type]} ${rec.ref}`;
    $("#inquiryModalBody").innerHTML = outcomeHtml(rec, { compact: true });
    if (window.bootstrap) window.bootstrap.Modal.getOrCreateInstance($("#inquiryModal")).show();
  }

  /* -------------------------------------------------------------- actions */
  function closeOpenModal(then) {
    const open = document.querySelector(".modal.show");
    if (open && window.bootstrap) { open.addEventListener("hidden.bs.modal", then, { once: true }); window.bootstrap.Modal.getOrCreateInstance(open).hide(); }
    else then();
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-inq]");
    if (!b) return;
    const ref = b.dataset.ref, kind = b.dataset.inq;
    const host = b.closest("[data-inq-host]");
    const showErr = (m) => { const n = host && host.querySelector("[data-inq-error]"); if (n) n.textContent = m || ""; };
    const rec = ref ? store().getRecord(ref) : null;
    if (kind === "details") { openDetails(ref); return; }
    if (!rec) { toast("That inquiry could not be found.", "warning"); return; }
    if (kind === "pdf") {
      showErr("");
      try { downloadPdf(rec); toast(`PDF receipt generated: ${fileName(rec)}`); }
      catch (err) { showErr("The PDF could not be generated. Please try again."); toast("PDF generation failed. Please try again.", "warning"); }
    } else if (kind === "print") {
      showErr("");
      try { printRecord(rec); } catch (err) { showErr("The print view could not be opened. Please try again."); }
    } else if (kind === "dashboard") {
      closeOpenModal(() => BT.router && BT.router.goDashboard("inquiries"));
    } else if (kind === "goto") {
      closeOpenModal(() => { BT.showView(b.dataset.target); const t = document.getElementById(b.dataset.target); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); else window.location.assign((BT.sectionUrls || {})[b.dataset.target] || "/"); });
    }
  });

  BT.inquiries = { STATUS, PRICE, TYPE_LABEL, DISCLAIMER, TAGLINE, chipClass, submit, outcomeHtml, sections, buildPdf, downloadPdf, printRecord, openDetails, fileName, dateText, stampText, demoLabel };
})();
