const mongoose = require("mongoose");
const { ACCOMMODATION, TRAVELER_CATEGORIES, MAX_TRAVELERS } = require("../utils/constants");

const tripPlanSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    package: { type: mongoose.Schema.Types.ObjectId, ref: "Package", required: true },
    packageSlug: { type: String, required: true },
    destinations: [{ type: mongoose.Schema.Types.ObjectId, ref: "Destination" }],
    destinationFilter: { type: String, default: "" }, // the planner's destination dropdown
    travelers: { type: Number, required: true, min: 1, max: MAX_TRAVELERS },
    travelerCategory: { type: String, enum: TRAVELER_CATEGORIES, default: "individual" },
    departureCity: { type: String, default: "", maxlength: 80 },
    preferredDate: { type: String, default: "" }, // YYYY-MM-DD
    accommodation: { type: String, enum: ACCOMMODATION, default: "hotel" },
    roomSharing: { type: String, default: "", maxlength: 20 },
    services: [String],
    budget: { type: Number, min: 0, default: null },
    estimatedPrice: { type: Number, default: null }, // calculated by the server
    estimateStatus: String,
    additionalPreferences: { type: String, default: "", maxlength: 600 }
  },
  { timestamps: true }
);

tripPlanSchema.methods.toClient = function () {
  return {
    id: this.id,
    packageId: this.packageSlug,
    destinationId: this.destinationFilter,
    city: this.departureCity,
    date: this.preferredDate,
    travelers: this.travelers,
    category: this.travelerCategory,
    accommodation: this.accommodation,
    room: this.roomSharing,
    services: [...this.services],
    budget: this.budget,
    additionalPreferences: this.additionalPreferences,
    estimate: { status: this.estimateStatus, total: this.estimatedPrice },
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
};

module.exports = mongoose.model("TripPlan", tripPlanSchema);
