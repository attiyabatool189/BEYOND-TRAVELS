// Public, read-only data: destinations, packages, hotels, promotions.
const Destination = require("../models/Destination");
const Package = require("../models/Package");
const Hotel = require("../models/Hotel");
const Promotion = require("../models/Promotion");
const { findByIdOrSlug } = require("../utils/findByIdOrSlug");

const SORT = { sortOrder: 1, createdAt: 1 };
const toClient = (docs) => docs.map((d) => d.toClient());
// only plain strings are accepted from the query string
const q = (value) => (typeof value === "string" && value ? value : null);

async function listDestinations(req, res) {
  const filter = q(req.query.region) ? { region: q(req.query.region) } : {};
  res.json({ destinations: toClient(await Destination.find(filter).sort(SORT)) });
}
async function getDestination(req, res) {
  res.json({ destination: (await findByIdOrSlug(Destination, req.params.id, "Destination")).toClient() });
}

async function listPackages(req, res) {
  const filter = {};
  if (q(req.query.category)) filter.category = q(req.query.category);
  if (q(req.query.destination)) filter.destinationIds = q(req.query.destination);
  res.json({ packages: toClient(await Package.find(filter).sort(SORT)) });
}
async function getPackage(req, res) {
  res.json({ package: (await findByIdOrSlug(Package, req.params.id, "Package")).toClient() });
}

async function listHotels(req, res) {
  const filter = {};
  if (q(req.query.region)) filter.region = q(req.query.region);
  if (q(req.query.destination)) filter.destinationId = q(req.query.destination);
  res.json({ hotels: toClient(await Hotel.find(filter).sort(SORT)) });
}
async function getHotel(req, res) {
  res.json({ hotel: (await findByIdOrSlug(Hotel, req.params.id, "Hotel")).toClient() });
}

async function listPromotions(req, res) {
  res.json({ promotions: toClient(await Promotion.find().sort({ createdAt: 1 })) });
}

module.exports = { listDestinations, getDestination, listPackages, getPackage, listHotels, getHotel, listPromotions };
