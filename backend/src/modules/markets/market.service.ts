import { createHash } from "node:crypto";
import { Types } from "mongoose";
import { AppError, databaseError } from "../../utils/errors.ts";
import { FarmerProfile } from "../onboarding/farmer.model.ts";
import { CropCycle, CropMaster } from "../farms/crop.model.ts";
import { MandiPrice } from "./market.model.ts";
import type { MarketDataProvider, MarketQuery, ProviderPrice } from "./provider.ts";
import { cacheKeys, type JobScheduler, type RedisJsonCache } from "../../config/redis.ts";
import type { RedisCircuitBreakers } from "../../config/circuit-breaker.ts";

const cache = new Map<string, { until: number; retrievedAt: string }>();
const inflight = new Map<string, Promise<string>>();
const TTL = 10 * 60_000;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const indiaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

export function marketFilters(query: Record<string, unknown>) {
  const allowed = ["state", "district", "mandi", "commodity", "variety", "dateFrom", "dateTo", "search", "page", "pageSize"];
  if (Object.keys(query).some((key) => !allowed.includes(key))) throw new AppError("VALIDATION_FAILED");
  const output: MarketQuery & { page: number; pageSize: number } = { page: 1, pageSize: 20 };
  for (const key of ["state", "district", "mandi", "commodity", "variety", "search"] as const) {
    const value = query[key];
    if (value !== undefined) {
      if (typeof value !== "string" || !value.trim() || value.length > (key === "search" ? 100 : 120)) throw new AppError("VALIDATION_FAILED");
      output[key] = value.trim();
    }
  }
  for (const key of ["dateFrom", "dateTo"] as const) {
    const value = query[key];
    if (value !== undefined && (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) || new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) !== value)) throw new AppError("VALIDATION_FAILED");
    if (typeof value === "string") output[key] = value;
  }
  if (output.dateFrom && output.dateTo && output.dateFrom > output.dateTo) throw new AppError("VALIDATION_FAILED");
  for (const [key, min, max] of [["page", 1, 9999], ["pageSize", 1, 50]] as const) {
    const value = query[key];
    if (value !== undefined && (typeof value !== "string" || !/^\d+$/.test(value) || Number(value) < min || Number(value) > max)) throw new AppError("VALIDATION_FAILED");
    if (typeof value === "string") output[key] = Number(value);
  }
  return output;
}

function providerKey(q: MarketQuery) { return JSON.stringify([q.state, q.district, q.mandi, q.commodity, q.variety]); }
function priceId(row: ProviderPrice) { return createHash("sha256").update([row.source, row.state.toLocaleLowerCase(), row.district.toLocaleLowerCase(), row.mandi.toLocaleLowerCase(), row.commodity.toLocaleLowerCase(), row.variety.toLocaleLowerCase(), row.grade?.toLocaleLowerCase() ?? "", row.reportingDate, row.unit].join("\u001f")).digest("hex"); }

/** Internal reviewed-source ingestion only; never exposed as public CRUD. */
export async function ingestHistoricalPrices(records: ProviderPrice[], retrievedAt: string) {
  if (records.length > 10000 || !Number.isFinite(Date.parse(retrievedAt))) throw new AppError("VALIDATION_FAILED");
  const clean = (v: string) => typeof v === "string" ? v.normalize("NFC").trim().replace(/\s+/g, " ") : v;
  records = records.map(r => ({ ...r, state: clean(r.state), district: clean(r.district), mandi: clean(r.mandi), commodity: clean(r.commodity), variety: clean(r.variety), ...(r.grade === undefined ? {} : { grade: clean(r.grade) }) }));
  for (const r of records) {
    if ([r.state, r.district, r.mandi, r.commodity, r.variety, r.reportingDate].some(v => typeof v !== "string" || !v.trim())
      || (r.grade !== undefined && (typeof r.grade !== "string" || r.grade.length > 80))) throw new AppError("VALIDATION_FAILED");
    if (r.source !== "data.gov.in (AGMARKNET)" || r.unit !== "INR/QUINTAL"
      || ![r.minimumPrice, r.maximumPrice, r.modalPrice].every(v => Number.isFinite(v) && v >= 0 && v <= 1e9)
      || r.minimumPrice > r.modalPrice || r.modalPrice > r.maximumPrice
      || (r.arrivalsTonnes !== undefined && (!Number.isFinite(r.arrivalsTonnes) || r.arrivalsTonnes < 0))) throw new AppError("VALIDATION_FAILED");
    marketFilters({ state: r.state, district: r.district, mandi: r.mandi, commodity: r.commodity, variety: r.variety, dateFrom: r.reportingDate });
    if (r.reportingDate > indiaToday()) throw new AppError("VALIDATION_FAILED");
  }
  if (records.length) await MandiPrice.bulkWrite(records.map(r => ({ updateOne: {
    filter: { _id: priceId(r) }, update: { $set: {
      commodity: r.commodity, variety: r.variety, grade: r.grade, state: r.state, district: r.district,
      mandi: r.mandi, minimumPrice: r.minimumPrice, maximumPrice: r.maximumPrice, modalPrice: r.modalPrice,
      unit: r.unit, reportingDate: r.reportingDate, source: r.source,
      arrivalsTonnes: r.arrivalsTonnes ?? null, ingestedAt: new Date(retrievedAt),
    } }, upsert: true,
  } })), { ordered: false });
}

