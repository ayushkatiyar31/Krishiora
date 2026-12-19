import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createApp } from "../src/app.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../src/config/database.ts";
import { login } from "../src/modules/auth/session.service.ts";
import { Farm, LandParcel } from "../src/modules/farms/farm.model.ts";
import { CropCycle } from "../src/modules/farms/crop.model.ts";
import { FarmerProfile } from "../src/modules/onboarding/farmer.model.ts";
import { UserModel } from "../src/modules/users/user.model.ts";
import { MandiPrice } from "../src/modules/markets/market.model.ts";
import { FarmerAlert } from "../src/modules/alerts/alert.model.ts";
import { defaultAlertConfig, marketCandidates, readAlertConfig, weatherCandidates, type ComparablePrice } from "../src/modules/alerts/rules.ts";
import type { WeatherData, WeatherProvider } from "../src/modules/farms/weather.ts";
import { disposableMongo } from "./mongo.ts";

// Keep integration fixtures current so rule expiry and freshness checks remain
// meaningful when the suite is run in a later development environment.
const now = new Date();
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
const forecast: WeatherData = {
  current: { at: now.toISOString(), temperatureC: 28, humidityPercent: 50, windSpeedMs: 4, description: "clear", precipitationMm: null },
  hourly: [{ at: now.toISOString(), temperatureC: 28, humidityPercent: 50, precipitationProbability: 80, precipitationMm: 2, windSpeedMs: 4 }],
  daily: [{ date: today, minC: 4, maxC: 46, humidityPercent: 80, precipitationProbability: 90, precipitationMm: 110, windSpeedMs: 22 }],
};
type AlertView = { id: string; category: string; ruleCode: string; readAt: string | null };

test("alert configuration rejects reversed thresholds and safely reads configurable bounds", () => {
  assert.equal(readAlertConfig({ ALERT_HEAVY_RAIN_MM: "60" }).heavyRainMm, 60);
  assert.throws(() => readAlertConfig({ ALERT_HEAVY_RAIN_MM: "120", ALERT_HEAVY_RAIN_URGENT_MM: "100" }));
  assert.throws(() => readAlertConfig({ ALERT_REQUESTS_PER_HOUR: "0" }));
});

test("weather rules suppress stale/unknown data, apply severity, attach crops and expire on India day boundary", () => {
  const farm = { id: "farm-1", name: "North field", state: "Uttar Pradesh", district: "Meerut" };
  const base = { ownerId: "owner-1", farm, forecast: { ...forecast, location: { farmId: farm.id, farmName: farm.name, label: "Meerut", accuracy: "DISTRICT" as const }, source: "Weather provider", fetchedAt: now.toISOString(), freshUntil: new Date(now.getTime() + 60000).toISOString(), stale: false }, cropCodes: ["wheat"], cropNames: ["Wheat", "गेहूँ"], activityIdsByDate: new Map([[today, ["activity-1"]]]), config: defaultAlertConfig, now };
  const candidates = weatherCandidates(base);
  assert.deepEqual(candidates.map((item) => item.ruleCode).sort(), ["HEAVY_RAIN", "HIGH_TEMPERATURE", "HIGH_WIND", "LOW_TEMPERATURE"]);
  assert.equal(candidates.find((item) => item.ruleCode === "HEAVY_RAIN")?.severity, "URGENT");
  assert.equal(candidates[0]?.cropCodes[0], "wheat");
  assert.deepEqual(candidates[0]?.relatedActivityIds, ["activity-1"]);
  assert.equal(candidates[0]?.expiresAt.getTime(), Date.parse(`${today}T18:29:59.999Z`));
  assert.deepEqual(weatherCandidates({ ...base, forecast: { ...base.forecast, stale: true } }), []);
  assert.deepEqual(weatherCandidates({ ...base, forecast: { ...base.forecast, fetchedAt: new Date(now.getTime() - 31 * 60000).toISOString() } }), []);
  assert.deepEqual(weatherCandidates({ ...base, forecast: { ...base.forecast, daily: [{ ...forecast.daily[0]!, precipitationMm: null }] } }).filter((x) => x.ruleCode === "HEAVY_RAIN"), []);
});

