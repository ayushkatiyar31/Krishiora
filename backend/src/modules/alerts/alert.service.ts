import { Types } from "mongoose";
import { AppError, databaseError } from "../../utils/errors.ts";
import { FarmerAlert } from "./alert.model.ts";
import { marketCandidates, weatherCandidates, type AlertCandidate, type AlertRuleConfig, type ComparablePrice } from "./rules.ts";
import { Farm } from "../farms/farm.model.ts";
import { CropCycle, CropMaster } from "../farms/crop.model.ts";
import { FarmActivity } from "../farms/activity.model.ts";
import { MandiPrice } from "../markets/market.model.ts";
import { farmWeather, type WeatherProvider } from "../farms/weather.ts";
import { cacheKeys, type JobScheduler } from "../../config/redis.ts";
import type { RedisJsonCache } from "../../config/redis.ts";
import type { RedisCircuitBreakers } from "../../config/circuit-breaker.ts";

type Filter = { category?: "WEATHER" | "MARKET"; severity?: "INFO" | "WARNING" | "URGENT"; unread?: boolean };
const indiaDate = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
const cache = new Map<string, number>();

async function generate(owner: string, config: AlertRuleConfig, weather?: WeatherProvider, cache?: RedisJsonCache, breakers?: RedisCircuitBreakers) {
  const now = new Date();
  const ownerId = new Types.ObjectId(owner);
  const farms = await Farm.find({ userId: ownerId, status: "ACTIVE" }, "name state district").lean();
  if (!farms.length) return;
  const cycles = await CropCycle.find({ owner: ownerId, archived: false, status: { $in: ["PLANNED", "SOWN", "GROWING"] }, farmId: { $in: farms.map((f) => f._id) } }, "farmId crop").lean();
  const codes = [...new Set(cycles.map((c) => c.crop))];
  const masters = codes.length ? await CropMaster.find({ _id: { $in: codes } }, "en hi").lean() : [];
  const masterNames = new Map(masters.map((m) => [String(m._id), [m.en, m.hi]]));
  const dates = new Set(Array.from({ length: 8 }, (_, i) => {
    const d = new Date(now); d.setDate(d.getDate() + i); return indiaDate(d);
  }));
  const activities = await FarmActivity.find({ owner: ownerId, archived: false, status: "PLANNED", scheduledDate: { $in: [...dates] }, farmId: { $in: farms.map((f) => f._id) } }, "farmId scheduledDate").lean();
  const candidates: AlertCandidate[] = [];
  for (const farm of farms) {
    const farmId = String(farm._id);
    const farmCycles = cycles.filter((cycle) => String(cycle.farmId) === farmId);
    const cropCodes = [...new Set(farmCycles.map((cycle) => cycle.crop))];
    const cropNames = [...new Set(cropCodes.flatMap((code) => masterNames.get(code) ?? []))];
    const activityIdsByDate = new Map<string, string[]>();
    for (const item of activities.filter((activity) => String(activity.farmId) === farmId)) {
      const ids = activityIdsByDate.get(item.scheduledDate) ?? [];
      ids.push(String(item._id)); activityIdsByDate.set(item.scheduledDate, ids);
    }
    try {
      const forecast = await farmWeather(owner, farmId, "en", weather, cache, breakers);
      candidates.push(...weatherCandidates({ ownerId: owner, farm: { id: farmId, name: farm.name, state: farm.state, district: farm.district }, forecast, cropCodes, cropNames, activityIdsByDate, config, now }));
    } catch (error) {
      // Unavailable weather is an expected source outage; never turn it into an alert.
      if (!(error instanceof AppError) || !["WEATHER_UNAVAILABLE", "WEATHER_PROVIDER_UNAVAILABLE", "WEATHER_LOCATION_UNAVAILABLE", "FARM_NOT_FOUND"].includes(error.code)) throw error;
    }
    if (!cropNames.length) continue;
    const today = indiaDate(now);
    const since = new Date(now); since.setDate(since.getDate() - 14);
    const sinceDate = indiaDate(since);
    const records = await MandiPrice.find({ state: farm.state, district: farm.district, reportingDate: { $gte: sinceDate, $lte: today } }, "commodity variety grade state district mandi minimumPrice maximumPrice modalPrice unit reportingDate source ingestedAt").lean();
    const comparable = records.map((record) => ({ ...record, _id: String(record._id), ingestedAt: record.ingestedAt } as ComparablePrice));
    candidates.push(...marketCandidates({ ownerId: owner, farm: { id: farmId, name: farm.name, state: farm.state, district: farm.district }, records: comparable, cropCodes, cropNames, config, now }));
  }
  if (candidates.length) {
    const unique = [...new Map(candidates.map((candidate) => [candidate.dedupeKey, candidate])).values()];
    try {
      await FarmerAlert.bulkWrite(unique.map((candidate) => ({ updateOne: { filter: { dedupeKey: candidate.dedupeKey }, update: {
        $set: { cropCodes: candidate.cropCodes, relatedActivityIds: candidate.relatedActivityIds, severity: candidate.severity, data: candidate.data, source: candidate.source, observedAt: candidate.observedAt, expiresAt: candidate.expiresAt },
        $setOnInsert: { dedupeKey: candidate.dedupeKey, owner: ownerId, farmId: candidate.farmId, category: candidate.category, ruleCode: candidate.ruleCode, noticeType: "PLATFORM_NOTICE", readAt: null },
      }, upsert: true } })), { ordered: false });
    } catch (error) {
      // Concurrent API replicas can race on the unique deterministic key. Treat
      // only a fully persisted candidate set as idempotent success.
      const stored = await FarmerAlert.countDocuments({ dedupeKey: { $in: unique.map((candidate) => candidate.dedupeKey) } });
      if (stored !== unique.length) throw error;
    }
  }
}

