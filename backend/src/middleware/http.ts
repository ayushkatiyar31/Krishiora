import type { ErrorRequestHandler, RequestHandler } from "express";

export const logRequest: RequestHandler = (req, res, next) => {
  const started = performance.now();
  res.once("finish", () => {
    const elapsed = Math.round(performance.now() - started);
    console.info(`${req.method} ${res.statusCode} ${elapsed}ms`);
  });
  next();
};

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "Not found" });
};

export const handleError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) return next(error);

  const status = error && typeof error === "object" && "status" in error ? error.status : 500;
  if (status === 400 || status === 413 || status === 415) {
    res.status(status).json({ error: status === 413 ? "Payload too large" : "Invalid request" });
    return;
  }

  console.error("Unhandled request error");
  res.status(500).json({ error: "Internal server error" });
};
