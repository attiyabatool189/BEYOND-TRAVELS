const mongoose = require("mongoose");
const SavedItem = require("../models/SavedItem");
const Destination = require("../models/Destination");
const Hotel = require("../models/Hotel");
const HttpError = require("../utils/httpError");
const v = require("../utils/validate");
const { findByIdOrSlug } = require("../utils/findByIdOrSlug");

const TYPES = { destination: Destination, stay: Hotel };

async function list(req, res) {
  const items = await SavedItem.find({ user: req.user._id }).sort({ createdAt: -1, _id: -1 });
  res.json({ savedItems: items.map((i) => i.toClient()) });
}

async function create(req, res) {
  const itemType = v.oneOf(req.body.itemType, "itemType", Object.keys(TYPES));
  const Model = TYPES[itemType];
  const item = await findByIdOrSlug(Model, v.str(req.body.itemId, "itemId", { min: 1, max: 120 }), "Item");
  try {
    const saved = await SavedItem.create({ user: req.user._id, itemType, itemId: item._id, itemModel: Model.modelName, itemSlug: item.slug });
    res.status(201).json({ savedItem: saved.toClient() });
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, "This item is already saved.");
    throw err;
  }
}

/** :id is the saved item's own id, or the destination/hotel slug (with ?type=destination|stay). */
async function remove(req, res) {
  const { id } = req.params;
  const filter = { user: req.user._id }; // another user's item can never match
  if (mongoose.isValidObjectId(id)) filter._id = id;
  else Object.assign(filter, { itemSlug: id, itemType: v.oneOf(req.query.type, "type", Object.keys(TYPES)) });
  if (!(await SavedItem.findOneAndDelete(filter))) throw new HttpError(404, "Saved item not found.");
  res.json({ message: "Removed." });
}

module.exports = { list, create, remove };
