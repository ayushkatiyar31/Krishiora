import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createApp } from "../src/app.ts";

test("readiness fails closed, handles probe errors and does not expose user routes", async (t) => {
  let mode = "down";
  const server = createApp("http://localhost:3000", async () => {
    if (mode === "error") throw new Error("private");
    return mode === "up";
  }).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const root = `http://127.0.0.1:${address.port}/api/v1`;
  for (mode of ["down", "up", "error"]) {
    const response = await fetch(root + "/ready");
    assert.equal(response.status, mode === "up" ? 200 : 503);
    assert.deepEqual(await response.json(), {
      status: mode === "up" ? "ready" : "unavailable",
    });
    assert.equal((await fetch(root + "/health")).status, 200);
  }
  assert.equal((await fetch(root + "/users", { method: "POST" })).status, 404);
});
