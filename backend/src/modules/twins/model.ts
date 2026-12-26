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
  event: { type: String, enum: ["CONSENT_GRANTED", "SYNCHRONIZED", "CONSENT_REVOKED"], required: true, immutable: true },
  version: { type: Number, required: true, immutable: true },
  expiresAt: { type: Date, required: true, immutable: true },
}, options);
event.index({ owner: 1, farmId: 1, createdAt: -1 });
event.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const FarmTwin = model("FarmTwin", twin);
export const TwinSnapshot = model("TwinSnapshot", snapshot);
export const TwinEvent = model("TwinEvent", event);
export async function initTwins() { for (const m of [FarmTwin, TwinSnapshot, TwinEvent]) await m.createIndexes(); }
