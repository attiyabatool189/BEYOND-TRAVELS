const mongoose = require("mongoose");
const HttpError = require("./httpError");

/** Accepts either the MongoDB ObjectId or the original frontend id (slug). */
async function findByIdOrSlug(Model, value, label) {
  const doc =
    (await Model.findOne({ slug: String(value) })) ||
    (mongoose.isValidObjectId(value) ? await Model.findById(value) : null);
  if (!doc) throw new HttpError(404, `${label} not found.`);
  return doc;
}

module.exports = { findByIdOrSlug };
