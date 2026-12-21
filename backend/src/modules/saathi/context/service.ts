import { Farm, LandParcel } from "../../farms/farm.model.ts";
import { CropCycle, CropMaster } from "../../farms/crop.model.ts";
import { FarmActivity, ActivityType } from "../../farms/activity.model.ts";
import { ParcelRecord } from "../../farms/records.model.ts";
import { FarmerProfile } from "../../onboarding/farmer.model.ts";
import { MandiPrice } from "../../markets/market.model.ts";
import { FarmerAlert } from "../../alerts/alert.model.ts";
import { farmWeather, type WeatherProvider, type WeatherResponse } from "../../farms/weather.ts";
import type { RedisJsonCache } from "../../../config/redis.ts";
import type { RedisCircuitBreakers } from "../../../config/circuit-breaker.ts";
import { AppError } from "../../../utils/errors.ts";
import { refusal } from "../safety.ts";
import { redact } from "../privacy.ts";
import type { Language, Answer } from "../types.ts";
import type { Category, ContextRequest, FarmContext, Reference } from "./types.ts";
import { contextConsentVersion } from "./types.ts";
import { relevantCategories } from "./validation.ts";
import { contextCopy, factText } from "./copy.ts";
import { bounded } from "../../rag/bounded.ts";
const day = 86400000;
export type ContextDependencies = { weather?: WeatherProvider; cache?: RedisJsonCache; breakers?: RedisCircuitBreakers };
type Values = Record<string, string | number | string[]>;
const date = (value: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(value);
const stamp = (value: unknown) => value instanceof Date ? value.toISOString() : typeof value === "string" && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : "";
const safe = (value: unknown): string | undefined => typeof value === "string" && value.length <= 100 && /^[\p{L}\p{M}\p{N} ._/%()°,-]+$/u.test(value) && !refusal(value, "en") && redact(value) === value ? value : undefined;
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
// Known record dates are not telephone numbers. Preserve only exact, real ISO calendar dates;
// arbitrary text and numeric identifiers still pass through the existing privacy guard.
const dateFields = new Set(["testDate", "sowingDate", "actualHarvest", "scheduledDate", "completedDate", "reportingDate", "date"]);
const recordDate = (key: string, value: unknown) => dateFields.has(key) && typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
export const soilObservationTime = (value: string) => recordDate("testDate", value) ? new Date(value + "T00:00:00.000+05:30").toISOString() : "";
function reference(kind: Reference["kind"], record: { _id: unknown; updatedAt?: unknown }): Reference { return { kind, id: String(record._id), updatedAt: stamp(record.updatedAt) }; }

export function createContextService(dependencies: ContextDependencies = {}) {
  return {
    async select(owner: string, query: string, language: Language, request: ContextRequest, tokenLimit: number, signal?: AbortSignal): Promise<FarmContext> {
      const now = new Date(), time = now.getTime();
      const result: FarmContext = { consentVersion: contextConsentVersion, consent: { categories: request.categories, weatherProcessing: request.weatherConsent }, language, selectedAt: now.toISOString(), expiresAt: new Date(time + 300000).toISOString(), scope: { farmId: null, parcelId: null }, references: [], facts: [], gaps: [], truncated: false, tokenLimit, tokenUpperBound: 0, uncertainty: ["DATED_SNAPSHOT", "NOT_EXPERT_VALIDATED", "SELECTION_MAY_BE_INCOMPLETE", "OPTIONAL_VALUES_MAY_BE_MISSING"] };
      const wanted = relevantCategories(query, request.categories);
      const gap = (category: Category, reason: FarmContext["gaps"][number]["reason"]) => { if (!result.gaps.some((g) => g.category === category && g.reason === reason)) result.gaps.push({ category, reason }); };
      if (refusal(query, language)) return result;
      if (!wanted.length) { for (const category of request.categories) gap(category, "NO_RELEVANT_INTENT"); return result; }
      const remember = (ref: Reference) => { if (!result.references.some((r) => r.kind === ref.kind && r.id === ref.id)) result.references.push(ref); };
      const add = (category: Category, ref: Reference, raw: Record<string, unknown>, asOf = ref.updatedAt, maxAge = 90 * day, uncertainty = ["FARMER_REPORTED", "NOT_INDEPENDENTLY_VERIFIED"], validUntil?: string) => {
        const observed = Date.parse(asOf);
        if (!Number.isFinite(observed) || observed > time + 300000 || time - observed > maxAge) { gap(category, "STALE"); return; }
        const values = Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, string | number | string[]] => finite(entry[1]) || recordDate(entry[0], entry[1]) || (typeof entry[1] === "string" && Boolean(safe(entry[1]))) || (Array.isArray(entry[1]) && entry[1].length > 0 && entry[1].every((v) => Boolean(safe(v)))))) as Values;
        if (!Object.keys(values).length) { gap(category, "NO_RELEVANT_FIELDS"); return; }
        const text = factText(category, values, language);
        const expiry = Math.min(Date.parse(result.expiresAt), observed + maxAge, validUntil ? Date.parse(validUntil) : Infinity);
        if (!Number.isFinite(expiry) || expiry <= time) { gap(category, "STALE"); return; }
        const source = category === "WEATHER" ? "OpenWeather" : category === "MANDI" ? "data.gov.in (AGMARKNET)" : category === "ALERTS" ? "Krishiora platform notice" : "Farmer-maintained record";
        const fact = { id: `F${result.facts.length + 1}`, category, text, values, citation: ref, source, asOf, validUntil: new Date(expiry).toISOString(), uncertainty };
        // One UTF-8 byte per token is a deliberately conservative admission estimate.
        const bytes = Buffer.byteLength(JSON.stringify([...result.facts.map((f) => ({ id: f.id, category: f.category, text: f.text })), { id: fact.id, category, text }]));
        if (result.facts.length >= 24 || bytes > tokenLimit) { result.truncated = true; return; }
        result.facts.push(fact); result.tokenUpperBound = bytes; remember(ref);
        result.expiresAt = new Date(expiry).toISOString();
      };
      signal?.throwIfAborted();
      if (wanted.includes("PROFILE")) {
        const p = await FarmerProfile.findOne({ userId: owner }).select("preferredLanguage activities landSize landUnit updatedAt").maxTimeMS(2000).lean().exec();
        if (p) add("PROFILE", reference("profile", p), { language: p.preferredLanguage, activities: p.activities, ...(p.landSize !== null && p.landUnit ? { landSize: p.landSize, unit: p.landUnit } : {}) }); else gap("PROFILE", "MISSING");
      }
      const farmCategories = wanted.filter((c) => c !== "PROFILE");
      if (!farmCategories.length) {
        if (request.farmId) {
          if (!(await Farm.exists({ _id: request.farmId, userId: owner, status: "ACTIVE" }).maxTimeMS(2000)) || (request.parcelId && !(await LandParcel.exists({ _id: request.parcelId, farmId: request.farmId, status: "ACTIVE" }).maxTimeMS(2000)))) throw new AppError("SAATHI_CONTEXT_NOT_FOUND");
        }
        return result;
      }
      const farms = await Farm.find({ userId: owner, status: "ACTIVE", ...(request.farmId ? { _id: request.farmId } : {}) }).select("state district ownershipType updatedAt").sort({ _id: 1 }).limit(2).maxTimeMS(2000).lean().exec();
      if (request.farmId && !farms.length) throw new AppError("SAATHI_CONTEXT_NOT_FOUND");
      if (farms.length !== 1) { for (const category of farmCategories) gap(category, farms.length ? "FARM_SELECTION_REQUIRED" : "MISSING"); return result; }
      const farm = farms[0]!; result.scope.farmId = String(farm._id); remember(reference("farm", farm));
      const parcelRows = await LandParcel.find({ farmId: farm._id, status: "ACTIVE", ...(request.parcelId ? { _id: request.parcelId } : {}) }).select("area unit updatedAt").sort({ _id: 1 }).limit(21).maxTimeMS(2000).lean().exec();
      if (request.parcelId && !parcelRows.length) throw new AppError("SAATHI_CONTEXT_NOT_FOUND");
      if (parcelRows.length > 20) result.truncated = true;
      const parcels = parcelRows.slice(0, 20), parcelIds = parcels.map((p) => p._id);
      result.scope.parcelId = request.parcelId ?? null;
      for (const parcel of parcels) remember(reference("parcel", parcel));
      if (wanted.includes("FARMS")) {
        add("FARMS", reference("farm", farm), { ownership: farm.ownershipType });
        for (const parcel of parcels.slice(0, 3)) add("FARMS", reference("parcel", parcel), { area: parcel.area, unit: parcel.unit });
        if (!parcels.length) gap("FARMS", "MISSING");
        if (parcels.length > 3) result.truncated = true;
      }
      signal?.throwIfAborted();
      const cycles = wanted.some((c) => c === "CROPS" || c === "MANDI") ? await CropCycle.find({ owner, farmId: farm._id, parcelId: { $in: parcelIds }, archived: false, status: { $in: ["PLANNED", "SOWN", "GROWING", "HARVESTED"] } }).select("crop season status area unit sowingDate actualHarvest actualYield yieldUnit updatedAt").sort({ updatedAt: -1, _id: -1 }).limit(13).maxTimeMS(2000).lean().exec() : [];
      if (cycles.length > 12) result.truncated = true;
      const masters = cycles.length ? await CropMaster.find({ _id: { $in: cycles.slice(0, 12).map((c) => c.crop) } }).maxTimeMS(2000).lean().exec() : [];
      if (wanted.includes("CROPS")) {
        for (const cycle of cycles.slice(0, 3)) { const crop = masters.find((m) => m._id === cycle.crop); add("CROPS", reference("crop", cycle), { crop: crop?.[language], season: cycle.season, status: cycle.status, area: cycle.area, unit: cycle.unit, sowingDate: cycle.sowingDate, actualHarvest: cycle.actualHarvest, ...(cycle.status === "HARVESTED" && cycle.yieldUnit ? { actualYield: cycle.actualYield, yieldUnit: cycle.yieldUnit } : {}) }, undefined, 180 * day); }
        if (!cycles.length) gap("CROPS", "MISSING"); if (cycles.length > 3) result.truncated = true;
      }
      for (const category of ["SOIL", "IRRIGATION"] as const) if (wanted.includes(category)) {
        const records = await ParcelRecord.find({ parcelId: { $in: parcelIds }, archived: false, kind: category === "SOIL" ? "soil" : "irrigation" }).select("source soilType ph testDate organicCarbon nitrogen phosphorus potassium method waterSource availability frequency updatedAt").sort(category === "SOIL" ? { testDate: -1, _id: -1 } : { updatedAt: -1, _id: -1 }).limit(4).maxTimeMS(2000).lean().exec();
        if (records.length > 3) result.truncated = true;
        for (const record of records.slice(0, 3)) {
          if (category === "SOIL") {
            if (!record.testDate) { gap(category, "STALE"); continue; }
            const values: Record<string, unknown> = { source: record.source, testDate: record.testDate, ph: record.ph };
            const soilTypes = ["clay", "sand", "silt", "loam", "sandy", "clayey", "मटियार", "दोमट", "रेतीली"];
            if (record.soilType && soilTypes.includes(record.soilType.toLowerCase())) values.soilType = record.soilType;
            for (const key of ["organicCarbon", "nitrogen", "phosphorus", "potassium"] as const) if (record[key] && finite(record[key]!.value)) values[key] = `${record[key]!.value} ${record[key]!.unit}`;
            add(category, reference("soil", record), values, soilObservationTime(record.testDate), 180 * day, [record.source === "LAB" ? "LAB_REPORTED_NOT_VERIFIED" : "FARMER_REPORTED", "HISTORICAL_TEST_NOT_CURRENT_CONDITION"]);
          } else {
            // Free-form notes and schedules are not prompt material. Only recognized factual labels qualify.
            const allowed = /^(?:drip|sprinkler|flood|furrow|rainfed|canal|well|borewell|river|pond|rain|available|limited|seasonal|unavailable|daily|weekly|monthly|ड्रिप|टपक|फव्वारा|नहर|कुआँ|बोरवेल|नदी|तालाब|वर्षा|उपलब्ध|सीमित|मौसमी|दैनिक|साप्ताहिक|मासिक)$/i;
            const values = Object.fromEntries(["method", "waterSource", "availability", "frequency"].flatMap((key) => { const value = record[key as "method"]; return value && allowed.test(value) ? [[key, value]] : []; }));
            add(category, reference("irrigation", record), values, undefined, 90 * day);
          }
        }
        if (!records.length) gap(category, "MISSING");
      }
      if (wanted.includes("ACTIVITIES")) {
        const from = date(new Date(time - 30 * day)), until = date(new Date(time + 14 * day));
        const rows = await FarmActivity.find({ owner, farmId: farm._id, parcelId: { $in: parcelIds }, archived: false, status: { $in: ["PLANNED", "COMPLETED"] }, scheduledDate: { $gte: from, $lte: until } }).select("parcelId cropCycleId activityType scheduledDate completedDate status updatedAt").sort({ scheduledDate: 1, _id: 1 }).limit(13).maxTimeMS(2000).lean().exec();
        if (rows.length > 3) result.truncated = true;
        const types = await ActivityType.find({ _id: { $in: rows.map((r) => r.activityType) } }).maxTimeMS(2000).lean().exec();
        for (const row of rows.slice(0, 3)) {
          if (row.cropCycleId && !(await CropCycle.exists({ _id: row.cropCycleId, owner, farmId: farm._id, parcelId: row.parcelId, archived: false }).maxTimeMS(2000))) continue;
          add("ACTIVITIES", reference("activity", row), { type: types.find((a) => a._id === row.activityType)?.[language], scheduledDate: row.scheduledDate, completedDate: row.completedDate, status: row.status, overdue: row.status === "PLANNED" && row.scheduledDate < date(now) ? "YES" : "NO" }, undefined, 90 * day);
        }
        if (!rows.length) gap("ACTIVITIES", "MISSING");
      }
      if (wanted.includes("MANDI")) {
        const current = cycles.slice(0, 12).filter((c) => ["SOWN", "GROWING", "HARVESTED"].includes(c.status) && time - c.updatedAt.getTime() < 180 * day);
        const names = [...new Set(current.flatMap((c) => { const m = masters.find((m) => m._id === c.crop); return m ? [m.en, m.hi] : []; }))];
        for (const c of current) remember(reference("crop", c));
        const prices = names.length ? await MandiPrice.find({ state: farm.state, district: farm.district, commodity: { $in: names }, reportingDate: { $gte: date(new Date(time - day)), $lte: date(now) }, ingestedAt: { $gte: new Date(time - day), $lte: now } }).sort({ reportingDate: -1, _id: 1 }).limit(4).maxTimeMS(2000).lean().exec() : [];
        for (const price of prices.slice(0, 3)) add("MANDI", reference("market", price), { commodity: price.commodity, variety: price.variety, mandi: price.mandi, minimumPrice: price.minimumPrice, maximumPrice: price.maximumPrice, modalPrice: price.modalPrice, unit: price.unit, reportingDate: price.reportingDate }, price.ingestedAt.toISOString(), day, ["REPORTED_MARKET_PRICE_NOT_OFFER", "NO_PRICE_PREDICTION"]);
        if (!prices.length) gap("MANDI", "MISSING"); if (prices.length > 3) result.truncated = true;
      }
      if (wanted.includes("ALERTS")) {
        const rows = await FarmerAlert.find({ owner, farmId: farm._id, expiresAt: { $gt: now }, observedAt: { $gte: new Date(time - day), $lte: now } }).select("category severity ruleCode source observedAt expiresAt updatedAt").sort({ observedAt: -1, _id: -1 }).limit(4).maxTimeMS(2000).lean().exec();
        for (const row of rows.slice(0, 3)) add("ALERTS", reference("alert", row), { category: row.category, severity: row.severity, rule: row.ruleCode }, row.observedAt.toISOString(), day, ["PLATFORM_NOTICE_NOT_OFFICIAL_WARNING", "UNDERLYING_SOURCE_MAY_CHANGE"], row.expiresAt.toISOString());
        if (!rows.length) gap("ALERTS", "MISSING"); if (rows.length > 3) result.truncated = true;
      }
      if (wanted.includes("WEATHER")) {
        if (!request.weatherConsent) gap("WEATHER", "CONSENT_REQUIRED");
        else {
          try {
            const weather: WeatherResponse = await bounded(() => farmWeather(owner, String(farm._id), language, dependencies.weather, dependencies.cache, dependencies.breakers), 5000, signal);
            const fetched = Date.parse(weather.fetchedAt), fresh = Date.parse(weather.freshUntil);
            if (weather.stale || !Number.isFinite(fetched) || fetched > time + 300000 || time - fetched > 600000 || !Number.isFinite(fresh) || fresh <= time) gap("WEATHER", "STALE");
            else {
              const ref = reference("farm", farm);
              const uncertainty = ["PROVIDER_FORECAST_UNCERTAIN", weather.location.accuracy === "DISTRICT" ? "BROAD_LOCATION_ESTIMATE" : "SAVED_COORDINATES_NOT_VERIFIED"];
              add("WEATHER", ref, { ...weather.current, description: undefined, at: undefined, accuracy: weather.location.accuracy }, weather.current.at, 3600000, uncertainty, weather.freshUntil);
              for (const forecast of weather.daily.filter((d) => d.date >= date(now) && d.date <= date(new Date(time + 6 * day))).slice(0, 2)) add("WEATHER", ref, forecast, weather.fetchedAt, 600000, uncertainty, weather.freshUntil);
            }
          } catch (error) { if (signal?.aborted) throw error; gap("WEATHER", "UNAVAILABLE"); }
        }
      }
      signal?.throwIfAborted();
      return result;
    },
  };
}

