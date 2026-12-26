import type { ConditionInput } from "./conditions.ts";
import type { Interval, SimulationInput } from "./simulation.validation.ts";
const product = (a: Interval, b: Interval): Interval => { const ends = [a.min * b.min, a.min * b.max, a.max * b.min, a.max * b.max]; return { min: Math.min(...ends), max: Math.max(...ends) }; };
const subtract = (a: Interval, b: Interval): Interval => ({ min: a.min - b.max, max: a.max - b.min });
const positive = (a: Interval): Interval => ({ min: Math.max(0, a.min), max: Math.max(0, a.max) });
const rounded = (a: Interval | null) => a ? { min: Math.floor(a.min * 1000000) / 1000000, max: Math.ceil(a.max * 1000000) / 1000000 } : null;
const date = (time: number) => new Date(time + 19800000).toISOString().slice(0,10);
function sourceAge(value: unknown, now: number, days: number) {
  const text = value instanceof Date ? value.toISOString() : typeof value === "string" ? value : null;
  const time = text ? Date.parse(text) : NaN;
  if (!Number.isFinite(time) || (text?.length === 10 ? text > date(now) : time > now + 60000)) return { asOf: text, stale: null };
  return { asOf: text, stale: (text?.length === 10 ? Date.parse(date(now)) : now) - time > days * 86400000 };
}
function measurement(value: unknown): { value: number; unit: string } | null {
  if (!value || typeof value !== "object" || !("value" in value) || !("unit" in value) || typeof value.value !== "number" || !Number.isFinite(value.value) || typeof value.unit !== "string" || !["%", "g/kg", "mg/kg", "kg/ha", "ppm"].includes(value.unit)) return null;
  return { value: value.value, unit: value.unit };
}

