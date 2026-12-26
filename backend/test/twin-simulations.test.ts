import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { readSimulationConfig } from "../src/config/simulation.ts";
import { simulationInput, simulationConsentVersion } from "../src/modules/twins/simulation.validation.ts";
import { simulate } from "../src/modules/twins/simulation.engine.ts";
import { createSimulationService } from "../src/modules/twins/simulation.service.ts";
import { createTwinService } from "../src/modules/twins/service.ts";
import { FarmTwin, TwinSnapshot, TwinScenario, TwinEvent } from "../src/modules/twins/model.ts";
import type { ConditionInput } from "../src/modules/twins/conditions.ts";
import { createApp } from "../src/app.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../src/config/database.ts";
import { UserModel } from "../src/modules/users/user.model.ts";
import { login } from "../src/modules/auth/session.service.ts";
import { Farm, LandParcel } from "../src/modules/farms/farm.model.ts";
import { CropCycle } from "../src/modules/farms/crop.model.ts";
import { ParcelRecord } from "../src/modules/farms/records.model.ts";
import { Counter } from "../src/modules/auth/models.ts";
import { mac, hour } from "../src/modules/auth/security.ts";
import { disposableMongo } from "./mongo.ts";

const now = Date.parse("2026-12-26T08:00:00Z"), pid = "a".repeat(24), cid = "b".repeat(24), hex = () => randomBytes(32).toString("hex");
const exact = (v: number) => ({ min: v, max: v });
function body() { return { requestId: randomUUID(), snapshotVersion: 2, parcelId: pid, cropCycleId: cid, language: "en", consent: true, consentVersion: simulationConsentVersion, days: 2, rainfallChangePercent: exact(0), temperatureChangeC: exact(0) }; }
function data(): ConditionInput { return { capturedAt: new Date(now).toISOString(), farm: { id: "farm" }, parcels: [{ id: pid, area: 1, unit: "HECTARE" }], crops: [{ id: cid, parcelId: pid, crop: "wheat", status: "GROWING", area: 1, unit: "HECTARE" }], soil: [{ id: "soil", parcelId: pid, source: "LAB", ph: 6.5, testDate: "2026-12-01" }], irrigation: [], activities: [], weather: { current: { at: new Date(now).toISOString(), temperatureC: 20, humidityPercent: 40, windSpeedMs: 3, description: null, precipitationMm: null }, hourly: [], daily: ["2026-12-26", "2026-12-27"].map(date => ({ date, minC: 10, maxC: 25, humidityPercent: 40, precipitationProbability: 70, precipitationMm: 5, windSpeedMs: 3 })), source: "controlled-weather", fetchedAt: new Date(now).toISOString(), freshUntil: new Date(now + 600000).toISOString(), stale: false, location: { farmId: "farm", farmName: "Fixture", label: "District", accuracy: "DISTRICT" } } }; }

