import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createApp } from "../src/app.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../src/config/database.ts";
import { login } from "../src/modules/auth/session.service.ts";
import { FarmerProfile } from "../src/modules/onboarding/farmer.model.ts";
import { UserModel } from "../src/modules/users/user.model.ts";
import { MandiPrice } from "../src/modules/markets/market.model.ts";
import { DataGovMandiProvider, normalizeDataGovRecord, type MarketDataProvider, type ProviderBatch, type ProviderPrice } from "../src/modules/markets/provider.ts";
import { disposableMongo } from "./mongo.ts";
import { historicalFilters, standardizeMarketUnit } from "../src/modules/markets/history.service.ts";
import { ingestHistoricalPrices } from "../src/modules/markets/market.service.ts";
import { analyticsFilters, readMarketAnalytics } from "../src/modules/markets/analytics.service.ts";
import { createRedisRuntime } from "../src/config/redis.ts";
import { disposableRedis } from "./redis.ts";
import { Farm, LandParcel } from "../src/modules/farms/farm.model.ts";
import { ParcelRecord } from "../src/modules/farms/records.model.ts";

const indiaToday = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const row = (values: Partial<ProviderPrice> = {}): ProviderPrice => ({ commodity: "Wheat", variety: "Common", state: "Uttar Pradesh", district: "Meerut", mandi: "Sardhana", minimumPrice: 2100, maximumPrice: 2400, modalPrice: 2250, unit: "INR/QUINTAL", reportingDate: indiaToday, source: "data.gov.in (AGMARKNET)", ...values });

test("data.gov.in rows normalize safely and malformed prices are rejected", () => {
  const normalized = normalizeDataGovRecord({ state: " UP ", district: " Meerut ", market: "Sardhana", commodity: "Wheat", variety: "Common", grade: "FAQ", arrival_date: "18/12/2026", min_price: "2100", max_price: "2400", modal_price: "2250" });
  assert.equal(normalized?.reportingDate, "2026-12-18");
  assert.equal(normalized?.unit, "INR/QUINTAL");
  assert.equal(normalizeDataGovRecord({ state: "UP", district: "D", market: "M", commodity: "Wheat", arrival_date: "18/12/2026", min_price: "2000", max_price: "1000", modal_price: "1500" }), null);
  assert.equal(normalizeDataGovRecord({ state: "UP", district: "D", market: "M", commodity: "Wheat", arrival_date: "31/02/2026", min_price: "1", max_price: "2", modal_price: "1" }), null);
});

test("official provider uses fixed data.gov.in resource and bounded timeout/pagination query", async () => {
  let called: URL | undefined;
  const provider = new DataGovMandiProvider("a".repeat(40), async (input) => {
    called = new URL(String(input));
    return new Response(JSON.stringify({ records: [{ state: "UP", district: "Meerut", market: "Sardhana", commodity: "Wheat", arrival_date: "18/12/2026", min_price: "1", max_price: "3", modal_price: "2" }] }));
  });
  const result = await provider.fetch({ state: "UP", district: "Meerut" });
  assert.equal(called?.hostname, "api.data.gov.in");
  assert.equal(called?.pathname, "/resource/9ef84268-d588-465a-a308-a864a43d0070");
  assert.equal(called?.searchParams.get("limit"), "1000");
  assert.equal(called?.searchParams.get("filters[state]"), "UP");
  assert.equal(result.records.length, 1);
});

