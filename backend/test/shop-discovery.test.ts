import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { createApp } from "../src/app.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../src/config/database.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { RetailerProfile } from "../src/modules/onboarding/retailer.model.ts";
import { RetailerShop } from "../src/modules/onboarding/retailer-shop.model.ts";
import { RetailerVerification } from "../src/modules/onboarding/retailer-verification.model.ts";
import { UserModel } from "../src/modules/users/user.model.ts";
import { login } from "../src/modules/auth/session.service.ts";
import { disposableMongo } from "./mongo.ts";

test("nearby shop discovery filters verified public eligible shops, sorts, paginates and hides private data", { timeout: 90000 }, async (t) => {
  const db = await disposableMongo(t, true);
  if (!db) return;
  t.after(disconnectDatabase);
  await connectDatabase(db.uri);
  assert.ok((await RetailerShop.collection.indexes()).some((index) => index.name === "location_2dsphere" && index.key.location === "2dsphere"));
  const config = readAuthConfig({ NODE_ENV: "test", JWT_ACCESS_SECRET: randomBytes(32).toString("hex"), OTP_HMAC_SECRET: randomBytes(32).toString("hex"), NEARBY_SHOP_REQUESTS_PER_HOUR: "2" });
  const origin = "https://shops.example.invalid";
  const server = createApp(origin, isDatabaseReady, config).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address(); assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}/api/v1`;

  async function user(phoneNumber: string, roles: ("FARMER" | "RETAILER")[]) {
    const account = await UserModel.create({ fullName: "Private Account Name", phoneNumber, roles, preferredLanguage: "en", phoneVerifiedAt: new Date(), accountStatus: "ACTIVE", onboardingCompleted: true, lastLoginAt: null });
    const tokens = await login(config, { phoneNumber, preferredLanguage: "en" });
    return { id: String(account._id), cookie: `kr_access=${tokens.access}` };
  }
  async function shop(phoneNumber: string, name: string, coordinates: number[], status: "VERIFIED" | "NEEDS_RESUBMISSION", publicVisible: boolean, serviceCategories: ("SEEDS" | "TOOLS")[] = ["SEEDS"]) {
    const retailer = await user(phoneNumber, ["RETAILER"]);
    const profile = await RetailerProfile.create({ userId: retailer.id, ownerName: "Private Owner", shopName: name, businessCategory: "AGRI_INPUTS", contactNumber: phoneNumber, state: "Uttar Pradesh", district: "Meerut", villageCity: "Sardhana", pinCode: "250001", address: "Private Road, Sardhana", productCategories: ["SEEDS"], businessVerificationStatus: status, version: 1 });
    if (status === "VERIFIED") await RetailerVerification.create({ userId: retailer.id, legalName: name, licences: [], documents: [], status: "VERIFIED", statusHistory: [], reviewVersion: 1 });
    await RetailerShop.create({ userId: retailer.id, serviceCategories, availability: "AVAILABLE", publicVisible, location: { type: "Point", coordinates }, version: 1 });
    return { ...retailer, profile };
  }

  const farmer = await user("+919876543210", ["FARMER"]);
  await shop("+919876543211", "Verified Nearby", [74.0, 29.0], "VERIFIED", true, ["SEEDS", "TOOLS"]);
  await shop("+919876543212", "Verified Farther", [74.02, 29.0], "VERIFIED", true, ["TOOLS"]);
  await shop("+919876543213", "Hidden Shop", [74.001, 29.0], "VERIFIED", false);
  await shop("+919876543214", "Reverification Shop", [74.001, 29.0], "NEEDS_RESUBMISSION", true);
  const suspended = await shop("+919876543215", "Suspended Shop", [74.001, 29.0], "VERIFIED", true);
  await UserModel.updateOne({ _id: suspended.id }, { $set: { accountStatus: "SUSPENDED" } });

  const headers = { origin, cookie: farmer.cookie };
  const visible = await RetailerShop.findOne({ userId: (await RetailerProfile.findOne({ shopName: "Verified Nearby" }).orFail()).userId }).orFail();
  const detail = await fetch(base + "/shops/" + visible.id, { headers });
  assert.equal(detail.status, 200);
  const publicDetail = await detail.json();
  assert.equal(publicDetail.shopName, "Verified Nearby");
  assert.deepEqual(publicDetail.location.coordinates, [74, 29]);
  for (const forbidden of ["userId", "ownerName", "contactNumber", "phoneNumber", "documents", "licences", "account", "verification", "profile"]) assert.equal(forbidden in publicDetail, false);
  assert.equal((await fetch(base + "/shops/" + visible.id)).status, 401);
  await RetailerShop.updateOne({ _id: visible._id }, { $set: { publicVisible: false } });
  assert.equal((await fetch(base + "/shops/" + visible.id, { headers })).status, 404);
  await RetailerShop.updateOne({ _id: visible._id }, { $set: { publicVisible: true } });
  const filtered = await fetch(base + "/shops/nearby?latitude=29&longitude=74&radiusKm=10&serviceCategory=TOOLS&page=1&pageSize=1", { headers });
  assert.equal(filtered.status, 200);
  const first = await filtered.json() as { items: Record<string, unknown>[]; total: number; page: number; pageSize: number; radiusKm: number };
  assert.equal(first.total, 2);
  assert.equal(first.items.length, 1);
  assert.equal(first.items[0]!.shopName, "Verified Nearby");
  assert.equal(first.page, 1);
  assert.equal(first.pageSize, 1);
  assert.equal(first.radiusKm, 10);
  assert.equal(typeof first.items[0]!.distanceMeters, "number");
  for (const forbidden of ["phoneNumber", "contactNumber", "ownerName", "licenceNumber", "registrationNumber", "documents", "coordinates", "userId", "eligibleAccount", "verification"]) assert.equal(forbidden in first.items[0]!, false);
  const second = await (await fetch(base + "/shops/nearby?latitude=29&longitude=74&radiusKm=10&serviceCategory=TOOLS&page=2&pageSize=1", { headers })).json() as typeof first;
  assert.equal(second.items[0]!.shopName, "Verified Farther");
  assert.equal((await fetch(base + "/shops/nearby?latitude=29&longitude=74", { headers })).status, 429);

  for (const query of ["latitude=91&longitude=74", "latitude=29&longitude=181", "latitude=29&longitude=74&radiusKm=0", "latitude=29&longitude=74&serviceCategory=PESTICIDE", "latitude=29&longitude=74&extra=1", "latitude=29&latitude=30&longitude=74"]) {
    const response = await fetch(base + "/shops/nearby?" + query, { headers });
    assert.equal(response.status, 400, query);
  }
  const retailer = await user("+919876543216", ["RETAILER"]);
  assert.equal((await fetch(base + "/shops/nearby?latitude=29&longitude=74", { headers: { origin, cookie: retailer.cookie } })).status, 403);
  const mixed = await user("+919876543217", ["RETAILER"]);
  await UserModel.updateOne({ _id: mixed.id }, { $set: { roles: ["FARMER", "RETAILER"] } });
  assert.notEqual((await fetch(base + "/shops/nearby?latitude=29&longitude=74", { headers: { origin, cookie: mixed.cookie } })).status, 200);
});

test("retailer location update validates coordinates, uses version checks and requires renewed public consent", { timeout: 90000 }, async (t) => {
  const db = await disposableMongo(t, true);
  if (!db) return;
  t.after(disconnectDatabase);
  await connectDatabase(db.uri);
  const config = readAuthConfig({ NODE_ENV: "test", JWT_ACCESS_SECRET: randomBytes(32).toString("hex"), OTP_HMAC_SECRET: randomBytes(32).toString("hex") });
  const origin = "https://shops.example.invalid";
  const server = createApp(origin, isDatabaseReady, config).listen(0, "127.0.0.1"); t.after(() => server.close()); await once(server, "listening");
  const address = server.address(); assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}/api/v1`;
  const phoneNumber = "+919876543210";
  const account = await UserModel.create({ fullName: "Owner", phoneNumber, roles: ["RETAILER"], preferredLanguage: "en", phoneVerifiedAt: new Date(), accountStatus: "ACTIVE", onboardingCompleted: true, lastLoginAt: null });
  const tokens = await login(config, { phoneNumber, preferredLanguage: "en" });
  await RetailerProfile.create({ userId: account._id, ownerName: "Owner", shopName: "Shop", businessCategory: "AGRI_INPUTS", contactNumber: phoneNumber, state: "Uttar Pradesh", district: "Meerut", villageCity: "Sardhana", pinCode: "250001", address: "Road", productCategories: ["SEEDS"], businessVerificationStatus: "VERIFIED", version: 1 });
  await RetailerShop.create({ userId: account._id, serviceCategories: ["SEEDS"], availability: "AVAILABLE", publicVisible: true, location: { type: "Point", coordinates: [74, 29] }, version: 2 });
  const headers = { origin, cookie: `kr_access=${tokens.access}`, "Content-Type": "application/json", "X-Krishiora-CSRF": "1" };
  const invalid = await fetch(base + "/onboarding/retailer/shop/location", { method: "PUT", headers, body: JSON.stringify({ latitude: 91, longitude: 74, shopVersion: 2 }) });
  assert.equal(invalid.status, 400);
  const saved = await fetch(base + "/onboarding/retailer/shop/location", { method: "PUT", headers, body: JSON.stringify({ latitude: 29.1, longitude: 74.1, shopVersion: 2 }) });
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), { shopVersion: 3, publicVisible: false });
  const shopRecord = await RetailerShop.findOne({ userId: account._id }).lean().orFail();
  assert.deepEqual(shopRecord.location, { type: "Point", coordinates: [74.1, 29.1] });
  assert.equal(shopRecord.publicVisible, false);
  assert.equal((await fetch(base + "/onboarding/retailer/shop/location", { method: "PUT", headers, body: JSON.stringify({ latitude: 29.1, longitude: 74.1, shopVersion: 2 }) })).status, 409);
  await assert.rejects(RetailerShop.updateOne({ userId: account._id }, { $set: { location: { type: "Point", coordinates: [200, 95] } } }, { runValidators: true }));
});
