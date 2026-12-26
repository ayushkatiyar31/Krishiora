import { createHash } from "node:crypto";
import type { ClientSession } from "mongoose";
import type { AuthConfig } from "../../config/auth.ts";
import type { RedisRuntime } from "../../config/redis.ts";
import type { RedisCircuitBreakers } from "../../config/circuit-breaker.ts";
import { AppError } from "../../utils/errors.ts";
import { Farm, LandParcel } from "../farms/farm.model.ts";
import { CropCycle } from "../farms/crop.model.ts";
import { FarmActivity } from "../farms/activity.model.ts";
import { ParcelRecord } from "../farms/records.model.ts";
import { areaTotals, transaction } from "../farms/farm.repository.ts";
import { farmWeather, type WeatherProvider, type WeatherResponse } from "../farms/weather.ts";
import { CropHealthAssessment } from "../crop-health/assessment.model.ts";
import { createCropHealthService, type CropHealthDependencies } from "../crop-health/service.ts";
import { FarmTwin, TwinSnapshot, TwinEvent } from "./model.ts";
import { consentVersion, type consent } from "./validation.ts";
import { fields, id, version } from "../farms/farm.validation.ts";

export type TwinDependencies = { redis?: RedisRuntime; breakers?: RedisCircuitBreakers; weather?: WeatherProvider; cropHealth?: CropHealthDependencies };
const retentionMs = 30 * 86400000;
const freshMs = 30 * 60000;
type Twin = InstanceType<typeof FarmTwin>;
const scope = (owner: string, farmId: string) => ({ owner, farmId });
function rows<T>(items: T[]): T[] { if (items.length > 2000) throw new AppError("TWIN_CAPACITY_LIMIT"); return items; }
// Explicit projections exclude attachments, private notes, request IDs and ownership identifiers.
function publicRow<T extends { _id: unknown }>(row: T) { const { _id, ...rest } = row; return { id: String(_id), ...rest }; }

