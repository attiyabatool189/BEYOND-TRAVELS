const express = require("express");
const admin = require("../controllers/adminController");
const { requireAuth, requireAdmin } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth, requireAdmin); // every route below is admin-only

router.get("/dashboard", admin.dashboard);
router.get("/users", admin.listUsers);

router.get("/inquiries", admin.listInquiries);
router.get("/inquiries/:id", admin.getInquiry);
router.patch("/inquiries/:id/status", admin.updateInquiryStatus);

router.get("/messages", admin.listMessages);
router.patch("/messages/:id/status", admin.updateMessageStatus);

for (const name of ["destinations", "packages", "hotels"]) {
  router.post(`/${name}`, admin[name].create);
  router.put(`/${name}/:id`, admin[name].update);
  router.delete(`/${name}/:id`, admin[name].remove);
}
router.put("/promotions/:id", admin.updatePromotion);

module.exports = router;
