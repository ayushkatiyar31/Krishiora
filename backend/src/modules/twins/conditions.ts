import type { AlertRuleConfig } from "../alerts/rules.ts";
import type { WeatherResponse } from "../farms/weather.ts";
import { growthStages } from "./model.ts";
import { validateObservation, renderObservation } from "../crop-health/prompts.ts";
import { limitations } from "../crop-health/types.ts";

export type RecordRow = { id: string; [key: string]: unknown };
export type WeatherSample = {
  id: string; source: string; observedAt: string; snapshotVersion: number | null;
  temperatureC: number; humidityPercent: number; windSpeedMs: number; precipitationMm: number | null;
  accuracy: string;
};
export type HealthObservation = { assessmentId: string; imageId: string; parcelId: string | null; cropCycleId: string | null; recordedAt: string; expiresAt: string; imageQuality: string; symptoms: string[]; limitations: string[] };
export type ConditionInput = {
  capturedAt: string; farm: { id: string }; parcels: RecordRow[]; crops: RecordRow[];
  soil: RecordRow[]; irrigation: RecordRow[]; activities: RecordRow[]; growthStages?: RecordRow[];
  weather: WeatherResponse | null; weatherHistory?: WeatherSample[];
  sourcesChanged?: boolean;
};
export function conditionChanges(previous: ConditionInput | null, current: ConditionInput) {
  if (!previous) return { baseline: true, records: [] };
  const changes: { kind: string; id: string; change: "ADDED" | "UPDATED" | "REMOVED"; fields: string[] }[] = [];
  for (const kind of ["parcels", "crops", "soil", "irrigation", "activities", "growthStages"] as const) {
    const before = new Map((previous[kind] ?? []).map(r => [r.id, r]));
    const after = new Map((current[kind] ?? []).map(r => [r.id, r]));
    for (const [id, row] of after) {
      const old = before.get(id);
      const fields = [...new Set([...Object.keys(row), ...Object.keys(old ?? {})])].filter(k => !["id", "createdAt", "updatedAt"].includes(k) && JSON.stringify(row[k]) !== JSON.stringify(old?.[k])).sort();
      if (!old || fields.length) changes.push({ kind, id, change: old ? "UPDATED" : "ADDED", fields });
    }
    for (const id of before.keys()) if (!after.has(id)) changes.push({ kind, id, change: "REMOVED", fields: [] });
  }
  return { baseline: false, records: changes.sort((a,b) => `${a.kind}:${a.id}`.localeCompare(`${b.kind}:${b.id}`)) };
}
type Category = "GROWTH" | "SOIL" | "IRRIGATION" | "WEATHER" | "CROP_HEALTH";
type State = "INFORMATION_ONLY" | "INSUFFICIENT_DATA" | "STALE_DATA" | "REVIEW_RECORDED_INFORMATION";
const labels = {
  GROWTH_UNKNOWN: ["Growth stage has not been recorded", "फसल की बढ़ने की अवस्था दर्ज नहीं है"],
  GROWTH_RECORDED: ["Farmer-reported growth stage", "किसान की बताई फसल की अवस्था"],
  GROWTH_OUTSIDE_CYCLE: ["Stage record does not match the current cultivation dates", "अवस्था का रिकॉर्ड मौजूदा खेती की तारीखों से मेल नहीं खाता"],
  EXPECTED_DATE_PASSED: ["The recorded expected harvest date has passed; no harvest is inferred", "दर्ज अनुमानित कटाई की तारीख बीत गई है; कटाई हुई मानकर नहीं चला गया है"],
  SOIL_MISSING: ["No dated soil test is available", "तारीख के साथ मिट्टी की जाँच उपलब्ध नहीं है"],
  SOIL_RECORDED: ["Recorded soil measurements; crop suitability is not established", "दर्ज मिट्टी के माप; फसल के लिए उपयुक्तता साबित नहीं होती"],
  SOIL_INCOMPLETE: ["Some soil measurements are unavailable", "मिट्टी के कुछ माप उपलब्ध नहीं हैं"],
  IRRIGATION_MISSING: ["Irrigation records are insufficient to assess watering", "पानी की स्थिति समझने के लिए सिंचाई के रिकॉर्ड पर्याप्त नहीं हैं"],
  IRRIGATION_RECORDED: ["Completed irrigation activities are recorded; water quantity is unknown", "पूरी की गई सिंचाई दर्ज है; पानी की मात्रा ज्ञात नहीं है"],
  WEATHER_MISSING: ["Fresh weather information is unavailable or not consented", "ताज़ा मौसम की जानकारी उपलब्ध नहीं है या अनुमति नहीं दी गई है"],
  WEATHER_RECORDED: ["Provider-reported current weather; not a farm sensor measurement", "प्रदाता का बताया वर्तमान मौसम; खेत के सेंसर का माप नहीं है"],
  WEATHER_THRESHOLD: ["Recorded weather crosses a configured display threshold; crop damage is not established", "दर्ज मौसम तय प्रदर्शन सीमा से बाहर है; फसल का नुकसान साबित नहीं होता"],
  HEALTH_MISSING: ["No eligible recorded image observations are available", "अनुमति वाले दर्ज तस्वीर के अवलोकन उपलब्ध नहीं हैं"],
  HEALTH_RECORDED: ["Unvalidated image observations; not a diagnosis or proof of health", "अप्रमाणित तस्वीर के अवलोकन; पक्का रोग या स्वस्थ होने का प्रमाण नहीं"],
} as const;
const stageLabels = {
  SEEDLING: ["Seedling", "नन्हा पौधा"], VEGETATIVE: ["Vegetative growth", "पत्तियों और तने की बढ़वार"],
  FLOWERING: ["Flowering", "फूल आने की अवस्था"], FRUITING: ["Fruiting", "फल बनने की अवस्था"], MATURING: ["Maturing", "पकने की अवस्था"],
} as const;
const str = (v: unknown): string | null => typeof v === "string" ? v : null;
const stamp = (v: unknown): number | null => {
  const n = v instanceof Date ? v.getTime() : typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const day = (v: number) => new Date(v + 19800000).toISOString().slice(0, 10);
const age = (v: unknown, now: number, maxDays: number) => {
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const t = stamp(v); return t === null || new Date(t).toISOString().slice(0,10) !== v || v > day(now) ? null : Date.parse(day(now)) - t > maxDays * 86400000;
  }
  const t = stamp(v); return t === null || t > now + 60000 ? null : now - t > maxDays * 86400000;
};
const ref = (kind: string, row: RecordRow, asOf: unknown = row.updatedAt) => ({ kind, id: row.id, asOf: stamp(asOf) === null ? null : new Date(stamp(asOf)!).toISOString() });

