const mongoose = require("mongoose");
const { loadEnv } = require("./config/env");
const { connectDB } = require("./config/db");
const { createApp } = require("./app");

async function start() {
  const env = loadEnv();
  await connectDB(env.mongoUri);
  const server = createApp(env).listen(env.port, (err) => {
    if (err) throw err;
    console.log(`BEYOND TRAVELS running at http://localhost:${env.port}`);
  });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      server.close();
      mongoose.connection.close().finally(() => process.exit(0));
    });
  }
}

start().catch((err) => {
  console.error("Could not start the server:", err.message);
  process.exit(1);
});
