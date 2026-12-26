const mongoose = require("mongoose");
const { ROLES } = require("../utils/constants");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    password: { type: String, required: true, select: false }, // bcrypt hash, never plain text
    phone: { type: String, default: "", maxlength: 30 },
    role: { type: String, enum: ROLES, default: "user" },
    preferences: {
      departureCity: String,
      travelers: Number,
      accommodation: String,
      budgetMax: Number
    }
  },
  { timestamps: true }
);

userSchema.methods.toClient = function () {
  return {
    id: this.id,
    name: this.name,
    email: this.email,
    phone: this.phone,
    role: this.role,
    preferences: this.preferences ? this.preferences.toObject?.() ?? this.preferences : {},
    createdAt: this.createdAt
  };
};

module.exports = mongoose.model("User", userSchema);
