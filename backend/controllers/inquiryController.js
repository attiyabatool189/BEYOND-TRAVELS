const Inquiry = require("../models/Inquiry");
const Package = require("../models/Package");
const Hotel = require("../models/Hotel");
const Destination = require("../models/Destination");
const HttpError = require("../utils/httpError");
const v = require("../utils/validate");
const { findByIdOrSlug } = require("../utils/findByIdOrSlug");
const { estimateFor } = require("../utils/estimate");
const { makeReference } = require("../utils/reference");
const { INQUIRY_TYPES, TRAVELER_CATEGORIES, MAX_TRAVELERS } = require("../utils/constants");

const PRICE = { ESTIMATE: "Estimated — Not Confirmed", CUSTOM: "Custom Quote Required" };
// the titles of the four accommodation options, as shown on the form
const ACCOMMODATION_TITLES = {
  "Package with hotel accommodation": "hotel",
  "Transport & sightseeing only": "transport",
  "I will use my own cottage": "own",
  "Help me find a hotel separately": "help"
};

async function hotelFields(body) {
  const h = body.hotel || {};
  const hotel = await findByIdOrSlug(Hotel, v.str(body.subjectId, "subjectId", { min: 1, max: 120 }), "Property");
  if (!hotel.inquiryEnabled) throw new HttpError(400, "This property is not accepting inquiries.", "subjectId");
  const checkIn = v.date(h.checkIn, "checkIn", { notPast: true });
  const checkOut = v.date(h.checkOut, "checkOut");
  if (checkOut <= checkIn) throw v.bad("checkOut", "Check-out must be after check-in.");
  return {
    subjectId: hotel._id, subjectSlug: hotel.slug, subjectName: hotel.name,
    destination: hotel.destinationLabel, isDemoSubject: hotel.isDemo,
    checkIn, checkOut,
    guests: v.int(h.guests, "guests", { min: 1, max: MAX_TRAVELERS }),
    roomPreferences: v.str(h.roomPrefs, "roomPrefs", { max: 200 }),
    requirements: v.str(h.requirements, "requirements", { max: 600 })
  };
}

async function tourFields(body) {
  const t = body.tour || {};
  const subjectId = v.str(body.subjectId, "subjectId", { min: 1, max: 120 });
  const fields = {
    departureCity: v.str(t.departureCity, "departureCity", { min: 1, max: 80 }),
    travelDate: v.date(t.travelDate, "travelDate", { notPast: true }),
    travelers: v.int(t.travelers, "travelers", { min: 1, max: MAX_TRAVELERS }),
    travelerCategory: v.oneOf(t.travelerCategory, "travelerCategory", TRAVELER_CATEGORIES, "individual"),
    accommodationPreference: v.oneOf(t.accommodation, "accommodation", Object.keys(ACCOMMODATION_TITLES)),
    roomSharing: v.str(t.roomSharing, "roomSharing", { max: 80 }),
    optionalServices: v.stringList(t.services, "services", { maxItems: 10, maxLength: 60 }),
    requirements: v.str(t.requirements, "requirements", { max: 600 }),
    questions: v.str(t.questions, "questions", { max: 600 })
  };

  if (subjectId === "custom") {
    return {
      ...fields, subjectId: null, subjectSlug: "custom", subjectName: "Custom itinerary / not sure yet",
      destination: "To be discussed (custom itinerary)",
      priceEstimate: { status: PRICE.CUSTOM, total: null, note: "No package selected: the operator will reply with a quote." }
    };
  }

  const pkg = await findByIdOrSlug(Package, subjectId, "Package");
  const names = new Map((await Destination.find()).map((d) => [d.slug, d.name]));
  // the price is calculated here; any price sent by the browser is ignored
  const est = await estimateFor(pkg, {
    travelers: fields.travelers,
    travelerCategory: fields.travelerCategory,
    accommodation: ACCOMMODATION_TITLES[fields.accommodationPreference]
  });
  const priceEstimate = est.status === "estimate"
    ? {
        status: PRICE.ESTIMATE, total: est.total,
        rateLabel: est.rateLabel + (est.promotion ? `, ${est.promotion.percentage}% promotion applied` : ""),
        perPerson: /^Per-person/.test(est.rateLabel) ? est.unitPrice : null
      }
    : { status: PRICE.CUSTOM, total: null, note: est.reason };

  return {
    ...fields, subjectId: pkg._id, subjectSlug: pkg.slug, subjectName: pkg.name,
    destination: pkg.destinationIds.map((s) => names.get(s)).filter(Boolean).join(", ") || "-",
    priceEstimate
  };
}

async function create(req, res) {
  const type = v.oneOf(req.body.type, "type", INQUIRY_TYPES);
  const requestId = v.str(req.body.requestId, "requestId", { max: 64 }) || undefined;
  const duplicate = () => (requestId ? Inquiry.findOne({ user: req.user._id, requestId }) : null);

  const existing = await duplicate();
  if (existing) return res.json({ inquiry: existing.toClient(req.user) });

  const t = req.body.traveler || {};
  const data = {
    ...(type === "hotel" ? await hotelFields(req.body) : await tourFields(req.body)),
    type,
    requestId,
    user: req.user._id, // always the session user, never an id from the request
    travelerName: v.str(t.name, "name", { min: 2, max: 80 }),
    travelerEmail: v.email(t.email),
    travelerPhone: v.phone(t.phone)
  };

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const inquiry = await Inquiry.create({ ...data, referenceNumber: makeReference(type) });
      return res.status(201).json({ inquiry: inquiry.toClient(req.user) });
    } catch (err) {
      if (err.code !== 11000) throw err;
      const raced = await duplicate();
      if (raced) return res.json({ inquiry: raced.toClient(req.user) });
      // otherwise the reference number collided: try another one
    }
  }
  throw new Error("Could not generate a unique reference number.");
}

/** :id is the MongoDB id or the reference number, and must belong to the signed-in user. */
async function ownInquiry(req) {
  const { id } = req.params;
  const key = /^(HTL|TRP)-/.test(id) ? { referenceNumber: id } : { _id: id };
  const inquiry = await Inquiry.findOne({ ...key, user: req.user._id });
  if (!inquiry) throw new HttpError(404, "Inquiry not found.");
  return inquiry;
}

async function list(req, res) {
  const inquiries = await Inquiry.find({ user: req.user._id }).sort({ createdAt: -1, _id: -1 }).limit(200);
  res.json({ inquiries: inquiries.map((i) => i.toClient(req.user)) });
}
async function getOne(req, res) {
  res.json({ inquiry: (await ownInquiry(req)).toClient(req.user) });
}
async function remove(req, res) {
  await (await ownInquiry(req)).deleteOne();
  res.json({ message: "Inquiry deleted." });
}

module.exports = { create, list, getOne, remove };
