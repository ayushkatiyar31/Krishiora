import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";
import { disposableMongo } from "./mongo.ts";
import { disposableRedis } from "./redis.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../src/config/database.ts";
import { createRedisRuntime } from "../src/config/redis.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { readCropHealthConfig } from "../src/config/crop-health.ts";
import { createApp } from "../src/app.ts";
import { login } from "../src/modules/auth/session.service.ts";
import { UserModel } from "../src/modules/users/user.model.ts";
import { Farm, LandParcel } from "../src/modules/farms/farm.model.ts";
import { ParcelRecord } from "../src/modules/farms/records.model.ts";
import { CropCycle } from "../src/modules/farms/crop.model.ts";
import { FarmActivity } from "../src/modules/farms/activity.model.ts";
import { FarmTwin, TwinSnapshot, TwinEvent } from "../src/modules/twins/model.ts";
import { createTwinService } from "../src/modules/twins/service.ts";
import { consent, consentVersion, page, syncInput } from "../src/modules/twins/validation.ts";
import { createCropHealthService } from "../src/modules/crop-health/service.ts";
import { upload } from "../src/modules/crop-health/validation.ts";
import { consentVersion as imageConsent } from "../src/modules/crop-health/types.ts";
import { CropHealthAssessment } from "../src/modules/crop-health/assessment.model.ts";
import type { WeatherProvider } from "../src/modules/farms/weather.ts";
import { Counter } from "../src/modules/auth/models.ts";
import { mac, hour } from "../src/modules/auth/security.ts";
const secret = () => randomBytes(32).toString("hex");

test("twin consent, identifiers, versions and history queries are strict", () => {
  const input = { farmId: "a".repeat(24), consent: true, consentVersion, weatherConsent: false, assessmentIds: [] };
  assert.equal(consent(input).farmId, input.farmId);
  for (const bad of [{ ...input, owner: "forged" }, { ...input, consent: false }, { ...input, consentVersion: "old" }, { ...input, assessmentIds: [input.farmId, input.farmId] }, { ...input, weatherConsent: "true" }, { ...input, farmId: { $ne: null } }]) assert.throws(() => consent(bad));
  for (const bad of [{ page: "0" }, { page: ["1"] }, { page: "1e2" }, { page: "1001" }, { role: "ADMIN" }]) assert.throws(() => page(bad));
  assert.equal(page({}), 1);
  for (const bad of [{ version: 0 }, { version: "1" }, { version: 1, background: "true" }, { version: 1, status: "ACTIVE" }]) assert.throws(() => syncInput(bad));
});