export function createAlertService(config: AlertRuleConfig, weather?: WeatherProvider, reliability?: { cache?: RedisJsonCache; breakers?: RedisCircuitBreakers; scheduler?: JobScheduler }) {
  return {
    async refresh(owner: string, force = false) {
      const load = async () => {
        await generate(owner, config, weather, reliability?.cache, reliability?.breakers);
        return { generatedAt: Date.now() };
      };
      if (reliability?.cache && !force) await reliability.cache.getOrLoad(cacheKeys.alerts(owner), 300, load);
      else {
        await load();
        if (reliability?.cache) await reliability.cache.set(cacheKeys.alerts(owner), { generatedAt: Date.now() }, 300);
      }
    },
    async list(owner: string, filter: Filter) {
      try {
        const last = cache.get(owner) ?? 0;
        const distributed = reliability?.cache ? await reliability.cache.get<{ generatedAt: number }>(cacheKeys.alerts(owner)) : undefined;
        if (!distributed && Date.now() - last > 5 * 60_000) {
          await this.refresh(owner);
          cache.set(owner, Date.now());
          if (cache.size > 10000) cache.delete(cache.keys().next().value!);
        }
        const timeBucket = Math.floor(Date.now() / (5 * 60_000));
        void reliability?.scheduler?.schedule("alerts.refresh", { ownerId: owner }, `alerts-${owner}-${timeBucket}`, 300_000).catch(() => undefined);
        const now = new Date();
        const base = { owner: new Types.ObjectId(owner), expiresAt: { $gt: now } };
        const query = { ...base, ...(filter.category ? { category: filter.category } : {}), ...(filter.severity ? { severity: filter.severity } : {}), ...(filter.unread ? { readAt: null } : {}) };
        const [items, unreadCount] = await Promise.all([
          FarmerAlert.find(query, "farmId cropCodes relatedActivityIds category severity ruleCode data source noticeType observedAt expiresAt readAt createdAt").sort({ createdAt: -1 }).limit(100).lean(),
          FarmerAlert.countDocuments({ ...base, readAt: null }),
        ]);
        const rank = { URGENT: 3, WARNING: 2, INFO: 1 };
        const safeItems = items.map((item) => ({ id: String(item._id), farmId: String(item.farmId), cropCodes: item.cropCodes, relatedActivityIds: item.relatedActivityIds.map(String), category: item.category, severity: item.severity, ruleCode: item.ruleCode, data: item.data, source: item.source, noticeType: item.noticeType, observedAt: item.observedAt, expiresAt: item.expiresAt, readAt: item.readAt, createdAt: item.createdAt }));
        safeItems.sort((a, b) => rank[b.severity] - rank[a.severity] || b.createdAt.getTime() - a.createdAt.getTime());
        return { items: safeItems, unreadCount };
      } catch (error) { throw databaseError(error); }
    },
    async markRead(owner: string, id: string) {
      if (!/^[a-f\d]{24}$/i.test(id)) throw new AppError("VALIDATION_FAILED");
      try {
        const filter = { _id: new Types.ObjectId(id), owner: new Types.ObjectId(owner), expiresAt: { $gt: new Date() } };
        const item = await FarmerAlert.findOneAndUpdate({ ...filter, readAt: null }, { $set: { readAt: new Date() } }, { returnDocument: "after", projection: { _id: 1, readAt: 1 } }).lean()
          ?? await FarmerAlert.findOne(filter, "_id readAt").lean();
        if (!item) throw new AppError("ALERT_NOT_FOUND");
        return { id: String(item._id), readAt: item.readAt };
      } catch (error) { throw databaseError(error); }
    },
  };
}
