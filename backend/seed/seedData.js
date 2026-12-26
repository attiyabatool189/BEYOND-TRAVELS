/**
 * Copies the website's own data (js/data.js and js/config.js) into MongoDB.
 *
 *   npm run seed            add anything that is missing; never overwrites edits
 *   npm run seed -- --force reset seeded records to the values in the frontend files
 *
 * Also creates the first administrator from ADMIN_EMAIL / ADMIN_PASSWORD in .env.
 */
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { loadEnv } = require("../config/env");
const { connectDB } = require("../config/db");
const { loadFrontendData } = require("../utils/frontendData");
const Destination = require("../models/Destination");
const Package = require("../models/Package");
const Hotel = require("../models/Hotel");
const Promotion = require("../models/Promotion");
const User = require("../models/User");
const v = require("../utils/validate");

// "unavailable" in the frontend data becomes null in the database
const known = (x) => (x === "unavailable" || x === undefined ? null : x);

/** Inserts by slug, so running the seed again can never create duplicates. */
async function upsert(Model, docs, force) {
  let added = 0;
  let updated = 0;
  for (const doc of docs) {
    const existing = await Model.findOne({ slug: doc.slug });
    if (!existing) { await Model.create(doc); added++; }
    else if (force) { existing.set(doc); if (existing.isModified()) { await existing.save(); updated++; } }
  }
  console.log(`${Model.modelName.padEnd(12)} ${docs.length} in source: ${added} added, ${updated} updated, ${docs.length - added - updated} unchanged`);
}

async function seedCatalog({ force = false } = {}) {
  const data = loadFrontendData();

  await upsert(Destination, data.destinations.map((d, i) => ({
    slug: d.id, name: d.name, region: d.region, description: d.description,
    attractions: d.attractions, categories: d.adventure,
    images: data.images[d.id] ? [data.images[d.id]] : [],
    sortOrder: i
  })), force);

  const dest = new Map((await Destination.find()).map((d) => [d.slug, d._id]));
  const ref = (slug) => {
    if (!dest.has(slug)) throw new Error(`Unknown destination "${slug}" in js/data.js`);
    return dest.get(slug);
  };

  await upsert(Package, data.packages.map((p, i) => ({
    slug: p.id, name: p.name, category: p.group,
    destinations: p.destinationIds.map(ref), destinationIds: p.destinationIds, destinationNames: p.destinations,
    description: p.description, attractions: p.attractions, durationDays: p.durationDays,
    pricePerPerson: known(p.pricePerPerson), couplePrice: known(p.couplePrice), transportOnlyPrice: known(p.transportOnlyPrice),
    accommodationStatus: p.accommodationStatus, hotelNights: known(p.hotelNights), hotelCategory: known(p.hotelCategory),
    breakfastIncluded: known(p.breakfastIncluded), occupancy: known(p.occupancy), roomNote: p.roomNote,
    transport: known(p.transport), inclusions: p.inclusions, exclusions: p.exclusions,
    departureSchedule: p.departureSchedule, departureCityNote: p.departureCityNote,
    notes: p.notes, flags: p.flags, pricingStatus: p.pricingStatus, eligibleDiscountId: p.eligibleDiscountId,
    inquiryOnlyForCustomOptions: p.inquiryOnlyForCustomOptions, sortOrder: i
  })), force);

  await upsert(Hotel, data.hotels.map((h, i) => ({
    ...h,
    slug: h.id, destination: ref(h.destinationId), destinationLabel: h.destination,
    images: h.image ? [h.image] : [],
    pricePerNight: known(h.pricePerNight), rating: known(h.rating), sortOrder: i
  })).map(({ id, image, ...doc }) => doc), force);

  await upsert(Promotion, data.promotions.map((p) => ({
    slug: p.id, title: p.title, percentage: p.percentage, eligiblePackageIds: p.eligiblePackageIds,
    startDate: p.startDate, endDate: p.endDate, active: p.active
  })), force);
}

async function seedAdmin() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.log("Admin        skipped (set ADMIN_EMAIL and ADMIN_PASSWORD in .env to create one)");
    return;
  }
  const email = v.email(ADMIN_EMAIL);
  const existing = await User.findOne({ email });
  if (existing) {
    // never promote an account someone else may have registered, and never reset a password
    console.log(existing.role === "admin"
      ? `Admin        ${email} already exists (unchanged)`
      : `Admin        NOT created: ${email} is already a normal user account. Use a different ADMIN_EMAIL.`);
    return;
  }
  const password = v.password(ADMIN_PASSWORD);
  await User.create({ name: ADMIN_NAME || "Site Administrator", email, password: await bcrypt.hash(password, 12), role: "admin" });
  console.log(`Admin        created ${email}. You can now remove ADMIN_PASSWORD from .env.`);
}

async function main() {
  const env = loadEnv();
  await connectDB(env.mongoUri);
  await seedCatalog({ force: process.argv.includes("--force") });
  await seedAdmin();
}

if (require.main === module) {
  main()
    .catch((err) => { console.error("Seeding failed:", err.message); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
}

module.exports = { seedCatalog, seedAdmin };
