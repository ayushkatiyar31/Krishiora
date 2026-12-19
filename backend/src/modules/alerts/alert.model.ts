import { Schema, model } from "mongoose";

const schema = new Schema({
  dedupeKey: { type: String, required: true, immutable: true, unique: true },
  owner: { type: Schema.Types.ObjectId, required: true, immutable: true, ref: "User" },
  farmId: { type: Schema.Types.ObjectId, required: true, immutable: true, ref: "Farm" },
  cropCodes: { type: [String], default: [] },
  relatedActivityIds: { type: [Schema.Types.ObjectId], default: [] },
  category: { type: String, enum: ["WEATHER", "MARKET"], required: true },
  severity: { type: String, enum: ["INFO", "WARNING", "URGENT"], required: true },
  ruleCode: { type: String, required: true },
  data: { type: Schema.Types.Mixed, required: true },
  source: { type: String, required: true, maxlength: 100 },
  noticeType: { type: String, enum: ["PLATFORM_NOTICE"], default: "PLATFORM_NOTICE", required: true },
  observedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  readAt: { type: Date, default: null },
}, { timestamps: true, strict: "throw", bufferCommands: false });
schema.index({ owner: 1, expiresAt: 1, readAt: 1, createdAt: -1 });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const FarmerAlert = model("FarmerAlert", schema);
