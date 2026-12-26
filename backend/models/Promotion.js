const mongoose = require("mongoose");

const promotionSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    percentage: { type: Number, required: true, min: 1, max: 90 },
    eligiblePackageIds: [String], // package slugs
    startDate: { type: String, default: null }, // YYYY-MM-DD
    endDate: { type: String, default: null },
    active: { type: Boolean, default: false }
  },
  { timestamps: true }
);

promotionSchema.methods.toClient = function () {
  const { slug, title, percentage, eligiblePackageIds, startDate, endDate, active } = this.toObject();
  return { id: slug, title, percentage, eligiblePackageIds, startDate, endDate, active };
};

module.exports = mongoose.model("Promotion", promotionSchema);
