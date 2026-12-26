import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";
import { modelConditions, conditionChanges, weatherSample, type ConditionInput } from "../src/modules/twins/conditions.ts";
import { defaultAlertConfig } from "../src/modules/alerts/rules.ts";
import { conditionQuery, conditionConsentVersion, stageInput } from "../src/modules/twins/validation.ts";
import { createTwinService } from "../src/modules/twins/service.ts";
import { createTwinOutbox } from "../src/modules/twins/outbox.ts";
import { FarmTwin, TwinSnapshot, TwinSyncIntent, TwinGrowthObservation, TwinEvent } from "../src/modules/twins/model.ts";
import { Farm, LandParcel } from "../src/modules/farms/farm.model.ts";
import { CropCycle } from "../src/modules/farms/crop.model.ts";
import { ParcelRecord } from "../src/modules/farms/records.model.ts";
import { FarmActivity } from "../src/modules/farms/activity.model.ts";
import { UserModel } from "../src/modules/users/user.model.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { readCropHealthConfig } from "../src/config/crop-health.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../src/config/database.ts";
import { createRedisRuntime } from "../src/config/redis.ts";
import { login } from "../src/modules/auth/session.service.ts";
import { createApp } from "../src/app.ts";
import { disposableMongo } from "./mongo.ts";
import { disposableRedis } from "./redis.ts";
import { createCropHealthService } from "../src/modules/crop-health/service.ts";
import { CropHealthAssessment } from "../src/modules/crop-health/assessment.model.ts";
import { renderFindings } from "../src/modules/crop-health/assessment.policy.ts";
import { upload } from "../src/modules/crop-health/validation.ts";
import { consentVersion as imageConsent } from "../src/modules/crop-health/types.ts";
import { encrypt } from "../src/modules/saathi/privacy.ts";
import type { WeatherResponse } from "../src/modules/farms/weather.ts";

const fixtureNow = Date.parse("2026-12-26T08:00:00Z"), hex = () => randomBytes(32).toString("hex");
function fixture(): ConditionInput { return { capturedAt: new Date(fixtureNow).toISOString(), farm: { id: "farm" }, parcels: [{ id: "parcel" }], crops: [{ id: "cycle", parcelId: "parcel", crop: "wheat", season: "RABI", status: "GROWING", sowingDate: "2026-11-01", expectedHarvest: "2027-03-01" }], soil: [], irrigation: [], activities: [], weather: null }; }
function forecast(): WeatherResponse { return { current: { at: new Date(fixtureNow).toISOString(), temperatureC: 41, humidityPercent: 45, windSpeedMs: 16, precipitationMm: null, description: null }, hourly: [], daily: [{ date: "2026-12-27", minC: 12, maxC: 45, humidityPercent: 40, precipitationProbability: 80, precipitationMm: 80, windSpeedMs: 20 }], source: "controlled", fetchedAt: new Date(fixtureNow).toISOString(), freshUntil: new Date(fixtureNow + 600000).toISOString(), stale: false, location: { farmId: "farm", farmName: "Fixture", label: "District fixture", accuracy: "DISTRICT" } }; }

