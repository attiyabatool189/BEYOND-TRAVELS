const mongoose = require("mongoose");
const User = require("../models/User");
const Destination = require("../models/Destination");
const Package = require("../models/Package");
const Hotel = require("../models/Hotel");
const Inquiry = require("../models/Inquiry");
const SavedItem = require("../models/SavedItem");
const ContactMessage = require("../models/ContactMessage");
const Promotion = require("../models/Promotion");
const HttpError = require("../utils/httpError");
const v = require("../utils/validate");
const input = require("../utils/adminInput");
const { findByIdOrSlug } = require("../utils/findByIdOrSlug");
const { INQUIRY_STATUSES, MESSAGE_STATUSES } = require("../utils/constants");

const newest = { createdAt: -1, _id: -1 };
const withUser = (i) => ({
  id: i.id,
  ...i.toClient(i.user),
  userId: i.user?.id || null
});

async function dashboard(req, res) {
  const [users, destinations, packages, hotels, inquiries, messages, byStatus, recent] = await Promise.all([
    User.countDocuments(), Destination.countDocuments(), Package.countDocuments(), Hotel.countDocuments(),
    Inquiry.countDocuments(), ContactMessage.countDocuments(),
    Inquiry.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    Inquiry.find().sort(newest).limit(5).populate("user", "name email")
  ]);
  res.json({
    totals: { users, destinations, packages, hotels, inquiries, contactMessages: messages },
    inquiriesByStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.count])),
    recentInquiries: recent.map(withUser)
  });
}

async function listUsers(req, res) {
  // the password hash is never selected (see the User schema)
  res.json({ users: (await User.find().sort(newest)).map((u) => u.toClient()) });
}

async function listInquiries(req, res) {
  const filter = {};
  if (req.query.status) filter.status = v.oneOf(req.query.status, "status", INQUIRY_STATUSES);
  if (req.query.type) filter.type = v.oneOf(req.query.type, "type", ["tour", "hotel"]);
  const inquiries = await Inquiry.find(filter).sort(newest).populate("user", "name email");
  res.json({ inquiries: inquiries.map(withUser) });
}

async function findInquiry(id) {
  const key = /^(HTL|TRP)-/.test(id) ? { referenceNumber: id } : { _id: id };
  const inquiry = await Inquiry.findOne(key).populate("user", "name email");
  if (!inquiry) throw new HttpError(404, "Inquiry not found.");
  return inquiry;
}
async function getInquiry(req, res) {
  res.json({ inquiry: withUser(await findInquiry(req.params.id)) });
}
async function updateInquiryStatus(req, res) {
  const status = v.oneOf(req.body.status, "status", INQUIRY_STATUSES);
  const inquiry = await findInquiry(req.params.id);
  inquiry.status = status;
  await inquiry.save();
  res.json({ inquiry: withUser(inquiry) });
}

async function listMessages(req, res) {
  res.json({ messages: await ContactMessage.find().sort(newest) });
}
async function updateMessageStatus(req, res) {
  const status = v.oneOf(req.body.status, "status", MESSAGE_STATUSES);
  const message = await ContactMessage.findByIdAndUpdate(req.params.id, { status }, { returnDocument: "after" });
  if (!message) throw new HttpError(404, "Message not found.");
  res.json({ message });
}

/** Create / update / delete for destinations, packages and hotels. */
function crud(Model, key, label, build, { beforeDelete, current = (doc) => doc.toClient() } = {}) {
  return {
    async create(req, res) {
      const data = await build(req.body);
      data.slug = input.slug(req.body.id || data.name);
      if (await Model.exists({ slug: data.slug })) throw new HttpError(409, `A ${label.toLowerCase()} with the id "${data.slug}" already exists.`, "id");
      const last = await Model.findOne().sort({ sortOrder: -1 }).select("sortOrder");
      const doc = await Model.create({ ...data, sortOrder: (last?.sortOrder ?? 0) + 1 });
      res.status(201).json({ [key]: doc.toClient() });
    },
    async update(req, res) {
      const doc = await findByIdOrSlug(Model, req.params.id, label);
      // merge onto the current record, then validate the result as a whole (the id never changes)
      doc.set(await build({ ...current(doc, req.body), ...req.body }));
      await doc.save();
      res.json({ [key]: doc.toClient() });
    },
    async remove(req, res) {
      const doc = await findByIdOrSlug(Model, req.params.id, label);
      if (beforeDelete) await beforeDelete(doc);
      await doc.deleteOne();
      res.json({ message: `${label} deleted.` });
    }
  };
}

const destinations = crud(Destination, "destination", "Destination", input.destination, { async beforeDelete(d) {
  if ((await Package.exists({ destinations: d._id })) || (await Hotel.exists({ destination: d._id }))) {
    throw new HttpError(409, "Packages or hotels still use this destination. Move or delete them first.");
  }
  await SavedItem.deleteMany({ itemType: "destination", itemId: d._id });
} });

// Past inquiries and users' saved plans are kept: inquiries hold their own copy of the name and
// price, and the dashboard already shows a plan whose package is "no longer listed".
const packages = crud(Package, "package", "Package", input.package, {
  async beforeDelete(p) {
    await Promotion.updateMany({}, { $pull: { eligiblePackageIds: p.slug } });
  }
});

const hotels = crud(Hotel, "hotel", "Hotel", input.hotel, {
  current(doc, changes) {
    const record = { ...doc.toClient(), images: changes.image !== undefined ? undefined : [...doc.images] };
    // moving a hotel to another destination must not keep the old destination's label
    if (changes.destinationId && changes.destinationId !== doc.destinationId) {
      delete record.destination;
      if (record.location === doc.destinationLabel) delete record.location;
    }
    return record;
  },
  async beforeDelete(h) {
    await SavedItem.deleteMany({ itemType: "stay", itemId: h._id });
  }
});

async function updatePromotion(req, res) {
  const promo = await findByIdOrSlug(Promotion, req.params.id, "Promotion");
  promo.set(await input.promotion({ ...promo.toClient(), ...req.body }));
  await promo.save();
  res.json({ promotion: promo.toClient() });
}

module.exports = {
  dashboard, listUsers, listInquiries, getInquiry, updateInquiryStatus, listMessages, updateMessageStatus,
  destinations, packages, hotels, updatePromotion
};