test("mandi API ingests deduplicated official records, filters history and enforces farmer access", { timeout: 90000 }, async (t) => {
  const db = await disposableMongo(t, true);
  if (!db) return;
  t.after(disconnectDatabase);
  await connectDatabase(db.uri);
  const config = readAuthConfig({ NODE_ENV: "test", JWT_ACCESS_SECRET: randomBytes(32).toString("hex"), OTP_HMAC_SECRET: randomBytes(32).toString("hex") });
  const origin = "https://example.invalid";
  const batch: ProviderPrice[] = [
    row(), row({ mandi: "Meerut", modalPrice: 2300 }),
    row({ commodity: "Rice", variety: "Common", maximumPrice: 3000, modalPrice: 2800 }),
    row({ reportingDate: "2026-11-18", minimumPrice: 1800, modalPrice: 1900 }),
  ];
  let calls = 0;
  let failProvider = false;
  const provider: MarketDataProvider = { name: "fixture official feed", async fetch(): Promise<ProviderBatch> { calls++; if (failProvider) throw new Error("simulated provider outage"); return { records: batch, retrievedAt: new Date().toISOString() }; } };
  const server = createApp(origin, isDatabaseReady, config, undefined, provider).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}/api/v1/markets`;
  async function account(phoneNumber: string, role: "FARMER" | "RETAILER") {
    const onboarding = await login(config, { phoneNumber, preferredLanguage: "hi" });
    const user = await UserModel.findOneAndUpdate({ phoneNumber }, { roles: [role], accountStatus: "ACTIVE", onboardingCompleted: true }, { returnDocument: "after" }).orFail();
    const regular = await login(config, { phoneNumber, preferredLanguage: "hi" });
    return { user, cookie: `kr_access=${regular.access}`, onboardingCookie: `kr_access=${onboarding.access}` };
  }
  const farmer = await account("+919876543210", "FARMER");
  const retailer = await account("+919876543211", "RETAILER");
  await FarmerProfile.create({ userId: farmer.user._id, fullName: "Farmer", state: "Uttar Pradesh", district: "Meerut", village: "Sardhana", preferredLanguage: "hi", majorCrops: ["Wheat"], version: 1 });
  const get = (path = "", cookie = farmer.cookie) => fetch(base + path, { headers: { origin, cookie } });
  assert.equal((await get("", "")).status, 401);
  assert.equal((await get("", retailer.cookie)).status, 403);
  assert.equal((await get("", farmer.onboardingCookie)).status, 403);
  const response = await get("?state=Uttar%20Pradesh&district=Meerut&pageSize=3");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const result = await response.json();
  assert.equal(result.total, 4);
  assert.equal(result.items[0].commodity, "Wheat");
  assert.equal(result.items[0].matchesFarmerCrop, true);
  assert.equal(result.items[0].freshness, "LATEST");
  assert.equal(calls, 1);
  const repeated = await get("?state=Uttar%20Pradesh&district=Meerut&pageSize=3");
  assert.equal((await repeated.json()).sourceStatus, "CACHED");
  assert.equal(calls, 1);
  assert.equal(await MandiPrice.countDocuments({}), 4);
  await ingestHistoricalPrices([row({ reportingDate: "2026-11-18", minimumPrice: 1800, modalPrice: 1900 })], new Date().toISOString());
  assert.equal(await MandiPrice.countDocuments({}), 4);
  for (const view of ["trends", "comparisons", "regions", "seasonal"]) {
    const path = `/history/${view}?dateFrom=2026-11-01&dateTo=${indiaToday}&commodity=Wheat`;
    assert.equal((await get(path, "")).status, 401);
    assert.equal((await get(path, retailer.cookie)).status, 403);
    const response = await get(path);
    assert.equal(response.status, 200);
    const history = await response.json();
    assert.equal(history.demandInferred, false);
    assert.equal(history.missingDatesFilled, false);
    assert.ok(history.items.length);
    assert.equal(history.items[0].arrivalsCoverage, "MISSING");
    assert.equal(history.items[0].recordedArrivalsTonnes, null);
    assert.ok(history.items.some((item: { minimumPrice: number }) => item.minimumPrice === 1800));
  }
  assert.equal((await get('/history/trends?dateFrom=2020-01-01&dateTo=2026-12-01')).status, 400);
  const arrival = row({ commodity: "Fixture millet", arrivalsTonnes: 2.5, reportingDate: "2026-11-18" });
  // Two real concurrent writes to the deterministic identity cannot duplicate a day.
  await Promise.all([ingestHistoricalPrices([arrival], new Date().toISOString()), ingestHistoricalPrices([arrival], new Date().toISOString())]);
  assert.equal(await MandiPrice.countDocuments({ commodity: arrival.commodity }), 1);
  const arrivals = await (await get('/history/regions?dateFrom=2026-11-01&dateTo=2026-11-30&commodity=Fixture%20millet')).json();
  assert.equal(arrivals.items[0].recordedArrivalsTonnes, 2.5);
  assert.equal(arrivals.items[0].arrivalsCoverage, "COMPLETE");
  assert.equal(arrivals.items[0].meanRecordedModalPrice, 2250);
  const analyticsPath = '/analytics?dateFrom=2026-11-01&dateTo=2026-11-30&commodity=Fixture%20millet';
  assert.equal((await get(analyticsPath, "")).status, 401);
  assert.equal((await get(analyticsPath, retailer.cookie)).status, 403);
  assert.equal((await get(analyticsPath, farmer.onboardingCookie)).status, 403);
  const analyticsResponse = await get(analyticsPath);
  assert.equal(analyticsResponse.status, 200);
  assert.equal(analyticsResponse.headers.get("cache-control"), "no-store");
  const analytics = await analyticsResponse.json();
  assert.equal(analytics.items[0].arrivals.recordedTonnes, 2.5);
  assert.equal(analytics.demandStatus, "NO_RELIABLE_DEMAND_EVIDENCE");
  assert.equal(analytics.items[0].points[0].price, 2250);
  assert.equal((await get('/analytics?dateFrom=2020-01-01&dateTo=2026-12-01')).status, 400);
  const redisUrl = await disposableRedis(t, "6.2");
  assert.ok(redisUrl, "analytics caching needs actual supported disposable Redis");
  const runtime = createRedisRuntime({ url: redisUrl, production: false });
  t.after(() => runtime.close());
  await runtime.initialize();
  const filters = analyticsFilters({ dateFrom: "2026-11-01", dateTo: "2026-11-30", commodity: "Fixture millet" });
  const cached = await readMarketAnalytics(filters, runtime.cache);
  await MandiPrice.updateOne({ commodity: "Fixture millet" }, { $set: { modalPrice: 2300 } });
  assert.equal((await readMarketAnalytics(filters, runtime.cache)).items[0]!.points[0]!.price, cached.items[0]!.points[0]!.price);
  assert.equal((await readMarketAnalytics(filters)).items[0]!.points[0]!.price, 2300);
  // A genuine disconnected cache falls back to MongoDB without affecting auth.
  await runtime.close();
  assert.equal((await readMarketAnalytics(filters, runtime.cache)).items[0]!.points[0]!.price, 2300);
  const history = await get("?dateFrom=2026-11-01&dateTo=2026-11-30");
  assert.equal((await history.json()).items[0].freshness, "OUTDATED");
  const summary = await get("/summary");
  assert.equal(summary.status, 200);
  assert.equal((await summary.json()).prioritization, "REGISTERED_CROPS");
  assert.equal((await get("?page=0")).status, 400);
  assert.equal((await get("?dateFrom=2026-99-99")).status, 400);
  assert.equal((await get("?unexpected=1")).status, 400);
  assert.equal((await get("/summary?state=UP")).status, 400);
  await MandiPrice.create({ _id: "stale-market-fixture", ...row({ state: "Bihar", district: "Patna", reportingDate: "2026-12-10" }), ingestedAt: new Date("2026-12-11T00:00:00Z") });
  failProvider = true;
  const stale = await get("?state=Bihar&district=Patna");
  assert.equal(stale.status, 200);
  assert.equal((await stale.json()).stale, true);
  const unavailable = await get("?state=Goa&district=North%20Goa");
  assert.equal(unavailable.status, 502);
  assert.equal((await unavailable.json()).code, "MARKET_DATA_UNAVAILABLE");
  const wrongMethod = await fetch(base, { method: "POST", headers: { origin, cookie: farmer.cookie, "content-type": "application/json", "X-Krishiora-CSRF": "1" }, body: "{}" });
  assert.equal(wrongMethod.status, 405);
  const forecastQuery = '?commodity=Forecast%20fixture&variety=Common&state=Uttar%20Pradesh&district=Meerut&mandi=Sardhana&asOf=2026-11-09';
  assert.equal((await (await get('/forecast' + forecastQuery)).json()).status, "DISABLED_UNVALIDATED");
  assert.equal((await get('/forecast/capabilities', "")).status, 401);
  const enabled = { ...config, marketForecast: { enabled: true, production: false } };
  const experimentalServer = createApp(origin, isDatabaseReady, enabled, undefined, provider).listen(0, "127.0.0.1");
  t.after(() => experimentalServer.close());
  await once(experimentalServer, "listening");
  const port = experimentalServer.address(); assert.ok(port && typeof port === "object");
  const experimentalGet = (path: string, cookie = farmer.cookie) => fetch(`http://127.0.0.1:${port.port}/api/v1/markets${path}`, { headers: { origin, cookie } });
  await MandiPrice.insertMany(Array.from({ length: 40 }, (_, i) => {
    const date = new Date(Date.parse('2026-10-01') + i * 86400000).toISOString().slice(0, 10);
    return { _id: `forecast-fixture-${i}`, ...row({ commodity: 'Forecast fixture', grade: 'FAQ', minimumPrice: 100, maximumPrice: 200, modalPrice: 100 + i, reportingDate: date }), ingestedAt: new Date(`${date}T12:00:00Z`) };
  }));
  assert.equal((await experimentalGet('/forecast' + forecastQuery, retailer.cookie)).status, 403);
  const forecast = await (await experimentalGet('/forecast' + forecastQuery)).json();
  assert.equal(forecast.forecast.points[0].estimate, 139);
  assert.equal(forecast.forecast.backtest.evaluation[0].mae, 1);
  assert.equal(forecast.forecast.confidenceLevel, null);
  const farm = await Farm.create({ userId: farmer.user._id, requestId: randomBytes(16).toString('hex'), name: 'Owned fixture', state: 'Uttar Pradesh', district: 'Meerut', village: 'Fixture', ownershipType: 'OWNED' });
  const parcel = await LandParcel.create({ farmId: farm._id, name: 'Plot', area: 2, unit: 'BIGHA' });
  await ParcelRecord.create({ parcelId: parcel._id, kind: 'soil', source: 'LAB', ph: 6.3, testDate: '2026-10-01' });
  const planningPath = '/planning' + forecastQuery + `&farmId=${farm.id}&consent=market-planning-1&compareCommodity=Missing`;
  assert.equal((await experimentalGet(planningPath.replace('market-planning-1', 'invalid'))).status, 400);
  const foreign = await account('+919876543212', 'FARMER');
  assert.equal((await experimentalGet(planningPath, foreign.cookie)).status, 404);
  const planningResponse = await experimentalGet(planningPath);
  assert.equal(planningResponse.headers.get('cache-control'), 'no-store');
  const planning = await planningResponse.json();
  assert.equal(planning.farmContext.parcels[0].recordedUnit, 'BIGHA');
  assert.equal(planning.farmContext.parcels[0].recordedConditions[0].ph, 6.3);
  assert.equal(planning.farmContext.soilSuitability, null);
  assert.equal(planning.comparisons[1].forecast.points[0].estimate, null);
  assert.equal(JSON.stringify(planning).includes(String(farmer.user._id)), false);
  await Farm.updateOne({ _id: farm._id }, { $set: { status: 'ARCHIVED' } });
  assert.equal((await experimentalGet(planningPath)).status, 404);
});

test("historical filters reject unbounded windows, invalid dates and query operators", async () => {
  assert.equal(standardizeMarketUnit(25, "QUINTAL", "ARRIVALS"), 2.5);
  assert.equal(standardizeMarketUnit(2, "TONNE", "ARRIVALS"), 2);
  assert.equal(standardizeMarketUnit(20, "KG", "PRICE"), 2000);
  assert.equal(standardizeMarketUnit(20000, "TONNE", "PRICE"), 2000);
  assert.throws(() => standardizeMarketUnit(NaN, "KG", "ARRIVALS"));
  for (const q of [{}, { dateFrom: "2026-02-30", dateTo: "2026-03-01" }, { dateFrom: "2020-01-01", dateTo: "2026-01-01" }, { state: { $ne: null } }]) {
    assert.throws(() => historicalFilters(q));
  }
  await assert.rejects(ingestHistoricalPrices([row({ arrivalsTonnes: -1 })], new Date().toISOString()));
  await assert.rejects(ingestHistoricalPrices([row({ modalPrice: 1 })], new Date().toISOString()));
});
