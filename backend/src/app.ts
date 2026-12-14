import cors from "cors";
import express from "express";
import { handleError, logRequest, notFound } from "./middleware/http.ts";
import { health } from "./routes/health.ts";
import { readiness } from "./routes/ready.ts";

export function createApp(
  origin: string,
  checkReady: () => Promise<boolean> = async () => false,
) {
  const app = express();
  app.disable("x-powered-by");
  app.use(logRequest);
  app.use(cors({ origin }));
  app.use(express.json({ limit: "100kb" }));
  app.use("/api/v1/health", health);
  app.get("/api/v1/ready", readiness(checkReady));
  app.use(notFound);
  app.use(handleError);
  return app;
}
