import type { ErrorRequestHandler, RequestHandler } from "express";
import mongoose from "mongoose";
import { AppError, databaseError } from "../utils/errors.ts";

export const logRequest: RequestHandler = (req, res, next) => {
  const started = performance.now();
  res.once("finish", () => {
    const elapsed = Math.round(performance.now() - started);
    console.info(`${req.method} ${res.statusCode} ${elapsed}ms`);
  });
  next();
};

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "Not found", code: "NOT_FOUND" });
};

export const handleError: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  next,
) => {
  if (res.headersSent) return next(new Error("Response already started"));

  if (
    error instanceof AppError ||
    error instanceof mongoose.Error ||
    error instanceof mongoose.mongo.MongoError
  ) {
    const safe = databaseError(error);
    if (safe.status >= 500) console.error(safe.code);
    if (safe.retryAfter) res.set("Retry-After", String(safe.retryAfter));
    res
      .status(safe.status)
      .json({ code: safe.code, retryAfter: safe.retryAfter });
    return;
  }

  const status =
    error && typeof error === "object" && "status" in error
      ? error.status
      : 500;
  if (status === 400 || status === 413 || status === 415) {
    res.status(status).json({
      error: status === 413 ? "Payload too large" : "Invalid request",
      code: status === 413 ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST",
    });
    return;
  }

  console.error("Unhandled request error");
  res
    .status(500)
    .json({ error: "Internal server error", code: "INTERNAL_ERROR" });
};
