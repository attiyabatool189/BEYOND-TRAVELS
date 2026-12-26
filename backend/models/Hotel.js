const mongoose = require("mongoose");
const { HOTEL_REGIONS, VERIFICATION, UNAVAILABLE } = require("../utils/constants");

const text = { type: String, default: null };

const hotelSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    destination: { type: mongoose.Schema.Types.ObjectId, ref: "Destination", required: true, index: true },
    destinationId: { type: String, required: true }, // destination slug
    destinationLabel: { type: String, required: true },
    region: { type: String, enum: HOTEL_REGIONS, required: true, index: true },
    location: String,
    accommodationType: { type: String, required: true },
    description: { type: String, required: true },
    amenities: [String],
    images: [String],
    pricePerNight: { type: Number, min: 0, default: null },
    priceCurrency: { type: String, default: "PKR" },
    priceBasis: text,
    priceCategory: text,
    priceUpdatedAt: text,
    priceSource: text,
    rating: { type: Number, min: 0, max: 5, default: null },
    ratingSource: text,
    reviewCount: { type: Number, min: 0, default: null },
    ratingCheckedAt: text,
    ratingUrl: text,
    officialUrl: { type: String, default: "" },
    contact: { phone: { type: String, default: "" }, email: { type: String, default: "" } },
    contactPerson: text,
    contactStatus: String,
    deliveryMode: { type: String, default: "internal-demo" },
    isDemo: { type: Boolean, default: false },
    verificationStatus: { type: String, enum: VERIFICATION, default: "unverified" },
    verifiedFields: [String],
    verificationSource: text,
    verifiedAt: text,
    lastAvailabilityConfirmedAt: text,
    inquiryEnabled: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 1000 }
  },
  { timestamps: true }
);

hotelSchema.methods.toClient = function () {
  const o = this.toObject();
  const same = (keys) => Object.fromEntries(keys.map((k) => [k, o[k] ?? null]));
  return {
    id: o.slug,
    name: o.name,
    region: o.region,
    accommodationType: o.accommodationType,
    destination: o.destinationLabel,
    destinationId: o.destinationId,
    location: o.location,
    description: o.description,
    image: o.images[0] || null,
    amenities: o.amenities,
    pricePerNight: o.pricePerNight ?? UNAVAILABLE,
    rating: o.rating ?? UNAVAILABLE,
    officialUrl: o.officialUrl,
    contact: { phone: o.contact?.phone || "", email: o.contact?.email || "" },
    verificationStatus: o.verificationStatus,
    isDemo: o.isDemo,
    inquiryEnabled: o.inquiryEnabled,
    verifiedFields: o.verifiedFields,
    ...same(["priceCurrency", "priceBasis", "priceCategory", "priceUpdatedAt", "priceSource", "ratingSource", "reviewCount",
      "ratingCheckedAt", "ratingUrl", "verificationSource", "verifiedAt", "lastAvailabilityConfirmedAt",
      "contactPerson", "contactStatus", "deliveryMode"])
  };
};

module.exports = mongoose.model("Hotel", hotelSchema);
