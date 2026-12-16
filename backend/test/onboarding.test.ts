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
import { FarmerProfile } from "../src/modules/onboarding/farmer.model.ts";
import { RetailerProfile } from "../src/modules/onboarding/retailer.model.ts";

test(
  "role selection and farmer profiles with isolated MongoDB",
  { timeout: 90000 },
  async (t) => {
    const db = await disposableMongo(t, true);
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
      return { post, user, me, cookie };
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
            permissions: [
              "account:read:self",
              "sessions:revoke:self",
              choice === farmer
                ? "farmer-profile:create:self"
                : "retailer-profile:create:self",
            ],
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
    const a = await account("+919876543217");
    const b = await account("+919876543218");
    const profile = {
      fullName: "सीमा देवी",
      state: "उत्तर प्रदेश",
      district: "मेरठ",
      village: "सरधना",
      preferredLanguage: "hi" as const,
    };
    function call(
      cookie: string,
      method = "GET",
      body?: unknown,
      csrf = "1",
      path = "farmer",
    ) {
      return fetch(base + "/onboarding/" + path, {
        method,
        headers: {
          cookie,
          origin,
          "Content-Type": "application/json",
          "X-Krishiora-CSRF": csrf,
        },
        body: JSON.stringify(body),
      });
    }
    await t.test(
      "farmer profile ownership, strict input and CSRF",
      async () => {
        assert.equal((await call("", "POST", profile)).status, 401);
        assert.equal((await call(a.cookie, "POST", profile)).status, 403);
        await b.post(retailer);
        for (const method of ["GET", "POST", "PUT"])
          assert.equal(
            (
              await call(
                b.cookie,
                method,
                method === "GET" ? undefined : profile,
              )
            ).status,
            403,
          );
        assert.equal((await a.post(farmer)).status, 204);
        assert.equal((await call(a.cookie, "POST", profile, "")).status, 403);
        for (const change of [
          { fullName: " " },
          { state: 123 },
          { preferredLanguage: "fr" },
          { userId: b.user.id },
          { accountStatus: "ACTIVE" },
          { version: 1 },
          { activities: ["ADMIN"] },
          { majorCrops: [{}] },
          { landSize: -3, landUnit: "ACRE" },
          { landUnit: "ACRE" },
          { landSize: 1 },
        ])
          assert.equal(
            (await call(a.cookie, "POST", { ...profile, ...change })).status,
            400,
          );
        assert.equal((await a.me()).accountStatus, "PENDING");
      },
    );
    await t.test(
      "unique profile index failure rolls back account activation",
      async () => {
        const existing = await FarmerProfile.create({
          ...profile,
          userId: a.user._id,
          version: 1,
        });
        assert.equal((await call(a.cookie, "POST", profile)).status, 409);
        const before = await a.me();
        assert.equal(before.accountStatus, "PENDING");
        assert.equal(before.onboardingCompleted, false);
        assert.equal(before.preferredLanguage, "en");
        await existing.deleteOne();
      },
    );
    await t.test(
      "concurrent completion and versioned replacement stay consistent",
      async () => {
        const race = await Promise.all(
          [1, 2].map(() => call(a.cookie, "POST", profile)),
        );
        assert.equal(race.filter((r) => r.status === 204).length, 1);
        assert.ok(race.every((r) => [204, 403, 409].includes(r.status)));
        assert.equal((await call(a.cookie, "POST", profile)).status, 403);
        assert.equal(
          await FarmerProfile.countDocuments({ userId: a.user._id }),
          1,
        );
        const me = await a.me();
        assert.equal(me.accountStatus, "ACTIVE");
        assert.equal(me.onboardingCompleted, true);
        assert.equal(me.requiresOnboarding, false);
        assert.equal(me.scope, "onboarding");
        assert.equal(me.preferredLanguage, "hi");
        assert.deepEqual(await (await call(a.cookie)).json(), {
          ...profile,
          activities: [],
          majorCrops: [],
          version: 1,
        });
        const updated = {
          ...profile,
          version: 1,
          activities: ["CROPS"],
          majorCrops: ["धान"],
          landSize: 2.5,
          landUnit: "ACRE",
        };
        assert.equal((await call(a.cookie, "PUT", updated, "0")).status, 403);
        const writes = await Promise.all(
          ["Asha", "Deepa"].map((fullName) =>
            call(a.cookie, "PUT", { ...updated, fullName }),
          ),
        );
        assert.deepEqual(writes.map((r) => r.status).sort(), [204, 409]);
        const saved = await (await call(a.cookie)).json();
        assert.deepEqual(saved, {
          ...updated,
          version: 2,
          fullName: (await a.me()).fullName,
        });
        assert.equal(
          (await call(a.cookie, "PUT", { ...profile, version: 2 })).status,
          204,
        );
        assert.deepEqual(await (await call(a.cookie)).json(), {
          ...profile,
          activities: [],
          majorCrops: [],
          version: 3,
        });
        const other = await account("+919876543219");
        await other.post(farmer);
        assert.equal(
          (await call(other.cookie, "POST", { ...profile, fullName: "Other" }))
            .status,
          204,
        );
        assert.equal(
          (await (await call(other.cookie)).json()).fullName,
          "Other",
        );
        assert.equal(
          (await call(other.cookie, "PUT", { ...updated, userId: a.user.id }))
            .status,
          400,
        );
        await UserModel.updateOne(
          { _id: a.user._id },
          { $set: { accountStatus: "SUSPENDED" } },
        );
        assert.equal((await call(a.cookie)).status, 403);
        await Session.updateMany(
          { userId: other.user._id },
          { $set: { revokedAt: new Date() } },
        );
        assert.equal((await call(other.cookie, "PUT", updated)).status, 401);
      },
    );
    const shop = {
      ownerName: "आशा",
      shopName: "कृषि सेवा केंद्र",
      businessCategory: "MIXED" as const,
      contactNumber: "+919876543210",
      state: "Bihar",
      district: "Patna",
      villageCity: "Patna",
      pinCode: "800001",
      address: "12, Main Road",
      productCategories: ["TOOLS" as const],
      licenceNumber: "AB-10",
    };
    const request = (
      cookie: string,
      method = "GET",
      body?: unknown,
      csrf = "1",
    ) => call(cookie, method, body, csrf, "retailer");
    const second = await account("+919876543220");
    await second.post(retailer);
    await t.test(
      "retailer validation, authorization and verification boundary",
      async () => {
        assert.equal((await request("", "POST", shop)).status, 401);
        const farmerAccount = await account("+919876543221");
        await farmerAccount.post(farmer);
        assert.equal(
          (await request(farmerAccount.cookie, "POST", shop)).status,
          403,
        );
        assert.equal((await request(b.cookie, "POST", shop, "")).status, 403);
        assert.equal((await request(b.cookie)).status, 403);
        for (const change of [
          { ownerName: "" },
          { businessCategory: "UNKNOWN" },
          { shopName: {} },
          { userId: second.user.id },
          { businessVerificationStatus: "VERIFIED" },
          { accountStatus: "ACTIVE" },
          { pinCode: "012345" },
          { contactNumber: "123" },
          { licenceNumber: [] },
          { productCategories: [] },
          { productCategories: ["TOOLS", "TOOLS"] },
          { productCategories: ["INVALID"] },
        ])
          assert.equal(
            (await request(b.cookie, "POST", { ...shop, ...change })).status,
            400,
          );
        const existing = await RetailerProfile.create({
          ...shop,
          userId: b.user._id,
          version: 1,
        });
        assert.equal((await request(b.cookie, "POST", shop)).status, 409);
        const before = await b.me();
        assert.equal(before.accountStatus, "PENDING");
        assert.equal(before.onboardingCompleted, false);
        assert.equal(before.fullName, undefined);
        await existing.deleteOne();
      },
    );
    await t.test(
      "retailer creation is atomic and activation leaves shop unverified",
      async () => {
        const race = await Promise.all(
          [1, 2].map(() => request(b.cookie, "POST", shop)),
        );
        assert.equal(race.filter((r) => r.status === 204).length, 1);
        assert.ok(race.every((r) => [204, 403, 409].includes(r.status)));
        assert.equal(
          await RetailerProfile.countDocuments({ userId: b.user._id }),
          1,
        );
        assert.equal((await request(b.cookie, "POST", shop)).status, 403);
        const me = await b.me();
        assert.equal(me.accountStatus, "ACTIVE");
        assert.equal(me.onboardingCompleted, true);
        assert.equal(me.phoneNumber, b.user.phoneNumber);
        assert.equal(me.businessVerificationStatus, "UNVERIFIED");
        assert.equal(me.licenceNumber, undefined);
        assert.deepEqual(me.permissions, [
          "account:read:self",
          "sessions:revoke:self",
          "retailer-profile:read:self",
          "retailer-profile:update:self",
        ]);
        assert.deepEqual(await (await request(b.cookie)).json(), {
          ...shop,
          businessVerificationStatus: "UNVERIFIED",
          version: 1,
        });
      },
    );
    await t.test(
      "retailer updates enforce ownership and version and never verify",
      async () => {
        assert.equal(
          (
            await request(second.cookie, "POST", {
              ...shop,
              ownerName: "Ravi",
              licenceNumber: undefined,
            })
          ).status,
          204,
        );
        const update = {
          ...shop,
          version: 1,
          registrationNumber: "TEST/12",
          licenceNumber: undefined,
        };
        for (const change of [
          { userId: second.user.id },
          { businessVerificationStatus: "VERIFIED" },
          { version: 0 },
        ])
          assert.equal(
            (await request(b.cookie, "PUT", { ...update, ...change })).status,
            400,
          );
        assert.equal((await request(b.cookie, "PUT", update, "0")).status, 403);
        const writes = await Promise.all(
          ["Maya", "Asha"].map((ownerName) =>
            request(b.cookie, "PUT", { ...update, ownerName }),
          ),
        );
        assert.deepEqual(writes.map((r) => r.status).sort(), [204, 409]);
        const saved = await (await request(b.cookie)).json();
        assert.equal(saved.version, 2);
        assert.equal(saved.businessVerificationStatus, "UNVERIFIED");
        assert.equal(saved.ownerName, (await b.me()).fullName);
        assert.equal(saved.registrationNumber, "TEST/12");
        assert.equal(saved.licenceNumber, undefined);
        assert.equal(
          (await (await request(second.cookie)).json()).ownerName,
          "Ravi",
        );
        await UserModel.updateOne(
          { _id: b.user._id },
          { $set: { accountStatus: "SUSPENDED" } },
        );
        assert.equal((await request(b.cookie)).status, 403);
        await Session.updateMany(
          { userId: second.user._id },
          { $set: { revokedAt: new Date() } },
        );
        assert.equal((await request(second.cookie, "PUT", update)).status, 401);
      },
    );
    const { post } = await account("+919876543216");
    await disconnectDatabase();
    assert.equal((await call(a.cookie, "POST", profile)).status, 503);
    assert.equal((await post(farmer)).status, 503);
    await t.test(
      "standalone MongoDB never falls back to partial activation",
      async (sub) => {
        const standalone = await disposableMongo(sub);
        if (!standalone) return;
        sub.after(disconnectDatabase);
        await connectDatabase(standalone.uri);
        const pending = await account("+919876543210");
        assert.equal((await pending.post(farmer)).status, 204);
        const response = await call(pending.cookie, "POST", profile);
        assert.equal(response.status, 503);
        assert.deepEqual(await response.json(), {
          code: "TRANSACTIONS_UNAVAILABLE",
        });
        assert.equal((await pending.me()).accountStatus, "PENDING");
        assert.equal(await FarmerProfile.countDocuments(), 0);
      },
    );
  },
);