test("simulation config is opt-in, bounded and cannot enable unvalidated production models", () => {
  assert.equal(readSimulationConfig({}).enabled, false);
  assert.equal(readSimulationConfig({ NODE_ENV: "test", TWIN_SIMULATIONS_ENABLED: "true" }).enabled, true);
  for (const env of [{ TWIN_SIMULATIONS_ENABLED: "yes" }, { NODE_ENV: "production", TWIN_SIMULATIONS_ENABLED: "true" }, { TWIN_SIMULATION_MAX_DAYS: "8" }, { TWIN_SIMULATION_MAX_HISTORY: "0" }, { TWIN_SIMULATION_RETENTION_DAYS: "31" }, { TWIN_SIMULATION_REQUESTS_PER_HOUR: "NaN" }]) assert.throws(() => readSimulationConfig(env));
});
test("strict simulation input rejects missing consent, injection, nonfinite/reversed values and invalid units", () => {
  const input = body(); assert.equal(simulationInput(input).days, 2);
  for (const extra of [{ consent: false }, { consentVersion: "old" }, { owner: "other" }, { days: 0 }, { days: 8 }, { days: "2" }, { snapshotVersion: "2" }, { rainfallChangePercent: exact(-101) }, { rainfallChangePercent: { min: 10, max: 2 } }, { rainfallChangePercent: { min: 0, max: Infinity } }, { temperatureChangeC: exact(NaN) }, { parcelId: { $ne: null } }, { irrigationEfficiency: exact(0) }, { cropCoefficient: exact(3.1) }, { effectiveRainFraction: exact(1.01) }, { hypotheticalYield: { baseline: exact(10), multiplier: exact(1), unit: "rupees" } }, { hypotheticalYield: { baseline: exact(10), multiplier: exact(1), unit: "kg", prediction: true } }, { referenceEtMmPerDay: { min: 0, max: 2, formula: "execute" } }]) assert.throws(() => simulationInput({ ...input, ...extra }));
});
test("closed-form rainfall, irrigation and water-volume calculations match explicit assumptions", () => {
  const input = simulationInput({ ...body(), rainfallChangePercent: exact(100), irrigationMm: exact(5), effectiveRainFraction: exact(0.5), irrigationEfficiency: exact(0.5), referenceEtMmPerDay: exact(10), cropCoefficient: exact(1), hypotheticalYield: { baseline: exact(100), multiplier: { min: 0.8, max: 1.2 }, unit: "kg" } });
  const result = simulate(input, data(), now), o = result.simulatedOutcomes;
  assert.deepEqual(o.rainfallMm, exact(20)); assert.deepEqual(o.cropWaterDemandMm, exact(20)); assert.deepEqual(o.effectiveRainMm, exact(10)); assert.deepEqual(o.netWaterDemandMm, exact(10)); assert.deepEqual(o.grossWaterDemandMm, exact(20)); assert.deepEqual(o.effectiveIrrigationMm, exact(2.5)); assert.deepEqual(o.remainingDeficitMm, exact(7.5)); assert.deepEqual(o.grossWaterDemandM3, exact(200));
  assert.deepEqual(o.hypotheticalYield!.range, { min: 80, max: 120 }); assert.equal(o.hypotheticalYield!.linkedToWeatherOrWater, false);
  assert.equal(result.forecasts.origin, "PROVIDER_FORECAST_NOT_MEASUREMENT"); assert.equal(result.simulatedOutcomes.origin, "HYPOTHETICAL_NOT_OBSERVED"); assert.equal(result.confidenceScore, null);
  assert.equal(result.recordedFacts.soilReferences[0]!.source, "LAB");
});
test("ranges enclose corner cases and zero/no-rain scenarios remain finite", () => {
  const input = simulationInput({ ...body(), assumedRainfallMm: { min: 5, max: 10 }, rainfallChangePercent: { min: -100, max: 100 }, temperatureChangeC: { min: -2, max: 3 }, temperatureSensitivityPerC: { min: 0.02, max: 0.04 }, irrigationMm: { min: 2, max: 8 }, effectiveRainFraction: { min: 0.2, max: 0.8 }, irrigationEfficiency: { min: 0.3, max: 0.9 }, referenceEtMmPerDay: { min: 2, max: 5 }, cropCoefficient: { min: 0.5, max: 1.5 } });
  const o = simulate(input, data(), now).simulatedOutcomes;
  assert.deepEqual(o.rainfallMm, { min: 0, max: 20 });
  assert.ok(o.cropWaterDemandMm!.min <= 2 * 0.5 * 2 * 0.92); assert.ok(o.cropWaterDemandMm!.max >= 5 * 1.5 * 2 * 1.12);
  assert.ok(o.grossWaterDemandMm!.min >= 0); assert.ok(o.grossWaterDemandMm!.max >= (16.8 - 0) / 0.3);
  const dry = simulate(simulationInput({ ...body(), assumedRainfallMm: exact(0), irrigationMm: exact(0), effectiveRainFraction: exact(0), irrigationEfficiency: exact(1), referenceEtMmPerDay: exact(0), cropCoefficient: exact(0) }), data(), now);
  assert.deepEqual(dry.simulatedOutcomes.grossWaterDemandMm, exact(0)); assert.deepEqual(dry.simulatedOutcomes.remainingDeficitMm, exact(0));
});
test("missing/stale/incomplete weather cannot be fabricated; regional units and yield stay unknown", () => {
  const source = data(); source.weather!.stale = true;
  const r = simulate(simulationInput(body()), source, now); assert.equal(r.forecasts.rainfallMm, null); assert.equal(r.simulatedOutcomes.rainfallMm, null); assert.equal(r.simulatedOutcomes.cropWaterDemandMm, null); assert.equal(r.simulatedOutcomes.hypotheticalYield, null);
  source.weather!.stale = false; source.weather!.daily[1]!.precipitationMm = null;
  assert.equal(simulate(simulationInput(body()), source, now).forecasts.rainfallMm, null);
  source.weather!.daily[1]!.precipitationMm = 5; source.sourcesChanged = true;
  assert.equal(simulate(simulationInput(body()), source, now).forecasts.rainfallMm, null);
  source.sourcesChanged = false; source.crops[0]!.unit = "BIGHA";
  const b = simulate(simulationInput({ ...body(), assumedRainfallMm: exact(0) }), source, now);
  assert.equal(b.recordedFacts.hectares, null); assert.equal(b.simulatedOutcomes.grossWaterDemandM3, null); assert.ok(b.missing.includes("VERIFIED_AREA_CONVERSION_UNAVAILABLE"));
  source.weather!.daily.push(source.weather!.daily[0]!); assert.equal(simulate(simulationInput(body()), source, now).forecasts.rainfallMm, null);
});
test("temperature response requires supplied sensitivity and rejects a negative-factor domain", () => {
  const input = { ...body(), temperatureChangeC: exact(5), referenceEtMmPerDay: exact(5), cropCoefficient: exact(1) };
  assert.equal(simulate(simulationInput(input), data(), now).simulatedOutcomes.cropWaterDemandMm, null);
  assert.deepEqual(simulate(simulationInput({ ...input, temperatureSensitivityPerC: exact(0.02) }), data(), now).simulatedOutcomes.cropWaterDemandMm, exact(11));
  const bad = simulate(simulationInput({ ...input, temperatureChangeC: exact(-15), temperatureSensitivityPerC: exact(0.1) }), data(), now);
  assert.equal(bad.simulatedOutcomes.cropWaterDemandMm, null); assert.ok(bad.missing.includes("TEMPERATURE_RESPONSE_OUTSIDE_MODEL_DOMAIN"));
  assert.match(simulate(simulationInput({ ...body(), language: "hi" }), data(), now).disclaimer, /[\u0900-\u097f]/);
});
test("deterministic interval envelopes contain all selected physical-domain corner calculations", () => {
  for (const efficiency of [0.01, 0.5, 1]) for (const change of [-100, 0, 300]) for (const rain of [0, 10, 2000]) {
    const input = simulationInput({ ...body(), assumedRainfallMm: exact(rain), rainfallChangePercent: exact(change), irrigationMm: { min: 0, max: 30 }, effectiveRainFraction: { min: 0, max: 1 }, irrigationEfficiency: exact(efficiency), referenceEtMmPerDay: { min: 0, max: 30 }, cropCoefficient: { min: 0, max: 3 } });
    const outcomes = simulate(input, data(), now).simulatedOutcomes;
    for (const et of [0, 30]) for (const kc of [0, 3]) for (const fraction of [0, 1]) {
      const demand = Math.max(0, et * kc * input.days - rain * (1 + change / 100) * fraction) / efficiency;
      assert.ok(outcomes.grossWaterDemandMm!.min <= demand && outcomes.grossWaterDemandMm!.max >= demand);
    }
    assert.equal(JSON.stringify(outcomes).includes("NaN"), false); assert.equal(JSON.stringify(outcomes).includes("Infinity"), false);
  }
  const source = data(); source.crops[0]!.unit = "ACRE";
  const r = simulate(simulationInput({ ...body(), assumedRainfallMm: exact(0), irrigationEfficiency: exact(1), effectiveRainFraction: exact(1), referenceEtMmPerDay: exact(5), cropCoefficient: exact(1) }), source, now);
  assert.equal(r.recordedFacts.hectares, 0.40468564224); assert.equal(r.recordedFacts.soilReferences[0]!.ph, 6.5);
  source.weather!.freshUntil = new Date(now - 1).toISOString(); assert.equal(simulate(simulationInput(body()), source, now).freshness.forecastUsable, false);
});

