const dns = require("dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);

const mongoose = require("mongoose");

mongoose.set("sanitizeFilter", true);

async function connectDB(uri) {
  mongoose.connection.on("disconnected", () => console.warn("MongoDB disconnected."));
  mongoose.connection.on("reconnected", () => console.log("MongoDB reconnected."));
  mongoose.connection.on("error", (err) => console.error("MongoDB error:", err.message));

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });

  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));

  mongoose.set("bufferCommands", false);

  console.log(`MongoDB connected: database "${mongoose.connection.name}"`);
}

module.exports = { connectDB };
