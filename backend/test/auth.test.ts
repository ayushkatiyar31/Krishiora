import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import { SignJWT, decodeJwt } from "jose";
import { createApp } from "../src/app.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseReady,
} from "../src/config/database.ts";
import {
  Audit,
  Challenge,
  Counter,
  Session,
} from "../src/modules/auth/models.ts";
import {
  generateOtp,
  randomToken,
  readAccess,
  refreshDigest,
  signAccess,
} from "../src/modules/auth/security.ts";
import type { SmsProvider, Sms } from "../src/modules/auth/sms.ts";
import { login } from "../src/modules/auth/session.service.ts";
import { setCookies } from "../src/modules/auth/auth.routes.ts";
import express from "express";
import mongoose from "mongoose";
import { UserModel } from "../src/modules/users/user.model.ts";
import { disposableMongo } from "./mongo.ts";

const origin = "https://example.invalid";
const env = {
  NODE_ENV: "test",
  SMS_PROVIDER: "test",
  FRONTEND_ORIGIN: origin,
  JWT_ACCESS_SECRET: randomBytes(32).toString("hex"),
  OTP_HMAC_SECRET: randomBytes(32).toString("hex"),
};
const config = readAuthConfig(env);
test("blank proxy configuration ignores forwarded addresses", () => {
  assert.deepEqual(
    readAuthConfig({ ...env, TRUSTED_PROXY_IPS: "" }).proxies,
    [],
  );
});
class TestSms implements SmsProvider {
  sent: Sms[] = [];
  fail = false;
  async send(input: Sms) {
    this.sent.push(input);
    if (this.fail) throw Error(input.message);
    return { accepted: true };
  }
}
test("production refuses test adapters, missing or shared secrets and insecure origins", () => {
  const production = { ...env, NODE_ENV: "production" };
  assert.throws(() => readAuthConfig(production));
  const disabled = { ...production, SMS_PROVIDER: "disabled" };
  assert.throws(() =>
    createApp(origin, isDatabaseReady, readAuthConfig(disabled), new TestSms()),
  );
  for (const bad of [
    { JWT_ACCESS_SECRET: "" },
    { JWT_ACCESS_SECRET: "0123456789abcdef".repeat(4) },
    { OTP_HMAC_SECRET: env.JWT_ACCESS_SECRET },
    { FRONTEND_ORIGIN: "http://example.invalid" },
    { TRUSTED_PROXY_IPS: "*" },
    { OTP_MAX_ATTEMPTS: "0" },
  ])
    assert.throws(() => readAuthConfig({ ...disabled, ...bad }));
});

test("production cookies are host-only, secure and deleted with matching paths", async (t) => {
  const prod = readAuthConfig({
    ...env,
    NODE_ENV: "production",
    SMS_PROVIDER: "disabled",
  });
  const app = express();
  app.get("/:action", (req, res) => {
    setCookies(
      res,
      prod,
      req.params.action === "clear"
        ? undefined
        : {
            access: randomToken(),
            refresh: randomToken(),
            expiresAt: new Date(Date.now() + 86400000),
          },
    );
    res.sendStatus(204);
  });
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  for (const action of ["set", "clear"]) {
    const lines = (
      await fetch("http://127.0.0.1:" + address.port + "/" + action)
    ).headers.getSetCookie();
    assert.equal(lines.length, 2);
    for (const line of lines) {
      assert.match(line, /HttpOnly; Secure; SameSite=Strict/);
      assert.doesNotMatch(line, /Domain=/);
      assert.ok(
        line.includes(
          line.startsWith("kr_access=")
            ? "Path=/api/v1;"
            : "Path=/api/v1/auth;",
        ),
      );
      assert.ok(line.includes(action === "clear" ? "1970" : "Max-Age="));
    }
  }
});

