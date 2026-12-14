import { createServer } from "node:http";
import { once } from "node:events";
import { createApp } from "./app.ts";
import { readConfig } from "./config/env.ts";
import { readAuthConfig } from "./config/auth.ts";
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseReady,
  requireDatabase,
} from "./config/database.ts";
import { AppError } from "./utils/errors.ts";

async function start() {
  let config;
  try {
    config = { ...readConfig(process.env), auth: readAuthConfig(process.env) };
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Invalid server configuration",
    );
    process.exitCode = 1;
    return;
  }
  const { port, origin, mongoUri } = config;
  let stopping = false;
  const server = createServer(
    createApp(
      origin,
      async () => !stopping && (await isDatabaseReady()),
      config.auth,
    ),
  );

  async function shutdown() {
    if (stopping) return;
    stopping = true;
    if (server.listening) {
      const timer = setTimeout(() => server.closeAllConnections(), 10_000);
      timer.unref();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      clearTimeout(timer);
    }
    try {
      await disconnectDatabase();
    } catch {
      console.error("Database shutdown failed");
      process.exitCode = 1;
    }
  }

  try {
    await connectDatabase(mongoUri);
    await requireDatabase();
    server.listen(port);
    await once(server, "listening");
    console.info(`Krishiora API listening on port ${port}`);
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  } catch (error) {
    console.error(
      "API startup failed",
      error instanceof AppError ? error.code : "SERVER_START_FAILED",
    );
    process.exitCode = 1;
    await shutdown();
  }
}

if (import.meta.main) await start();
