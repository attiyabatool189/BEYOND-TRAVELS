/* ==========================================================================
   BEYOND TRAVELS - pricing logic
   Pure functions only: no DOM access, so they can be tested in isolation.
   ========================================================================== */
(function (root) {
  const BT = (root.BT = root.BT || {});
  const UNAVAILABLE = BT.UNAVAILABLE || "unavailable";

  const isNum = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;

  /** "PKR 40,000" - consistent whole-rupee formatting. */
  function formatPKR(amount) {
    if (!isNum(amount)) return "Contact for details";
    return "PKR " + Math.round(amount).toLocaleString("en-PK");
  }

  /** discountAmount = originalPrice * percentage / 100 (rounded to whole rupees). */
  function discountAmount(original, percentage) {
    return Math.round((original * percentage) / 100);
  }

  function finalPrice(original, percentage) {
    return original - discountAmount(original, percentage);
  }

  /**
   * Returns the single promotion a package is eligible for, or null.
   * Rules: promo.active, inside its date window (if any), package id listed.
   * Discounts never stack: the first eligible promotion wins.
   */
  function getEligiblePromotion(pkg, promotions = [], today = new Date()) {
    if (!pkg) return null;
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    return (
      promotions.find((p) => {
        if (!p.active || !isNum(p.percentage) || p.percentage <= 0) return false;
        if (!Array.isArray(p.eligiblePackageIds) || !p.eligiblePackageIds.includes(pkg.id)) return false;
        if (p.startDate && day < new Date(p.startDate + "T00:00:00").getTime()) return false;
        if (p.endDate && day > new Date(p.endDate + "T00:00:00").getTime()) return false;
        return true;
      }) || null
    );
  }

  const hasCouplePrice = (pkg) => !!pkg && isNum(pkg.couplePrice);
  const hasPersonPrice = (pkg) => !!pkg && isNum(pkg.pricePerPerson);

  /** Lowest price a visitor can pay per person, used for sorting/budget filters. */
  const sortablePrice = (pkg) => (hasPersonPrice(pkg) ? pkg.pricePerPerson : Infinity);

  /**
   * Estimate for a package.
   * status:
   *   "estimate"     - every needed number is configured
   *   "custom_quote" - price depends on something not configured (e.g. no hotel-free rate)
   *   "unavailable"  - the chosen options are invalid for this package
   */
  function computeEstimate({
    pkg,
    travelers = 1,
    travelerCategory = "individual",
    accommodationPref = "hotel",
    promotions = [],
    today = new Date()
  } = {}) {
    const result = {
      status: "unavailable", reason: "", rateLabel: "", unitPrice: null, units: 0,
      subtotal: null, promotion: null, discount: 0, total: null, notes: []
    };

    if (!pkg) { result.reason = "Select a package to see an estimate."; return result; }
    const n = Number(travelers);
    if (!Number.isInteger(n) || n < 1) { result.reason = "Enter a valid number of travelers."; return result; }

    if (!hasPersonPrice(pkg)) {
      result.status = "custom_quote";
      result.reason = "No confirmed price for this package. Request a custom quote.";
      return result;
    }

    /* Accommodation: only hotel-inclusive pricing exists in the data. */
    let perPerson = pkg.pricePerPerson;
    let couple = pkg.couplePrice;
    if (accommodationPref !== "hotel") {
      if (accommodationPref === "help") {
        result.status = "custom_quote";
        result.reason = "Hotels would be arranged separately, so the tour needs a custom quote. No hotel-free rate has been confirmed.";
        return result;
      }
      if (isNum(pkg.transportOnlyPrice)) {
        perPerson = pkg.transportOnlyPrice;
        couple = UNAVAILABLE;
        result.notes.push("Transport-only rate used.");
      } else {
        result.status = "custom_quote";
        result.reason = "No confirmed transport-only or hotel-free rate for this package. Request a custom quote.";
        return result;
      }
    } else if (pkg.accommodationStatus !== "included") {
      result.notes.push("Accommodation terms for this package were not specified. Confirm what the listed price covers before booking.");
    }

    if (travelerCategory === "couple") {
      if (!isNum(couple)) {
        result.reason = "No couple rate has been supplied for this package. Choose per-person pricing.";
        return result;
      }
      if (n % 2 !== 0) {
        result.reason = "Couple pricing needs an even number of travelers (2 per couple).";
        return result;
      }
      result.units = n / 2;
      result.unitPrice = couple;
      result.rateLabel = result.units === 1 ? "Couple rate" : `Couple rate x ${result.units} couples`;
    } else {
      result.units = n;
      result.unitPrice = perPerson;
      result.rateLabel = `Per-person rate x ${n} traveler${n === 1 ? "" : "s"}`;
    }

    result.subtotal = result.unitPrice * result.units;
    const promo = getEligiblePromotion(pkg, promotions, today);
    if (promo) {
      result.promotion = promo;
      result.discount = discountAmount(result.subtotal, promo.percentage);
    }
    result.total = result.subtotal - result.discount;
    result.status = "estimate";
    return result;
  }

  BT.pricing = {
    isNum, formatPKR, discountAmount, finalPrice, getEligiblePromotion,
    hasCouplePrice, hasPersonPrice, sortablePrice, computeEstimate
  };
  if (typeof module !== "undefined" && module.exports) module.exports = BT.pricing;
})(typeof window !== "undefined" ? window : globalThis);
