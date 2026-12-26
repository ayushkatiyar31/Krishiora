import { randomUUID } from "node:crypto";
import type { ClientSession } from "mongoose";
import type { JobScheduler } from "../../config/redis.ts";
import { FarmTwin, TwinSyncIntent } from "./model.ts";
import { Farm } from "../farms/farm.model.ts";
import { UserModel } from "../users/user.model.ts";

export const twinSyncIntervalMs = 30 * 60000;
export async function persistIntent(owner: string, farmId: string, version: number, dueAt: Date, session: ClientSession) {
  await TwinSyncIntent.updateOne({ owner, farmId, version }, { $setOnInsert: { state: "PENDING", dueAt } }, { upsert: true, session });
}
export async function finishIntents(owner: string, farmId: string, session: ClientSession) {
  await TwinSyncIntent.updateMany({ owner, farmId, state: { $ne: "DONE" } }, { $set: { state: "DONE", lease: null, leaseUntil: null, expiresAt: new Date(Date.now() + 30 * 86400000) } }, { session });
}
async function boundedEnqueue(scheduler: JobScheduler, payload: { ownerId: string; farmId: string; version: number }, key: string) {
  let timer: NodeJS.Timeout | undefined;
  try { await Promise.race([scheduler.schedule("twin.sync", payload, key), new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(Error("QUEUE_UNAVAILABLE")), 2000); timer.unref(); })]); }
  finally { clearTimeout(timer); }
}
export function createTwinOutbox(scheduler?: JobScheduler, now = () => Date.now()) {
  let stopping = false, timer: NodeJS.Timeout | undefined, pending: Promise<void> | undefined;
  let after: string | undefined, lastReport = 0;
  async function dispatchOne(filter: { owner?: string; farmId?: string; version?: number } = {}) {
    if (!scheduler || stopping) return false;
    const instant = now(), lease = randomUUID();
    const row = await TwinSyncIntent.findOneAndUpdate({ ...filter, state: { $ne: "DONE" }, dueAt: { $lte: new Date(instant) }, $or: [{ leaseUntil: null }, { leaseUntil: { $lte: new Date(instant) } }] }, { $set: { lease, leaseUntil: new Date(instant + 15000) }, $inc: { deliveries: 1 } }, { sort: { dueAt: 1 }, returnDocument: "after" }).maxTimeMS(3000);
    if (!row) return false;
    const owner = String(row.owner), farmId = String(row.farmId);
    const eligible = await UserModel.exists({ _id: owner, roles: { $eq: ["FARMER"] }, accountStatus: "ACTIVE", onboardingCompleted: true, phoneVerifiedAt: { $type: "date" } }).maxTimeMS(2000);
    if (!(await Farm.exists({ _id: farmId, userId: owner, status: "ACTIVE" }).maxTimeMS(2000)) || !(await FarmTwin.exists({ owner, farmId, version: row.version, state: "ACTIVE" }).maxTimeMS(2000))) {
      await TwinSyncIntent.updateOne({ _id: row._id, lease }, { $set: { state: "DONE", lease: null, leaseUntil: null, expiresAt: new Date(instant + 30 * 86400000) } }); return true;
    }
    if (!eligible) {
      await TwinSyncIntent.updateOne({ _id: row._id, lease }, { $set: { state: "PENDING", dueAt: new Date(instant + twinSyncIntervalMs), lease: null, leaseUntil: null } }); return true;
    }
    try {
      // New delivery generations recover jobs removed/lost/exhausted in Redis. Commit CAS remains authoritative.
      await boundedEnqueue(scheduler, { ownerId: owner, farmId, version: row.version }, `twin-outbox-${row.id}-${row.deliveries}`);
      await TwinSyncIntent.updateOne({ _id: row._id, lease, state: { $ne: "DONE" } }, { $set: { state: "DISPATCHED", dueAt: new Date(instant + 10 * 60000), lease: null, leaseUntil: null, lastError: null } });
    } catch {
      await TwinSyncIntent.updateOne({ _id: row._id, lease, state: { $ne: "DONE" } }, { $set: { state: "PENDING", dueAt: new Date(instant + Math.min(60000 * 2 ** Math.min(row.deliveries - 1, 5), 1800000)), lease: null, leaseUntil: null, lastError: "QUEUE_UNAVAILABLE" } });
      return false;
    }
    return true;
  }
  async function recover() {
    // Round-robin pages prevent an unbounded startup scan without permanently omitting later heads.
    let scanned = 0;
    for await (const t of FarmTwin.find({ state: "ACTIVE", ...(after ? { _id: { $gt: after } } : {}) }).select("owner farmId version lastSyncedAt").sort({ _id: 1 }).limit(100).maxTimeMS(3000).cursor({ batchSize: 50 })) {
      if (stopping) break;
      scanned++; after = t.id;
      await TwinSyncIntent.updateOne({ owner: t.owner, farmId: t.farmId, version: t.version }, { $setOnInsert: { state: "PENDING", dueAt: t.lastSyncedAt ? new Date(t.lastSyncedAt.getTime() + twinSyncIntervalMs) : new Date(now()) } }, { upsert: true });
    }
    if (scanned < 100) after = undefined;
    for (let i = 0; i < 50 && !stopping; i++) if (!(await dispatchOne())) break;
    if (!stopping && now() - lastReport >= 60000) {
      const due = await TwinSyncIntent.countDocuments({ state: { $ne: "DONE" }, dueAt: { $lte: new Date(now()) } }).maxTimeMS(3000);
      const failures = await TwinSyncIntent.countDocuments({ state: "PENDING", lastError: "QUEUE_UNAVAILABLE" }).maxTimeMS(3000);
      console.info("Twin sync intent metrics", JSON.stringify({ due, queueFailures: failures })); lastReport = now();
    }
  }
  function tick() {
    if (!pending && !stopping) pending = recover().catch(() => { console.warn("Twin synchronization recovery unavailable"); }).finally(() => { pending = undefined; });
    return pending;
  }
  return {
    dispatchOne, recover,
    start() { if (timer || stopping) return; void tick(); timer = setInterval(() => { void tick(); }, 15000); timer.unref(); },
    async close() { stopping = true; clearInterval(timer); await pending; },
  };
}
