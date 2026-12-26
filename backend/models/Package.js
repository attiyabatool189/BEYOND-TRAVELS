const mongoose = require("mongoose");
const { PACKAGE_GROUPS, WEEKDAYS, UNAVAILABLE } = require("../utils/constants");

const departureSchema = new mongoose.Schema(
  {
    city: { type: String, default: null }, // null = the source did not name a city
    days: [{ type: String, enum: WEEKDAYS }],
    time: { type: String, enum: ["night", "morning"] },
    label: String
  },
  { _id: false }
);

// null in the database means "not supplied"; it is never treated as zero.
const optionalNumber = { type: Number, min: 0, default: null };
const optionalText = { type: String, default: null };

const packageSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, enum: PACKAGE_GROUPS, required: true, index: true },
    destinations: [{ type: mongoose.Schema.Types.ObjectId, ref: "Destination", index: true }],
    destinationIds: [String], // destination slugs, in the order the frontend shows them
    destinationNames: [String], // place names printed on the card
    description: { type: String, required: true },
    attractions: [String],
    durationDays: { type: Number, required: true, min: 1, max: 60 },
    pricePerPerson: optionalNumber,
    couplePrice: optionalNumber,
    transportOnlyPrice: optionalNumber,
    accommodationStatus: { type: String, enum: ["included", "unspecified"], default: "unspecified" },
    hotelNights: optionalNumber,
    hotelCategory: optionalText,
    breakfastIncluded: { type: Boolean, default: null },
    occupancy: optionalText,
    roomNote: optionalText,
    transport: optionalText,
    inclusions: [String],
    exclusions: [String],
    departureSchedule: [departureSchema],
    departureCityNote: optionalText,
    notes: [String],
    flags: [String],
    pricingStatus: { type: String, default: "provided" },
    eligibleDiscountId: optionalText,
    inquiryOnlyForCustomOptions: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 1000 }
  },
  { timestamps: true }
);

const orNA = (v) => (v === null || v === undefined ? UNAVAILABLE : v);

/** Returns exactly the object shape the frontend used to read from js/data.js. */
packageSchema.methods.toClient = function () {
  const o = this.toObject();
  return {
    id: o.slug,
    name: o.name,
    group: o.category,
    durationDays: o.durationDays,
    destinationIds: o.destinationIds,
    destinations: o.destinationNames,
    description: o.description,
    attractions: o.attractions,
    pricePerPerson: orNA(o.pricePerPerson),
    couplePrice: orNA(o.couplePrice),
    transportOnlyPrice: orNA(o.transportOnlyPrice),
    accommodationStatus: o.accommodationStatus,
    hotelNights: orNA(o.hotelNights),
    hotelCategory: orNA(o.hotelCategory),
    breakfastIncluded: orNA(o.breakfastIncluded),
    occupancy: orNA(o.occupancy),
    roomNote: o.roomNote,
    transport: orNA(o.transport),
    inclusions: o.inclusions,
    exclusions: o.exclusions,
    departureSchedule: o.departureSchedule.map((d) => ({ city: d.city, days: d.days, time: d.time, label: d.label })),
    departureCityNote: o.departureCityNote,
    notes: o.notes,
    flags: o.flags,
    pricingStatus: o.pricingStatus,
    eligibleDiscountId: o.eligibleDiscountId,
    inquiryOnlyForCustomOptions: o.inquiryOnlyForCustomOptions
  };
};

module.exports = mongoose.model("Package", packageSchema);