async function ingest(provider: MarketDataProvider, q: MarketQuery, sharedCache?: RedisJsonCache, breakers?: RedisCircuitBreakers): Promise<{ retrievedAt: string; reused: boolean }> {
  const key = providerKey(q), current = cache.get(key);
  const sharedKey = cacheKeys.market(createHash("sha256").update(key).digest("hex"));
  const sharedCurrent = sharedCache ? await sharedCache.get<{ retrievedAt: string }>(sharedKey) : undefined;
  if (sharedCurrent) return { ...sharedCurrent, reused: true };
  if (current && current.until > Date.now()) return { retrievedAt: current.retrievedAt, reused: true };
  let work = inflight.get(key);
  if (!work) {
    const load = async () => {
      const batch = await (breakers ? breakers.run("market", () => provider.fetch(q)) : provider.fetch(q));
      await ingestHistoricalPrices(batch.records, batch.retrievedAt);
      cache.set(key, { until: Date.now() + TTL, retrievedAt: batch.retrievedAt });
      if (cache.size > 500) cache.delete(cache.keys().next().value!);
      return batch.retrievedAt;
    };
    work = (sharedCache ? sharedCache.getOrLoad(sharedKey, 600, load) : load()).finally(() => inflight.delete(key));
    inflight.set(key, work);
  }
  return { retrievedAt: await work, reused: false };
}

export async function refreshMarketPrices(provider: MarketDataProvider, query: MarketQuery, sharedCache?: RedisJsonCache, breakers?: RedisCircuitBreakers) {
  return ingest(provider, query, sharedCache, breakers);
}

export function mongoFilter(q: MarketQuery) {
  const filter: Record<string, unknown> = {};
  for (const key of ["state", "district", "mandi", "commodity", "variety"] as const) if (q[key]) filter[key === "mandi" ? "mandi" : key] = { $regex: `^${esc(q[key]!)}$`, $options: "i" };
  if (q.dateFrom || q.dateTo) filter.reportingDate = { ...(q.dateFrom ? { $gte: q.dateFrom } : {}), ...(q.dateTo ? { $lte: q.dateTo } : {}) };
  if (q.search) { const re = { $regex: esc(q.search), $options: "i" }; filter.$or = [{ commodity: re }, { variety: re }, { mandi: re }, { state: re }, { district: re }]; }
  return filter;
}
async function farmerCrops(owner: string) {
  const profile = await FarmerProfile.findOne({ userId: new Types.ObjectId(owner) }, "majorCrops").lean();
  const active = await CropCycle.distinct("crop", { owner: new Types.ObjectId(owner), archived: false, status: { $in: ["SOWN", "GROWING"] } });
  const masters = active.length ? await CropMaster.find({ _id: { $in: active } }, "en hi").lean() : [];
  return [...new Set([...(profile?.majorCrops ?? []), ...masters.flatMap((item) => [item.en, item.hi])])].filter((value) => value.length > 2);
}