test("random six-digit challenges and strict access claims", async () => {
  const codes = Array.from({ length: 32 }, generateOtp);
  assert.ok(codes.every((x) => /^\d{6}$/.test(x)) && new Set(codes).size > 1);
  const sub = randomBytes(12).toString("hex"),
    sid = randomToken();
  const token = await signAccess(
    config,
    sub,
    sid,
    new Date(Date.now() + 86400000),
  );
  assert.deepEqual(await readAccess(config, token), { sub, sid });
  assert.deepEqual(Object.keys(decodeJwt(token)).sort(), [
    "aud",
    "exp",
    "iat",
    "iss",
    "sid",
    "sub",
  ]);
  for (const bad of [
    { signing: randomBytes(32) },
    { issuer: "other" },
    { audience: "other" },
  ])
    await assert.rejects(readAccess({ ...config, ...bad }, token), {
      code: "INVALID_SESSION",
    });
  const past = new Date(Date.now() - 5000);
  const future = new Date(Date.now() + 60000);
  for (const bad of [
    "invalid",
    await signAccess(config, sub, sid, past),
    await signAccess(config, "bad", sid, future),
    await signAccess(config, sub, "bad", future),
    await new SignJWT({ sub, sid, iss: config.issuer, aud: config.audience })
      .setIssuedAt()
      .setExpirationTime("1m")
      .setProtectedHeader({ alg: "HS384", typ: "JWT" })
      .sign(config.signing),
  ])
    await assert.rejects(readAccess(config, bad), { code: "INVALID_SESSION" });
});

function jar(res: Response) {
  return res.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}
async function code(res: Response, expected: string) {
  assert.equal((await res.json()).code, expected);
  if (res.status === 429) assert.ok(Number(res.headers.get("retry-after")) > 0);
}

