import { createServer } from "node:http";
import mongoose from "mongoose";
import { createApp } from "./app.js";
import { ConfigError, readConfig } from "./config.js";
import { googleVerifier } from "./access/google.js";
import { startKeepAlive } from "./keepAlive.js";
import { mongoStore } from "./store/mongo.js";

/** Starts the service: check settings, connect to MongoDB, then listen (as FootieVerse). */
async function main() {
  let config;
  try {
    config = readConfig(process.env);
  } catch (e) {
    if (e instanceof ConfigError) {
      console.error(e.message);
      process.exit(1);
    }
    throw e;
  }
  const connection = await mongoose.createConnection(config.mongodbUri).asPromise();
  console.log("Connected to MongoDB");
  const app = createApp({ config, store: mongoStore(connection), verifyGoogle: googleVerifier(config.googleClientId) });
  createServer(app).listen(config.port, () => {
    console.log(`Listening on port ${config.port}`);
    startKeepAlive(config.publicUrl);
  });
}

main().catch((e) => {
  console.error("Startup failed:", e);
  process.exit(1);
});
