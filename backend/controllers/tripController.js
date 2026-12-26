const mongoose = require("mongoose");
const TripPlan = require("../models/TripPlan");
const Package = require("../models/Package");
const HttpError = require("../utils/httpError");
const v = require("../utils/validate");
const { findByIdOrSlug } = require("../utils/findByIdOrSlug");
const { estimateFor } = require("../utils/estimate");
const { ACCOMMODATION, TRAVELER_CATEGORIES, MAX_TRAVELERS } = require("../utils/constants");

const MAX_PLANS = 30; // the same limit the browser version had

/** Validates a full plan and calculates its price on the server. */
async function buildPlan(body) {
  const pkg = await findByIdOrSlug(Package, v.str(body.packageId, "packageId", { min: 1, max: 120 }), "Package");
  const plan = {
    package: pkg._id,
    packageSlug: pkg.slug,
    destinations: pkg.destinations,
    destinationFilter: v.str(body.destinationId, "destinationId", { max: 120 }),
    travelers: v.int(body.travelers, "travelers", { min: 1, max: MAX_TRAVELERS }),
    travelerCategory: v.oneOf(body.category, "category", TRAVELER_CATEGORIES, "individual"),
    departureCity: v.str(body.city, "city", { max: 80 }),
    preferredDate: v.date(body.date, "date", { required: false }),
    accommodation: v.oneOf(body.accommodation, "accommodation", ACCOMMODATION, "hotel"),
    roomSharing: v.str(body.room, "room", { max: 20 }),
    services: v.stringList(body.services, "services", { maxItems: 10, maxLength: 60 }),
    budget: body.budget ? v.int(body.budget, "budget", { min: 0, max: 100000000 }) : null,
    additionalPreferences: v.str(body.additionalPreferences, "additionalPreferences", { max: 600 })
  };
  const est = await estimateFor(pkg, { travelers: plan.travelers, travelerCategory: plan.travelerCategory, accommodation: plan.accommodation });
  plan.estimateStatus = est.status;
  plan.estimatedPrice = est.status === "estimate" ? est.total : null;
  return plan;
}

/** Looks the plan up by id AND owner, so other users get the same 404 as a missing plan. */
async function ownPlan(req) {
  const plan = await TripPlan.findOne({ _id: req.params.id, user: req.user._id });
  if (!plan) throw new HttpError(404, "Trip plan not found.");
  return plan;
}

async function list(req, res) {
  const plans = await TripPlan.find({ user: req.user._id }).sort({ createdAt: -1, _id: -1 });
  res.json({ trips: plans.map((p) => p.toClient()) });
}

async function create(req, res) {
  const plan = await TripPlan.create({ ...(await buildPlan(req.body)), user: req.user._id });
  const extra = await TripPlan.find({ user: req.user._id }).sort({ createdAt: -1, _id: -1 }).skip(MAX_PLANS).select("_id");
  if (extra.length) await TripPlan.deleteMany({ user: req.user._id, _id: mongoose.trusted({ $in: extra.map((d) => d._id) }) });
  res.status(201).json({ trip: plan.toClient() });
}

async function getOne(req, res) {
  res.json({ trip: (await ownPlan(req)).toClient() });
}

/** Partial update: fields that are not sent keep their current value. */
async function update(req, res) {
  const plan = await ownPlan(req);
  plan.set(await buildPlan({ ...plan.toClient(), ...req.body }));
  await plan.save();
  res.json({ trip: plan.toClient() });
}

async function remove(req, res) {
  await (await ownPlan(req)).deleteOne();
  res.json({ message: "Trip plan deleted." });
}

module.exports = { list, create, getOne, update, remove };