test("mandi alerts compare only matching commodity, variety, unit, fresh report and current ingested data", () => {
  const farm = { id: "farm-1", name: "Field", state: "Uttar Pradesh", district: "Meerut" };
  const row = (id: string, date: string, price: number, mandi = "Sardhana", ingestedAt = now): ComparablePrice => ({ _id: id, commodity: "Wheat", variety: "Common", state: farm.state, district: farm.district, mandi, minimumPrice: price - 100, maximumPrice: price + 100, modalPrice: price, unit: "INR/QUINTAL", reportingDate: date, source: "data.gov.in (AGMARKNET)", ingestedAt });
  const rows = [row("previous", "2026-12-18", 2000, "Sardhana", new Date("2026-12-18T06:00:00Z")), row("current", today, 2400), row("other", today, 3000, "Meerut")];
  const candidates = marketCandidates({ ownerId: "owner", farm, records: rows, cropCodes: ["wheat"], cropNames: ["Wheat"], config: defaultAlertConfig, now });
  assert.ok(candidates.some((item) => item.ruleCode === "PRICE_INCREASE" && item.data.changePercent === 20));
  assert.ok(candidates.some((item) => item.ruleCode === "MARKET_DIFFERENCE"));
  const decrease = marketCandidates({ ownerId: "owner", farm, records: [row("price-before", "2026-12-18", 2400, "Sardhana", new Date("2026-12-18T06:00:00Z")), row("price-after", today, 2000)], cropCodes: [], cropNames: ["Wheat"], config: defaultAlertConfig, now });
  assert.ok(decrease.some((item) => item.ruleCode === "PRICE_DECREASE" && item.data.changePercent === 16.7));
  assert.deepEqual(marketCandidates({ ownerId: "owner", farm, records: rows.map((r) => ({ ...r, ingestedAt: new Date(now.getTime() - 25 * 3600000) })), cropCodes: [], cropNames: ["Wheat"], config: defaultAlertConfig, now }), []);
  assert.deepEqual(marketCandidates({ ownerId: "owner", farm, records: rows.map((r) => ({ ...r, unit: "KG" as "INR/QUINTAL" })), cropCodes: [], cropNames: ["Wheat"], config: defaultAlertConfig, now }), []);
});

