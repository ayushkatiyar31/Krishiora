import { Schema, model } from "mongoose";
const options = { timestamps: true, strict: "throw" as const, bufferCommands: false };
const twin = new Schema({
  owner: { type: Schema.Types.ObjectId, required: true, immutable: true },
  farmId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  version: { type: Number, default: 1, required: true },
  consentVersion: { type: String, required: true }, consentAt: { type: Date, required: true },
  weatherConsent: { type: Boolean, required: true }, assessmentIds: { type: [Schema.Types.ObjectId], default: [] },
  state: { type: String, enum: ["ACTIVE", "REVOKED"], required: true },
  lastSyncedAt: { type: Date, default: null },
}, options);
twin.index({ owner: 1, farmId: 1 }, { unique: true });
twin.index({ state: 1, _id: 1 });
const snapshot = new Schema({
  owner: { type: Schema.Types.ObjectId, required: true, immutable: true },
  farmId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  version: { type: Number, required: true, immutable: true },
  data: { type: Schema.Types.Mixed, required: true, immutable: true },
  expiresAt: { type: Date, required: true, immutable: true },
}, options);
snapshot.index({ owner: 1, farmId: 1, version: -1 }, { unique: true });
snapshot.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const event = new Schema({
  owner: { type: Schema.Types.ObjectId, required: true, immutable: true },
  farmId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  event: { type: String, enum: ["CONSENT_GRANTED", "SYNCHRONIZED", "CONSENT_REVOKED", "GROWTH_RECORDED", "SIMULATION_CREATED", "SIMULATION_DELETED"], required: true, immutable: true },
  version: { type: Number, required: true, immutable: true },
  expiresAt: { type: Date, required: true, immutable: true },
}, options);
event.index({ owner: 1, farmId: 1, createdAt: -1 });
event.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const growthStages = ["SEEDLING", "VEGETATIVE", "FLOWERING", "FRUITING", "MATURING"] as const;
const stage = new Schema({
  owner: { type: Schema.Types.ObjectId, required: true, immutable: true },
  farmId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  parcelId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  cropCycleId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  requestId: { type: String, required: true, immutable: true },
  stage: { type: String, enum: growthStages, required: true, immutable: true },
  observedOn: { type: String, required: true, immutable: true },
  source: { type: String, enum: ["FARMER_REPORTED"], default: "FARMER_REPORTED", immutable: true },
}, options);
stage.index({ owner: 1, requestId: 1 }, { unique: true });
stage.index({ owner: 1, farmId: 1, cropCycleId: 1, observedOn: -1, createdAt: -1 });
// An intent survives process crashes, Redis loss and exhausted BullMQ deliveries.
const outbox = new Schema({
  owner: { type: Schema.Types.ObjectId, required: true, immutable: true },
  farmId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  version: { type: Number, required: true, immutable: true },
  state: { type: String, enum: ["PENDING", "DISPATCHED", "DONE"], default: "PENDING", required: true },
  dueAt: { type: Date, required: true },
  lease: { type: String, default: null }, leaseUntil: { type: Date, default: null },
  deliveries: { type: Number, default: 0, required: true },
  lastError: { type: String, enum: ["QUEUE_UNAVAILABLE", null], default: null },
  expiresAt: { type: Date, default: null },
}, options);
outbox.index({ owner: 1, farmId: 1, version: 1 }, { unique: true });
outbox.index({ state: 1, dueAt: 1, leaseUntil: 1 });
outbox.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const FarmTwin = model("FarmTwin", twin);
export const TwinSnapshot = model("TwinSnapshot", snapshot);
export const TwinEvent = model("TwinEvent", event);
export const TwinGrowthObservation = model("TwinGrowthObservation", stage);
export const TwinSyncIntent = model("TwinSyncIntent", outbox);
const scenario = new Schema({
  owner: { type: Schema.Types.ObjectId, required: true, immutable: true }, farmId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  snapshotId: { type: Schema.Types.ObjectId, required: true, immutable: true }, snapshotVersion: { type: Number, required: true, immutable: true },
  twinConsentAt: { type: Date, required: true, immutable: true }, requestId: { type: String, required: true, immutable: true },
  consentVersion: { type: String, required: true, immutable: true }, consentAt: { type: Date, required: true, immutable: true },
  input: { type: Schema.Types.Mixed, required: true, immutable: true }, result: { type: Schema.Types.Mixed, required: true, immutable: true },
  expiresAt: { type: Date, required: true, immutable: true },
}, options);
scenario.index({ owner: 1, requestId: 1 }, { unique: true });
scenario.index({ owner: 1, farmId: 1, createdAt: -1, _id: -1 });
scenario.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const TwinScenario = model("TwinScenario", scenario);
export async function initTwins() { for (const m of [FarmTwin, TwinSnapshot, TwinEvent, TwinGrowthObservation, TwinSyncIntent, TwinScenario]) await m.createIndexes(); }