test("growth stages are explicit, dates are real and model queries reject mass assignment", () => {
  const body = { version: 2, requestId: randomUUID(), stage: "VEGETATIVE", observedOn: "2026-01-01" };
  assert.equal(stageInput(body).stage, "VEGETATIVE");
  for (const bad of [{ ...body, observedOn: "2026-02-30" }, { ...body, observedOn: "2099-01-01" }, { ...body, stage: "PREDICTED" }, { ...body, requestId: "guess" }, { ...body, source: "LAB" }, { ...body, version: "2" }, { ...body, owner: "forged" }]) assert.throws(() => stageInput(bad));
  assert.deepEqual(conditionQuery({}), { language: "hi", snapshotVersion: undefined });
  assert.equal(conditionQuery({ lang: "en", snapshotVersion: "2" }).snapshotVersion, 2);
  for (const q of [{ lang: "fr" }, { snapshotVersion: { $gt: 0 } }, { snapshotVersion: "2.0" }, { farmId: "foreign" }]) assert.throws(() => conditionQuery(q));
});
test("lifecycle dates and season do not infer biological stage or harvest", () => {
  const data = fixture(); data.crops[0]!.expectedHarvest = "2026-12-01";
  const result = modelConditions(data, defaultAlertConfig, "en", fixtureNow);
  assert.equal(result.seasonalTimelines[0]!.growthStage, null);
  assert.equal(result.seasonalTimelines[0]!.lifecycleStatus, "GROWING");
  assert.equal(result.seasonalTimelines[0]!.actualHarvest, null);
  assert.ok(result.findings.some(f => f.code === "EXPECTED_DATE_PASSED"));
  data.growthStages = [{ id: "stage", cropCycleId: "cycle", stage: "FLOWERING", observedOn: "2026-12-20", createdAt: "2026-12-20", source: "FARMER_REPORTED" }];
  assert.equal(modelConditions(data, defaultAlertConfig, "hi", fixtureNow).seasonalTimelines[0]!.growthStage?.code, "FLOWERING");
  data.crops[0]!.sowingDate = "2026-12-25";
  assert.equal(modelConditions(data, defaultAlertConfig, "en", fixtureNow).seasonalTimelines[0]!.growthStage, null);
  assert.ok(modelConditions(data, defaultAlertConfig, "en", fixtureNow).findings.some(f => f.code === "GROWTH_OUTSIDE_CYCLE"));
  data.crops[0]!.sowingDate = "2026-12-25"; data.growthStages[0]!.observedOn = "2026-12-26";
  assert.equal(modelConditions(data, defaultAlertConfig, "hi", Date.parse("2026-12-25T19:00:00Z")).seasonalTimelines[0]!.growthStage?.stale, false);
});
test("soil history keeps measurement units and unknowns; irrigation schedules are not watering evidence", () => {
  const data = fixture(); data.soil = [{ id: "old", parcelId: "parcel", source: "LAB", testDate: "2023-01-01", ph: 6.5, nitrogen: { value: 3, unit: "ppm" } }, { id: "latest", parcelId: "parcel", source: "FARMER", testDate: "2026-12-01", ph: 7.1, nitrogen: { value: 4, unit: "kg/ha" } }];
  data.irrigation = [{ id: "profile", parcelId: "parcel", method: "DRIP", frequency: "WEEKLY" }];
  data.activities = [{ id: "planned", parcelId: "parcel", activityType: "irrigation", status: "PLANNED", scheduledDate: "2026-12-20" }, { id: "cancelled", parcelId: "parcel", activityType: "irrigation", status: "CANCELLED", completedDate: "2026-12-20" }];
  let r = modelConditions(data, defaultAlertConfig, "en", fixtureNow);
  assert.equal(r.parcels[0]!.soil.history.length, 2); assert.deepEqual(r.parcels[0]!.soil.latest!.nitrogen, { value: 4, unit: "kg/ha" });
  assert.equal(r.parcels[0]!.soil.suitability, "NOT_ASSESSED"); assert.ok(r.parcels[0]!.soil.missing.includes("potassium"));
  assert.equal(r.parcels[0]!.irrigation.completedHistory.length, 0); assert.equal(r.parcels[0]!.irrigation.waterVolume, null);
  data.activities.push({ id: "actual", parcelId: "parcel", activityType: "irrigation", status: "COMPLETED", completedDate: "2026-12-22" });
  r = modelConditions(data, defaultAlertConfig, "en", fixtureNow); assert.equal(r.parcels[0]!.irrigation.completedHistory.length, 1); assert.equal(r.parcels[0]!.irrigation.soilMoisture, null);
});
test("weather exposure is deduplicated partial current samples, never accumulated forecasts", () => {
  const data = fixture(); data.weather = forecast();
  const sample = weatherSample(data.weather, data.capturedAt, 1); assert.ok(sample); data.weatherHistory = [sample, sample];
  const r = modelConditions(data, defaultAlertConfig, "en", fixtureNow);
  assert.equal(r.weatherExposure.samples.length, 1); assert.equal(r.seasonalTimelines[0]!.weatherExposure.sampleCount, 1); assert.equal(r.weatherExposure.cumulativeRainfall, null);
  assert.ok(r.findings.some(f => f.code === "WEATHER_THRESHOLD")); assert.equal(r.weatherExposure.forecastMeaning, "FORECAST_NOT_OBSERVED_EXPOSURE");
  data.crops[0]!.status = "FAILED"; data.crops[0]!.failureDate = "2026-12-01";
  assert.equal(modelConditions(data, defaultAlertConfig, "en", fixtureNow).seasonalTimelines[0]!.weatherExposure.sampleCount, 0);
  data.weather.stale = true; assert.equal(weatherSample(data.weather, data.capturedAt, 1), null);
  assert.equal(modelConditions(data, defaultAlertConfig, "en", fixtureNow).findings.some(f => f.code === "WEATHER_THRESHOLD"), false);
  data.weather = forecast(); data.sourcesChanged = true;
  assert.equal(modelConditions(data, defaultAlertConfig, "en", fixtureNow).findings.some(f => f.code === "WEATHER_THRESHOLD"), false);
  data.sourcesChanged = false; data.weather.current.at = "2027-01-01T00:00:00Z"; assert.equal(weatherSample(data.weather, data.capturedAt, 1), null);
  data.weather = null; data.weatherHistory = [{ ...sample, snapshotVersion: 2, temperatureC: 42 }, { ...sample, snapshotVersion: 1, temperatureC: 40 }];
  assert.equal(modelConditions(data, defaultAlertConfig, "en", fixtureNow).weatherExposure.samples[0]!.temperatureC, 42);
});
test("bilingual evidence is deterministic, highly uncertain and never proves health", () => {
  const data = fixture(), h = [{ assessmentId: "assessment", imageId: "image", parcelId: "parcel", cropCycleId: "cycle", recordedAt: data.capturedAt, expiresAt: new Date(fixtureNow + 60000).toISOString(), imageQuality: "ASSESSABLE", symptoms: ["NO_CLEAR_SYMPTOMS"], limitations: ["SIMILAR_APPEARANCE"] }];
  const en = modelConditions(data, defaultAlertConfig, "en", fixtureNow, h), hi = modelConditions(data, defaultAlertConfig, "hi", fixtureNow, h);
  assert.match(hi.disclaimer, /[\u0900-\u097f]/); assert.match(en.disclaimer, /not a diagnosis/); assert.equal(en.confidenceScore, null);
  assert.equal(en.healthObservations[0]!.diseaseDiagnosis, null); assert.equal(en.findings.find(f => f.category === "CROP_HEALTH")!.state, "INSUFFICIENT_DATA");
  assert.deepEqual(hi.findings.map(f => f.references), en.findings.map(f => f.references));
  assert.deepEqual(en, modelConditions(data, defaultAlertConfig, "en", fixtureNow, h));
  assert.equal(modelConditions(data, defaultAlertConfig, "en", fixtureNow + 120000, h).healthObservations.length, 0);
});

