const mongoose = require("mongoose");

const destinationSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true }, // the frontend's original id, e.g. "hunza"
    name: { type: String, required: true, trim: true },
    region: { type: String, required: true, index: true },
    description: { type: String, required: true },
    attractions: [String],
    categories: [String], // "adventure" in the frontend data
    images: [String],
    sortOrder: { type: Number, default: 1000 }
  },
  { timestamps: true }
);

destinationSchema.methods.toClient = function () {
  return {
    id: this.slug,
    name: this.name,
    region: this.region,
    adventure: [...this.categories],
    description: this.description,
    attractions: [...this.attractions],
    images: [...this.images]
  };
};

module.exports = mongoose.model("Destination", destinationSchema);
