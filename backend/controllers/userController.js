const v = require("../utils/validate");
const { ACCOMMODATION, MAX_TRAVELERS } = require("../utils/constants");

async function getProfile(req, res) {
  res.json({ user: req.user.toClient() });
}

/** Name, phone and travel preferences only. Email and role cannot be changed here. */
async function updateProfile(req, res) {
  const body = req.body;
  if (body.name !== undefined) req.user.name = v.str(body.name, "name", { min: 2, max: 80 });
  if (body.phone !== undefined) req.user.phone = v.phone(body.phone, "phone", false);
  if (body.preferences !== undefined) {
    const p = body.preferences || {};
    req.user.preferences = {
      departureCity: p.departureCity ? v.str(p.departureCity, "departureCity", { max: 80 }) : undefined,
      travelers: p.travelers ? v.int(p.travelers, "travelers", { min: 1, max: MAX_TRAVELERS }) : undefined,
      accommodation: p.accommodation ? v.oneOf(p.accommodation, "accommodation", ACCOMMODATION) : undefined,
      budgetMax: p.budgetMax ? v.int(p.budgetMax, "budgetMax", { min: 1000, max: 100000000 }) : undefined
    };
  }
  await req.user.save();
  res.json({ user: req.user.toClient() });
}

module.exports = { getProfile, updateProfile };
