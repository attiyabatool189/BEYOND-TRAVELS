const mongoose = require("mongoose");
const { INQUIRY_TYPES, INQUIRY_STATUSES, MAX_TRAVELERS } = require("../utils/constants");

const inquirySchema = new mongoose.Schema(
  {
    referenceNumber: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: INQUIRY_TYPES, required: true },
    travelerName: { type: String, required: true, maxlength: 80 },
    travelerEmail: { type: String, required: true, maxlength: 254 },
    travelerPhone: { type: String, required: true, maxlength: 30 },
    subjectId: { type: mongoose.Schema.Types.ObjectId, default: null }, // Package or Hotel; null for a custom itinerary
    subjectSlug: { type: String, required: true },
    subjectName: { type: String, required: true },
    destination: { type: String, required: true },
    isDemoSubject: { type: Boolean, default: false },
    status: { type: String, enum: INQUIRY_STATUSES, default: "Pending", index: true },
    requestId: String, // sent by the browser so a retried request is not stored twice

    // tour inquiries
    departureCity: String,
    travelDate: String,
    travelers: { type: Number, min: 1, max: MAX_TRAVELERS },
    travelerCategory: String,
    accommodationPreference: String,
    roomSharing: String,
    optionalServices: [String],
    questions: String,
    priceEstimate: {
      status: String,
      total: Number,
      rateLabel: String,
      perPerson: Number,
      note: String
    },

    // hotel inquiries
    checkIn: String,
    checkOut: String,
    guests: { type: Number, min: 1, max: MAX_TRAVELERS },
    roomPreferences: String,

    // both
    requirements: String
  },
  { timestamps: true }
);

inquirySchema.index({ user: 1, requestId: 1 }, { unique: true, partialFilterExpression: { requestId: { $type: "string" } } });

/** The "record" shape that the receipt, PDF and dashboard code already understands. */
inquirySchema.methods.toClient = function (account) {
  const o = this.toObject();
  const record = {
    ref: o.referenceNumber,
    type: o.type,
    createdAt: o.createdAt.toISOString(),
    userId: String(o.user?._id || o.user),
    account: account ? { name: account.name, email: account.email } : undefined,
    traveler: { name: o.travelerName, email: o.travelerEmail, phone: o.travelerPhone },
    subject: { id: o.subjectSlug, name: o.subjectName, destination: o.destination, isDemo: o.isDemoSubject },
    status: o.status,
    deliveryStatus: "Received by BEYOND TRAVELS",
    deliveryMode: "server",
    price: null
  };
  if (o.type === "hotel") {
    record.hotel = { checkIn: o.checkIn, checkOut: o.checkOut, guests: o.guests, roomPrefs: o.roomPreferences, requirements: o.requirements };
  } else {
    record.tour = {
      departureCity: o.departureCity, travelDate: o.travelDate, travelers: o.travelers,
      travelerCategory: o.travelerCategory, accommodation: o.accommodationPreference, roomSharing: o.roomSharing,
      services: o.optionalServices, requirements: o.requirements, questions: o.questions
    };
    const p = o.priceEstimate || {};
    record.price = { status: p.status, total: p.total ?? null, rateLabel: p.rateLabel ?? null, perPerson: p.perPerson ?? null, note: p.note ?? null };
  }
  return record;
};

module.exports = mongoose.model("Inquiry", inquirySchema);