test(
  "auth HTTP with real disposable MongoDB and injected SMS",
  { timeout: 90000 },
  async (t) => {
    const db = await disposableMongo(t);
    if (!db) return;
    t.after(disconnectDatabase);
    await connectDatabase(db.uri);
    const sms = new TestSms();
    const c = { ...config, failures: 6 };
    const app = createApp(origin, isDatabaseReady, c, sms);
    const server = app.listen(0, "127.0.0.1");
    t.after(() => server.close());
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const base = "http://127.0.0.1:" + address.port + "/api/v1/auth/";
    const call = (
      path: string,
      body: unknown = {},
      cookie = "",
      headers: Record<string, string> = {},
    ) =>
      fetch(base + path, {
        method: path === "me" ? "GET" : "POST",
        headers: {
          origin,
          "x-krishiora-csrf": "1",
          "content-type": "application/json",
          cookie,
          ...headers,
        },
        body: path === "me" ? undefined : JSON.stringify(body),
      });
    const phone = "9876543210";
    const request = (phoneNumber: string) =>
      call("request-otp", { phoneNumber, preferredLanguage: "en" });
    async function issue(phoneNumber: string) {
      const res = await request(phoneNumber);
      const data = await res.json();
      assert.equal(res.status, 200, JSON.stringify(data));
      assert.deepEqual(Object.keys(data).sort(), [
        "challengeId",
        "expiresAt",
        "resendAt",
      ]);
      assert.equal(res.headers.get("cache-control"), "no-store");
      const sent = sms.sent.at(-1)!;
      assert.equal(sent.phoneNumber, "+91" + phoneNumber);
      return {
        phoneNumber,
        challengeId: data.challengeId as string,
        otp: sent.otp,
      };
    }
    const verify = (input: unknown) => call("verify-otp", input);
    const allowResend = (phoneNumber: string) =>
      Challenge.updateOne(
        { _id: "+91" + phoneNumber },
        { $set: { resendAt: new Date(0) } },
      );
    async function signIn(phoneNumber: string) {
      await allowResend(phoneNumber);
      const response = await verify(await issue(phoneNumber));
      assert.equal(response.status, 204);
      return jar(response);
    }
    const me = (cookie: string) => call("me", {}, cookie);
    const refresh = (cookie: string) => call("refresh", {}, cookie);
    const logs: string[] = [];
    t.mock.method(console, "info", (...values: unknown[]) =>
      logs.push(values.join(" ")),
    );
    t.mock.method(console, "error", (...values: unknown[]) =>
      logs.push(values.join(" ")),
    );

    await t.test(
      "auth transport enforces method, origin, JSON type and size before changing state",
      async () => {
        const valid = {
          origin,
          "x-krishiora-csrf": "1",
          "content-type": "application/json",
        };
        for (const [body, status, expected] of [
          ["{", 400, "INVALID_REQUEST"],
          ["[]", 400, "VALIDATION_FAILED"],
          [
            JSON.stringify({ text: "x".repeat(4096) }),
            413,
            "PAYLOAD_TOO_LARGE",
          ],
        ] as const) {
          const res = await fetch(base + "logout", {
            method: "POST",
            headers: valid,
            body,
          });
          assert.equal(res.status, status);
          await code(res, expected);
          assert.equal(res.headers.get("cache-control"), "no-store");
          assert.equal(res.headers.get("x-content-type-options"), "nosniff");
          assert.equal(res.headers.get("x-frame-options"), "DENY");
          assert.equal(res.headers.get("set-cookie"), null);
        }
        for (const path of [
          "request-otp",
          "verify-otp",
          "refresh",
          "logout",
          "logout-all",
        ]) {
          const res = await call(path, {}, "", {
            "content-type": "text/plain",
          });
          assert.equal(res.status, 415);
          await code(res, "UNSUPPORTED_MEDIA_TYPE");
          assert.equal(res.headers.get("set-cookie"), null);
          const wrong = await fetch(base + path);
          assert.equal(wrong.status, 405);
          assert.equal(wrong.headers.get("allow"), "POST");
          for (const headers of [
            new Headers({ origin }),
            new Headers({ "x-krishiora-csrf": "1" }),
          ]) {
            const rejected = await fetch(base + path, {
              method: "POST",
              headers,
            });
            assert.equal(rejected.status, 403);
            await code(rejected, "CSRF_REJECTED");
          }
        }
        const preflight = await fetch(base + "logout", {
          method: "OPTIONS",
          headers: { origin, "access-control-request-method": "POST" },
        });
        assert.equal(
          preflight.headers.get("access-control-allow-origin"),
          origin,
        );
        assert.equal(
          preflight.headers.get("access-control-allow-credentials"),
          "true",
        );
        assert.equal(
          (await fetch(base + "me", { method: "POST", headers: valid })).status,
          405,
        );
      },
    );
    await t.test(
      "database authentication indexes and audit retention",
      async () => {
        for (const [collection, field] of [
          [Challenge, "cleanupAt"],
          [Session, "expiresAt"],
          [Audit, "expiresAt"],
          [Counter, "expiresAt"],
        ] as const) {
          const indexes = await collection.collection.listIndexes().toArray();
          assert.ok(
            indexes.some(
              (item) => item.key[field] === 1 && item.expireAfterSeconds === 0,
            ),
          );
        }
        const indexes = await Session.listIndexes();
        assert.ok(indexes.some((i) => i.key.refreshDigest === 1 && i.unique));
        assert.ok(indexes.some((i) => i.key.history === 1));
        assert.ok(
          indexes.some((i) => i.key.userId === 1 && i.key.revokedAt === 1),
        );
        const start = Date.now();
        await call("verify-otp", {
          phoneNumber: phone,
          challengeId: randomToken(),
          otp: "000000",
        });
        const record = await Audit.findOne({ event: "OTP_FAILED" })
          .lean()
          .orFail();
        assert.ok(record.expiresAt.getTime() >= start + c.auditMs);
        assert.ok(
          Object.keys(record).every((field) =>
            [
              "_id",
              "event",
              "expiresAt",
              "createdAt",
              "updatedAt",
              "__v",
            ].includes(field),
          ),
        );
      },
    );
    await t.test(
      "origin, header, strict fields, privacy and failed delivery",
      async () => {
        for (const path of [
          "request-otp",
          "verify-otp",
          "refresh",
          "logout",
          "logout-all",
        ]) {
          const bad = await call(path, {}, "", {
            origin: "https://untrusted.invalid",
          });
          assert.equal(bad.status, 403);
          assert.equal(bad.headers.get("access-control-allow-origin"), null);
          assert.equal(
            (await call(path, {}, "", { "x-krishiora-csrf": "" })).status,
            403,
          );
        }
        await code(await request("not-a-phone"), "INVALID_PHONE_NUMBER");
        await code(
          await call("request-otp", {
            phoneNumber: phone,
            preferredLanguage: "hi",
            roles: ["ADMIN"],
          }),
          "VALIDATION_FAILED",
        );
        await code(
          await verify({
            phoneNumber: phone,
            challengeId: randomToken(),
            otp: 123456,
          }),
          "VALIDATION_FAILED",
        );
        sms.fail = true;
        const res = await call("request-otp", {
          phoneNumber: "91234-56789",
          preferredLanguage: "hi",
        });
        await code(res, "SMS_DELIVERY_FAILED");
        sms.fail = false;
        const failed = await Challenge.findById("+919123456789").orFail();
        assert.equal(failed.delivery, "FAILED");
        assert.ok(sms.sent[0]!.message.includes("कृषिओरा"));
        await code(
          await verify({
            phoneNumber: failed._id,
            challengeId: failed.challengeId,
            otp: sms.sent[0]!.otp,
          }),
          "INVALID_OTP",
        );
        assert.equal(await UserModel.countDocuments(), 0);
      },
    );

    await t.test(
      "parallel cooldown, expiration, supersession and rolling attempt budget",
      async () => {
        const number = "8123456789";
        const results = await Promise.all(
          Array.from({ length: 6 }, () => request(number)),
        );
        assert.equal(results.filter((r) => r.ok).length, 1);
        for (const r of results.filter((r) => !r.ok))
          await code(r, "OTP_RESEND_COOLDOWN");
        await allowResend(number);
        const old = await issue(number);
        await Challenge.updateOne(
          { challengeId: old.challengeId },
          { $set: { expiresAt: new Date(0) } },
        );
        await code(await verify(old), "OTP_EXPIRED");
        await allowResend(number);
        const fresh = await issue(number);
        await code(await verify(old), "INVALID_OTP");
        await code(
          await verify({ ...fresh, phoneNumber: phone }),
          "INVALID_OTP",
        );
        const wrong = (otp: string) => (otp === "000000" ? "000001" : "000000");
        const failed = await Promise.all(
          Array.from({ length: 8 }, () =>
            verify({ ...fresh, otp: wrong(fresh.otp) }),
          ),
        );
        assert.ok(failed.every((r) => !r.ok));
        assert.equal((await Challenge.findById("+91" + number))?.attempts, 5);
        await code(await verify(fresh), "OTP_ATTEMPTS_EXCEEDED");
        await allowResend(number);
        const next = await issue(number);
        await code(
          await verify({ ...next, otp: wrong(next.otp) }),
          "RATE_LIMIT_EXCEEDED",
        );
        await code(await verify(next), "RATE_LIMIT_EXCEEDED");
        await allowResend(number);
        await code(await request(number), "RATE_LIMIT_EXCEEDED");
      },
    );

    await t.test(
      "single consumption, pending identity, protected storage, rotation and replay",
      async () => {
        const input = await issue(phone);
        await code(
          await verify({ ...input, phoneVerifiedAt: new Date() }),
          "VALIDATION_FAILED",
        );
        const results = await Promise.all([
          verify(input),
          verify({ ...input, phoneNumber: "+91 98765-43210" }),
        ]);
        assert.deepEqual(results.map((r) => r.status).sort(), [204, 400]);
        await code(await verify(input), "INVALID_OTP");
        const response = results.find((r) => r.ok)!;
        assert.equal(await response.text(), "");
        assert.equal(
          response.headers.get("access-control-allow-credentials"),
          "true",
        );
        const cookies = response.headers.getSetCookie();
        assert.equal(cookies.length, 2);
        for (const line of cookies) {
          assert.match(line, /HttpOnly/);
          assert.match(line, /SameSite=Strict/);
          assert.match(line, /Max-Age=/);
          assert.doesNotMatch(line, /Domain=/);
        }
        const original = jar(response);
        const user = await UserModel.findOne({ phoneNumber: phone }).orFail();
        assert.ok(user.phoneVerifiedAt && user.lastLoginAt);
        assert.deepEqual(await (await me(original)).json(), {
          id: user._id.toString(),
          roles: [],
          phoneNumber: "+91" + phone,
          preferredLanguage: "en",
          accountStatus: "PENDING",
          phoneVerified: true,
          onboardingCompleted: false,
          requiresOnboarding: true,
          scope: "onboarding",
          permissions: [
            "account:read:self",
            "sessions:revoke:self",
            "onboarding:select-role:self",
          ],
        });
        const stored = await Session.findOne({ userId: user._id }).orFail();
        const secret = original.split("kr_refresh=")[1]!;
        assert.equal(stored.refreshDigest, refreshDigest(secret));
        assert.equal(Buffer.from(secret, "base64url").length, 32);
        assert.match(
          (await Challenge.findById("+91" + phone).orFail()).digest,
          /^[a-f0-9]{64}$/,
        );
        const rotated = await refresh(original);
        assert.equal(rotated.status, 204);
        assert.notEqual(jar(rotated), original);
        assert.equal((await me(jar(rotated))).status, 200);
        assert.equal(
          (await Session.findById(stored._id).orFail()).expiresAt.getTime(),
          stored.expiresAt.getTime(),
        );
        assert.equal((await refresh(original)).status, 401);
        assert.equal((await me(jar(rotated))).status, 401);
        assert.equal((await refresh(jar(rotated))).status, 401);
        assert.ok(await Audit.exists({ event: "REPLAY" }));
        for (const value of [
          secret,
          input.otp,
          phone,
          original,
          sms.sent[0]!.message,
        ])
          assert.ok(!logs.join(" ").includes(value));
      },
    );

    await t.test(
      "regular account, concurrent rotation revokes winner, repeat logout and logout-all",
      async () => {
        const filter = { phoneNumber: phone };
        await UserModel.updateOne(filter, {
          $set: {
            accountStatus: "ACTIVE",
            roles: ["FARMER"],
            onboardingCompleted: true,
          },
        });
        const current = await signIn(phone);
        const data = await (await me(current)).json();
        assert.equal(data.scope, "regular");
        assert.deepEqual(data.roles, ["FARMER"]);
        const race = await Promise.all([refresh(current), refresh(current)]);
        assert.deepEqual(race.map((r) => r.status).sort(), [204, 401]);
        assert.equal((await me(jar(race.find((r) => r.ok)!))).status, 401);
        const first = await signIn(phone),
          second = await signIn(phone);
        const out = await call(
          "logout",
          {},
          "kr_access=expired; kr_refresh=" + first.split("kr_refresh=")[1],
        );
        assert.equal(out.status, 204);
        assert.ok(
          out.headers.getSetCookie().every((line) => line.includes("1970")),
        );
        assert.equal((await call("logout", {}, first)).status, 204);
        assert.equal((await me(first)).status, 401);
        assert.equal((await refresh(first)).status, 401);
        assert.equal((await me(second)).status, 200);
        const third = await signIn(phone);
        assert.equal(
          (await call("logout-all", { id: "other" }, second)).status,
          400,
        );
        assert.equal((await call("logout-all", {}, second)).status, 204);
        assert.equal((await me(second)).status, 401);
        assert.equal((await refresh(third)).status, 401);
        await allowResend(phone);
        await code(await request(phone), "RATE_LIMIT_EXCEEDED");
      },
    );

    await t.test(
      "suspension, privileged or mixed roles and absolute expiry",
      async () => {
        const number = "9999999999";
        const active = await signIn(number);
        const filter = { phoneNumber: number };
        await UserModel.updateOne(filter, {
          $set: { accountStatus: "SUSPENDED" },
        });
        await code(await me(active), "ACCOUNT_SUSPENDED");
        await code(await refresh(active), "ACCOUNT_SUSPENDED");
        await allowResend(number);
        await code(await verify(await issue(number)), "ACCOUNT_SUSPENDED");
        for (const roles of [
          ["EXPERT"],
          ["ADMIN", "FARMER"],
          ["FARMER", "RETAILER"],
        ]) {
          await UserModel.updateOne(filter, {
            $set: { accountStatus: "ACTIVE", roles },
          });
          await allowResend(number);
          await code(await verify(await issue(number)), "SMS_AUTH_NOT_ALLOWED");
          await code(await me(active), "SMS_AUTH_NOT_ALLOWED");
        }
        const cookie = await signIn("9876500000");
        await Session.updateOne(
          { refreshDigest: refreshDigest(cookie.split("kr_refresh=")[1]!) },
          { $set: { expiresAt: new Date(0) } },
        );
        assert.equal((await me(cookie)).status, 401);
        assert.equal((await refresh(cookie)).status, 401);
      },
    );

    await t.test(
      "failed session writes issue no replacement cookies and never claim successful logout",
      async (sub) => {
        const current = await signIn("9988776655");
        const failure = sub.mock.method(
          Session.collection,
          "updateOne",
          async () => {
            throw new mongoose.mongo.MongoNetworkError(
              "private driver details",
            );
          },
        );
        try {
          for (const path of ["refresh", "logout"]) {
            const result = await call(path, {}, current);
            assert.equal(result.status, 503);
            assert.deepEqual(await result.json(), {
              code: "DATABASE_UNAVAILABLE",
            });
            assert.equal(result.headers.get("set-cookie"), null);
          }
        } finally {
          failure.mock.restore();
        }
        assert.ok(!logs.join(" ").includes("private driver details"));
        assert.equal((await me(current)).status, 200);
        assert.equal((await call("logout", {}, current)).status, 204);
      },
    );
    await t.test(
      "concurrent verified account creation, persistent IP budgets and outage",
      async () => {
        const verified = {
          phoneNumber: "+916000000000",
          preferredLanguage: "hi" as const,
        };
        await Promise.all([login(c, verified), login(c, verified)]);
        assert.equal(
          await UserModel.countDocuments({ phoneNumber: verified.phoneNumber }),
          1,
        );
        assert.ok(await Counter.countDocuments());
        const shared = {
          ...c,
          hmac: randomBytes(32),
          refreshIp: 2,
          requestIp: 2,
          verifyIp: 2,
        };
        const urls = await Promise.all(
          [1, 2].map(async () => {
            const instance = createApp(
              origin,
              isDatabaseReady,
              shared,
              sms,
            ).listen(0, "127.0.0.1");
            t.after(() => instance.close());
            await once(instance, "listening");
            const addr = instance.address();
            assert.ok(addr && typeof addr === "object");
            return "http://127.0.0.1:" + addr.port + "/api/v1/auth/";
          }),
        );
        for (const path of ["refresh", "request-otp", "verify-otp"]) {
          const requests = await Promise.all(
            Array.from({ length: 6 }, (_, i) =>
              fetch(urls[i % 2]! + path, {
                method: "POST",
                headers: {
                  origin,
                  "x-krishiora-csrf": "1",
                  "x-forwarded-for": "192.0.2." + i,
                },
              }),
            ),
          );
          assert.deepEqual(requests.map((r) => r.status).sort(), [
            path === "refresh" ? 401 : 400,
            path === "refresh" ? 401 : 400,
            429,
            429,
            429,
            429,
          ]);
        }
        await disconnectDatabase();
        await code(await request(phone), "DATABASE_UNAVAILABLE");
        assert.equal((await me("")).status, 503);
      },
    );
  },
);