export function simulate(input: SimulationInput, data: ConditionInput, now = Date.now()) {
  const missing: string[] = [], assumptions: { name: string; value: unknown; origin: "USER_HYPOTHESIS" }[] = [];
  for (const key of ["days", "rainfallChangePercent", "temperatureChangeC", "assumedRainfallMm", "irrigationMm", "effectiveRainFraction", "irrigationEfficiency", "referenceEtMmPerDay", "cropCoefficient", "temperatureSensitivityPerC", "hypotheticalYield"] as const)
    if (input[key] !== null) assumptions.push({ name: key, value: input[key], origin: "USER_HYPOTHESIS" });
  const parcel = data.parcels.find(p => p.id === input.parcelId);
  const cycle = data.crops.find(c => c.id === input.cropCycleId && String(c.parcelId) === input.parcelId);
  const rawWeather = data.weather;
  const weatherFresh = rawWeather && !rawWeather.stale && !data.sourcesChanged && Number.isFinite(Date.parse(data.capturedAt)) && Date.parse(data.capturedAt) <= now + 60000 && now - Date.parse(data.capturedAt) <= 1800000 && Date.parse(rawWeather.fetchedAt) <= now + 60000 && now <= Date.parse(rawWeather.freshUntil) && now - Date.parse(rawWeather.fetchedAt) <= 1800000;
  const dates = Array.from({ length: input.days }, (_, n) => date(now + n * 86400000));
  const daily = weatherFresh ? dates.map(d => rawWeather.daily.filter(r => r.date === d)).flat() : [];
  const complete = daily.length === input.days && dates.every(d => daily.filter(r => r.date === d).length === 1);
  const validRain = complete && daily.every(r => typeof r.precipitationMm === "number" && Number.isFinite(r.precipitationMm) && r.precipitationMm >= 0 && r.precipitationMm <= 2000);
  const validTemperature = complete && daily.every(r => Number.isFinite(r.minC) && Number.isFinite(r.maxC) && r.minC >= -90 && r.maxC <= 70 && r.minC <= r.maxC);
  const forecastRain = validRain ? daily.reduce((sum, r) => sum + r.precipitationMm!, 0) : null;
  if (forecastRain === null) missing.push("FRESH_COMPLETE_RAINFALL_FORECAST_UNAVAILABLE");
  if (!validTemperature) missing.push("FRESH_COMPLETE_TEMPERATURE_FORECAST_UNAVAILABLE");
  const rainBase = input.assumedRainfallMm ?? (forecastRain === null ? null : { min: forecastRain, max: forecastRain });
  const rain = rainBase ? product(rainBase, { min: 1 + input.rainfallChangePercent.min / 100, max: 1 + input.rainfallChangePercent.max / 100 }) : null;
  const temperature = validTemperature ? { min: Math.min(...daily.map(r => r.minC)) + input.temperatureChangeC.min, max: Math.max(...daily.map(r => r.maxC)) + input.temperatureChangeC.max } : null;
  if (temperature && (temperature.min < -90 || temperature.max > 70)) missing.push("SIMULATED_TEMPERATURE_OUTSIDE_MODEL_DOMAIN");
  if (!input.referenceEtMmPerDay) missing.push("REFERENCE_ET_ASSUMPTION_REQUIRED");
  if (!input.cropCoefficient) missing.push("CROP_COEFFICIENT_ASSUMPTION_REQUIRED");
  if (!input.effectiveRainFraction) missing.push("EFFECTIVE_RAIN_FRACTION_ASSUMPTION_REQUIRED");
  if (!input.irrigationEfficiency) missing.push("IRRIGATION_EFFICIENCY_ASSUMPTION_REQUIRED");
  if (!input.irrigationMm) missing.push("IRRIGATION_DEPTH_ASSUMPTION_REQUIRED");
  const changingTemperature = input.temperatureChangeC.min !== 0 || input.temperatureChangeC.max !== 0;
  if (changingTemperature && !input.temperatureSensitivityPerC) missing.push("TEMPERATURE_RESPONSE_ASSUMPTION_REQUIRED");
  let demand: Interval | null = input.referenceEtMmPerDay && input.cropCoefficient ? product(product(input.referenceEtMmPerDay, input.cropCoefficient), { min: input.days, max: input.days }) : null;
  if (changingTemperature) {
    if (!input.temperatureSensitivityPerC) demand = null;
    else {
      const change = product(input.temperatureChangeC, input.temperatureSensitivityPerC), thermalFactor = { min: 1 + change.min, max: 1 + change.max };
      if (thermalFactor.min < 0) { missing.push("TEMPERATURE_RESPONSE_OUTSIDE_MODEL_DOMAIN"); demand = null; }
      else if (demand) demand = product(demand, thermalFactor);
    }
  }
  const effectiveRain = rain && input.effectiveRainFraction ? product(rain, input.effectiveRainFraction) : null;
  const effectiveIrrigation = input.irrigationMm && input.irrigationEfficiency ? product(input.irrigationMm, input.irrigationEfficiency) : null;
  const netDemand = demand && effectiveRain ? positive(subtract(demand, effectiveRain)) : null;
  const grossDemand = netDemand && input.irrigationEfficiency ? { min: netDemand.min / input.irrigationEfficiency.max, max: netDemand.max / input.irrigationEfficiency.min } : null;
  const deficit = netDemand && effectiveIrrigation ? positive(subtract(netDemand, effectiveIrrigation)) : null;
  let hectares: number | null = null;
  const areaRow = cycle ?? parcel;
  if (areaRow && typeof areaRow.area === "number" && Number.isFinite(areaRow.area) && areaRow.area > 0) {
    if (areaRow.unit === "HECTARE") hectares = areaRow.area;
    if (areaRow.unit === "ACRE") hectares = areaRow.area * 0.40468564224;
  }
  if (hectares === null) missing.push("VERIFIED_AREA_CONVERSION_UNAVAILABLE");
  const hypotheticalYield = input.hypotheticalYield ? { range: rounded(product(input.hypotheticalYield.baseline, input.hypotheticalYield.multiplier)), unit: input.hypotheticalYield.unit, basis: "ASSUMED_TOTAL_YIELD_MULTIPLIER_ONLY", linkedToWeatherOrWater: false } : null;
  if (!hypotheticalYield) missing.push("YIELD_BASELINE_AND_MULTIPLIER_ASSUMPTIONS_REQUIRED");
  const soil = data.soil.filter(r => String(r.parcelId) === input.parcelId);
  const stages = (data.growthStages ?? []).filter(r => String(r.cropCycleId) === input.cropCycleId);
  const irrigation = data.irrigation.filter(r => String(r.parcelId) === input.parcelId);
  const completed = data.activities.filter(r => String(r.parcelId) === input.parcelId && r.activityType === "irrigation" && r.status === "COMPLETED");
  if (!soil.length) missing.push("SOIL_RECORDS_UNAVAILABLE");
  if (!stages.length) missing.push("RECORDED_GROWTH_STAGE_UNAVAILABLE");
  if (!completed.length) missing.push("COMPLETED_IRRIGATION_RECORDS_UNAVAILABLE");
  const snapshotStale = data.sourcesChanged === true || !Number.isFinite(Date.parse(data.capturedAt)) || now - Date.parse(data.capturedAt) > 1800000;
  return {
    modelVersion: "twin-what-if-envelope-1", status: missing.length ? "PARTIAL_INSUFFICIENT_DATA" : "HYPOTHETICAL_ONLY", verification: "UNVALIDATED_NOT_FOR_AGRICULTURAL_DECISIONS", language: input.language,
    calculatedAt: new Date(now).toISOString(), uncertainty: "HIGH", confidenceScore: null, probabilities: null,
    disclaimer: input.language === "hi" ? "यह केवल मान्यताओं पर आधारित काल्पनिक गणना है, विश्वसनीय भविष्यवाणी या खेती की सलाह नहीं। दी गई सीमाएँ विश्वास अंतराल नहीं हैं। इससे सिंचाई, फसल या उपज का निर्णय न लें। योग्य कृषि विशेषज्ञ की समीक्षा ज़रूरी है।" : "This is hypothetical arithmetic from explicit assumptions, not a reliable prediction or agricultural recommendation. Ranges are not confidence intervals. Do not use this to decide irrigation, crop actions or expected yield. Qualified agricultural expert review is required.",
    assumptions, missing, freshness: { sourceCapturedAt: data.capturedAt, snapshotStale, forecastUsable: Boolean(weatherFresh && complete) },
    recordedFacts: { parcelId: parcel?.id ?? null, cropCycleId: cycle?.id ?? null, crop: cycle?.crop ?? null, lifecycleStatus: cycle?.status ?? null, soilReferences: soil.map(r => ({ kind: "soil-record", id: r.id, source: r.source, testDate: r.testDate ?? null, freshness: sourceAge(r.testDate, now, 365), ph: typeof r.ph === "number" && Number.isFinite(r.ph) ? r.ph : null, organicCarbon: measurement(r.organicCarbon), nitrogen: measurement(r.nitrogen), phosphorus: measurement(r.phosphorus), potassium: measurement(r.potassium) })), growthStageReferences: stages.map(r => ({ kind: "growth-observation", id: r.id, stage: r.stage, observedOn: r.observedOn, freshness: sourceAge(r.observedOn, now, 30) })), irrigationReferences: irrigation.map(r => ({ kind: "irrigation-profile", id: r.id, freshness: sourceAge(r.updatedAt, now, 30) })), completedIrrigationReferences: completed.map(r => ({ kind: "activity", id: r.id, completedDate: r.completedDate, freshness: sourceAge(r.completedDate, now, 30) })), hectares },
    forecasts: { origin: "PROVIDER_FORECAST_NOT_MEASUREMENT", source: weatherFresh ? rawWeather.source : null, fetchedAt: weatherFresh ? rawWeather.fetchedAt : null, freshUntil: weatherFresh ? rawWeather.freshUntil : null, locationAccuracy: weatherFresh ? rawWeather.location.accuracy : null, dates, rainfallMm: forecastRain, temperatureEnvelopeC: validTemperature ? { min: Math.min(...daily.map(r => r.minC)), max: Math.max(...daily.map(r => r.maxC)) } : null },
    simulatedOutcomes: { origin: "HYPOTHETICAL_NOT_OBSERVED", rainfallMm: rounded(rain), rainfallBasis: input.assumedRainfallMm ? "USER_HYPOTHESIS" : forecastRain !== null ? "MODIFIED_PROVIDER_FORECAST" : "UNAVAILABLE", temperatureEnvelopeC: temperature && temperature.min >= -90 && temperature.max <= 70 ? rounded(temperature) : null, cropWaterDemandMm: rounded(demand), effectiveRainMm: rounded(effectiveRain), effectiveIrrigationMm: rounded(effectiveIrrigation), netWaterDemandMm: rounded(netDemand), grossWaterDemandMm: rounded(grossDemand), remainingDeficitMm: rounded(deficit), grossWaterDemandM3: grossDemand && hectares !== null ? rounded(product(grossDemand, { min: hectares * 10, max: hectares * 10 })) : null, hypotheticalYield },
    equations: ["rain = baselineRain * (1 + rainfallChangePercent / 100)", "ET = assumedReferenceET * assumedCropCoefficient * days * (1 + temperatureDelta * assumedSensitivity)", "effectiveRain = rain * assumedEffectiveRainFraction", "netDemand = max(0, ET - effectiveRain)", "grossDemand = netDemand / assumedIrrigationEfficiency", "remainingDeficit = max(0, netDemand - assumedIrrigationDepth * assumedIrrigationEfficiency)", "m3 = mm * hectares * 10", "hypotheticalYield = assumedBaselineTotalYield * assumedMultiplier"],
    limitations: ["NOT_A_CROP_MODEL", "NO_AUTOMATIC_CROP_OR_STAGE_COEFFICIENTS", "SOIL_VALUES_NOT_USED_TO_INVENT_WATER_STORAGE", "IRRIGATION_LOGS_HAVE_NO_MEASURED_WATER_VOLUME", "NO_INITIAL_SOIL_WATER_RUNOFF_DRAINAGE_OR_GROUNDWATER_MODEL", "YIELD_NOT_LINKED_TO_WEATHER_SOIL_OR_WATER", "ENVELOPE_NOT_PROBABILITY_OR_CONFIDENCE_INTERVAL", "NO_RECORD_MUTATIONS_OR_RECOMMENDATIONS"],
  };
}
