const express = require("express");
const auth = require("../controllers/authController");
const users = require("../controllers/userController");
const catalog = require("../controllers/catalogController");
const saved = require("../controllers/savedItemController");
const trips = require("../controllers/tripController");
const inquiries = require("../controllers/inquiryController");
const contact = require("../controllers/contactController");
const adminRoutes = require("./admin");
const { requireAuth } = require("../middleware/auth");

module.exports = function apiRoutes({ limits, cookieName, cookieOptions }) {
  const router = express.Router();

  router.post("/auth/register", limits.register, auth.register);
  router.post("/auth/login", limits.login, auth.login);
  router.post("/auth/logout", auth.logout(cookieName, cookieOptions));
  router.get("/auth/me", auth.me);

  router.get("/users/profile", requireAuth, users.getProfile);
  router.put("/users/profile", requireAuth, users.updateProfile);

  router.get("/destinations", catalog.listDestinations);
  router.get("/destinations/:id", catalog.getDestination);
  router.get("/packages", catalog.listPackages);
  router.get("/packages/:id", catalog.getPackage);
  router.get("/hotels", catalog.listHotels);
  router.get("/hotels/:id", catalog.getHotel);
  router.get("/promotions", catalog.listPromotions);

  router.get("/saved-items", requireAuth, saved.list);
  router.post("/saved-items", requireAuth, saved.create);
  router.delete("/saved-items/:id", requireAuth, saved.remove);

  router.get("/trips", requireAuth, trips.list);
  router.post("/trips", requireAuth, trips.create);
  router.get("/trips/:id", requireAuth, trips.getOne);
  router.put("/trips/:id", requireAuth, trips.update);
  router.delete("/trips/:id", requireAuth, trips.remove);

  router.post("/inquiries", requireAuth, limits.inquiry, inquiries.create);
  router.get("/inquiries", requireAuth, inquiries.list);
  router.get("/inquiries/:id", requireAuth, inquiries.getOne);
  router.delete("/inquiries/:id", requireAuth, inquiries.remove);

  router.post("/contact", limits.contact, contact.create);

  router.use("/admin", adminRoutes);

  return router;
};
