import cors from "cors";
import express from "express";
import { handleError, logRequest, notFound } from "./middleware/http.ts";
import { health } from "./routes/health.ts";

export function createApp(origin: string) {
  const app = express();
  app.disable("x-powered-by");
  app.use(logRequest);
  app.use(cors({ origin }));
  app.use(express.json({ limit: "100kb" }));
  app.use("/api/v1/health", health);
  app.use(notFound);
  app.use(handleError);
  return app;
}
