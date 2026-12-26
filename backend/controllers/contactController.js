const ContactMessage = require("../models/ContactMessage");
const v = require("../utils/validate");

async function create(req, res) {
  await ContactMessage.create({
    name: v.str(req.body.name, "name", { min: 2, max: 80 }),
    email: v.email(req.body.email),
    message: v.str(req.body.message, "message", { min: 10, max: 2000 })
  });
  res.status(201).json({ message: "Your message has been received." });
}

module.exports = { create };
