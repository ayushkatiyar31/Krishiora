import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { createApp } from "../src/app.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../src/config/database.ts";
import { login } from "../src/modules/auth/session.service.ts";
import { UserModel } from "../src/modules/users/user.model.ts";
import { RetailerProfile } from "../src/modules/onboarding/retailer.model.ts";
import { disposableMongo } from "./mongo.ts";

test("retailer shop management ownership, visibility and re-verification security", { timeout: 90000 }, async (t) => {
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
  const server = createApp(origin, isDatabaseReady, config).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = "http://127.0.0.1:" + address.port + "/api/v1";

  async function account(phoneNumber: string) {
    const { access } = await login(config, { phoneNumber, preferredLanguage: "en" });
    const cookie = "kr_access=" + access;
    const user = await UserModel.findOne({ phoneNumber }).orFail();
    return { cookie, id: String(user._id) };
  }
  const owner = await account("+919876543210");
  const other = await account("+919876543211");
  const headers = (cookie: string, csrf = "1") => ({ origin, cookie, "Content-Type": "application/json", "X-Krishiora-CSRF": csrf });
  await fetch(base + "/onboarding/select-role", { method: "POST", headers: headers(owner.cookie), body: JSON.stringify({ role: "RETAILER" }) });
  const profile = {
    ownerName: "Owner",
    shopName: "Secure Shop",
    businessCategory: "AGRI_INPUTS",
    contactNumber: "+919876543210",
    state: "Uttar Pradesh",
    district: "Meerut",
    villageCity: "Sardhana",
    pinCode: "250001",
    address: "Main Road",
    productCategories: ["SEEDS"],
  };
  assert.equal((await fetch(base + "/onboarding/retailer", { method: "POST", headers: headers(owner.cookie), body: JSON.stringify(profile) })).status, 204);
  await RetailerProfile.updateOne({ userId: new (await import("mongoose")).Types.ObjectId(owner.id) }, { $set: { businessVerificationStatus: "VERIFIED" } });
  const get = await fetch(base + "/onboarding/retailer/shop", { headers: { origin, cookie: owner.cookie } });
  assert.equal(get.status, 200);
  const management = await get.json();
  const hours = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map((day) => ({ day, open: "09:00", close: "18:00", closed: false }));
  const body = {
    shopName: profile.shopName,
    businessCategory: profile.businessCategory,
    contactNumber: profile.contactNumber,
    state: profile.state,
    district: profile.district,
    villageCity: profile.villageCity,
    pinCode: profile.pinCode,
    address: profile.address,
    productCategories: profile.productCategories,
    openingHours: hours,
    serviceCategories: ["SEEDS"],
    availability: "AVAILABLE",
    publicVisible: true,
    profileVersion: management.profile.profileVersion,
    shopVersion: management.shop.shopVersion,
  };
  const visible = await fetch(base + "/onboarding/retailer/shop", { method: "PUT", headers: headers(owner.cookie), body: JSON.stringify(body) });
  assert.equal(visible.status, 200);

  const stale = await fetch(base + "/onboarding/retailer/shop", { method: "PUT", headers: headers(owner.cookie), body: JSON.stringify(body) });
  assert.equal(stale.status, 409);

  const csrf = await fetch(base + "/onboarding/retailer/shop", { method: "PUT", headers: headers(owner.cookie, "0"), body: JSON.stringify(body) });
  assert.equal(csrf.status, 403);

  const latest = await (await fetch(base + "/onboarding/retailer/shop", { headers: { origin, cookie: owner.cookie } })).json();
  const changed = {
    shopName: "Changed Sensitive Name",
    businessCategory: profile.businessCategory,
    contactNumber: profile.contactNumber,
    state: profile.state,
    district: profile.district,
    villageCity: profile.villageCity,
    pinCode: profile.pinCode,
    address: profile.address,
    productCategories: profile.productCategories,
    openingHours: hours,
    serviceCategories: ["SEEDS"],
    availability: "AVAILABLE",
    publicVisible: false,
    profileVersion: latest.profile.profileVersion,
    shopVersion: latest.shop.shopVersion,
  };
  const reverify = await fetch(base + "/onboarding/retailer/shop", { method: "PUT", headers: headers(owner.cookie), body: JSON.stringify(changed) });
  assert.equal(reverify.status, 200);
  const changedProfile = await RetailerProfile.findOne({ userId: new (await import("mongoose")).Types.ObjectId(owner.id) }).lean();
  assert.equal(changedProfile?.businessVerificationStatus, "NEEDS_RESUBMISSION");

  await fetch(base + "/onboarding/select-role", { method: "POST", headers: headers(other.cookie), body: JSON.stringify({ role: "RETAILER" }) });
  const denied = await fetch(base + "/onboarding/retailer/shop", { headers: { origin, cookie: other.cookie } });
  assert.notEqual(denied.status, 200);
});
