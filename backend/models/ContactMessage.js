const mongoose = require("mongoose");
const { MESSAGE_STATUSES } = require("../utils/constants");

const contactMessageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, maxlength: 254 },
    message: { type: String, required: true, minlength: 10, maxlength: 2000 },
    status: { type: String, enum: MESSAGE_STATUSES, default: "New" }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

module.exports = mongoose.model("ContactMessage", contactMessageSchema);
