import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { Types } from "mongoose";
import { createApp } from "../src/app.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../src/config/database.ts";
import { disposableMongo } from "./mongo.ts";
import { UserModel } from "../src/modules/users/user.model.ts";
import { RetailerProfile } from "../src/modules/onboarding/retailer.model.ts";
import { RetailerShop } from "../src/modules/onboarding/retailer-shop.model.ts";
import { RetailerVerification } from "../src/modules/onboarding/retailer-verification.model.ts";
import { login } from "../src/modules/auth/session.service.ts";

test("indexed geospatial discovery accuracy, pagination and bounded local performance", { timeout: 120000 }, async (t) => {
  const db = await disposableMongo(t, true); assert.ok(db);
  t.after(disconnectDatabase); await connectDatabase(db.uri);
  const config = readAuthConfig({ NODE_ENV: "test", JWT_ACCESS_SECRET: randomBytes(32).toString("hex"), OTP_HMAC_SECRET: randomBytes(32).toString("hex") });
  const farmer = await UserModel.create({ phoneNumber: "+919876543210", roles: ["FARMER"], phoneVerifiedAt: new Date(), accountStatus: "ACTIVE", onboardingCompleted: true });
  const session = await login(config, { phoneNumber: farmer.phoneNumber, preferredLanguage: "en" });
  const users = Array.from({ length: 300 }, (_, i) => ({ _id: new Types.ObjectId(), phoneNumber: `+91990000${String(i).padStart(4, "0")}`, roles: ["RETAILER"], phoneVerifiedAt: new Date(), accountStatus: "ACTIVE", onboardingCompleted: true }));
  // Raw test fixtures intentionally contain no private documents and use disposable storage only.
  await UserModel.collection.insertMany(users);
  await RetailerProfile.collection.insertMany(users.map((user, i) => ({ userId: user._id, shopName: `Shop ${i}`, businessCategory: "AGRI_INPUTS", state: "Haryana", district: "Hisar", villageCity: "Hisar", address: "Market", businessVerificationStatus: "VERIFIED" })));
  await RetailerVerification.collection.insertMany(users.map((user) => ({ userId: user._id, status: "VERIFIED" })));
  await RetailerShop.collection.insertMany(users.map((user, i) => ({ userId: user._id, location: { type: "Point", coordinates: [75.72, 29.15 + i * 0.001] }, publicVisible: true, serviceCategories: [i % 2 ? "TOOLS" : "SEEDS"], availability: "AVAILABLE" })));
  const explanation = await RetailerShop.aggregate([{ $geoNear: { near: { type: "Point", coordinates: [75.72, 29.15] }, key: "location", distanceField: "distance", maxDistance: 50000, spherical: true } }]).explain("executionStats");
  assert.match(JSON.stringify(explanation), /location_2dsphere/);
  const server = createApp("https://geo.example.invalid", isDatabaseReady, config).listen(0, "127.0.0.1");
  t.after(() => server.close()); await once(server, "listening"); const address = server.address(); assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}/api/v1/shops/nearby?latitude=29.15&longitude=75.72&radiusKm=50&pageSize=50`;
  const durations: number[] = [];
  async function get(extra: string) {
    const started = performance.now(); const response = await fetch(base + extra, { headers: { cookie: `kr_access=${session.access}` } });
    assert.equal(response.status, 200); const body = await response.json(); durations.push(performance.now() - started); return body;
  }
  const first = await get("&page=1"); const second = await get("&page=2");
  assert.equal(first.total, 300); assert.equal(first.items.length, 50);
  assert.equal(first.items[0].distanceMeters, 0);
  // Latitude spacing is about 111m. Public distances are rounded to 100m.
  assert.ok(Math.abs(first.items[10].distanceMeters - 1112) <= 100);
  const all = [...first.items, ...second.items];
  assert.equal(new Set(all.map((item) => item.id)).size, 100);
  assert.ok(all.every((item, index) => !index || item.distanceMeters >= all[index - 1].distanceMeters));
  const filtered = await get("&serviceCategory=SEEDS"); assert.equal(filtered.total, 150);
  assert.ok(filtered.items.every((item: { serviceCategories: string[] }) => item.serviceCategories.includes("SEEDS")));
  for (let i = 0; i < 3; i++) await get("&page=1");
  const max = Math.max(...durations); assert.ok(max < 5000, "local 300-shop query must finish within the server query budget");
  console.log(`SHOP_PERFORMANCE shops=300 requests=${durations.length} maxMs=${Math.round(max)} meanMs=${Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)} index=location_2dsphere`);
});