test("farm twins: real authenticated APIs, snapshot isolation, consent, concurrency and BullMQ", { timeout: 180000 }, async t => {
  const runtime: { redis?: ReturnType<typeof createRedisRuntime> } = {};
  t.after(async () => { await runtime.redis?.close(); });
  const db = await disposableMongo(t, true); assert.ok(db); t.after(disconnectDatabase); await connectDatabase(db.uri);
  console.info("Twin test: disposable MongoDB ready");
  const url = await disposableRedis(t, "6.2"); assert.ok(url);
  const redis = createRedisRuntime({ url, production: false }); runtime.redis = redis; await redis.initialize();
  console.info("Twin test: disposable Redis/BullMQ ready");
  const auth = readAuthConfig({ NODE_ENV: "test", JWT_ACCESS_SECRET: secret(), OTP_HMAC_SECRET: secret() });
  const cropHealth = { config: readCropHealthConfig({ CROP_HEALTH_STORAGE_KEY: secret() }) };
  let weatherCalls = 0, providerFailed = false;
  const weather: WeatherProvider = {
    async geocode() { return null; },
    async forecast() { weatherCalls++; if (providerFailed) throw Error("controlled failure"); return { current: { at: new Date().toISOString(), temperatureC: 27, humidityPercent: 50, windSpeedMs: 3, description: null, precipitationMm: null }, hourly: [], daily: [] }; },
  };
  const service = createTwinService(auth, { redis, weather, cropHealth });
  const server = createApp("https://example.invalid", isDatabaseReady, auth, undefined, undefined, weather, redis, undefined, undefined, undefined, cropHealth).listen(0, "127.0.0.1");
  t.after(() => server.close()); await once(server, "listening"); const address = server.address(); assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}/api/v1/twins`;
  async function account(phoneNumber: string, role: "FARMER" | "RETAILER" = "FARMER", complete = true) {
    const u = await UserModel.create({ phoneNumber, roles: [role], accountStatus: complete ? "ACTIVE" : "PENDING", onboardingCompleted: complete, phoneVerifiedAt: new Date() });
    const tokens = await login(auth, { phoneNumber, preferredLanguage: "hi" }); return { u, cookie: `kr_access=${tokens.access}` };
  }
  const owner = await account("+919876543210"), other = await account("+919876543211"), retailer = await account("+919876543212", "RETAILER"), pending = await account("+919876543213", "FARMER", false);
  const farm = await Farm.create({ userId: owner.u._id, requestId: randomUUID(), name: "Recorded farm", state: "Uttar Pradesh", district: "Meerut", village: "Village", ownershipType: "OWNED", latitude: 29.1, longitude: 77.7 });
  const foreignFarm = await Farm.create({ userId: other.u._id, requestId: randomUUID(), name: "Private farm", state: "Uttar Pradesh", district: "Meerut", village: "Other", ownershipType: "OWNED" });
  const [parcel, regional, archived] = await LandParcel.create([{ farmId: farm._id, name: "East", area: 1, unit: "HECTARE" }, { farmId: farm._id, name: "West", area: 2, unit: "BIGHA" }, { farmId: farm._id, name: "Archived", area: 100, unit: "HECTARE", status: "ARCHIVED" }]); assert.ok(parcel && regional && archived);
  await ParcelRecord.create([{ parcelId: parcel._id, kind: "soil", ph: 6.5, source: "LAB", testDate: "2023-01-01", nitrogen: { value: 2, unit: "mg/kg" } }, { parcelId: parcel._id, kind: "irrigation", method: "DRIP", waterSource: "WELL" }, { parcelId: archived._id, kind: "soil", ph: 14 }]);
  await CropCycle.create({ owner: owner.u._id, farmId: farm._id, parcelId: parcel._id, requestId: randomUUID(), crop: "wheat", season: "RABI", area: 1, unit: "HECTARE", sowingDate: "2026-11-01", status: "GROWING" });
  await FarmActivity.create({ owner: owner.u._id, farmId: farm._id, parcelId: parcel._id, requestId: randomUUID(), activityType: "inspection", scheduledDate: "2026-12-01", status: "PLANNED", notes: "private note not copied" });
  const input = { farmId: farm.id as string, consent: true, consentVersion, weatherConsent: false, assessmentIds: [] };
  async function request(path = "", body?: object, cookie = owner.cookie, csrf = true) { return fetch(base + path, { method: body ? "POST" : "GET", headers: { origin: "https://example.invalid", cookie, "content-type": "application/json", ...(csrf ? { "X-Krishiora-CSRF": "1" } : {}) }, body: body ? JSON.stringify(body) : undefined }); }
  await t.test("authorization, CSRF, ownership and consent", async () => {
    assert.equal((await request("", input, "")).status, 401);
    assert.equal((await request("", input, retailer.cookie)).status, 403);
    assert.equal((await request("", input, pending.cookie)).status, 403);
    assert.equal((await request("", input, owner.cookie, false)).status, 403);
    assert.equal((await request("", { ...input, consent: false })).status, 400);
    assert.equal((await request("", { ...input, farmId: foreignFarm.id })).status, 404);
    const created = await request("", input); assert.equal(created.status, 201); assert.equal(created.headers.get("cache-control"), "private, no-store");
    assert.equal((await request("", input)).status, 409);
    assert.equal((await request(`/${farm.id}`, undefined, other.cookie)).status, 404);
    assert.equal((await request(`/${farm.id}/sync`, { version: 1 })).status, 200);
    assert.equal(weatherCalls, 0);
  });
  await t.test("recorded sources, absent boundaries/measurements, units and freshness", async () => {
    const response = await request(`/${farm.id}`); assert.equal(response.status, 200); const body = await response.json(); const s = body.items[0];
    assert.equal(body.version, 2); assert.equal(s.data.farm.boundary, null); assert.equal(s.data.parcels.length, 2); assert.equal(s.data.crops.length, 1); assert.equal(s.data.activities.length, 1); assert.equal(s.data.soil[0].ph, 6.5); assert.equal(s.data.soil.length, 1); assert.equal(s.data.irrigation.length, 1); assert.equal(s.data.area.hectares, 1); assert.equal(s.data.area.complete, false); assert.equal(s.freshness.soil[0].stale, true); assert.equal(s.freshness.sourcesChanged, false);
    assert.ok(s.data.missing.includes("WEATHER_NOT_CONSENTED")); assert.ok(s.data.missing.includes(`PARCEL:${regional.id}:SOIL_ph_UNAVAILABLE`));
    for (const forbidden of ["private note", "userId", "imageCiphertext", "resultCiphertext", "requestId"]) assert.equal(JSON.stringify(body).includes(forbidden), false);
    await ParcelRecord.updateOne({ parcelId: parcel._id, kind: "soil" }, { $set: { ph: 7 } });
    assert.equal((await (await request(`/${farm.id}`)).json()).items[0].freshness.sourcesChanged, true);
    const concurrent = await Promise.all([request(`/${farm.id}/sync`, { version: 2 }), request(`/${farm.id}/sync`, { version: 2 })]); assert.deepEqual(concurrent.map(r => r.status).sort(), [200, 409]);
    const history = await (await request(`/${farm.id}/snapshots?page=1`)).json(); assert.equal(history.total, 2); assert.equal(history.items[0].data.soil[0].ph, 7); assert.equal(history.items[1].data.soil[0].ph, 6.5);
    assert.equal(await TwinEvent.countDocuments({ owner: owner.u._id, event: "SYNCHRONIZED" }), 2);
  });
  await t.test("real BullMQ retries, distributed deduplication and background snapshots", async () => {
    let runs = 0;
    await redis!.startWorker({ "market.refresh": async () => {}, "alerts.refresh": async () => {}, "twin.sync": async payload => { runs++; if (runs === 1) throw Error("controlled transient job failure"); await service.process(payload); } });
    const scheduled = await Promise.all([request(`/${farm.id}/sync`, { version: 3, background: true }), request(`/${farm.id}/sync`, { version: 3, background: true })]); assert.ok(scheduled.every(r => r.status === 202));
    for (let i = 0; i < 100 && (await FarmTwin.findOne({ farmId: farm._id }))?.version !== 4; i++) await delay(50);
    assert.equal((await FarmTwin.findOne({ farmId: farm._id }))?.version, 4); assert.equal(runs, 2); assert.equal(await TwinSnapshot.countDocuments({ farmId: farm._id }), 3);
    await service.process({ ownerId: owner.u.id, farmId: farm.id, version: 3 }); assert.equal(await TwinSnapshot.countDocuments({ farmId: farm._id }), 3);
  });
  await t.test("crop-health references preserve source deletion and independent consent", async () => {
    const bytes = await sharp({ create: { width: 128, height: 128, channels: 3, background: "green" } }).jpeg().toBuffer();
    const images = createCropHealthService(auth, cropHealth);
    const image = await images.upload(owner.u.id, upload({ requestId: randomUUID(), image: `data:image/jpeg;base64,${bytes.toString("base64")}`, language: "en", storageConsent: true, consentVersion: imageConsent, cropDetails: { cropName: "Wheat", farmId: farm.id, parcelId: parcel.id } }), async () => {});
    const assessment = await CropHealthAssessment.create({ owner: owner.u._id, requestId: randomUUID(), fingerprint: secret(), imageIds: [image.id], language: "en", consentVersion: imageConsent, consentAt: new Date(), state: "COMPLETED", expiresAt: new Date(Date.now() + 60000) });
    const linkedFarm = await Farm.create({ userId: owner.u._id, requestId: randomUUID(), name: "Another", state: "UP", district: "Meerut", village: "A", ownershipType: "OWNED" });
    assert.equal((await request("", { ...input, farmId: linkedFarm.id, assessmentIds: [assessment.id] })).status, 400);
    const grant = await request(`/${farm.id}/consent`, { ...input, version: 4, assessmentIds: [assessment.id] }); assert.equal(grant.status, 200);
    await service.synchronize(owner.u.id, farm.id, 5);
    assert.equal((await (await request(`/${farm.id}`)).json()).items[0].data.assessments.length, 1);
    await images.remove(owner.u.id, image.id);
    const read = await (await request(`/${farm.id}`)).json(); assert.equal(read.items[0].data.assessments.length, 0); assert.ok(read.items[0].data.missing.includes("ASSESSMENT_REFERENCE_REVOKED_OR_EXPIRED"));
  });
  await t.test("weather consent, missing provider data and archived farm isolation", async () => {
    const freshFarm = await Farm.create({ userId: owner.u._id, requestId: randomUUID(), name: "Weather farm", state: "UP", district: "Meerut", village: "Village", ownershipType: "OWNED", latitude: 28.1, longitude: 78.3 });
    assert.equal((await request("", { ...input, farmId: freshFarm.id, weatherConsent: true })).status, 201);
    assert.equal((await request(`/${freshFarm.id}/sync`, { version: 1 })).status, 200); assert.equal(weatherCalls, 1);
    const result = await (await request(`/${freshFarm.id}`)).json(); assert.ok(result.items[0].data.weather.source); assert.ok(result.items[0].data.weather.fetchedAt);
    const failedFarm = await Farm.create({ userId: owner.u._id, requestId: randomUUID(), name: "Failed weather farm", state: "UP", district: "Meerut", village: "Village", ownershipType: "OWNED", latitude: 27.1, longitude: 79.3 });
    providerFailed = true; await request("", { ...input, farmId: failedFarm.id, weatherConsent: true });
    assert.equal((await request(`/${failedFarm.id}/sync`, { version: 1 })).status, 200);
    const missing = await (await request(`/${failedFarm.id}`)).json(); assert.equal(missing.items[0].data.weather, null); assert.ok(missing.items[0].data.missing.includes("WEATHER_UNAVAILABLE"));
    await Farm.updateOne({ _id: failedFarm._id }, { $set: { status: "ARCHIVED" } }); assert.equal((await request(`/${failedFarm.id}`)).status, 404);
    await service.process({ ownerId: owner.u.id, farmId: failedFarm.id, version: 2 });
  });
  await t.test("in-flight consent fencing, regrant, expiry, duplicate creation and persistent quotas", async () => {
    const raceFarm = await Farm.create({ userId: owner.u._id, requestId: randomUUID(), name: "Consent race", state: "UP", district: "Meerut", village: "Village", ownershipType: "OWNED", latitude: 26.2, longitude: 80.4 });
    const duplicate = await Promise.all([service.create(owner.u.id, { farmId: raceFarm.id, weatherConsent: true, assessmentIds: [] }), service.create(owner.u.id, { farmId: raceFarm.id, weatherConsent: true, assessmentIds: [] })].map(p => p.then(() => "created", () => "conflict")));
    assert.deepEqual(duplicate.sort(), ["conflict", "created"]);
    let release!: () => void, started!: () => void; const entered = new Promise<void>(resolve => { started = resolve; });
    const delayed: WeatherProvider = { async geocode() { return null; }, async forecast() { started(); await new Promise<void>(resolve => { release = resolve; }); return weather.forecast({ latitude: 26.2, longitude: 80.4, label: "Fixture", accuracy: "FARM_COORDINATES" }, "hi"); } };
    providerFailed = false;
    const fenced = createTwinService(auth, { redis, cropHealth, weather: delayed });
    const inFlight = fenced.synchronize(owner.u.id, raceFarm.id, 1);
    const rejected = assert.rejects(inFlight, { code: "TWIN_NOT_FOUND" });
    await entered; await service.revoke(owner.u.id, raceFarm.id, 1); release(); await rejected;
    assert.equal(await TwinSnapshot.countDocuments({ farmId: raceFarm._id }), 0);
    await service.configure(owner.u.id, { farmId: raceFarm.id, weatherConsent: false, assessmentIds: [] }, 2);
    await service.synchronize(owner.u.id, raceFarm.id, 3);
    // Explicit expiry checks, independent of asynchronous TTL monitor cleanup.
    await TwinSnapshot.collection.updateMany({ farmId: raceFarm._id }, { $set: { expiresAt: new Date(0) } });
    assert.equal((await service.read(owner.u.id, raceFarm.id)).items.length, 0);
    const window = Math.floor(Date.now() / hour);
    await Counter.updateOne({ _id: mac(auth, "counter", "twin-read", owner.u.id, String(window)) }, { $set: { count: 120, expiresAt: new Date((window + 1) * hour) } }, { upsert: true });
    const limited = await request(`/${raceFarm.id}`); assert.equal(limited.status, 429); assert.ok(Number(limited.headers.get("retry-after")) > 0);
    await Counter.deleteOne({ _id: mac(auth, "counter", "twin-read", owner.u.id, String(window)) });
  });
  await t.test("atomic rollback, revocation, expiry and no background resurrection", async () => {
    const before = await FarmTwin.findOne({ farmId: farm._id }).orFail();
    const original = TwinEvent.create;
    // Deliberately fail the audit write: snapshot and head must roll back together.
    TwinEvent.create = (() => { throw Error("controlled audit failure"); }) as typeof TwinEvent.create;
    try { await assert.rejects(service.synchronize(owner.u.id, farm.id, before.version)); } finally { TwinEvent.create = original; }
    assert.equal((await FarmTwin.findOne({ farmId: farm._id }))?.version, before.version);
    assert.equal((await request(`/${farm.id}/revoke`, { version: before.version })).status, 200);
    const revokedMetadata = await (await request(`/${farm.id}/consent`)).json(); assert.equal(revokedMetadata.state, "REVOKED"); assert.equal(revokedMetadata.version, before.version + 1); assert.equal(revokedMetadata.assessmentReferenceCount, 0);
    assert.equal(await TwinSnapshot.countDocuments({ farmId: farm._id }), 0);
    assert.equal((await request(`/${farm.id}`)).status, 404);
    await service.process({ ownerId: owner.u.id, farmId: farm.id, version: before.version }); assert.equal(await TwinSnapshot.countDocuments({ farmId: farm._id }), 0);
    await UserModel.updateOne({ _id: owner.u._id }, { $set: { accountStatus: "SUSPENDED" } });
    assert.equal((await request(`/${farm.id}`)).status, 403);
    const calls = weatherCalls; await service.process({ ownerId: owner.u.id, farmId: foreignFarm.id, version: 1 }); assert.equal(weatherCalls, calls);
  });
});
