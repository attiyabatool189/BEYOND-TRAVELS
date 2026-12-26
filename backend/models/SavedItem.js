const mongoose = require("mongoose");

const savedItemSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    itemType: { type: String, enum: ["destination", "stay"], required: true },
    itemId: { type: mongoose.Schema.Types.ObjectId, required: true, refPath: "itemModel" },
    itemModel: { type: String, enum: ["Destination", "Hotel"], required: true },
    itemSlug: { type: String, required: true }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// One user can save a given item only once.
savedItemSchema.index({ user: 1, itemType: 1, itemId: 1 }, { unique: true });

savedItemSchema.methods.toClient = function () {
  return { id: this.id, itemType: this.itemType, itemId: this.itemSlug, createdAt: this.createdAt };
};

module.exports = mongoose.model("SavedItem", savedItemSchema);
