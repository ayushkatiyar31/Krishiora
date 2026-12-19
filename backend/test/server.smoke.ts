import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:net";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { connectDatabase, disconnectDatabase } from "../src/config/database.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { login } from "../src/modules/auth/session.service.ts";
import { disposableMongo } from "./mongo.ts";
import { disposableRedis } from "./redis.ts";

test(
  "compiled server process restores a disposable session and quotas across restart",
  { timeout: 90000 },
  async (t) => {
    const db = await disposableMongo(t);
    if (!db) return;
    const redisUrl = await disposableRedis(t, "6.2");
    if (!redisUrl) return;
    const origin = "https://example.invalid";
    const env = {
      NODE_ENV: "test",
      MONGODB_URI: db.uri,
      REDIS_URL: redisUrl,
      FRONTEND_ORIGIN: origin,
      JWT_ACCESS_SECRET: randomBytes(32).toString("hex"),
      OTP_HMAC_SECRET: randomBytes(32).toString("hex"),
      SMS_PROVIDER: "disabled",
      OTP_REQUESTS_PER_IP_HOUR: "1",
      TRUSTED_PROXY_IPS: "",
    };
    // Prepare the session only in the disposable database, without adding a route.
    await connectDatabase(db.uri);
    t.after(disconnectDatabase);
    const tokens = await login(readAuthConfig(env), {
      phoneNumber: "+919876543210",
      preferredLanguage: "hi",
    });
    await disconnectDatabase();
    for (const expected of [503, 429]) {
      const reservation = createServer().listen(0, "127.0.0.1");
      await once(reservation, "listening");
      const address = reservation.address();
      assert.ok(address && typeof address === "object");
      reservation.close();
      await once(reservation, "close");
      const base = "http://127.0.0.1:" + address.port + "/api/v1/";
      const child = spawn(process.execPath, ["dist/server.js"], {
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, ...env, PORT: String(address.port) },
      });
      const closed = once(child, "close");
      let output = "";
      for (const stream of [child.stdout, child.stderr])
        stream.on("data", (data) => {
          output += data.toString();
        });
      try {
        for (
          let i = 0;
          i < 150 &&
          !output.includes("API listening") &&
          child.exitCode === null;
          i++
        )
          await wait(100);
        assert.ok(output.includes("API listening"));
        for (const path of ["health", "ready"])
          assert.equal((await fetch(base + path)).status, 200);
        const identity = await fetch(base + "auth/me", {
          headers: { cookie: "kr_access=" + tokens.access },
        });
        assert.equal(identity.status, 200);
        assert.equal((await identity.json()).accountStatus, "PENDING");
        const res = await fetch(base + "auth/request-otp", {
          method: "POST",
          headers: {
            origin,
            "x-krishiora-csrf": "1",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            phoneNumber: "9876543210",
            preferredLanguage: "hi",
          }),
        });
        assert.equal(res.status, expected);
        assert.equal(
          (await res.json()).code,
          expected === 503 ? "SMS_PROVIDER_UNAVAILABLE" : "RATE_LIMIT_EXCEEDED",
        );
        assert.equal((await fetch(base + "auth/test")).status, 404);
      } finally {
        if (child.exitCode === null) child.kill();
        await closed;
        for (const secret of [
          tokens.access,
          tokens.refresh,
          env.JWT_ACCESS_SECRET,
          env.OTP_HMAC_SECRET,
          db.uri,
          "9876543210",
        ])
          assert.ok(!output.includes(secret), "sensitive server output");
      }
    }
  },
);
