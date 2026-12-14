import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import express from "express";
import mongoose from "mongoose";
import { handleError } from "../src/middleware/http.ts";
import { AppError } from "../src/utils/errors.ts";

test("HTTP error boundary sends stable codes and discards sensitive driver details", async (t) => {
  // Local test harness only. No application user or error routes.
  const cases = [
    [new AppError("INVALID_PHONE_NUMBER"), 400, "INVALID_PHONE_NUMBER"],
    [new mongoose.Error.ValidationError(), 400, "VALIDATION_FAILED"],
    [
      new mongoose.mongo.MongoServerError({
        code: 11000,
        keyPattern: { phoneNumber: 1 },
        errmsg: "private",
      }),
      409,
      "DUPLICATE_PHONE",
    ],
    [
      new mongoose.mongo.MongoNetworkError("private"),
      503,
      "DATABASE_UNAVAILABLE",
    ],
    [
      new mongoose.mongo.MongoServerError({ code: 13, errmsg: "private" }),
      500,
      "DATABASE_OPERATION_FAILED",
    ],
  ] as const;
  const app = express();
  for (const [error, , code] of cases) {
    app.get("/" + code, () => {
      throw error;
    });
  }
  app.use(handleError);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  for (const [, status, code] of cases) {
    const response: Response = await fetch(`http://127.0.0.1:${address.port}/${code}`);
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { code });
  }
});