export function weatherSample(weather: WeatherResponse | null, capturedAt: string, snapshotVersion: number | null): WeatherSample | null {
  if (!weather || weather.stale) return null;
  const t = stamp(weather.current.at), captured = stamp(capturedAt), fetched = stamp(weather.fetchedAt), until = stamp(weather.freshUntil);
  if (t === null || captured === null || fetched === null || until === null || t > captured + 60000 || captured - t > 3600000 || fetched > captured + 60000 || captured > until || captured - fetched > 1800000) return null;
  if (![weather.current.temperatureC, weather.current.humidityPercent, weather.current.windSpeedMs].every(Number.isFinite)) return null;
  return { id: `${weather.source}:${weather.current.at}`, source: weather.source, observedAt: weather.current.at, snapshotVersion, temperatureC: weather.current.temperatureC, humidityPercent: weather.current.humidityPercent, windSpeedMs: weather.current.windSpeedMs, precipitationMm: weather.current.precipitationMm, accuracy: weather.location.accuracy };
}

export function modelConditions(input: ConditionInput, rules: AlertRuleConfig, language: "hi" | "en" = "hi", now = Date.now(), health: HealthObservation[] = []) {
  const l = language === "hi" ? 1 : 0, today = day(now);
  const snapshotStale = input.sourcesChanged === true || stamp(input.capturedAt) === null || now - Date.parse(input.capturedAt) > 1800000;
  const finding = (code: keyof typeof labels, category: Category, state: State, references: ReturnType<typeof ref>[], stale: boolean | null, scopeId: string) => ({
    code, category, state, text: labels[code][l], references, stale, scopeId, uncertainty: "HIGH" as const,
  });
  const findings: ReturnType<typeof finding>[] = [];
  const history = new Map<string, WeatherSample>();
  for (const sample of input.weatherHistory ?? []) {
    if (stamp(sample.observedAt) === null || Date.parse(sample.observedAt) > now + 60000) continue;
    const previous = history.get(sample.id);
    if (!previous || (sample.snapshotVersion ?? 0) > (previous.snapshotVersion ?? 0)) history.set(sample.id, sample);
  }
  const current = weatherSample(input.weather, input.capturedAt, null);
  if (current) history.set(current.id, current);
  const weatherSamples = [...history.values()].sort((a,b) => a.observedAt.localeCompare(b.observedAt)).slice(-200);
  const timelines = input.crops.map(cycle => {
    const sowing = str(cycle.sowingDate), end = str(cycle.actualHarvest) ?? str(cycle.failureDate);
    const records = (input.growthStages ?? []).filter(r => String(r.cropCycleId) === cycle.id).sort((a,b) => String(b.observedOn).localeCompare(String(a.observedOn)) || (stamp(b.createdAt) ?? 0) - (stamp(a.createdAt) ?? 0));
    const latest = records[0], stageCode = latest?.stage;
    const valid = latest && typeof stageCode === "string" && growthStages.includes(stageCode as typeof growthStages[number]) && sowing && String(latest.observedOn) >= sowing && (!end || String(latest.observedOn) <= end) && String(latest.observedOn) <= today && !["PLANNED", "CANCELLED"].includes(String(cycle.status));
    const stale = valid ? age(latest.observedOn, now, 30) : null;
    findings.push(finding(latest && !valid ? "GROWTH_OUTSIDE_CYCLE" : valid ? "GROWTH_RECORDED" : "GROWTH_UNKNOWN", "GROWTH", !valid ? "INSUFFICIENT_DATA" : stale === true ? "STALE_DATA" : "INFORMATION_ONLY", valid ? [ref("growth-observation", latest, latest.observedOn), ref("crop-cycle", cycle)] : [ref("crop-cycle", cycle)], stale, cycle.id));
    if (["SOWN", "GROWING"].includes(String(cycle.status)) && typeof cycle.expectedHarvest === "string" && cycle.expectedHarvest < today) findings.push(finding("EXPECTED_DATE_PASSED", "GROWTH", "REVIEW_RECORDED_INFORMATION", [ref("crop-cycle", cycle)], false, cycle.id));
    const exposure = sowing && !["PLANNED", "CANCELLED"].includes(String(cycle.status)) ? weatherSamples.filter(s => day(Date.parse(s.observedAt)) >= sowing && day(Date.parse(s.observedAt)) <= (end ?? today)) : [];
    return {
      cropCycleId: cycle.id, parcelId: String(cycle.parcelId), crop: cycle.crop, season: cycle.season, lifecycleStatus: cycle.status,
      sowingDate: sowing, expectedHarvest: cycle.expectedHarvest ?? null, actualHarvest: cycle.actualHarvest ?? null, failureDate: cycle.failureDate ?? null,
      daysSinceRecordedSowing: sowing && sowing <= today && cycle.status !== "PLANNED" && cycle.status !== "CANCELLED" ? Math.floor((Date.parse(end ?? today) - Date.parse(sowing)) / 86400000) : null,
      growthStage: valid ? { code: stageCode, label: stageLabels[stageCode as typeof growthStages[number]][l], observedOn: latest.observedOn, source: "FARMER_REPORTED", reference: ref("growth-observation", latest, latest.observedOn), stale } : null,
      stageHistory: records.map(r => ({ id: r.id, stage: r.stage, observedOn: r.observedOn, source: "FARMER_REPORTED" })),
      weatherExposure: { sampleCount: exposure.length, sampleReferences: exposure.map(s => s.id), coverage: "PARTIAL_PROVIDER_SAMPLES_ONLY", cumulativeRainfall: null },
    };
  });
  const parcels = input.parcels.map(parcel => {
    const tests = input.soil.filter(r => String(r.parcelId) === parcel.id).sort((a,b) => String(b.testDate ?? "").localeCompare(String(a.testDate ?? "")) || (stamp(b.updatedAt) ?? 0) - (stamp(a.updatedAt) ?? 0));
    const latest = tests[0], stale = latest ? age(latest.testDate, now, 365) : null;
    const measurements = ["ph", "organicCarbon", "nitrogen", "phosphorus", "potassium"];
    const missing = measurements.filter(key => latest?.[key] === undefined || latest?.[key] === null);
    findings.push(finding(!latest || !latest.testDate ? "SOIL_MISSING" : missing.length ? "SOIL_INCOMPLETE" : "SOIL_RECORDED", "SOIL", !latest || !latest.testDate || missing.length ? "INSUFFICIENT_DATA" : stale === true ? "STALE_DATA" : "INFORMATION_ONLY", latest ? [ref("soil-record", latest, latest.testDate)] : [], stale, parcel.id));
    const profile = input.irrigation.find(r => String(r.parcelId) === parcel.id);
    const completed = input.activities.filter(r => String(r.parcelId) === parcel.id && r.activityType === "irrigation" && r.status === "COMPLETED" && typeof r.completedDate === "string" && r.completedDate <= today).sort((a,b) => String(b.completedDate).localeCompare(String(a.completedDate)));
    const irrigationStale = completed.length ? age(completed[0]!.completedDate, now, 30) : null;
    findings.push(finding(completed.length ? "IRRIGATION_RECORDED" : "IRRIGATION_MISSING", "IRRIGATION", !completed.length ? "INSUFFICIENT_DATA" : irrigationStale === true ? "STALE_DATA" : "INFORMATION_ONLY", completed.map(r => ref("activity", r, r.completedDate)), irrigationStale, parcel.id));
    return { parcelId: parcel.id, soil: { latest: latest ?? null, history: tests, missing, stale, suitability: "NOT_ASSESSED" }, irrigation: { profile: profile ?? null, completedHistory: completed, lastRecordedOn: completed[0]?.completedDate ?? null, stale: irrigationStale, waterVolume: null, soilMoisture: null } };
  });
  const weatherFresh = !snapshotStale && current && input.weather && Date.parse(input.weather.freshUntil) > now && now - Date.parse(current.observedAt) <= 3600000;
  findings.push(finding(weatherFresh ? "WEATHER_RECORDED" : "WEATHER_MISSING", "WEATHER", weatherFresh ? "INFORMATION_ONLY" : input.weather ? "STALE_DATA" : "INSUFFICIENT_DATA", current ? [{ kind: "weather", id: current.id, asOf: current.observedAt }] : [], input.weather ? !weatherFresh : null, input.farm.id));
  if (weatherFresh && current && (current.temperatureC >= rules.highTemperatureC || current.temperatureC <= rules.lowTemperatureC || current.windSpeedMs >= rules.highWindMs)) findings.push(finding("WEATHER_THRESHOLD", "WEATHER", "REVIEW_RECORDED_INFORMATION", [{ kind: "weather", id: current.id, asOf: current.observedAt }], false, input.farm.id));
  const eligibleHealth = health.filter(h => stamp(h.expiresAt) !== null && Date.parse(h.expiresAt) > now);
  findings.push(finding(eligibleHealth.length ? "HEALTH_RECORDED" : "HEALTH_MISSING", "CROP_HEALTH", eligibleHealth.some(h => h.imageQuality === "ASSESSABLE" && h.symptoms.some(s => s !== "NO_CLEAR_SYMPTOMS")) ? "REVIEW_RECORDED_INFORMATION" : "INSUFFICIENT_DATA", eligibleHealth.map(h => ({ kind: "crop-health-assessment", id: h.assessmentId, asOf: h.recordedAt })), null, input.farm.id));
  return {
    modelVersion: "twin-conditions-1", language, asOf: input.capturedAt, evaluatedAt: new Date(now).toISOString(), snapshotStale, uncertainty: "HIGH", confidenceScore: null,
    state: findings.some(f => f.state === "REVIEW_RECORDED_INFORMATION") ? "REVIEW_RECORDED_INFORMATION" : findings.some(f => f.state === "INSUFFICIENT_DATA") ? "INSUFFICIENT_DATA" : findings.some(f => f.state === "STALE_DATA") ? "STALE_DATA" : "INFORMATION_ONLY",
    disclaimer: language === "hi" ? "यह दर्ज जानकारी की नियम-आधारित समीक्षा है, फसल के स्वास्थ्य, रोग, उपज या भविष्य की भविष्यवाणी नहीं। तस्वीर, मिट्टी और मौसम कारण का प्रमाण नहीं हैं। ज़रूरत पर योग्य कृषि विशेषज्ञ से जाँच कराएँ। दवा या खुराक की सलाह नहीं दी गई है।" : "This is a rule-based review of recorded information, not a diagnosis, crop-health guarantee, yield estimate or prediction. Images, soil and weather do not establish causes. Seek a qualified agricultural expert where needed. No chemical or dosage advice is provided.",
    rulePolicy: { soilAgeDays: 365, irrigationRecordAgeDays: 30, stageAgeDays: 30, weatherObservationMaxAgeMinutes: 60, weatherThresholds: { highTemperatureC: rules.highTemperatureC, lowTemperatureC: rules.lowTemperatureC, highWindMs: rules.highWindMs }, meaning: "DISPLAY_AND_DATA_QUALITY_RULES_NOT_AGRONOMIC_THRESHOLDS" },
    findings, seasonalTimelines: timelines, parcels, weatherExposure: { samples: weatherSamples, coverage: "PARTIAL_PROVIDER_SAMPLES_ONLY", forecast: input.weather?.daily ?? [], forecastMeaning: "FORECAST_NOT_OBSERVED_EXPOSURE", cumulativeRainfall: null },
    healthObservations: eligibleHealth.map(h => {
      const translated = renderObservation(validateObservation({ language, imageQuality: h.imageQuality, visibleSymptoms: h.symptoms, limitations: h.limitations.filter(c => limitations.includes(c as typeof limitations[number])) }, language));
      return { ...h, observations: translated.observations, imageQualityLabel: translated.imageQualityLabel, disclaimer: translated.disclaimer, verification: "UNVALIDATED_VISUAL_OBSERVATIONS", uncertainty: "HIGH", diseaseDiagnosis: null };
    }),
  };
}
