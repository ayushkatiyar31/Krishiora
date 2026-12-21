import { Schema, model } from "mongoose";
const schema = new Schema({
  owner: { type: Schema.Types.ObjectId, required: true, immutable: true }, requestId: { type: String, required: true, immutable: true }, fingerprint: { type: String, required: true, immutable: true, select: false },
  imageIds: { type: [Schema.Types.ObjectId], required: true, immutable: true }, language: { type: String, enum: ["hi", "en"], required: true, immutable: true },
  consentVersion: { type: String, required: true, immutable: true }, contextConsentVersion: { type: String, default: null, immutable: true }, consentAt: { type: Date, required: true, immutable: true },
  contextCategories: { type: [String], default: [], immutable: true }, weatherConsent: { type: Boolean, default: false, immutable: true },
  state: { type: String, enum: ["PROCESSING", "COMPLETED", "FAILED"], required: true }, resultCiphertext: { type: String, default: null, select: false },
  lease: { type: String, default: null, select: false }, leaseUntil: { type: Date, default: null, select: false }, errorCode: { type: String, default: null },
  inputTokens: { type: Number, default: null }, outputTokens: { type: Number, default: null },
  expiresAt: { type: Date, required: true, immutable: true },
}, { timestamps: true, strict: "throw", bufferCommands: false });
schema.index({ owner: 1, requestId: 1 }, { unique: true });
schema.index({ owner: 1, fingerprint: 1 }, { unique: true, partialFilterExpression: { state: "PROCESSING" } });
schema.index({ owner: 1, createdAt: -1, _id: -1 });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
schema.set("toJSON", { transform(_doc, value) { for (const key of ["_id", "__v", "owner", "fingerprint", "resultCiphertext", "lease", "leaseUntil"]) Reflect.deleteProperty(value, key); return value; } });
export const CropHealthAssessment = model("CropHealthAssessment", schema);
