import type { AuthConfig } from "../../config/auth.ts";
import { readSimulationConfig, type SimulationConfig } from "../../config/simulation.ts";
import { AppError } from "../../utils/errors.ts";
import { Farm, LandParcel } from "../farms/farm.model.ts";
import { CropCycle } from "../farms/crop.model.ts";
import { ParcelRecord } from "../farms/records.model.ts";
import { FarmActivity } from "../farms/activity.model.ts";
import { transaction } from "../farms/farm.repository.ts";
import { limit } from "../auth/security.ts";
import { FarmTwin, TwinSnapshot, TwinScenario, TwinEvent, TwinGrowthObservation } from "./model.ts";
import { simulate } from "./simulation.engine.ts";
import { simulationConsentVersion, type SimulationInput } from "./simulation.validation.ts";
import type { ConditionInput } from "./conditions.ts";
import type { ClientSession } from "mongoose";

export function createSimulationService(auth: AuthConfig, config: SimulationConfig = readSimulationConfig({})) {
  const available = config.enabled && !auth.production;
  function requireAvailable() { if (!available) throw new AppError("TWIN_SIMULATION_UNAVAILABLE"); }
  async function active(owner: string, farmId: string, session: ClientSession, allowArchived = false) {
    if (!(await Farm.exists({ _id: farmId, userId: owner, ...(allowArchived ? {} : { status: "ACTIVE" }) }).session(session).maxTimeMS(2000))) throw new AppError("FARM_NOT_FOUND");
    const twin = await FarmTwin.findOne({ owner, farmId, state: "ACTIVE" }).session(session).maxTimeMS(2000);
    if (!twin) throw new AppError("TWIN_NOT_FOUND"); return twin;
  }
  const view = (row: InstanceType<typeof TwinScenario>) => ({ id: row.id as string, farmId: String(row.farmId), snapshotVersion: row.snapshotVersion, consentVersion: row.consentVersion, consentAt: row.consentAt, input: row.input as SimulationInput, result: row.result as ReturnType<typeof simulate>, createdAt: row.get("createdAt") as Date, expiresAt: row.expiresAt });
  async function sourceExists(owner: string, row: InstanceType<typeof TwinScenario>, session: ClientSession) {
    if (!(await TwinSnapshot.exists({ _id: row.snapshotId, owner, farmId: row.farmId, expiresAt: { $gt: new Date() } }).session(session).maxTimeMS(2000))) throw new AppError("TWIN_SIMULATION_NOT_FOUND");
  }
  return {
    capabilities() { return { enabled: available, productionValidated: false, consentVersion: simulationConsentVersion, maxDays: config.maxDays, mode: "EXPLICIT_HYPOTHESES_ONLY", unavailableCode: available ? null : "TWIN_SIMULATION_UNAVAILABLE" }; },
    async create(owner: string, farmId: string, input: SimulationInput) {
      requireAvailable(); if (input.days > config.maxDays) throw new AppError("VALIDATION_FAILED");
      await limit(auth, "twin-simulation", owner, config.requestsPerHour);
      return transaction(owner, async session => {
        const twin = await active(owner, farmId, session);
        const previous = await TwinScenario.findOne({ owner, requestId: input.requestId }).session(session);
        if (previous) {
          if (String(previous.farmId) !== farmId || previous.twinConsentAt.getTime() !== twin.consentAt.getTime() || previous.expiresAt.getTime() <= Date.now() || JSON.stringify(previous.input) !== JSON.stringify(input)) throw new AppError("TWIN_SIMULATION_CONFLICT");
          await sourceExists(owner, previous, session); return { ...view(previous), replayed: true };
        }
        const snapshot = await TwinSnapshot.findOne({ owner, farmId, version: input.snapshotVersion, expiresAt: { $gt: new Date() } }).session(session).maxTimeMS(3000);
        if (!snapshot) throw new AppError("TWIN_SIMULATION_SOURCE_UNAVAILABLE");
        const data = structuredClone(snapshot.data) as ConditionInput;
        if (!(await LandParcel.exists({ _id: input.parcelId, farmId, status: "ACTIVE" }).session(session)) || !data.parcels.some(p => p.id === input.parcelId)) throw new AppError("TWIN_INVALID_REFERENCE");
        if (input.cropCycleId && (!(await CropCycle.exists({ _id: input.cropCycleId, owner, farmId, parcelId: input.parcelId, archived: false }).session(session)) || !data.crops.some(c => c.id === input.cropCycleId && String(c.parcelId) === input.parcelId))) throw new AppError("TWIN_INVALID_REFERENCE");
        if (await TwinScenario.countDocuments({ owner, farmId, expiresAt: { $gt: new Date() } }).session(session) >= config.maxHistory) throw new AppError("TWIN_SIMULATION_CAPACITY_LIMIT");
        const since = new Date(data.capturedAt);
        const parcelIds = await LandParcel.find({ farmId }).select("_id").session(session).maxTimeMS(2000).lean();
        data.sourcesChanged = Boolean(
          await Farm.exists({ _id: farmId, updatedAt: { $gt: since } }).session(session) ||
          await LandParcel.exists({ farmId, updatedAt: { $gt: since } }).session(session) ||
          await CropCycle.exists({ owner, farmId, updatedAt: { $gt: since } }).session(session) ||
          await FarmActivity.exists({ owner, farmId, updatedAt: { $gt: since } }).session(session) ||
          await ParcelRecord.exists({ parcelId: { $in: parcelIds.map(p => p._id) }, updatedAt: { $gt: since } }).session(session) ||
          await TwinGrowthObservation.exists({ owner, farmId, updatedAt: { $gt: since } }).session(session)
        );
        const result = simulate(input, data);
        const [row] = await TwinScenario.create([{ owner, farmId, snapshotId: snapshot._id, snapshotVersion: input.snapshotVersion, twinConsentAt: twin.consentAt, requestId: input.requestId, consentVersion: simulationConsentVersion, consentAt: new Date(), input, result, expiresAt: new Date(Math.min(snapshot.expiresAt.getTime(), Date.now() + config.retentionDays * 86400000)) }], { session });
        await TwinEvent.create([{ owner, farmId, event: "SIMULATION_CREATED", version: twin.version, expiresAt: new Date(Date.now() + auth.auditMs) }], { session });
        return { ...view(row!), replayed: false };
      });
    },
    async list(owner: string, farmId: string, page: number) {
      return transaction(owner, async session => {
        const twin = await active(owner, farmId, session);
        const where = { owner, farmId, twinConsentAt: twin.consentAt, expiresAt: { $gt: new Date() } };
        const rows = await TwinScenario.find(where).select("_id farmId snapshotVersion createdAt expiresAt snapshotId").sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 10).limit(10).session(session).maxTimeMS(3000);
        const items = []; for (const row of rows) { try { await sourceExists(owner, row, session); items.push({ id: row.id as string, snapshotVersion: row.snapshotVersion, createdAt: row.get("createdAt") as Date, expiresAt: row.expiresAt }); } catch (e) { if (!(e instanceof AppError && e.code === "TWIN_SIMULATION_NOT_FOUND")) throw e; } }
        return { items, page, pageSize: 10, candidateTotal: await TwinScenario.countDocuments(where).session(session), capabilities: this.capabilities() };
      });
    },
    async read(owner: string, farmId: string, id: string) {
      return transaction(owner, async session => {
        const twin = await active(owner, farmId, session);
        const row = await TwinScenario.findOne({ _id: id, owner, farmId, twinConsentAt: twin.consentAt, expiresAt: { $gt: new Date() } }).session(session);
        if (!row) throw new AppError("TWIN_SIMULATION_NOT_FOUND"); await sourceExists(owner, row, session);
        return { ...view(row), historical: true, evaluatedAt: new Date().toISOString(), liveFreshnessNotRecomputed: true };
      });
    },
    async remove(owner: string, farmId: string, id: string) {
      return transaction(owner, async session => {
        const twin = await active(owner, farmId, session, true);
        const removed = await TwinScenario.deleteOne({ _id: id, owner, farmId }).session(session);
        if (removed.deletedCount) await TwinEvent.create([{ owner, farmId, event: "SIMULATION_DELETED", version: twin.version, expiresAt: new Date(Date.now() + auth.auditMs) }], { session });
      });
    },
  };
}
