const mongoose = require("mongoose");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const HttpError = require("../utils/httpError");

// The Content-Security-Policy lists exactly what the existing pages load.
const headers = (isProd) =>
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://cdn.jsdelivr.net"],
        // the dashboard filter form has one inline handler: onsubmit="return false"
        scriptSrcAttr: ["'unsafe-hashes'", "'sha256-GZIcz60Uwd6wT3vaYke/atSr53TehbYAPepOa3d03Vw='"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "data:", "https://cdn.jsdelivr.net", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        connectSrc: ["'self'", "https://en.wikipedia.org"],
        upgradeInsecureRequests: isProd ? [] : null
      }
    },
    strictTransportSecurity: isProd,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" }
  });

/**
 * Cross-site request forgery protection, on top of the SameSite cookie:
 * a changing request must come from this site (or CLIENT_ORIGIN) and any body must be JSON.
 */
const sameOriginOnly = (clientOrigin) => (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  if (origin && origin !== clientOrigin) {
    let host = null;
    try { host = new URL(origin).host; } catch (_) { /* "null" or malformed */ }
    if (host !== req.get("host")) throw new HttpError(403, "Request from another website was refused.");
  }
  if (Number(req.get("content-length")) > 0 && !req.is("application/json")) {
    throw new HttpError(415, "Send the request body as JSON.");
  }
  next();
};

function requireDatabase(req, res, next) {
  if (mongoose.connection.readyState !== 1) throw new HttpError(503, "The database is unavailable. Please try again shortly.");
  next();
}

const limiter = (limit, windowMinutes, message, extra = {}) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: { message } },
    ...extra
  });

// New limiter objects per app instance, so their counters are not shared between tests.
const createLimiters = () => ({
  api: limiter(600, 15, "Too many requests. Please slow down."),
  login: limiter(5, 15, "Too many failed sign-in attempts. Please wait 15 minutes and try again.", { skipSuccessfulRequests: true }),
  register: limiter(10, 60, "Too many accounts created from this address. Try again later."),
  contact: limiter(5, 15, "Too many messages. Please try again later."),
  inquiry: limiter(20, 15, "Too many inquiries. Please try again later.")
});

module.exports = { headers, sameOriginOnly, requireDatabase, createLimiters };
