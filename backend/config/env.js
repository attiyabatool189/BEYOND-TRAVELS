const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

function loadEnv() {
  const env = {
    port: Number(process.env.PORT) || 5000,
    mongoUri: process.env.MONGODB_URI,
    sessionSecret: process.env.SESSION_SECRET,
    isProd: process.env.NODE_ENV === "production",
    clientOrigin: process.env.CLIENT_ORIGIN || "",
    trustProxy: Number(process.env.TRUST_PROXY) || 0
  };
  const missing = [];
  if (!env.mongoUri || env.mongoUri === "your_mongodb_atlas_connection_string") missing.push("MONGODB_URI");
  if (!env.sessionSecret || env.sessionSecret === "your_secret") missing.push("SESSION_SECRET");
  if (missing.length) throw new Error(`Set ${missing.join(" and ")} in backend/.env (see .env.example).`);
  if (env.isProd && env.sessionSecret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters in production.");
  return env;
}

module.exports = { loadEnv };
