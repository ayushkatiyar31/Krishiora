import { Types } from "mongoose";
import type { MarketForecastConfig } from "../../config/market-forecast.ts";
import { AppError } from "../../utils/errors.ts";
import { Farm, LandParcel } from "../farms/farm.model.ts";
import { ParcelRecord } from "../farms/records.model.ts";
import { marketFilters, mongoFilter } from "./market.service.ts";
import { MandiPrice } from "./market.model.ts";
import { experimentalForecast, type Model } from "./forecast.engine.ts";
import { calculateMarketAnalytics } from "./analytics.service.ts";

export function forecastInput(raw: Record<string, unknown>) {
  const { asOf, horizon = "7", model = "LAST_OBSERVED", ...rest } = raw;
  const q = marketFilters(rest);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  if (typeof asOf !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(asOf) || !Number.isFinite(Date.parse(asOf)) || new Date(asOf).toISOString().slice(0, 10) !== asOf || asOf > today
    || typeof horizon !== "string" || !/^[1-7]$/.test(horizon) || !["LAST_OBSERVED", "MEAN_7", "WEEKDAY_28"].includes(String(model))
    || typeof model !== "string" || !q.commodity || !q.variety || !q.state || !q.district || !q.mandi
    || ["dateFrom", "dateTo", "page", "pageSize", "search"].some(k => k in rest)) throw new AppError("VALIDATION_FAILED");
  return { q, asOf, horizon: Number(horizon), model: model as Model };
}
export function forecastCapabilities(config: MarketForecastConfig) {
  return { available: config.enabled && !config.production, productionValidated: false, models: ["LAST_OBSERVED", "MEAN_7", "WEEKDAY_28"], maxHorizonDays: 7, consentVersion: "market-planning-1" };
}
export async function marketForecast(input: ReturnType<typeof forecastInput>, config: MarketForecastConfig) {
  if (!forecastCapabilities(config).available) return { status: "DISABLED_UNVALIDATED", forecast: null, capabilities: forecastCapabilities(config) };
  const from = new Date(Date.parse(input.asOf) - 365 * 86400000).toISOString().slice(0, 10);
  const rows = await MandiPrice.find({ ...mongoFilter({ ...input.q, dateFrom: from, dateTo: input.asOf }), ingestedAt: { $lte: new Date(`${input.asOf}T18:29:59.999Z`) } }, "-_id commodity variety grade unit source state district mandi reportingDate modalPrice arrivalsTonnes ingestedAt").limit(1001).maxTimeMS(5000).lean();
  const grades = new Set(rows.map(r => r.grade ?? null));
  if (rows.length > 1000 || grades.size > 1 || rows.some(r => r.variety.toLowerCase() === "not reported")) return { status: "INSUFFICIENT_COMPARABLE_DATA", forecast: null };
  const forecast = experimentalForecast(rows.map(r => ({ date: r.reportingDate, price: r.modalPrice, availableAt: r.ingestedAt.toISOString() })), input.asOf, input.horizon, input.model);
  const regionalRows = await MandiPrice.find({ ...mongoFilter({ ...input.q, mandi: undefined, dateFrom: from, dateTo: input.asOf }), ingestedAt: { $lte: new Date(`${input.asOf}T18:29:59.999Z`) } }, "-_id commodity variety grade unit source state district mandi reportingDate modalPrice arrivalsTonnes ingestedAt").limit(1001).maxTimeMS(5000).lean();
  return { status: "EXPERIMENTAL_ONLY", forecast, unit: "INR/QUINTAL", grade: rows[0]?.grade ?? null,
    gradeReported: Boolean(rows[0]?.grade), sourceReferences: [...new Set(rows.map(r => r.source))],
    context: calculateMarketAnalytics(rows, { ...input.q, dateFrom: from, dateTo: input.asOf }),
    regionalContext: regionalRows.length > 1000 ? { status: "INSUFFICIENT_BOUNDED_COVERAGE" } : calculateMarketAnalytics(regionalRows, { ...input.q, dateFrom: from, dateTo: input.asOf }),
    noticeCodes: ["NOT_A_GUARANTEE_OR_CROP_RECOMMENDATION", "NO_YIELD_PROFIT_OR_DEMAND_ESTIMATE", "UNVALIDATED_PRODUCTION_DISABLED"] };
}
export async function cropPlanning(owner: string, raw: Record<string, unknown>, config: MarketForecastConfig) {
  const { farmId, consent, compareCommodity, ...rest } = raw;
  if (typeof farmId !== "string" || !/^[a-f\d]{24}$/i.test(farmId) || consent !== "market-planning-1" || (compareCommodity !== undefined && (typeof compareCommodity !== "string" || !compareCommodity.trim() || compareCommodity.length > 120))) throw new AppError("VALIDATION_FAILED");
  const input = forecastInput(rest);
  const farm = await Farm.findOne({ _id: new Types.ObjectId(farmId), userId: new Types.ObjectId(owner), status: "ACTIVE" }, "state district version").lean();
  if (!farm) throw new AppError("FARM_NOT_FOUND");
  if (!forecastCapabilities(config).available) return { status: "DISABLED_UNVALIDATED", planning: null };
  const parcels = await LandParcel.find({ farmId: farm._id, status: "ACTIVE" }, "name area unit version").limit(101).lean();
  if (parcels.length > 100) throw new AppError("VALIDATION_FAILED");
  const comparisons = await Promise.all([input.q.commodity!, ...(typeof compareCommodity === "string" ? [compareCommodity.trim()] : [])].map(commodity => marketForecast({ ...input, q: { ...input.q, commodity } }, config)));
  const conditions = await ParcelRecord.find({ parcelId: { $in: parcels.map(p => p._id) }, archived: false }, "parcelId kind source soilType ph testDate method availability updatedAt").limit(201).maxTimeMS(5000).lean();
  if (conditions.length > 200) throw new AppError("VALIDATION_FAILED");
  if (!await Farm.exists({ _id: farm._id, userId: new Types.ObjectId(owner), status: "ACTIVE", version: farm.version })) throw new AppError("FARM_NOT_FOUND");
  return { status: "HYPOTHETICAL_COMPARISON_ONLY", consentVersion: "market-planning-1", farmContext: { state: farm.state, district: farm.district,
    contextReadAt: new Date().toISOString(), contextUsedInBacktesting: false,
    parcels: parcels.map(p => ({ name: p.name, recordedArea: p.area, recordedUnit: p.unit,
      recordedConditions: conditions.filter(r => String(r.parcelId) === String(p._id)).map(r => ({ kind: r.kind, source: r.source ?? null, soilType: r.soilType ?? null, ph: r.ph ?? null, testDate: r.testDate ?? null, irrigationMethod: r.method ?? null, waterAvailability: r.availability ?? null, updatedAt: r.updatedAt })) })), source: "RECORDED_NOT_INFERRED", soilSuitability: null, expectedYield: null },
    comparisons, cropSuitabilityInferred: false, recordChanges: false, privateContextCached: false,
    limitations: ["MARKET_LOCATION_IS_USER_SELECTED_NOT_ASSUMED_FARM_LOCATION", "NO_AGRONOMIC_SUITABILITY_OR_PROFIT_RANKING", "REGIONAL_UNITS_NOT_CONVERTED", "CONSENT_IS_REQUEST_SCOPED_NO_BACKGROUND_PERSONALIZATION"] };
}
