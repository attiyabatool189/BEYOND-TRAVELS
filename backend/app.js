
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

const SESSION_MS = 12 * 60 * 60 * 1000;
const COOKIE_NAME = "bt.sid";

/** Builds the Express app. Call it after the database is connected. */
function createApp(env) {
  const app = express();

  app.disable("x-powered-by");

  if (env.trustProxy) {
    app.set("trust proxy", env.trustProxy);
  }

  app.use(security.headers(env.isProd));

  // HOMEPAGE
  app.get(["/", "/index.html"], (req, res) => {
    res.sendFile(path.join(ROOT, "index.html"));
  });

  // SEPARATE FRONTEND PAGES
  const publicPages = [
    "destinations",
    "packages",
    "hotels",
    "about",
    "contact",
    "planner"
  ];

  for (const page of publicPages) {
    app.get(`/${page}.html`, (req, res) => {
      res.sendFile(path.join(ROOT, `${page}.html`));
    });
  }

  // STATIC FRONTEND FILES
  for (const dir of ["css", "js", "assets"]) {
    app.use(`/${dir}`, express.static(path.join(ROOT, dir)));
  }

  // SESSION CONFIGURATION
  const cookieOptions = {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd,
    path: "/"
  };

  const limits = security.createLimiters();
  const api = express.Router();

  if (env.clientOrigin) {
    api.use(cors({
      origin: env.clientOrigin,
      credentials: true
    }));
  }

  api.use(limits.api);
  api.use(security.requireDatabase);
  api.use(security.sameOriginOnly(env.clientOrigin));
  api.use(express.json({ limit: "50kb" }));

  api.use((req, res, next) => {
    req.body = req.body || {};
    res.set("Cache-Control", "no-store");
    next();
  });

  // EXPRESS SESSION
  api.use(
    session({
      name: COOKIE_NAME,
      secret: env.sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: {
        ...cookieOptions,
        maxAge: SESSION_MS
      },
      store: MongoStore.create({
        client: mongoose.connection.getClient(),
        ttl: SESSION_MS / 1000
      })
    })
  );

  // BACKEND API ROUTES
  api.use(
    apiRoutes({
      limits,
      cookieName: COOKIE_NAME,
      cookieOptions
    })
  );

  api.use(notFound);
  app.use("/api", api);

  // ERROR HANDLING
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