export function createTwinService(auth: AuthConfig, deps: TwinDependencies = {}) {
  const health = deps.cropHealth ? createCropHealthService(auth, deps.cropHealth) : undefined;
  async function farm(owner: string, farmId: string, session: ClientSession | null = null) {
    const f = await Farm.findOne({ _id: farmId, userId: owner, status: "ACTIVE" }).session(session).maxTimeMS(2000);
    if (!f) throw new AppError("FARM_NOT_FOUND"); return f;
  }
  async function active(owner: string, farmId: string, session: ClientSession | null = null) {
    await farm(owner, farmId, session);
    const t = await FarmTwin.findOne({ ...scope(owner, farmId), state: "ACTIVE" }).session(session).maxTimeMS(2000);
    if (!t) throw new AppError("TWIN_NOT_FOUND"); return t;
  }
  async function assessments(owner: string, farmId: string, ids: string[], session: ClientSession | null = null) {
    const result: { id: string; state: string; recordedAt: Date; expiresAt: Date; source: string }[] = [];
    for (const id of ids) {
      const row = await CropHealthAssessment.findOne({ _id: id, owner, state: "COMPLETED", expiresAt: { $gt: new Date() } }).session(session).maxTimeMS(2000);
      if (!row || !health) continue;
      let valid = true;
      for (const imageId of row.imageIds) {
        try { const e = await health.evidence(owner, String(imageId), session); if (e.cropDetails.farmId !== farmId) valid = false; }
        catch (e) { if (e instanceof AppError && ["CROP_HEALTH_NOT_FOUND", "CROP_HEALTH_REFERENCE_NOT_FOUND"].includes(e.code)) valid = false; else throw e; }
      }
      if (valid && row.imageIds.length) result.push({ id, state: row.state, recordedAt: row.updatedAt, expiresAt: row.expiresAt, source: "UNVALIDATED_CROP_HEALTH_ASSESSMENT_REFERENCE" });
    }
    return result;
  }
  async function collect(owner: string, t: Twin, weather: WeatherResponse | null, session: ClientSession) {
    const f = await farm(owner, String(t.farmId), session);
    // Touch the parent to serialize farm archival/edits with synchronization.
    await Farm.updateOne({ _id: f._id, version: f.version, status: "ACTIVE" }, { $currentDate: { updatedAt: true } }, { session });
    const parcels = rows(await LandParcel.find({ farmId: f._id, status: "ACTIVE" }).select("_id name area unit version recordsVersion updatedAt").session(session).limit(2001).maxTimeMS(3000).lean());
    const parcelIds = parcels.map(p => p._id);
    const crops = rows(await CropCycle.find({ owner, farmId: f._id, parcelId: { $in: parcelIds }, archived: false }).select("_id parcelId crop variety season area unit sowingDate expectedHarvest actualHarvest actualYield yieldUnit status version updatedAt").session(session).limit(2001).maxTimeMS(3000).lean());
    const records = rows(await ParcelRecord.find({ parcelId: { $in: parcelIds }, archived: false }).select("_id parcelId kind source soilType ph testDate organicCarbon nitrogen phosphorus potassium method waterSource availability frequency updatedAt").session(session).limit(2001).maxTimeMS(3000).lean());
    const activities = rows(await FarmActivity.find({ owner, farmId: f._id, parcelId: { $in: parcelIds }, archived: false }).select("_id parcelId cropCycleId activityType scheduledDate completedDate status version updatedAt").session(session).limit(2001).maxTimeMS(3000).lean());
    const linked = await assessments(owner, String(f._id), t.assessmentIds.map(String), session);
    const missing: string[] = ["SURVEYED_BOUNDARY_UNAVAILABLE"];
    if (typeof f.latitude !== "number" || typeof f.longitude !== "number") missing.push("FARM_COORDINATES_UNAVAILABLE");
    if (!parcels.length) missing.push("PARCELS_UNAVAILABLE");
    if (!crops.length) missing.push("CROP_CYCLES_UNAVAILABLE");
    if (!activities.length) missing.push("ACTIVITIES_UNAVAILABLE");
    if (!linked.length) missing.push(t.assessmentIds.length ? "ASSESSMENTS_UNAVAILABLE" : "ASSESSMENTS_NOT_SELECTED");
    if (!weather) missing.push(t.weatherConsent ? "WEATHER_UNAVAILABLE" : "WEATHER_NOT_CONSENTED");
    for (const p of parcels) {
      const soil = records.filter(r => String(r.parcelId) === String(p._id) && r.kind === "soil").sort((a,b) => (b.testDate ?? "").localeCompare(a.testDate ?? "") || b.updatedAt.getTime() - a.updatedAt.getTime())[0];
      for (const key of ["soilType", "ph", "testDate", "organicCarbon", "nitrogen", "phosphorus", "potassium"] as const)
        if (soil?.[key] === undefined) missing.push(`PARCEL:${p._id}:SOIL_${key}_UNAVAILABLE`);
      const irrigation = records.find(r => String(r.parcelId) === String(p._id) && r.kind === "irrigation");
      for (const key of ["method", "waterSource", "availability", "frequency"] as const)
        if (!irrigation?.[key]) missing.push(`PARCEL:${p._id}:IRRIGATION_${key}_UNAVAILABLE`);
    }
    return {
      schemaVersion: "twin-records-1", capturedAt: new Date().toISOString(), missing,
      farm: { id: String(f._id), name: f.name, state: f.state, district: f.district, village: f.village, ownershipType: f.ownershipType, version: f.version, updatedAt: f.get("updatedAt") as Date, coordinates: typeof f.latitude === "number" && typeof f.longitude === "number" ? { latitude: f.latitude, longitude: f.longitude } : null, boundary: null },
      parcels: parcels.map(publicRow), area: areaTotals(parcels), crops: crops.map(publicRow),
      soil: records.filter(r => r.kind === "soil").map(publicRow), irrigation: records.filter(r => r.kind === "irrigation").map(publicRow), activities: activities.map(publicRow),
      weather, assessments: linked, limitations: ["RECORDED_DATA_ONLY", "NOT_A_SIMULATION_OR_PREDICTION", "REGIONAL_UNITS_NOT_GUESSED", "ASSESSMENT_RESULTS_NOT_COPIED"],
    };
  }
  type Data = Awaited<ReturnType<typeof collect>>;
  async function event(owner: string, farmId: string, name: "CONSENT_GRANTED" | "SYNCHRONIZED" | "CONSENT_REVOKED", version: number, session: ClientSession) {
    await TwinEvent.create([{ ...scope(owner, farmId), event: name, version, expiresAt: new Date(Date.now() + auth.auditMs) }], { session });
  }
  async function schedule(owner: string, farmId: string, version: number, delay = freshMs) {
    if (!deps.redis) return false;
    const key = createHash("sha256").update(JSON.stringify([owner, farmId, version])).digest("hex");
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([deps.redis.scheduler.schedule("twin.sync", { ownerId: owner, farmId, version }, `twin-${delay ? "scheduled" : "manual"}-${key}`, delay), new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new AppError("REDIS_UNAVAILABLE")), 2000); timer.unref(); })]);
      return true;
    } finally { clearTimeout(timer); }
  }
  async function synchronize(owner: string, farmId: string, expected: number) {
    const { before, preflightFarm } = await transaction(owner, async session => ({ before: await active(owner, farmId, session), preflightFarm: await farm(owner, farmId, session) }));
    if (before.version !== expected) throw new AppError("TWIN_CONFLICT");
    let weather: WeatherResponse | null = null;
    // No external call without separate, persisted location-processing consent.
    if (before.weatherConsent) {
      try { weather = await farmWeather(owner, farmId, "hi", deps.weather, deps.redis?.cache, deps.breakers); }
      catch (e) { if (!(e instanceof AppError && ["WEATHER_UNAVAILABLE", "WEATHER_LOCATION_UNAVAILABLE", "WEATHER_PROVIDER_UNAVAILABLE", "REDIS_UNAVAILABLE"].includes(e.code))) throw e; }
    }
    const result = await transaction(owner, async session => {
      const current = await active(owner, farmId, session);
      if (current.version !== expected) throw new AppError("TWIN_CONFLICT");
      const data = await collect(owner, current, weather, session);
      if (weather && data.farm.version !== preflightFarm.version) {
        data.weather = null; data.missing.push("WEATHER_LOCATION_CHANGED_DURING_SYNC");
      }
      const v = expected + 1;
      const changed = await FarmTwin.updateOne({ ...scope(owner, farmId), state: "ACTIVE", version: expected }, { $set: { lastSyncedAt: new Date() }, $inc: { version: 1 } }, { session });
      if (!changed.modifiedCount) throw new AppError("TWIN_CONFLICT");
      await TwinSnapshot.create([{ ...scope(owner, farmId), version: v, data: JSON.parse(JSON.stringify(data)) as Data, expiresAt: new Date(Date.now() + retentionMs) }], { session });
      await event(owner, farmId, "SYNCHRONIZED", v, session);
      return { version: v, capturedAt: data.capturedAt };
    });
    // Snapshot remains committed if enqueue fails; the caller sees explicit degraded scheduling.
    let scheduled = false;
    try { scheduled = await schedule(owner, farmId, result.version); } catch { /* A later explicit sync can recover. */ }
    return { ...result, backgroundScheduled: scheduled };
  }
  async function present(owner: string, farmId: string, row: InstanceType<typeof TwinSnapshot>, session: ClientSession) {
    const data = structuredClone(row.data) as Data;
    const expectedAssessments = data.assessments.length;
    data.assessments = await assessments(owner, farmId, data.assessments.map(r => r.id), session);
    if (data.assessments.length !== expectedAssessments) data.missing.push("ASSESSMENT_REFERENCE_REVOKED_OR_EXPIRED");
    const ageMs = Math.max(0, Date.now() - new Date(data.capturedAt).getTime());
    const since = new Date(data.capturedAt);
    const parcelIds = await LandParcel.find({ farmId }).select("_id").session(session).maxTimeMS(2000).lean();
    const sourcesChanged = Boolean(
      await Farm.exists({ _id: farmId, version: { $ne: data.farm.version } }).session(session) ||
      await LandParcel.exists({ farmId, updatedAt: { $gt: since } }).session(session) ||
      await CropCycle.exists({ owner, farmId, updatedAt: { $gt: since } }).session(session) ||
      await FarmActivity.exists({ owner, farmId, updatedAt: { $gt: since } }).session(session) ||
      await ParcelRecord.exists({ parcelId: { $in: parcelIds.map(p => p._id) }, updatedAt: { $gt: since } }).session(session)
    );
    return { version: row.version, expiresAt: row.expiresAt, data, freshness: {
      evaluatedAt: new Date().toISOString(), ageMs, sourcesChanged, synchronizationStale: ageMs > freshMs || sourcesChanged,
      weatherStale: data.weather ? data.weather.stale || new Date(data.weather.freshUntil).getTime() <= Date.now() : null,
      soil: data.soil.map(r => ({ id: r.id, testDate: r.testDate ?? null, stale: r.testDate ? Date.now() - new Date(r.testDate).getTime() > 365 * 86400000 : null })),
      irrigation: data.irrigation.map(r => ({ id: r.id, recordedAt: r.updatedAt, stale: Date.now() - new Date(r.updatedAt).getTime() > 30 * 86400000 })),
    } };
  }
  return {
    async create(owner: string, input: ReturnType<typeof consent>) {
      await transaction(owner, async session => {
        await farm(owner, input.farmId, session);
        const a = await assessments(owner, input.farmId, input.assessmentIds, session);
        if (a.length !== input.assessmentIds.length) throw new AppError("TWIN_INVALID_REFERENCE");
        if (await FarmTwin.exists(scope(owner, input.farmId)).session(session)) throw new AppError("TWIN_CONFLICT");
        await FarmTwin.create([{ ...scope(owner, input.farmId), version: 1, state: "ACTIVE", consentVersion, consentAt: new Date(), weatherConsent: input.weatherConsent, assessmentIds: input.assessmentIds }], { session });
        await event(owner, input.farmId, "CONSENT_GRANTED", 1, session);
      });
      return { farmId: input.farmId, version: 1, state: "ACTIVE", synchronizationRequired: true };
    },
    synchronize,
    async status(owner: string, farmId: string) {
      return transaction(owner, async session => {
        await farm(owner, farmId, session);
        const t = await FarmTwin.findOne(scope(owner, farmId)).session(session);
        if (!t) throw new AppError("TWIN_NOT_FOUND");
        return { farmId, version: t.version, state: t.state, consentVersion: t.consentVersion, consentAt: t.consentAt, weatherConsent: t.weatherConsent, assessmentReferenceCount: t.assessmentIds.length };
      });
    },
    async configure(owner: string, input: ReturnType<typeof consent>, expected: number) {
      return transaction(owner, async session => {
        await farm(owner, input.farmId, session);
        const references = await assessments(owner, input.farmId, input.assessmentIds, session);
        if (references.length !== input.assessmentIds.length) throw new AppError("TWIN_INVALID_REFERENCE");
        const t = await FarmTwin.findOne({ ...scope(owner, input.farmId), version: expected }).session(session);
        if (!t) throw new AppError("TWIN_CONFLICT");
        t.state = "ACTIVE"; t.consentVersion = consentVersion; t.consentAt = new Date(); t.weatherConsent = input.weatherConsent;
        t.set("assessmentIds", input.assessmentIds); t.lastSyncedAt = null; t.version++;
        await t.save({ session });
        await TwinSnapshot.deleteMany(scope(owner, input.farmId)).session(session);
        await event(owner, input.farmId, "CONSENT_GRANTED", t.version, session);
        return { state: "ACTIVE", version: t.version, synchronizationRequired: true };
      });
    },
    async enqueue(owner: string, farmId: string, expected: number) { const t = await active(owner, farmId); if (t.version !== expected) throw new AppError("TWIN_CONFLICT"); if (!(await schedule(owner, farmId, expected, 0))) throw new AppError("REDIS_UNAVAILABLE"); return { queued: true, version: expected }; },
    async read(owner: string, farmId: string, page = 1, history = false) {
      return transaction(owner, async session => {
        const t = await active(owner, farmId, session);
        const query = { ...scope(owner, farmId), expiresAt: { $gt: new Date() } };
        const snapshots = await TwinSnapshot.find(query).sort({ version: -1 }).skip(history ? (page - 1) * 10 : 0).limit(history ? 10 : 1).session(session).maxTimeMS(3000);
        const items = []; for (const s of snapshots) items.push(await present(owner, farmId, s, session));
        return { farmId, version: t.version, state: t.state, consentVersion: t.consentVersion, weatherConsent: t.weatherConsent, lastSyncedAt: t.lastSyncedAt, items, page, pageSize: history ? 10 : 1, total: await TwinSnapshot.countDocuments(query).session(session), synchronizationRequired: !items.length };
      });
    },
    async revoke(owner: string, farmId: string, expected: number) {
      return transaction(owner, async session => {
        await farm(owner, farmId, session);
        const t = await FarmTwin.findOne({ ...scope(owner, farmId), version: expected }).session(session);
        if (!t) throw new AppError("TWIN_CONFLICT");
        if (t.state === "REVOKED") return { state: "REVOKED", version: t.version };
        t.state = "REVOKED"; t.weatherConsent = false; t.assessmentIds = []; t.version++; await t.save({ session });
        await TwinSnapshot.deleteMany(scope(owner, farmId)).session(session);
        await event(owner, farmId, "CONSENT_REVOKED", t.version, session);
        return { state: "REVOKED", version: t.version };
      });
    },
    async process(input: { ownerId: string; farmId: string; version: number }) {
      fields(input, ["ownerId", "farmId", "version"]); id(input.ownerId); id(input.farmId); version(input.version);
      try { await synchronize(input.ownerId, input.farmId, input.version); }
      catch (e) { if (!(e instanceof AppError && ["TWIN_CONFLICT", "TWIN_NOT_FOUND", "FARM_NOT_FOUND", "ACCESS_DENIED"].includes(e.code))) throw e; }
    },
  };
}
