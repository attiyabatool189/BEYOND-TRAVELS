// Validation for records created or edited by an administrator.
const Destination = require("../models/Destination");
const Package = require("../models/Package");
const v = require("./validate");
const { PACKAGE_GROUPS, HOTEL_REGIONS, VERIFICATION, WEEKDAYS, UNAVAILABLE } = require("./constants");

const supplied = (x) => x !== undefined && x !== null && x !== "" && x !== UNAVAILABLE;
const num = (x, field, max = 100000000) => (supplied(x) ? v.int(x, field, { min: 0, max }) : null);
const text = (x, field, max = 600) => (supplied(x) ? v.str(x, field, { max }) : null);
const list = (x, field) => v.stringList(x, field, { maxItems: 60, maxLength: 300 });
const isoDate = (x, field) => (supplied(x) ? v.date(x, field) : null);

function slug(value) {
  const s = v.str(value, "id", { min: 1, max: 120 }).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!s) throw v.bad("id", "id must contain letters or numbers.");
  return s;
}

function httpUrl(x, field) {
  const s = v.str(x, field, { max: 500 });
  if (s && !/^https?:\/\/[^\s"'<>]+$/i.test(s)) throw v.bad(field, `${field} must be an http(s) address.`);
  return s;
}

async function destinationRefs(ids) {
  const found = await Destination.find();
  const bySlug = new Map(found.map((d) => [d.slug, d._id]));
  return ids.map((id) => {
    if (!bySlug.has(id)) throw v.bad("destinationIds", `Unknown destination "${id}".`);
    return bySlug.get(id);
  });
}

async function destination(b) {
  return {
    name: v.str(b.name, "name", { min: 2, max: 120 }),
    region: v.str(b.region, "region", { min: 2, max: 80 }),
    description: v.str(b.description, "description", { min: 10, max: 1000 }),
    attractions: list(b.attractions, "attractions"),
    categories: list(b.adventure ?? b.categories, "adventure"),
    images: (b.images || []).map((u) => httpUrl(u, "images"))
  };
}

function departure(d) {
  const days = list(d?.days, "departureSchedule.days").map((day) => v.oneOf(day, "departureSchedule.days", WEEKDAYS));
  if (!days.length) throw v.bad("departureSchedule", "Each departure needs at least one day.");
  const time = v.oneOf(d.time, "departureSchedule.time", ["night", "morning"]);
  return { city: text(d.city, "departureSchedule.city", 60), days, time, label: `${days.join(" & ")} ${time}${days.length > 1 ? "s" : ""}` };
}

async function packageInput(b) {
  const destinationIds = list(b.destinationIds, "destinationIds");
  if (!destinationIds.length) throw v.bad("destinationIds", "Choose at least one destination.");
  if (b.departureSchedule !== undefined && !Array.isArray(b.departureSchedule)) throw v.bad("departureSchedule", "departureSchedule must be a list.");
  const accommodationStatus = v.oneOf(b.accommodationStatus, "accommodationStatus", ["included", "unspecified"], "unspecified");
  const hotelNights = num(b.hotelNights, "hotelNights", 60);
  if (accommodationStatus === "included" && hotelNights === null) throw v.bad("hotelNights", "hotelNights is required when accommodation is included.");
  return {
    name: v.str(b.name, "name", { min: 2, max: 160 }),
    category: v.oneOf(b.group ?? b.category, "group", PACKAGE_GROUPS),
    destinations: await destinationRefs(destinationIds),
    destinationIds,
    destinationNames: list(b.destinationNames ?? b.destinations, "destinations"),
    description: v.str(b.description, "description", { min: 10, max: 1000 }),
    attractions: list(b.attractions, "attractions"),
    durationDays: v.int(b.durationDays, "durationDays", { min: 1, max: 60 }),
    pricePerPerson: num(b.pricePerPerson, "pricePerPerson"),
    couplePrice: num(b.couplePrice, "couplePrice"),
    transportOnlyPrice: num(b.transportOnlyPrice, "transportOnlyPrice"),
    accommodationStatus,
    hotelNights,
    hotelCategory: text(b.hotelCategory, "hotelCategory", 200),
    breakfastIncluded: typeof b.breakfastIncluded === "boolean" ? b.breakfastIncluded : null,
    occupancy: text(b.occupancy, "occupancy", 200),
    roomNote: text(b.roomNote, "roomNote"),
    transport: text(b.transport, "transport"),
    inclusions: list(b.inclusions, "inclusions"),
    exclusions: list(b.exclusions, "exclusions"),
    departureSchedule: (b.departureSchedule || []).map(departure),
    departureCityNote: text(b.departureCityNote, "departureCityNote", 200),
    notes: list(b.notes, "notes"),
    flags: list(b.flags, "flags")
  };
}

async function hotel(b) {
  const destinationId = v.str(b.destinationId, "destinationId", { min: 1, max: 120 });
  const [ref] = await destinationRefs([destinationId]);
  const verificationStatus = v.oneOf(b.verificationStatus, "verificationStatus", VERIFICATION, "unverified");
  const verificationSource = text(b.verificationSource, "verificationSource", 300);
  // verification is never claimed without saying where it came from
  if (verificationStatus !== "unverified" && !verificationSource) throw v.bad("verificationSource", "Say what the property was verified against.");
  let rating = null;
  if (supplied(b.rating)) {
    rating = Number(b.rating);
    if (!(rating >= 0 && rating <= 5)) throw v.bad("rating", "rating must be between 0 and 5.");
    if (!supplied(b.ratingSource)) throw v.bad("ratingSource", "A rating needs its source.");
  }
  const destinationLabel = v.str(b.destinationLabel || (typeof b.destination === "string" ? b.destination : ""), "destination", { max: 160 })
    || (await Destination.findById(ref)).name;
  const images = b.images ?? (b.image ? [b.image] : []);
  return {
    name: v.str(b.name, "name", { min: 2, max: 160 }),
    destination: ref,
    destinationId,
    destinationLabel,
    region: v.oneOf(b.region, "region", HOTEL_REGIONS),
    location: v.str(b.location, "location", { max: 200 }) || destinationLabel,
    accommodationType: v.str(b.accommodationType, "accommodationType", { min: 2, max: 40 }),
    description: v.str(b.description, "description", { min: 10, max: 1000 }),
    amenities: list(b.amenities, "amenities"),
    images: images.map((u) => httpUrl(u, "images")),
    pricePerNight: num(b.pricePerNight, "pricePerNight"),
    priceBasis: text(b.priceBasis, "priceBasis", 120),
    priceCategory: text(b.priceCategory, "priceCategory", 120),
    priceUpdatedAt: isoDate(b.priceUpdatedAt, "priceUpdatedAt"),
    priceSource: text(b.priceSource, "priceSource", 300),
    rating,
    ratingSource: text(b.ratingSource, "ratingSource", 200),
    reviewCount: num(b.reviewCount, "reviewCount"),
    ratingCheckedAt: isoDate(b.ratingCheckedAt, "ratingCheckedAt"),
    officialUrl: httpUrl(b.officialUrl, "officialUrl"),
    contact: {
      phone: v.str(b.contact?.phone, "contact.phone", { max: 80 }),
      email: v.str(b.contact?.email, "contact.email", { max: 254 })
    },
    contactPerson: text(b.contactPerson, "contactPerson", 120),
    contactStatus: text(b.contactStatus, "contactStatus", 200) || "Contact details unavailable until verified",
    isDemo: b.isDemo === true,
    verificationStatus,
    verificationSource,
    verifiedFields: list(b.verifiedFields, "verifiedFields"),
    verifiedAt: isoDate(b.verifiedAt, "verifiedAt"),
    lastAvailabilityConfirmedAt: isoDate(b.lastAvailabilityConfirmedAt, "lastAvailabilityConfirmedAt"),
    inquiryEnabled: b.inquiryEnabled !== false
  };
}

async function promotion(b) {
  const eligiblePackageIds = list(b.eligiblePackageIds, "eligiblePackageIds");
  const known = new Set((await Package.find().select("slug")).map((p) => p.slug));
  const unknown = eligiblePackageIds.find((id) => !known.has(id));
  if (unknown) throw v.bad("eligiblePackageIds", `Unknown package "${unknown}".`);
  const startDate = isoDate(b.startDate, "startDate");
  const endDate = isoDate(b.endDate, "endDate");
  if (startDate && endDate && endDate < startDate) throw v.bad("endDate", "endDate is before startDate.");
  return {
    title: v.str(b.title, "title", { min: 2, max: 160 }),
    percentage: v.int(b.percentage, "percentage", { min: 1, max: 90 }),
    eligiblePackageIds,
    startDate,
    endDate,
    active: b.active === true
  };
}

module.exports = { slug, destination, package: packageInput, hotel, promotion };