test("protected scenario lifecycle, isolation, disabled production, consent and rollback on disposable MongoDB", { timeout: 120000 }, async t => {
  const db = await disposableMongo(t, true); assert.ok(db); t.after(disconnectDatabase); await connectDatabase(db.uri);
  const auth = readAuthConfig({ NODE_ENV: "test", JWT_ACCESS_SECRET: hex(), OTP_HMAC_SECRET: hex() });
  const config = readSimulationConfig({ NODE_ENV: "test", TWIN_SIMULATIONS_ENABLED: "true", TWIN_SIMULATION_REQUESTS_PER_HOUR: "30" });
  const twins = createTwinService(auth), simulations = createSimulationService(auth, config);
  async function account(phoneNumber: string, role: "FARMER" | "RETAILER" = "FARMER", complete = true) { const user = await UserModel.create({ phoneNumber, roles: [role], accountStatus: complete ? "ACTIVE" : "PENDING", onboardingCompleted: complete, phoneVerifiedAt: new Date() }); const token = await login(auth, { phoneNumber, preferredLanguage: "hi" }); return { user, cookie: `kr_access=${token.access}` }; }
  const owner = await account("+919876543210"), other = await account("+919876543211"), retailer = await account("+919876543212", "RETAILER"), pending = await account("+919876543213", "FARMER", false);
  const farm = await Farm.create({ userId: owner.user._id, requestId: randomUUID(), name: "Simulation fixture", state: "UP", district: "Meerut", village: "Village", ownershipType: "OWNED" });
  const parcel = await LandParcel.create({ farmId: farm._id, name: "East", area: 1, unit: "HECTARE" });
  const crop = await CropCycle.create({ owner: owner.user._id, farmId: farm._id, parcelId: parcel._id, requestId: randomUUID(), crop: "wheat", season: "RABI", area: 1, unit: "HECTARE", status: "GROWING", sowingDate: "2026-01-01", expectedHarvest: "2026-12-31" });
  await twins.create(owner.user.id, { farmId: farm.id, weatherConsent: false, assessmentIds: [] }); await twins.synchronize(owner.user.id, farm.id, 1);
  const origin = "https://example.invalid";
  const server = createApp(origin, isDatabaseReady, auth, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, config).listen(0, "127.0.0.1"); t.after(() => server.close()); await once(server, "listening"); const address = server.address(); assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}/api/v1/twins`, input = { ...body(), parcelId: parcel.id, cropCycleId: crop.id, assumedRainfallMm: exact(10), irrigationMm: exact(2), effectiveRainFraction: exact(0.5), irrigationEfficiency: exact(0.5), referenceEtMmPerDay: exact(5), cropCoefficient: exact(1) };
  async function req(path: string, value?: object, cookie = owner.cookie, csrf = true) { return fetch(base + path, { method: value ? "POST" : "GET", headers: { origin, cookie, "content-type": "application/json", ...(csrf ? { "X-Krishiora-CSRF": "1" } : {}) }, body: value ? JSON.stringify(value) : undefined }); }
  let scenarioId = "";
  await t.test("authorization, strict input and independent consent", async () => {
    for (const [cookie, status] of [["", 401], [retailer.cookie, 403], [pending.cookie, 403], [other.cookie, 404]] as const) assert.equal((await req(`/${farm.id}/simulations`, input, cookie)).status, status);
    assert.equal((await req(`/${farm.id}/simulations`, input, owner.cookie, false)).status, 403);
    assert.equal((await req(`/${farm.id}/simulations`, { ...input, consent: false })).status, 400);
    assert.equal((await req(`/${farm.id}/simulations`, { ...input, owner: other.user.id })).status, 400);
    assert.equal((await req(`/${farm.id}/simulations`, { ...input, parcelId: other.user.id })).status, 400);
    assert.equal((await req(`/${farm.id}/simulations`, { ...input, snapshotVersion: 99 })).status, 409);
    assert.equal((await (await req("/simulation-capabilities")).json()).enabled, true);
  });
  await t.test("concurrent duplicate submissions create one scenario and one audit event", async () => {
    const responses = await Promise.all([req(`/${farm.id}/simulations`, input), req(`/${farm.id}/simulations`, input)]); assert.ok(responses.every(r => r.status === 201));
    const results = await Promise.all(responses.map(r => r.json())); scenarioId = results[0].id;
    assert.equal(results[0].id, results[1].id); assert.equal(results.filter(r => r.replayed).length, 1);
    assert.equal(await TwinScenario.countDocuments({ owner: owner.user._id }), 1); assert.equal(await TwinEvent.countDocuments({ event: "SIMULATION_CREATED" }), 1);
    assert.equal((await req(`/${farm.id}/simulations`, { ...input, days: 3 })).status, 409);
    const response = await req(`/${farm.id}/simulations/${scenarioId}`); assert.equal(response.headers.get("cache-control"), "private, no-store");
    const result = await response.json(); assert.equal(result.historical, true); assert.equal(result.result.confidenceScore, null);
    assert.equal((await FarmTwin.findOne({ farmId: farm._id }))!.version, 2); assert.equal((await CropCycle.findById(crop._id))!.status, "GROWING"); assert.equal(await ParcelRecord.countDocuments({ parcelId: parcel._id }), 0);
    for (const key of ["phoneNumber", "userId", "twinConsentAt", "snapshotId"]) assert.equal(JSON.stringify(result).includes(key), false);
    assert.equal((await req(`/${farm.id}/simulations/${scenarioId}`, undefined, other.cookie)).status, 404);
    assert.equal((await (await req(`/${farm.id}/simulations?page=1`)).json()).items.length, 1);
    assert.equal((await req(`/${farm.id}/simulations?page=0`)).status, 400);
  });
  await t.test("default/production disable even injected enable config; history remains deletable", async () => {
    await assert.rejects(createSimulationService(auth).create(owner.user.id, farm.id, simulationInput({ ...input, requestId: randomUUID() })), { code: "TWIN_SIMULATION_UNAVAILABLE" });
    const production = createSimulationService({ ...auth, production: true }, config); assert.equal(production.capabilities().enabled, false); await assert.rejects(production.create(owner.user.id, farm.id, simulationInput(input)), { code: "TWIN_SIMULATION_UNAVAILABLE" });
    const disabled = createApp(origin, isDatabaseReady, auth).listen(0, "127.0.0.1"); t.after(() => disabled.close()); await once(disabled, "listening"); const a = disabled.address(); assert.ok(a && typeof a === "object");
    const r = await fetch(`http://127.0.0.1:${a.port}/api/v1/twins/${farm.id}/simulations`, { method: "POST", headers: { origin, cookie: owner.cookie, "content-type": "application/json", "X-Krishiora-CSRF": "1" }, body: JSON.stringify(input) }); assert.equal(r.status, 503);
  });
  await t.test("audit failure rolls back; capacity, freshness and persistent quotas hold", async () => {
    const original = TwinEvent.create; TwinEvent.create = (() => { throw Error("controlled failure"); }) as typeof TwinEvent.create;
    try { await assert.rejects(simulations.create(owner.user.id, farm.id, simulationInput({ ...input, requestId: randomUUID() }))); } finally { TwinEvent.create = original; }
    assert.equal(await TwinScenario.countDocuments({ owner: owner.user._id }), 1);
    await assert.rejects(createSimulationService(auth, { ...config, maxHistory: 1 }).create(owner.user.id, farm.id, simulationInput({ ...input, requestId: randomUUID() })), { code: "TWIN_SIMULATION_CAPACITY_LIMIT" });
    await ParcelRecord.create({ parcelId: parcel._id, kind: "soil", source: "FARMER", ph: 7 });
    const changed = await simulations.create(owner.user.id, farm.id, simulationInput({ ...input, requestId: randomUUID(), language: "hi" })); assert.equal(changed.result.freshness.snapshotStale, true); assert.match(changed.result.disclaimer, /[\u0900-\u097f]/);
    const bucket = Math.floor(Date.now() / hour), key = mac(auth, "counter", "twin-simulation", owner.user.id, String(bucket));
    await Counter.updateOne({ _id: key }, { $set: { count: 29, expiresAt: new Date((bucket + 1) * hour) } }, { upsert: true });
    const limited = await Promise.all([req(`/${farm.id}/simulations`, { ...input, requestId: randomUUID() }), req(`/${farm.id}/simulations`, { ...input, requestId: randomUUID() })]); assert.deepEqual(limited.map(r => r.status).sort(), [201, 429]);
    await Counter.deleteOne({ _id: key });
  });
  await t.test("source expiry, explicit deletion, consent change and suspension fence access", async () => {
    assert.equal((await req(`/${farm.id}/simulations/${scenarioId}/delete`, {})).status, 204); assert.equal((await req(`/${farm.id}/simulations/${scenarioId}/delete`, {})).status, 204);
    assert.equal((await req(`/${farm.id}/simulations/${scenarioId}`)).status, 404);
    const another = await simulations.create(owner.user.id, farm.id, simulationInput({ ...input, requestId: randomUUID() }));
    await TwinSnapshot.collection.updateOne({ farmId: farm._id, version: 2 }, { $set: { expiresAt: new Date(0) } });
    assert.equal((await req(`/${farm.id}/simulations/${another.id}`)).status, 404); assert.equal((await (await req(`/${farm.id}/simulations`)).json()).items.length, 0);
    await twins.configure(owner.user.id, { farmId: farm.id, weatherConsent: false, assessmentIds: [] }, 2); assert.equal(await TwinScenario.countDocuments({ farmId: farm._id }), 0);
    await twins.synchronize(owner.user.id, farm.id, 3);
    const archived = await simulations.create(owner.user.id, farm.id, simulationInput({ ...input, snapshotVersion: 4, requestId: randomUUID() }));
    await Farm.updateOne({ _id: farm._id }, { $set: { status: "ARCHIVED" } });
    assert.equal((await req(`/${farm.id}/simulations/${archived.id}`)).status, 404); assert.equal((await req(`/${farm.id}/simulations/${archived.id}/delete`, {})).status, 204);
    await Farm.updateOne({ _id: farm._id }, { $set: { status: "ACTIVE" } });
    const expiring = await simulations.create(owner.user.id, farm.id, simulationInput({ ...input, snapshotVersion: 4, requestId: randomUUID() }));
    await TwinScenario.collection.updateOne({ _id: (await TwinScenario.findById(expiring.id))!._id }, { $set: { expiresAt: new Date(0) } }); assert.equal((await req(`/${farm.id}/simulations/${expiring.id}`)).status, 404);
    const head = await FarmTwin.findOne({ farmId: farm._id }).orFail();
    await Promise.allSettled([simulations.create(owner.user.id, farm.id, simulationInput({ ...input, snapshotVersion: 4, requestId: randomUUID() })), twins.revoke(owner.user.id, farm.id, head.version)]);
    assert.equal((await FarmTwin.findOne({ farmId: farm._id }))!.state, "REVOKED"); assert.equal(await TwinScenario.countDocuments({ farmId: farm._id }), 0); assert.equal((await req(`/${farm.id}/simulations`)).status, 404);
    await UserModel.updateOne({ _id: owner.user._id }, { $set: { accountStatus: "SUSPENDED" } }); assert.equal((await req("/simulation-capabilities")).status, 403);
  });
});