test("alerts API creates deterministic farmer notices, deduplicates, marks read and enforces owner isolation", { timeout: 90000 }, async (t) => {
  const db = await disposableMongo(t, true);
  if (!db) return;
  t.after(disconnectDatabase);
  await connectDatabase(db.uri);
  const origin = "https://example.invalid";
  const config = readAuthConfig({ NODE_ENV: "test", JWT_ACCESS_SECRET: randomBytes(32).toString("hex"), OTP_HMAC_SECRET: randomBytes(32).toString("hex") });
  let weatherDown = false;
  const weather: WeatherProvider = { async geocode() { return { latitude: 1, longitude: 1, label: "Meerut" }; }, async forecast() { if (weatherDown) throw new Error("provider outage"); return forecast; } };
  const server = createApp(origin, isDatabaseReady, config, undefined, undefined, weather).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address(); assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}/api/v1/alerts`;
  async function farmer(phone: string) {
    await login(config, { phoneNumber: phone, preferredLanguage: "hi" });
    const user = await UserModel.findOneAndUpdate({ phoneNumber: phone }, { roles: ["FARMER"], accountStatus: "ACTIVE", onboardingCompleted: true }, { returnDocument: "after" }).orFail();
    await FarmerProfile.create({ userId: user._id, fullName: "Farmer", state: "Uttar Pradesh", district: "Meerut", village: "Sardhana", preferredLanguage: "hi", majorCrops: ["Wheat"], version: 1 });
    const session = await login(config, { phoneNumber: phone, preferredLanguage: "hi" });
    return { user, cookie: `kr_access=${session.access}` };
  }
  const a = await farmer("+919876543210");
  const b = await farmer("+919876543211");
  await login(config, { phoneNumber: "+919876543212", preferredLanguage: "hi" });
  await UserModel.findOneAndUpdate({ phoneNumber: "+919876543212" }, { roles: ["RETAILER"], accountStatus: "ACTIVE", onboardingCompleted: true }, { returnDocument: "after" }).orFail();
  const shopLogin = await login(config, { phoneNumber: "+919876543212", preferredLanguage: "hi" });
  const shopCookie = `kr_access=${shopLogin.access}`;
  const farmRecord = await Farm.create({ userId: a.user._id, requestId: randomUUID(), name: "North field", state: "Uttar Pradesh", district: "Meerut", village: "Sardhana", ownershipType: "OWNED", latitude: 28.0, longitude: 77.0 });
  const parcel = await LandParcel.create({ farmId: farmRecord._id, name: "North parcel", area: 1, unit: "ACRE" });
  await CropCycle.create({ owner: a.user._id, farmId: farmRecord._id, parcelId: parcel._id, requestId: randomUUID(), crop: "wheat", season: "RABI", area: 1, unit: "ACRE", sowingDate: today, status: "GROWING" });
  const priceRow = (id: string, date: string, price: number, mandi = "Sardhana") => ({ _id: id, commodity: "Wheat", variety: "Common", state: "Uttar Pradesh", district: "Meerut", mandi, minimumPrice: price - 100, maximumPrice: price + 100, modalPrice: price, unit: "INR/QUINTAL", reportingDate: date, source: "data.gov.in (AGMARKNET)", ingestedAt: new Date() });
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  const localYesterday = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(yesterday);
  await MandiPrice.insertMany([priceRow("alerts-market-old", localYesterday, 2000), priceRow("alerts-market-current", today, 2400), priceRow("alerts-market-other", today, 3000, "Meerut")]);
  const get = (cookie: string, path = "") => fetch(base + path, { headers: { origin, cookie } });
  assert.equal((await get(a.cookie, "?unknown=1")).status, 400);
  assert.equal((await get(a.cookie, "?category=UNKNOWN")).status, 400);
  assert.equal((await get("", "")).status, 401);
  assert.equal((await get(shopCookie)).status, 403);
  const responses = await Promise.all([get(a.cookie), get(a.cookie)]);
  const response = responses[0]!;
  assert.equal(response.status, 200);
  assert.equal(responses[1]!.status, 200);
  const data = await response.json() as { items: AlertView[]; unreadCount: number };
  assert.ok(data.items.some((item) => item.category === "WEATHER" && item.ruleCode === "HEAVY_RAIN"));
  assert.ok(data.items.some((item) => item.category === "MARKET" && item.ruleCode === "PRICE_INCREASE"));
  assert.ok(data.unreadCount >= data.items.length);
  assert.equal(await FarmerAlert.countDocuments({ owner: a.user._id }), data.items.length);
  const repeated = await get(a.cookie);
  assert.equal((await repeated.json()).items.length, data.items.length);
  assert.equal((await get(b.cookie)).headers.get("cache-control"), "no-store");
  assert.equal((await (await get(b.cookie)).json()).items.length, 0);
  const id = data.items[0]!.id;
  const wrongOwner = await fetch(`${base}/${id}/read`, { method: "PUT", headers: { origin, cookie: b.cookie, "content-type": "application/json", "X-Krishiora-CSRF": "1" }, body: "{}" });
  assert.equal(wrongOwner.status, 404);
  const marked = await fetch(`${base}/${id}/read`, { method: "PUT", headers: { origin, cookie: a.cookie, "content-type": "application/json", "X-Krishiora-CSRF": "1" }, body: "{}" });
  assert.equal(marked.status, 200);
  assert.ok((await marked.json()).readAt);
  const unread = await get(a.cookie, "?unread=true");
  assert.equal((await unread.json()).items.length, data.items.length - 1);
  const firstReadAt = (await FarmerAlert.findById(id).orFail()).readAt?.toISOString();
  await fetch(`${base}/${id}/read`, { method: "PUT", headers: { origin, cookie: a.cookie, "content-type": "application/json", "X-Krishiora-CSRF": "1" }, body: "{}" });
  assert.equal((await FarmerAlert.findById(id).orFail()).readAt?.toISOString(), firstReadAt);
  assert.equal((await fetch(`${base}/${id}/read`, { method: "PUT", headers: { origin, cookie: a.cookie, "content-type": "application/json" }, body: "{}" })).status, 403);
  const arrayBody = await fetch(`${base}/${id}/read`, { method: "PUT", headers: { origin, cookie: a.cookie, "content-type": "application/json", "X-Krishiora-CSRF": "1" }, body: "[]" });
  assert.equal(arrayBody.status, 400);
  const expired = await FarmerAlert.create({ dedupeKey: "expired-alert-test", owner: a.user._id, farmId: farmRecord._id, category: "WEATHER", severity: "WARNING", ruleCode: "HIGH_WIND", data: {}, source: "test", noticeType: "PLATFORM_NOTICE", observedAt: new Date(), expiresAt: new Date(Date.now() - 1000), readAt: null });
  const afterExpiry = await get(a.cookie);
  assert.equal(afterExpiry.status, 200);
  assert.ok(!(await afterExpiry.json()).items.some((item: { id: string }) => item.id === String(expired._id)));
  assert.equal(await FarmerAlert.countDocuments({ dedupeKey: "expired-alert-test", expiresAt: { $gt: new Date() } }), 0);
  const c = await farmer("+919876543213");
  const cFarm = await Farm.create({ userId: c.user._id, requestId: randomUUID(), name: "South field", state: "Uttar Pradesh", district: "Meerut", village: "Sardhana", ownershipType: "OWNED", latitude: 28.1, longitude: 77.1 });
  weatherDown = true;
  const outage = await get(c.cookie);
  assert.equal(outage.status, 200);
  assert.deepEqual((await outage.json()).items, []);
  assert.ok(cFarm);
  assert.ok(await FarmerAlert.collection.indexes());
});
