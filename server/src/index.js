import http from "node:http";
import { createApp } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/db.js";
import { getEnv } from "./config/env.js";
import { logger } from "./config/logger.js";

async function start() {
  const env = getEnv();
  await connectDatabase();

  const app = createApp();
  const server = http.createServer(app);
  server.requestTimeout = env.REQUEST_TIMEOUT_MS + 5_000;
  server.headersTimeout = 15_000;

  server.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, "Yantrika API listening");
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, "Shutting down gracefully");
    server.close(async () => {
      try {
        await disconnectDatabase();
        logger.info("Shutdown complete");
        process.exit(0);
      } catch (err) {
        logger.error({ err }, "Error during database disconnect");
        process.exit(1);
      }
    });
    setTimeout(() => {
      logger.error("Forced shutdown after timeout");
      process.exit(1);
    }, 10_000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

start().catch((err) => {
  logger.fatal({ err }, "Failed to start Yantrika API");
  process.exit(1);
});
