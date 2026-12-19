import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createApp } from "../src/app.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../src/config/database.ts";
import { login } from "../src/modules/auth/session.service.ts";
import { UserModel } from "../src/modules/users/user.model.ts";
import { Farm, LandParcel } from "../src/modules/farms/farm.model.ts";
import { CropCycle } from "../src/modules/farms/crop.model.ts";
import { FarmActivity } from "../src/modules/farms/activity.model.ts";
import { ParcelRecord } from "../src/modules/farms/records.model.ts";
import { disposableMongo } from "./mongo.ts";

test("insights aggregate owned active data and enforce regular farmer access", { timeout: 90000 }, async (t) => {
  const db = await disposableMongo(t, true);
  if (!db) return;
  t.after(disconnectDatabase);
  await connectDatabase(db.uri);
  const config = readAuthConfig({ NODE_ENV: "test", JWT_ACCESS_SECRET: randomBytes(32).toString("hex"), OTP_HMAC_SECRET: randomBytes(32).toString("hex") });
  const origin = "https://example.invalid";
  const server = createApp(origin, isDatabaseReady, config).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}/api/v1/farms/insights`;
  async function account(phoneNumber: string, role: "FARMER" | "RETAILER") {
    const onboarding = await login(config, { phoneNumber, preferredLanguage: "hi" });
    const user = await UserModel.findOneAndUpdate({ phoneNumber }, { roles: [role], accountStatus: "ACTIVE", onboardingCompleted: true }, { returnDocument: "after" }).orFail();
    const regular = await login(config, { phoneNumber, preferredLanguage: "hi" });
    return { user, cookie: `kr_access=${regular.access}`, onboardingCookie: `kr_access=${onboarding.access}` };
  }
  const farmer = await account("+919876543210", "FARMER");
  const foreign = await account("+919876543211", "FARMER");
  const retailer = await account("+919876543212", "RETAILER");
  async function get(path = "", cookie = farmer.cookie) {
    return fetch(base + path, { headers: { origin, cookie } });
  }
  assert.equal((await get("", "")).status, 401);
  assert.equal((await get("", retailer.cookie)).status, 403);
  assert.equal((await get("", farmer.onboardingCookie)).status, 403);
  assert.equal((await get("?season=INVALID")).status, 400);
  const farm = await Farm.create({ userId: farmer.user._id, requestId: "one", name: "North", state: "UP", district: "Meerut", village: "Sardhana", ownershipType: "OWNED" });
  const second = await Farm.create({ userId: farmer.user._id, requestId: "two", name: "South", state: "UP", district: "Meerut", village: "Sardhana", ownershipType: "OWNED" });
  const alien = await Farm.create({ userId: foreign.user._id, requestId: "other", name: "Alien", state: "UP", district: "Meerut", village: "Sardhana", ownershipType: "OWNED" });
  const parcel = await LandParcel.create({ farmId: farm._id, name: "A", area: 2, unit: "ACRE" });
  const weatherPath = `/api/v1/farms/${String(farm._id)}/weather?lang=hi`;
  const weatherKey = process.env.OPENWEATHER_API_KEY;
  delete process.env.OPENWEATHER_API_KEY;
  try {
    const unavailable = await fetch(`http://127.0.0.1:${address.port}${weatherPath}`, { headers: { origin, cookie: farmer.cookie } });
    assert.equal(unavailable.status, 503);
    assert.equal((await unavailable.json()).code, "WEATHER_PROVIDER_UNAVAILABLE");
    assert.equal(unavailable.headers.get("cache-control"), "private, no-store");
    const foreignWeather = await fetch(`http://127.0.0.1:${address.port}/api/v1/farms/${String(alien._id)}/weather`, { headers: { origin, cookie: farmer.cookie } });
    assert.equal(foreignWeather.status, 404);
    const retailerWeather = await fetch(`http://127.0.0.1:${address.port}${weatherPath}`, { headers: { origin, cookie: retailer.cookie } });
    assert.equal(retailerWeather.status, 403);
    const anonymousWeather = await fetch(`http://127.0.0.1:${address.port}${weatherPath}`, { headers: { origin } });
    assert.equal(anonymousWeather.status, 401);
    const invalidLanguage = await fetch(`http://127.0.0.1:${address.port}/api/v1/farms/${String(farm._id)}/weather?lang=fr`, { headers: { origin, cookie: farmer.cookie } });
    assert.equal(invalidLanguage.status, 400);
  } finally {
    if (weatherKey === undefined) delete process.env.OPENWEATHER_API_KEY;
    else process.env.OPENWEATHER_API_KEY = weatherKey;
  }
  await LandParcel.create({ farmId: farm._id, name: "B", area: 3, unit: "BIGHA" });
  await LandParcel.create({ farmId: second._id, name: "C", area: 1, unit: "HECTARE" });
  await LandParcel.create({ farmId: alien._id, name: "Foreign", area: 100, unit: "HECTARE" });
  await CropCycle.create({ owner: farmer.user._id, farmId: farm._id, parcelId: parcel._id, requestId: "crop", crop: "wheat", season: "RABI", area: 1, unit: "ACRE", sowingDate: "2026-01-01", expectedHarvest: "2026-04-01", status: "GROWING" });
  await CropCycle.create({ owner: farmer.user._id, farmId: farm._id, parcelId: parcel._id, requestId: "harvest", crop: "rice", season: "KHARIF", area: 1, unit: "ACRE", sowingDate: "2025-07-01", actualHarvest: "2025-11-01", actualYield: 4, yieldUnit: "quintal", status: "HARVESTED" });
  await FarmActivity.create({ owner: farmer.user._id, farmId: farm._id, parcelId: parcel._id, requestId: "task", activityType: "irrigation", scheduledDate: "2020-01-01", status: "PLANNED" });
  await ParcelRecord.create({ parcelId: parcel._id, kind: "soil", source: "LAB", ph: 6.5 });
  await ParcelRecord.create({ parcelId: parcel._id, kind: "irrigation", method: "Drip" });
  const response = await get();
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.totalFarms, 2);
  assert.equal(data.totalParcels, 3);
  assert.equal(data.area.complete, false);
  assert.equal(data.activeCrops, 1);
  assert.equal(data.harvestedCrops, 1);
  assert.equal(data.overdueTasks, 1);
  assert.equal(data.soilTests, 1);
  assert.equal(data.irrigatedParcels, 1);
  assert.equal(data.recordedYields[0].amount, 4);
  const single = await (await get(`?farmId=${second.id}`)).json();
  assert.equal(single.totalFarms, 1);
  assert.equal(single.totalParcels, 1);
  assert.equal((await (await get("?season=KHARIF")).json()).activeCrops, 0);
  assert.equal((await get(`?farmId=${alien.id}`)).status, 404);
  await Farm.updateOne({ _id: farm._id }, { status: "ARCHIVED" });
  assert.equal((await (await get()).json()).totalParcels, 1);
});
