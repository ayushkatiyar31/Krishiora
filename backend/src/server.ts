import { createServer } from "node:http";
import { createApp } from "./app.ts";
import { readConfig } from "./config/env.ts";

const { port, origin } = readConfig(process.env);
const server = createServer(createApp(origin));

server.listen(port, () => console.info(`Krishiora API listening on port ${port}`));

function shutdown() {
  if (!server.listening) return;
  server.close(() => console.info("Server closed"));
  setTimeout(() => server.closeAllConnections(), 10_000).unref();
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
