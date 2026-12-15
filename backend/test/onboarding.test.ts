import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { createApp } from "../src/app.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseReady,
} from "../src/config/database.ts";
import { login } from "../src/modules/auth/session.service.ts";
import { Session, Audit } from "../src/modules/auth/models.ts";
import { UserModel } from "../src/modules/users/user.model.ts";
import { disposableMongo } from "./mongo.ts";

test(
  "initial role selection with isolated MongoDB",
  { timeout: 90000 },
  async (t) => {
    const db = await disposableMongo(t);
    if (!db) return;
    t.after(disconnectDatabase);
    await connectDatabase(db.uri);
    const config = readAuthConfig({
      NODE_ENV: "test",
      JWT_ACCESS_SECRET: randomBytes(32).toString("hex"),
      OTP_HMAC_SECRET: randomBytes(32).toString("hex"),
    });
    const origin = "https://example.invalid";
    const server = createApp(origin, isDatabaseReady, config).listen(
      0,
      "127.0.0.1",
    );
    t.after(() => server.close());
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const base = "http://127.0.0.1:" + address.port + "/api/v1";
    const farmer = { role: "FARMER" },
      retailer = { role: "RETAILER" };
    async function account(phoneNumber: string) {
      const { access } = await login(config, {
        phoneNumber,
        preferredLanguage: "en",
      });
      const cookie = "kr_access=" + access;
      const user = await UserModel.findOne({ phoneNumber }).orFail();
      const post = (body: unknown, headers: Record<string, string> = {}) =>
        fetch(base + "/onboarding/select-role", {
          method: "POST",
          headers: {
            origin,
            cookie,
            "Content-Type": "application/json",
            "X-Krishiora-CSRF": "1",
            ...headers,
          },
          body: JSON.stringify(body),
        });
      const me = async () =>
        (await fetch(base + "/auth/me", { headers: { cookie } })).json();
      return { post, user, me };
    }
    await t.test("strict authenticated request and origin", async () => {
      const { post, user } = await account("+919876543210");
      for (const cookie of ["", "kr_access=invalid"])
        assert.equal((await post(farmer, { cookie })).status, 401);
      for (const headers of [
        { origin: "https://wrong.invalid" },
        { "X-Krishiora-CSRF": "0" },
      ] as Record<string, string>[])
        assert.equal((await post(farmer, headers)).status, 403);
      for (const role of [
        "ADMIN",
        "EXPERT",
        "FPO",
        "BUYER",
        "farmer",
        null,
        ["FARMER", "RETAILER"],
        { $ne: null },
      ]) {
        const response = await post({ role });
        assert.equal(response.status, 400);
        assert.deepEqual(await response.json(), {
          code: "INVALID_ROLE_SELECTION",
        });
      }
      for (const key of [
        "userId",
        "roles",
        "permissions",
        "phoneVerifiedAt",
        "accountStatus",
        "onboardingCompleted",
      ])
        assert.equal((await post({ ...farmer, [key]: true })).status, 400);
      for (let i = 0; i < 6; i++) assert.equal((await post({})).status, 400);
      assert.equal((await post(farmer)).status, 429);
      assert.ok(await UserModel.exists({ _id: user._id, roles: { $size: 0 } }));
    });
    await t.test("live eligibility and revocation", async () => {
      const { post, user } = await account("+919876543211");
      for (const change of [
        { phoneVerifiedAt: null },
        { accountStatus: "SUSPENDED" },
        { accountStatus: "ACTIVE" },
        { onboardingCompleted: true },
        { roles: ["ADMIN"] },
        { roles: ["FARMER", "RETAILER"] },
      ]) {
        await UserModel.updateOne(
          { _id: user._id },
          {
            $set: {
              phoneVerifiedAt: new Date(),
              accountStatus: "PENDING",
              roles: [],
              onboardingCompleted: false,
              ...change,
            },
          },
        );
        assert.equal((await post(farmer)).status, 403);
      }
      await UserModel.updateOne({ _id: user._id }, { $set: { roles: [] } });
      await Session.updateMany(
        { userId: user._id },
        { $set: { revokedAt: new Date() } },
      );
      assert.equal((await post(farmer)).status, 401);
      const another = await account("+919876543212");
      await Session.updateMany(
        { userId: another.user._id },
        { $set: { expiresAt: new Date(0) } },
      );
      assert.equal((await another.post(farmer)).status, 401);
    });
    for (const choice of [farmer, retailer])
      await t.test(
        choice.role + " preserves pending state and removes the grant",
        async () => {
          const { post, user, me } = await account(
            choice === farmer ? "+919876543213" : "+919876543214",
          );
          const before = await me();
          assert.ok(before.permissions.includes("onboarding:select-role:self"));
          const response = await post(choice);
          assert.equal(response.status, 204);
          assert.equal(response.headers.get("set-cookie"), null);
          assert.equal(response.headers.get("cache-control"), "no-store");
          assert.deepEqual(await me(), {
            ...before,
            roles: [choice.role],
            permissions: ["account:read:self", "sessions:revoke:self"],
            accountStatus: "PENDING",
            scope: "onboarding",
            requiresOnboarding: true,
            onboardingCompleted: false,
          });
          assert.ok(
            await UserModel.exists({
              _id: user._id,
              phoneVerifiedAt: user.phoneVerifiedAt,
              preferredLanguage: "en",
              lastLoginAt: user.lastLoginAt,
            }),
          );
          for (const body of [farmer, retailer])
            assert.equal((await post(body)).status, 409);
        },
      );
    await t.test("only one simultaneous request succeeds", async () => {
      const { post, me } = await account("+919876543215");
      const choices = [farmer, retailer, farmer, retailer];
      const statuses = await Promise.all(
        choices.map(async (choice) => (await post(choice)).status),
      );
      assert.deepEqual((await me()).roles, [
        choices[statuses.indexOf(204)]?.role,
      ]);
      assert.deepEqual(statuses.sort(), [204, 409, 409, 409]);
      assert.equal(await Audit.countDocuments({ event: "ROLE_SELECTED" }), 3);
      assert.ok(await Audit.exists({ event: "ROLE_SELECTION_DENIED" }));
    });
    const { post } = await account("+919876543216");
    await disconnectDatabase();
    assert.equal((await post(farmer)).status, 503);
  },
);
