// Price estimates use the same js/pricing.js as the browser, applied to database records.
const path = require("path");
const pricing = require(path.join(__dirname, "..", "..", "js", "pricing.js"));
const Promotion = require("../models/Promotion");

async function estimateFor(pkg, { travelers, travelerCategory, accommodation }) {
  const promotions = (await Promotion.find({ active: true }).sort({ createdAt: 1 })).map((p) => p.toClient());
  const input = { pkg: pkg.toClient(), travelers, accommodationPref: accommodation, promotions };
  let est = pricing.computeEstimate({ ...input, travelerCategory });
  if (est.status === "unavailable") est = pricing.computeEstimate({ ...input, travelerCategory: "individual" });
  return est;
}

module.exports = { estimateFor };