export async function readMarketPrices(owner: string, query: ReturnType<typeof marketFilters>, provider?: MarketDataProvider, reliability?: { cache?: RedisJsonCache; breakers?: RedisCircuitBreakers; scheduler?: JobScheduler }) {
  const profileLocation = await FarmerProfile.findOne({ userId: new Types.ObjectId(owner) }, "state district").lean();
  const effective = !query.state && !query.district && profileLocation
    ? { ...query, state: profileLocation.state, district: profileLocation.district }
    : query;
  let refresh: { retrievedAt: string; reused: boolean } | undefined;
  let providerFailed = !provider;
  if (provider) try {
    refresh = await ingest(provider, effective, reliability?.cache, reliability?.breakers);
    providerFailed = false;
  } catch {
    providerFailed = true;
    const timeBucket = Math.floor(Date.now() / (5 * 60_000));
    const dedupeKey = createHash("sha256").update(providerKey(effective)).digest("hex");
    void reliability?.scheduler?.schedule("market.refresh", { query: { state: effective.state, district: effective.district, mandi: effective.mandi, commodity: effective.commodity, variety: effective.variety } }, `market-${dedupeKey}-${timeBucket}`).catch(() => undefined);
  }
  try {
    const filter = mongoFilter(effective);
    const total = await MandiPrice.countDocuments(filter);
    if (providerFailed && total === 0) throw new AppError(provider ? "MARKET_DATA_UNAVAILABLE" : "MARKET_PROVIDER_UNAVAILABLE");
    const crops = await farmerCrops(owner);
    const priority = crops.flatMap((crop) => { const regex = esc(crop); return [{ $regexMatch: { input: "$commodity", regex, options: "i" } }, { $regexMatch: { input: "$variety", regex, options: "i" } }]; });
    const raw = await MandiPrice.aggregate<Record<string, unknown>>([
      { $match: filter },
      { $addFields: { matchesFarmerCrop: priority.length ? { $or: priority } : false } },
      { $sort: { matchesFarmerCrop: -1, reportingDate: -1, state: 1, district: 1, mandi: 1, commodity: 1, variety: 1 } },
      { $skip: (effective.page - 1) * effective.pageSize }, { $limit: effective.pageSize },
      { $project: { _id: 0, commodity: 1, variety: 1, grade: 1, state: 1, district: 1, mandi: 1, minimumPrice: 1, maximumPrice: 1, modalPrice: 1, unit: 1, reportingDate: 1, source: 1, matchesFarmerCrop: 1 } },
    ]);
    const today = indiaToday();
    const latestDate = raw.map((row) => String(row.reportingDate)).sort().at(-1) ?? null;
    return {
      items: raw.map((row) => {
        const age = Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${String(row.reportingDate)}T00:00:00Z`)) / 86400000);
        return { ...row, freshness: age >= 0 && age <= 2 ? "LATEST" : "OUTDATED", matchesFarmerCrop: row.matchesFarmerCrop === true };
      }),
      page: effective.page, pageSize: effective.pageSize, total, more: effective.page * effective.pageSize < total,
      source: provider?.name ?? "data.gov.in (AGMARKNET)", sourceCheckedAt: refresh?.retrievedAt ?? null,
      sourceStatus: providerFailed ? "UNAVAILABLE" : refresh?.reused ? "CACHED" : "LIVE",
      stale: providerFailed, latestReportingDate: latestDate,
      defaultLocation: { state: profileLocation?.state ?? null, district: profileLocation?.district ?? null },
    };
  } catch (error) { throw databaseError(error); }
}

export async function farmerMarketSummary(owner: string, provider?: MarketDataProvider, reliability?: { cache?: RedisJsonCache; breakers?: RedisCircuitBreakers; scheduler?: JobScheduler }) {
  const profile = await FarmerProfile.findOne({ userId: new Types.ObjectId(owner) }, "state district majorCrops").lean();
  if (!profile) return { items: [], sourceStatus: "UNAVAILABLE", stale: true };
  const filters = marketFilters({ state: profile.state, district: profile.district, page: "1", pageSize: "50" });
  const response = await readMarketPrices(owner, filters, provider, reliability);
  const rows = response.items.filter((row) => row.matchesFarmerCrop);
  return { ...response, items: (rows.length ? rows : response.items).slice(0, 5), prioritization: rows.length ? "REGISTERED_CROPS" : "LOCAL_MARKET" };
}

