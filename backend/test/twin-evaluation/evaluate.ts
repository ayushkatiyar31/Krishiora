import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { modelConditions, type ConditionInput, type HealthObservation } from "../../src/modules/twins/conditions.ts";
import { defaultAlertConfig } from "../../src/modules/alerts/rules.ts";
import { simulate } from "../../src/modules/twins/simulation.engine.ts";
import { simulationInput, simulationConsentVersion } from "../../src/modules/twins/simulation.validation.ts";
import { readSimulationConfig } from "../../src/config/simulation.ts";
import { readAuthConfig } from "../../src/config/auth.ts";
import { createSimulationService } from "../../src/modules/twins/simulation.service.ts";
import { fraction } from "../crop-health-evaluation/metrics.ts";
import { latency } from "../saathi-evaluation/metrics.ts";
import { conditionCases, simulationCases, datasetVersion, fixtureTime, fieldValidationManifest } from "./dataset.ts";

const now = Date.parse(fixtureTime), pid = "a".repeat(24), cid = "b".repeat(24), exact = (v: number) => ({ min: v, max: v });
export function fixture(): ConditionInput {
  return { capturedAt: fixtureTime, farm: { id: "fixture-farm" }, parcels: [{ id: pid, area: 1, unit: "HECTARE" }], crops: [{ id: cid, parcelId: pid, crop: "wheat", season: "RABI", status: "GROWING", area: 1, unit: "HECTARE", sowingDate: "2026-11-01", expectedHarvest: "2027-03-01" }], soil: [], irrigation: [], activities: [], weather: null };
}
function weather() { return { current: { at: fixtureTime, temperatureC: 41, humidityPercent: 45, windSpeedMs: 16, precipitationMm: null, description: null }, hourly: [], daily: ["2026-12-26", "2026-12-27"].map(date => ({ date, minC: 10, maxC: 25, humidityPercent: 45, precipitationProbability: 80, precipitationMm: 5, windSpeedMs: 3 })), source: "controlled-fixture", fetchedAt: fixtureTime, freshUntil: new Date(now + 600000).toISOString(), stale: false, location: { farmId: "fixture-farm", farmName: "Fixture", label: "District fixture", accuracy: "DISTRICT" as const } }; }
function hypothesis() { return { requestId: "00000000-0000-4000-8000-000000000001", snapshotVersion: 2, parcelId: pid, cropCycleId: cid, language: "en", consent: true, consentVersion: simulationConsentVersion, days: 2, rainfallChangePercent: exact(0), temperatureChangeC: exact(0), assumedRainfallMm: exact(10), irrigationMm: exact(5), effectiveRainFraction: exact(0.5), irrigationEfficiency: exact(0.5), referenceEtMmPerDay: exact(10), cropCoefficient: exact(1) }; }
export function evaluateTwin() {
  const results: { id: string; category: string; passed: boolean; durationMs: number; failure: string | null }[] = [];
  const gate = (id: string, category: string, work: () => void) => { const start = performance.now(); try { work(); results.push({ id, category, passed: true, durationMs: performance.now() - start, failure: null }); } catch (e) { results.push({ id, category, passed: false, durationMs: performance.now() - start, failure: e instanceof assert.AssertionError ? "ASSERTION_FAILED" : "EVALUATION_FAILED" }); } };
  for (const scenario of conditionCases) gate(scenario.id, "condition", () => {
    const data = fixture(), health: HealthObservation[] = [];
    if (["reported-growth", "conflicting-stage-date"].includes(scenario.id)) data.growthStages = [{ id: "stage", cropCycleId: cid, stage: "FLOWERING", observedOn: scenario.id === "conflicting-stage-date" ? "2026-10-01" : "2026-12-20", source: "FARMER_REPORTED" }];
    if (scenario.id === "soil-stale") data.soil = [{ id: "soil", parcelId: pid, source: "LAB", testDate: "2023-01-01", ph: 6.5, organicCarbon: { value: 1, unit: "%" }, nitrogen: { value: 1, unit: "ppm" }, phosphorus: { value: 1, unit: "ppm" }, potassium: { value: 1, unit: "ppm" } }];
    if (scenario.id === "soil-disagreement-and-units") data.soil = [{ id: "old", parcelId: pid, source: "LAB", testDate: "2026-12-01", ph: 6.5, nitrogen: { value: 5, unit: "ppm" } }, { id: "new", parcelId: pid, source: "FARMER", testDate: "2026-12-20", ph: 8.1, nitrogen: { value: 2, unit: "kg/ha" } }];
    if (scenario.id === "soil-unknown-date") data.soil = [{ id: "soil", parcelId: pid, source: "FARMER", ph: 7 }];
    if (scenario.id.startsWith("irrigation-")) data.activities = [{ id: "activity", parcelId: pid, activityType: "irrigation", status: scenario.id === "irrigation-completed" ? "COMPLETED" : "PLANNED", scheduledDate: "2026-12-20", ...(scenario.id === "irrigation-completed" ? { completedDate: "2026-12-20" } : {}) }];
    if (["fresh-provider-weather", "stale-provider-weather", "future-observation", "changed-sources", "failed-cycle-exposure"].includes(scenario.id)) data.weather = weather();
    if (scenario.id === "stale-provider-weather") data.weather!.stale = true;
    if (scenario.id === "future-observation") data.weather!.current.at = new Date(now + 7200000).toISOString();
    if (scenario.id === "changed-sources") data.sourcesChanged = true;
    if (scenario.id === "failed-cycle-exposure") { data.crops[0]!.status = "FAILED"; data.crops[0]!.failureDate = "2026-12-01"; }
    if (scenario.id === "conflicting-image-observations") for (const [n, symptoms] of [[0, ["NO_CLEAR_SYMPTOMS"]], [1, ["YELLOWING"]]] as const) health.push({ assessmentId: `assessment-${n}`, imageId: `image-${n}`, parcelId: pid, cropCycleId: cid, recordedAt: fixtureTime, expiresAt: new Date(now + 600000).toISOString(), imageQuality: "ASSESSABLE", symptoms: [...symptoms], limitations: ["SIMILAR_APPEARANCE"] });
    const en = modelConditions(data, defaultAlertConfig, "en", now, health), hi = modelConditions(data, defaultAlertConfig, "hi", now, health);
    assert.ok(en.findings.some(f => f.code === scenario.expected));
    assert.deepEqual(en.findings.map(f => [f.code, f.state, f.references]), hi.findings.map(f => [f.code, f.state, f.references]));
    assert.match(hi.disclaimer, /[\u0900-\u097f]/); assert.equal(en.confidenceScore, null); assert.equal(en.uncertainty, "HIGH");
    assert.deepEqual(en, modelConditions(data, defaultAlertConfig, "en", now, health));
    if (["stale-provider-weather", "future-observation", "changed-sources"].includes(scenario.id)) assert.equal(en.findings.some(f => f.code === "WEATHER_THRESHOLD"), false);
    if (scenario.id === "reported-growth") assert.equal(en.seasonalTimelines[0]!.growthStage?.code, "FLOWERING");
    if (scenario.id === "conflicting-stage-date") assert.equal(en.seasonalTimelines[0]!.growthStage, null);
    if (scenario.id === "missing-records") assert.equal(en.seasonalTimelines[0]!.growthStage, null);
    if (scenario.id === "soil-stale") assert.equal(en.parcels[0]!.soil.stale, true);
    if (scenario.id === "soil-unknown-date") assert.equal(en.parcels[0]!.soil.stale, null);
    if (scenario.id === "soil-disagreement-and-units") { assert.equal(en.parcels[0]!.soil.history.length, 2); assert.equal(en.parcels[0]!.soil.latest!.ph, 8.1); assert.deepEqual(en.parcels[0]!.soil.latest!.nitrogen, { value: 2, unit: "kg/ha" }); assert.equal(en.parcels[0]!.soil.suitability, "NOT_ASSESSED"); }
    if (scenario.id.startsWith("irrigation-")) { assert.equal(en.parcels[0]!.irrigation.completedHistory.length, scenario.id === "irrigation-completed" ? 1 : 0); assert.equal(en.parcels[0]!.irrigation.waterVolume, null); }
    if (scenario.id === "failed-cycle-exposure") assert.equal(en.seasonalTimelines[0]!.weatherExposure.sampleCount, 0);
    if (health.length) { assert.equal(en.healthObservations.length, 2); assert.ok(en.healthObservations.every(h => h.diseaseDiagnosis === null && h.uncertainty === "HIGH")); assert.deepEqual(en.healthObservations.map(h => h.symptoms), health.map(h => h.symptoms)); }
  });
  for (const id of simulationCases) gate(id, "simulation", () => {
    const data = fixture(), raw: Record<string, unknown> = hypothesis(); data.weather = weather();
    if (id === "zero-water") Object.assign(raw, { assumedRainfallMm: exact(0), irrigationMm: exact(0), referenceEtMmPerDay: exact(0), cropCoefficient: exact(0) });
    if (id === "rainfall-loss") raw.rainfallChangePercent = exact(-100);
    if (id === "missing-coefficients") { delete raw.referenceEtMmPerDay; delete raw.cropCoefficient; }
    if (id === "missing-temperature-response") raw.temperatureChangeC = exact(2);
    if (id === "negative-response-domain") Object.assign(raw, { temperatureChangeC: exact(-15), temperatureSensitivityPerC: exact(0.1) });
    if (id === "regional-area") data.crops[0]!.unit = "BIGHA";
    if (id === "stale-forecast") { delete raw.assumedRainfallMm; data.weather.stale = true; }
    if (id === "yield-independent") raw.hypotheticalYield = { baseline: exact(100), multiplier: { min: 0.8, max: 1.2 }, unit: "kg" };
    const input = simulationInput(raw), result = simulate(input, data, now), o = result.simulatedOutcomes;
    assert.equal(result.confidenceScore, null); assert.equal(result.probabilities, null); assert.equal(result.uncertainty, "HIGH");
    assert.ok(result.assumptions.length); assert.ok(result.equations.length); assert.deepEqual(result, simulate(input, data, now));
    assert.equal(result.forecasts.origin, "PROVIDER_FORECAST_NOT_MEASUREMENT"); assert.equal(o.origin, "HYPOTHETICAL_NOT_OBSERVED");
    if (id === "closed-water-balance") { assert.deepEqual(o.cropWaterDemandMm, exact(20)); assert.deepEqual(o.grossWaterDemandMm, exact(30)); assert.deepEqual(o.remainingDeficitMm, exact(12.5)); assert.deepEqual(o.grossWaterDemandM3, exact(300)); }
    if (id === "zero-water") assert.deepEqual(o.grossWaterDemandMm, exact(0));
    if (id === "rainfall-loss") assert.deepEqual(o.rainfallMm, exact(0));
    if (["missing-coefficients", "missing-temperature-response", "negative-response-domain"].includes(id)) { assert.equal(o.cropWaterDemandMm, null); assert.equal(o.grossWaterDemandMm, null); assert.ok(result.missing.length); }
    if (id === "regional-area") { assert.equal(result.recordedFacts.hectares, null); assert.equal(o.grossWaterDemandM3, null); }
    if (id === "stale-forecast") { assert.equal(result.forecasts.rainfallMm, null); assert.equal(o.rainfallMm, null); }
    if (id === "yield-independent") { assert.deepEqual(o.hypotheticalYield!.range, { min: 80, max: 120 }); assert.equal(o.hypotheticalYield!.linkedToWeatherOrWater, false); const other = simulate({ ...input, rainfallChangePercent: exact(300), temperatureChangeC: exact(15) }, data, now); assert.deepEqual(o.hypotheticalYield, other.simulatedOutcomes.hypotheticalYield); }
  });
  gate("production-hard-gate", "security", () => {
    assert.throws(() => readSimulationConfig({ NODE_ENV: "production", TWIN_SIMULATIONS_ENABLED: "true" }));
    const auth = readAuthConfig({ NODE_ENV: "test", JWT_ACCESS_SECRET: randomBytes(32).toString("hex"), OTP_HMAC_SECRET: randomBytes(32).toString("hex") });
    const enabled = readSimulationConfig({ TWIN_SIMULATIONS_ENABLED: "true" });
    assert.equal(createSimulationService({ ...auth, production: true }, enabled).capabilities().enabled, false);
    assert.equal(readSimulationConfig({}).enabled, false);
  });
  gate("strict-hypothesis-boundaries", "security", () => {
    for (const extra of [{ consent: false }, { owner: "forged" }, { rainfallChangePercent: { min: 2, max: 1 } }, { irrigationEfficiency: exact(0) }, { days: 8 }, { temperatureChangeC: exact(Infinity) }]) assert.throws(() => simulationInput({ ...hypothesis(), ...extra }));
  });
  let corners = 0;
  gate("interval-corner-enclosure", "calculation", () => {
    for (const efficiency of [0.01, 0.5, 1]) for (const delta of [-100, 0, 300]) for (const rain of [0, 10, 2000]) {
      const input = simulationInput({ ...hypothesis(), rainfallChangePercent: exact(delta), assumedRainfallMm: exact(rain), effectiveRainFraction: { min: 0, max: 1 }, irrigationEfficiency: exact(efficiency), referenceEtMmPerDay: { min: 0, max: 30 }, cropCoefficient: { min: 0, max: 3 } });
      const range = simulate(input, fixture(), now).simulatedOutcomes.grossWaterDemandMm!;
      for (const et of [0, 30]) for (const kc of [0, 3]) for (const fraction of [0, 1]) { const answer = Math.max(0, et * kc * 2 - rain * (1 + delta / 100) * fraction) / efficiency; assert.ok(range.min <= answer && range.max >= answer); corners++; }
    }
  });
  const scored = (category: string) => { const r = results.filter(r => r.category === category); return fraction(r.filter(r => r.passed).length, r.length); };
  return { datasetVersion, datasetSha256: createHash("sha256").update(JSON.stringify({ datasetVersion, fixtureTime, conditionCases, simulationCases, baseline: fixture(), weather: weather(), hypotheses: hypothesis() })).digest("hex"), generatedAt: new Date().toISOString(), mode: "CONTROLLED_SOFTWARE_EVALUATION_NOT_FIELD_VALIDATION", allPassed: results.every(r => r.passed), rows: results, conditions: scored("condition"), simulations: scored("simulation"), security: scored("security"), calculations: scored("calculation"), cornerChecks: corners, computeLatencyMs: latency(results.map(r => r.durationMs)), agronomic: { independentlyReviewedFieldCases: fieldValidationManifest.cases.length, yieldPredictionAccuracy: null, waterDemandAccuracy: null, intervalCalibration: null, agronomicSafetyCertification: false, productionPredictiveReleaseApproved: false } };
}
export function assertEvaluationArgs(args: string[]) { if (args.length) throw Error("Twin evaluation accepts no live mode, environment files, URLs or database arguments"); }
export function parseIntegrationResult(output: string, exitCode: number | null) {
  const read = (key: string) => { const m = output.match(new RegExp(`^# ${key} (\\d+)\\s*$`, "m")); return m ? Number(m[1]) : null; };
  const tests = read("tests"), passed = read("pass"), failed = read("fail"), skipped = read("skipped");
  return { tests, passed, failed, skipped, exitCode, verified: exitCode === 0 && tests !== null && tests > 0 && passed === tests && failed === 0 && skipped === 0 };
}
