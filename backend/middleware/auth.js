const User = require("../models/User");
const HttpError = require("../utils/httpError");

/** Loads the signed-in user from the session. Ownership is always derived from this. */
async function requireAuth(req, res, next) {
  const user = req.session.userId ? await User.findById(req.session.userId) : null;
  if (!user) throw new HttpError(401, "Please sign in to continue.");
  req.user = user;
  next();
}

/** The role is read from the database on every request, so demoting an admin takes effect at once. */
function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") throw new HttpError(403, "Administrator access is required.");
  next();
}

module.exports = { requireAuth, requireAdmin };
