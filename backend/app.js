const path = require("path");
const express = require("express");
const cors = require("cors");
const session = require("express-session");
const { MongoStore } = require("connect-mongo");
const mongoose = require("mongoose");

const apiRoutes = require("./routes");
const security = require("./middleware/security");
const { notFound, errorHandler } = require("./middleware/errorHandler");
const { ROOT } = require("./utils/frontendData");

const SESSION_MS = 12 * 60 * 60 * 1000; // 12 hours, as before
const COOKIE_NAME = "bt.sid";

/** Builds the Express app. Call it after the database is connected. */
function createApp(env) {
  const app = express();
  app.disable("x-powered-by");
  if (env.trustProxy) app.set("trust proxy", env.trustProxy);
  app.use(security.headers(env.isProd));

  // The website. Only these paths are public, so backend/ and .env can never be downloaded.
  app.get(["/", "/index.html"], (req, res) => res.sendFile(path.join(ROOT, "index.html")));
  for (const dir of ["css", "js", "assets"]) app.use(`/${dir}`, express.static(path.join(ROOT, dir)));

  const cookieOptions = { httpOnly: true, sameSite: "lax", secure: env.isProd, path: "/" };
  const limits = security.createLimiters();
  const api = express.Router();
  if (env.clientOrigin) api.use(cors({ origin: env.clientOrigin, credentials: true }));
  api.use(limits.api);
  api.use(security.requireDatabase);
  api.use(security.sameOriginOnly(env.clientOrigin));
  api.use(express.json({ limit: "50kb" }));
  api.use((req, res, next) => { req.body = req.body || {}; res.set("Cache-Control", "no-store"); next(); });
  api.use(
    session({
      name: COOKIE_NAME,
      secret: env.sessionSecret,
      resave: false,
      saveUninitialized: false, // visitors get no cookie until they sign in
      cookie: { ...cookieOptions, maxAge: SESSION_MS },
      store: MongoStore.create({ client: mongoose.connection.getClient(), ttl: SESSION_MS / 1000 })
    })
  );
  api.use(apiRoutes({ limits, cookieName: COOKIE_NAME, cookieOptions }));
  api.use(notFound);

  app.use("/api", api);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