test("condition change tracking distinguishes source additions, edits and removals", () => {
  const before = fixture(), after = fixture();
  before.soil = [{ id: "soil", ph: 6.5, parcelId: "parcel" }]; after.soil = [{ id: "soil", ph: 7, parcelId: "parcel" }];
  after.activities = [{ id: "activity", status: "COMPLETED", activityType: "irrigation", parcelId: "parcel" }]; after.crops = [];
  const changes = conditionChanges(before, after); assert.equal(changes.baseline, false);
  assert.deepEqual(changes.records.find(r => r.kind === "soil")!.fields, ["ph"]);
  assert.equal(changes.records.find(r => r.kind === "crops")!.change, "REMOVED");
  assert.equal(changes.records.find(r => r.kind === "activities")!.change, "ADDED");
  assert.equal(conditionChanges(null, after).baseline, true); assert.equal(conditionChanges(after, after).records.length, 0);
});

test("recorded lifecycle, bilingual conditions and durable recovery on isolated MongoDB and BullMQ", { timeout: 180000 }, async t => {
  const runtime: { redis?: ReturnType<typeof createRedisRuntime> } = {}; t.after(async () => { await runtime.redis?.close(); });
  const db = await disposableMongo(t, true); assert.ok(db); t.after(disconnectDatabase); await connectDatabase(db.uri);
  const url = await disposableRedis(t, "6.2"); assert.ok(url); const redis = createRedisRuntime({ url, production: false }); runtime.redis = redis; await redis.initialize();
  const auth = readAuthConfig({ NODE_ENV: "test", JWT_ACCESS_SECRET: hex(), OTP_HMAC_SECRET: hex() });
  const cropHealth = { config: readCropHealthConfig({ CROP_HEALTH_STORAGE_KEY: hex() }) };
  const service = createTwinService(auth, { redis, cropHealth });
  async function account(phoneNumber: string, role: "FARMER" | "RETAILER" = "FARMER") { const user = await UserModel.create({ phoneNumber, roles: [role], accountStatus: "ACTIVE", onboardingCompleted: true, phoneVerifiedAt: new Date() }); const tokens = await login(auth, { phoneNumber, preferredLanguage: "hi" }); return { user, cookie: `kr_access=${tokens.access}` }; }
  const owner = await account("+919876543210"), other = await account("+919876543211"), retailer = await account("+919876543212", "RETAILER");
  const farm = await Farm.create({ userId: owner.user._id, requestId: randomUUID(), name: "Condition fixture", state: "UP", district: "Meerut", village: "Village", ownershipType: "OWNED" });
  const parcel = await LandParcel.create({ farmId: farm._id, name: "East", area: 1, unit: "HECTARE" });
  const relative = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0,10);
  const crop = await CropCycle.create({ owner: owner.user._id, farmId: farm._id, parcelId: parcel._id, requestId: randomUUID(), crop: "wheat", season: "RABI", area: 1, unit: "HECTARE", status: "GROWING", sowingDate: relative(-40), expectedHarvest: relative(40) });
  const failedCrop = await CropCycle.create({ owner: owner.user._id, farmId: farm._id, parcelId: parcel._id, requestId: randomUUID(), crop: "wheat", season: "KHARIF", area: 1, unit: "HECTARE", status: "FAILED", sowingDate: relative(-100), failureDate: relative(-60), expectedHarvest: relative(-55) });
  const server = createApp("https://example.invalid", isDatabaseReady, auth, undefined, undefined, undefined, redis, undefined, undefined, undefined, cropHealth).listen(0, "127.0.0.1"); t.after(() => server.close()); await once(server, "listening"); const address = server.address(); assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}/api/v1/twins/${farm.id}`;
  async function request(path: string, body?: object, cookie = owner.cookie, csrf = true) { return fetch(base + path, { method: body ? "POST" : "GET", headers: { origin: "https://example.invalid", cookie, "content-type": "application/json", ...(csrf ? { "X-Krishiora-CSRF": "1" } : {}) }, body: body ? JSON.stringify(body) : undefined }); }
  await service.create(owner.user.id, { farmId: farm.id, weatherConsent: false, assessmentIds: [] }); await service.synchronize(owner.user.id, farm.id, 1);
  await t.test("new APIs retain ownership, consent, CSRF and lifecycle guards", async () => {
    const input = { version: 2, requestId: randomUUID(), stage: "SEEDLING", observedOn: relative(-12) };
    assert.equal((await request("/conditions", undefined, "")).status, 401); assert.equal((await request("/conditions", undefined, other.cookie)).status, 404); assert.equal((await request("/conditions", undefined, retailer.cookie)).status, 403);
    assert.equal((await request(`/crops/${crop.id}/stages`, input, owner.cookie, false)).status, 403);
    assert.equal((await request("/conditions?lang=fr")).status, 400);
    assert.equal((await request(`/crops/${crop.id}/stages`, { ...input, observedOn: relative(-50) })).status, 409);
    assert.equal((await request(`/crops/${failedCrop.id}/stages`, { ...input, observedOn: relative(-1) })).status, 409);
    assert.equal((await request(`/crops/${crop.id}/stages`, input)).status, 201);
    assert.equal((await (await request(`/crops/${crop.id}/stages`, input)).json()).replayed, true);
    const parallel = await Promise.all([request(`/crops/${crop.id}/stages`, { ...input, requestId: randomUUID(), stage: "VEGETATIVE", observedOn: relative(-8) }), request(`/crops/${crop.id}/stages`, { ...input, requestId: randomUUID(), stage: "VEGETATIVE", observedOn: relative(-8) })]); assert.ok(parallel.every(r => r.status === 201));
    assert.equal((await request(`/crops/${crop.id}/stages`, { ...input, requestId: randomUUID(), stage: "SEEDLING", observedOn: relative(-1) })).status, 409);
    assert.equal((await request(`/crops/${other.user.id}/stages`, { ...input, requestId: randomUUID() })).status, 400);
    assert.equal(await TwinGrowthObservation.countDocuments({ farmId: farm._id }), 3);
  });
  await t.test("history is source-based and bilingual with stale, missing and recorded distinctions", async () => {
    await ParcelRecord.create({ parcelId: parcel._id, kind: "soil", source: "LAB", testDate: relative(-400), ph: 6.5 });
    await FarmActivity.create({ owner: owner.user._id, farmId: farm._id, parcelId: parcel._id, requestId: randomUUID(), activityType: "irrigation", scheduledDate: relative(-2), completedDate: relative(-2), status: "COMPLETED" });
    await service.synchronize(owner.user.id, farm.id, 2);
    const en = await (await request("/conditions?lang=en")).json(), hi = await (await request("/conditions?lang=hi")).json();
    assert.equal(en.conditions.seasonalTimelines.find((c: { cropCycleId: string }) => c.cropCycleId === crop.id).growthStage.code, "VEGETATIVE"); assert.match(hi.conditions.disclaimer, /[\u0900-\u097f]/);
    const failed = en.conditions.seasonalTimelines.find((c: { cropCycleId: string }) => c.cropCycleId === failedCrop.id); assert.equal(failed.failureDate, relative(-60)); assert.equal(failed.daysSinceRecordedSowing, 40);
    assert.equal(en.conditions.parcels[0].irrigation.completedHistory.length, 1); assert.equal(en.conditions.parcels[0].soil.stale, true);
    assert.equal((await (await request("/conditions?lang=en&snapshotVersion=2")).json()).conditions.seasonalTimelines.find((c: { cropCycleId: string }) => c.cropCycleId === crop.id).growthStage, null);
    assert.equal(en.conditions.confidenceScore, null); assert.ok(en.conditions.findings.every((f: { uncertainty: string }) => f.uncertainty === "HIGH"));
    assert.equal(await TwinEvent.countDocuments({ farmId: farm._id, event: "GROWTH_RECORDED" }), 3);
  });
  await t.test("recorded image observations remain ephemeral, coded and revocable", async () => {
    const images = createCropHealthService(auth, cropHealth), bytes = await sharp({ create: { width: 128, height: 128, channels: 3, background: "green" } }).jpeg().toBuffer();
    const image = await images.upload(owner.user.id, upload({ requestId: randomUUID(), image: `data:image/jpeg;base64,${bytes.toString("base64")}`, language: "en", storageConsent: true, consentVersion: imageConsent, cropDetails: { cropName: "Wheat", farmId: farm.id, parcelId: parcel.id, cropCycleId: crop.id } }), async () => {});
    const assessment = new CropHealthAssessment({ owner: owner.user._id, requestId: randomUUID(), fingerprint: hex(), imageIds: [image.id], language: "en", consentVersion: imageConsent, consentAt: new Date(), state: "COMPLETED", expiresAt: new Date(Date.now() + 3600000) });
    const rendered = renderFindings({ language: "en", findingState: "SUSPICIOUS", images: [{ imageIndex: 0, language: "en", imageQuality: "ASSESSABLE", visibleSymptoms: ["YELLOWING"], limitations: ["SIMILAR_APPEARANCE"] }], possibleCauses: [], followUpCodes: ["EXPERT_REVIEW"] }, { status: "NOT_REQUESTED", snapshot: null }, null);
    assessment.resultCiphertext = encrypt(JSON.stringify(rendered), cropHealth.config.storageKey, `crop-health-assessment:${owner.user.id}:${assessment.id}`); await assessment.save();
    await service.configure(owner.user.id, { farmId: farm.id, weatherConsent: false, assessmentIds: [assessment.id] }, 3); await service.synchronize(owner.user.id, farm.id, 4);
    const legacy = await (await request("/conditions?lang=en")).json(); assert.equal(legacy.conditions.healthObservations.length, 0); assert.equal(legacy.recordedHealthConsentRequired, true);
    assert.equal((await request("/consent", { farmId: farm.id, consent: true, consentVersion: conditionConsentVersion, weatherConsent: false, assessmentIds: [assessment.id], version: 5 })).status, 200); await service.synchronize(owner.user.id, farm.id, 6);
    const response = await (await request("/conditions?lang=en")).json(); assert.deepEqual(response.conditions.healthObservations[0].symptoms, ["YELLOWING"]); assert.equal(response.conditions.healthObservations[0].diseaseDiagnosis, null);
    const saved = await TwinSnapshot.findOne({ farmId: farm._id, version: 7 }); assert.equal(JSON.stringify(saved!.data).includes("YELLOWING"), false);
    const injected = { ...rendered, images: [{ ...rendered.images[0]!, visibleSymptoms: ["unsafe chemical instructions"] }] };
    await CropHealthAssessment.updateOne({ _id: assessment._id }, { $set: { resultCiphertext: encrypt(JSON.stringify(injected), cropHealth.config.storageKey, `crop-health-assessment:${owner.user.id}:${assessment.id}`) } });
    const rejected = await (await request("/conditions?lang=en")).json(); assert.equal(rejected.conditions.healthObservations.length, 0); assert.equal(JSON.stringify(rejected).includes("unsafe chemical"), false);
    await images.remove(owner.user.id, image.id);
    assert.equal((await (await request("/conditions?lang=en")).json()).conditions.healthObservations.length, 0);
  });
  await t.test("atomic outbox survives commit/queue failures and backfills old heads", async () => {
    const before = await FarmTwin.findOne({ farmId: farm._id }).orFail(); const original = TwinSyncIntent.updateOne;
    TwinSyncIntent.updateOne = (() => { throw Error("controlled outbox failure"); }) as typeof TwinSyncIntent.updateOne;
    try { await assert.rejects(service.synchronize(owner.user.id, farm.id, before.version)); } finally { TwinSyncIntent.updateOne = original; }
    assert.equal((await FarmTwin.findOne({ farmId: farm._id }))!.version, before.version);
    assert.equal(await TwinSnapshot.countDocuments({ farmId: farm._id, version: before.version + 1 }), 0);
    const intent = await TwinSyncIntent.findOne({ farmId: farm._id, version: before.version }).orFail();
    await TwinSyncIntent.updateOne({ _id: intent._id }, { $set: { dueAt: new Date(0) } });
    const unavailable = createTwinOutbox({ async schedule() { throw Error("private connection failure"); } });
    assert.equal(await unavailable.dispatchOne({ owner: owner.user.id, farmId: farm.id, version: before.version }), false);
    assert.equal((await TwinSyncIntent.findById(intent._id))!.state, "PENDING"); assert.equal((await TwinSyncIntent.findById(intent._id))!.lastError, "QUEUE_UNAVAILABLE");
    // Simulate restart with the committed intent only; no in-memory callback is needed.
    await TwinSyncIntent.deleteOne({ _id: intent._id }); let delivered = 0;
    const backfill = createTwinOutbox({ async schedule() { delivered++; } }, () => Date.now() + 3600000);
    await backfill.recover(); assert.equal(delivered, 1); assert.equal((await TwinSyncIntent.findOne({ farmId: farm._id, version: before.version }))!.state, "DISPATCHED"); await backfill.close();
  });
  await t.test("real exhausted BullMQ jobs and expired dispatcher leases recover without duplicate snapshots", async () => {
    const head = await FarmTwin.findOne({ farmId: farm._id }).orFail(); let failures = 0, failing = true;
    await redis.startWorker({ "market.refresh": async () => {}, "alerts.refresh": async () => {}, "twin.sync": async payload => { if (failing) { failures++; throw Error("controlled provider/database interruption"); } await service.process(payload); } });
    let clock = Date.now() + 7200000;
    await TwinSyncIntent.updateOne({ farmId: farm._id, version: head.version }, { $set: { state: "PENDING", dueAt: new Date(0), lease: "crashed-dispatcher", leaseUntil: new Date(0) } });
    const a = createTwinOutbox(redis.scheduler, () => clock), b = createTwinOutbox(redis.scheduler, () => clock);
    const beforeDeliveries = (await TwinSyncIntent.findOne({ farmId: farm._id, version: head.version }))!.deliveries;
    await Promise.all([a.dispatchOne(), b.dispatchOne()]);
    assert.equal((await TwinSyncIntent.findOne({ farmId: farm._id, version: head.version }))!.deliveries, beforeDeliveries + 1);
    for (let i = 0; i < 240 && failures < 4; i++) await delay(50); assert.equal(failures, 4);
    failing = false; clock += 11 * 60000;
    const restarted = createTwinOutbox(redis.scheduler, () => clock); await restarted.dispatchOne();
    for (let i = 0; i < 160 && (await FarmTwin.findOne({ farmId: farm._id }))!.version === head.version; i++) await delay(50);
    assert.equal((await FarmTwin.findOne({ farmId: farm._id }))!.version, head.version + 1);
    assert.equal(await TwinSnapshot.countDocuments({ farmId: farm._id, version: head.version + 1 }), 1);
    assert.equal((await TwinSyncIntent.findOne({ farmId: farm._id, version: head.version }))!.state, "DONE");
    assert.equal((await TwinSyncIntent.findOne({ farmId: farm._id, version: head.version + 1 }))!.state, "PENDING");
    await Promise.all([a.close(), b.close(), restarted.close()]);
  });
  await t.test("revocation fences late enqueue, deletes stages and works after farm archival", async () => {
    const head = await FarmTwin.findOne({ farmId: farm._id }).orFail(); let release!: () => void, entered!: () => void; const signal = new Promise<void>(resolve => { entered = resolve; });
    await TwinSyncIntent.updateOne({ farmId: farm._id, version: head.version }, { $set: { dueAt: new Date(0) } });
    const pending = createTwinOutbox({ async schedule() { entered(); await new Promise<void>(resolve => { release = resolve; }); } });
    const dispatch = pending.dispatchOne(); await signal;
    await Farm.updateOne({ _id: farm._id }, { $set: { status: "ARCHIVED" } });
    const metadata = await (await request("/consent")).json(); assert.equal(metadata.version, head.version);
    await service.revoke(owner.user.id, farm.id, head.version); release(); await dispatch;
    assert.equal(await TwinGrowthObservation.countDocuments({ farmId: farm._id }), 0); assert.equal(await TwinSnapshot.countDocuments({ farmId: farm._id }), 0);
    assert.equal((await TwinSyncIntent.findOne({ farmId: farm._id, version: head.version }))!.state, "DONE");
    assert.equal((await request("/conditions")).status, 404);
    await service.process({ ownerId: owner.user.id, farmId: farm.id, version: head.version }); assert.equal(await TwinSnapshot.countDocuments({ farmId: farm._id }), 0); await pending.close();
    const stopped = createTwinOutbox(redis.scheduler); stopped.start(); await stopped.close();
  });
});
