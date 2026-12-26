import { fields, id, version } from "../farms/farm.validation.ts";
import { AppError } from "../../utils/errors.ts";
export const simulationConsentVersion = "twin-what-if-1";
export type Interval = { min: number; max: number };
function invalid(): never { throw new AppError("VALIDATION_FAILED"); }
export function interval(value: unknown, low: number, high: number): Interval {
  const d = fields(value, ["min", "max"]);
  if (typeof d.min !== "number" || typeof d.max !== "number" || !Number.isFinite(d.min) || !Number.isFinite(d.max) || d.min < low || d.max > high || d.min > d.max) invalid();
  return { min: d.min, max: d.max };
}
export function simulationInput(value: unknown) {
  const d = fields(value, ["requestId", "snapshotVersion", "parcelId", "cropCycleId", "language", "consent", "consentVersion", "days", "rainfallChangePercent", "temperatureChangeC", "assumedRainfallMm", "irrigationMm", "effectiveRainFraction", "irrigationEfficiency", "referenceEtMmPerDay", "cropCoefficient", "temperatureSensitivityPerC", "hypotheticalYield"]);
  if (d.consent !== true || d.consentVersion !== simulationConsentVersion) throw new AppError("TWIN_SIMULATION_CONSENT_REQUIRED");
  if (typeof d.requestId !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(d.requestId) || (d.language !== "hi" && d.language !== "en") || !Number.isInteger(d.days) || (d.days as number) < 1 || (d.days as number) > 7) invalid();
  let hypotheticalYield: { baseline: Interval; multiplier: Interval; unit: "kg" | "quintal" | "tonne" } | null = null;
  if (d.hypotheticalYield !== undefined) {
    const y = fields(d.hypotheticalYield, ["baseline", "multiplier", "unit"]);
    if (y.unit !== "kg" && y.unit !== "quintal" && y.unit !== "tonne") invalid();
    hypotheticalYield = { baseline: interval(y.baseline, 0, 1000000000), multiplier: interval(y.multiplier, 0, 5), unit: y.unit };
  }
  return {
    requestId: d.requestId, snapshotVersion: version(d.snapshotVersion), parcelId: id(d.parcelId), cropCycleId: d.cropCycleId === undefined ? null : id(d.cropCycleId), language: d.language as "hi" | "en", days: d.days as number,
    consentVersion: simulationConsentVersion,
    rainfallChangePercent: interval(d.rainfallChangePercent, -100, 300), temperatureChangeC: interval(d.temperatureChangeC, -15, 15),
    assumedRainfallMm: d.assumedRainfallMm === undefined ? null : interval(d.assumedRainfallMm, 0, 2000),
    irrigationMm: d.irrigationMm === undefined ? null : interval(d.irrigationMm, 0, 2000),
    effectiveRainFraction: d.effectiveRainFraction === undefined ? null : interval(d.effectiveRainFraction, 0, 1),
    irrigationEfficiency: d.irrigationEfficiency === undefined ? null : interval(d.irrigationEfficiency, 0.01, 1),
    referenceEtMmPerDay: d.referenceEtMmPerDay === undefined ? null : interval(d.referenceEtMmPerDay, 0, 30),
    cropCoefficient: d.cropCoefficient === undefined ? null : interval(d.cropCoefficient, 0, 3),
    temperatureSensitivityPerC: d.temperatureSensitivityPerC === undefined ? null : interval(d.temperatureSensitivityPerC, 0, 0.1), hypotheticalYield,
  };
}
export type SimulationInput = ReturnType<typeof simulationInput>;