export async function confirmContext(owner: string, context: FarmContext) {
  if (Date.parse(context.expiresAt) <= Date.now()) throw new AppError("SAATHI_CONTEXT_CHANGED");
  if (context.scope.farmId && !(await Farm.exists({ _id: context.scope.farmId, userId: owner, status: "ACTIVE" }).maxTimeMS(2000))) throw new AppError("SAATHI_CONTEXT_CHANGED");
  for (const ref of context.references) {
    const common = { _id: ref.id, updatedAt: new Date(ref.updatedAt) };
    let exists;
    switch (ref.kind) {
      case "profile": exists = await FarmerProfile.exists({ ...common, userId: owner }).maxTimeMS(2000); break;
      case "farm": exists = await Farm.exists({ ...common, userId: owner, status: "ACTIVE" }).maxTimeMS(2000); break;
      case "parcel": exists = await LandParcel.exists({ ...common, farmId: context.scope.farmId, status: "ACTIVE" }).maxTimeMS(2000); break;
      case "crop": exists = await CropCycle.exists({ ...common, owner, farmId: context.scope.farmId, archived: false }).maxTimeMS(2000); break;
      case "activity": exists = await FarmActivity.exists({ ...common, owner, farmId: context.scope.farmId, archived: false }).maxTimeMS(2000); break;
      case "soil": case "irrigation": {
        const row = await ParcelRecord.findOne({ ...common, kind: ref.kind, archived: false }).select("parcelId").maxTimeMS(2000).lean().exec();
        exists = row && await LandParcel.exists({ _id: row.parcelId, farmId: context.scope.farmId, status: "ACTIVE" }).maxTimeMS(2000); break;
      }
      case "market": exists = await MandiPrice.exists(common).maxTimeMS(2000); break;
      case "alert": exists = await FarmerAlert.exists({ ...common, owner, farmId: context.scope.farmId, expiresAt: { $gt: new Date() } }).maxTimeMS(2000); break;
    }
    if (!exists) throw new AppError("SAATHI_CONTEXT_CHANGED");
  }
}
export function personalize(answer: Answer, context: FarmContext): Answer {
  const copy = contextCopy[context.language];
  return { ...answer, status: context.facts.length ? "PERSONALIZED_RECORDS" : answer.status, verification: context.facts.length ? "RECORD_SNAPSHOT" : answer.verification,
    explanation: [context.facts.length ? copy.heading : copy.none, ...context.facts.map((f) => `[${f.id}] ${f.text}`), ...(context.gaps.length || context.truncated ? [copy.gap] : []), answer.explanation].join("\n\n"),
    disclaimer: copy.disclaimer, promptVersion: "saathi-farm-context-1", context, knowledge: answer.knowledge ?? { status: answer.status === "GROUNDED" ? "GROUNDED" : "INSUFFICIENT_KNOWLEDGE", promptVersion: answer.promptVersion } };
}
export function recordsOnly(language: Language, reason: "NOT_CONFIGURED" | "NOT_QUERIED"): Answer {
  const copy = contextCopy[language];
  return { language, status: "INSUFFICIENT_KNOWLEDGE", verification: "PLATFORM_POLICY", promptVersion: "saathi-farm-context-1", explanation: reason === "NOT_CONFIGURED" ? copy.notConfigured : copy.notQueried, disclaimer: copy.disclaimer, knowledge: { status: reason } };
}
