import { Schema, model } from "mongoose";
const operation = new Schema({ requestId: { type: String, required: true }, status: { type: String, enum: ["PROCESSING", "COMPLETED", "FAILED"], required: true }, consentVersion: { type: String, required: true }, consentAt: { type: Date, required: true }, completedAt: { type: Date, default: null }, errorCode: { type: String, default: null }, inputTokens: { type: Number, default: null }, outputTokens: { type: Number, default: null } }, { _id: false, strict: "throw" });
const schema = new Schema({
  owner: { type: Schema.Types.ObjectId, required: true, immutable: true },
  uploadRequestId: { type: String, required: true, immutable: true },
  fingerprint: { type: String, required: true, immutable: true, select: false },
  language: { type: String, enum: ["hi", "en"], required: true, immutable: true },
  consentVersion: { type: String, required: true, immutable: true }, consentAt: { type: Date, required: true, immutable: true },
  imageCiphertext: { type: String, required: true, select: false }, detailsCiphertext: { type: String, required: true, select: false }, resultCiphertext: { type: String, default: null, select: false },
  width: { type: Number, required: true }, height: { type: Number, required: true }, bytes: { type: Number, required: true },
  status: { type: String, enum: ["UPLOADED", "PROCESSING", "COMPLETED", "FAILED"], default: "UPLOADED" },
  lease: { type: String, default: null, select: false }, leaseUntil: { type: Date, default: null, select: false },
  operations: { type: [operation], default: [] },
  expiresAt: { type: Date, required: true, immutable: true },
}, { strict: "throw", bufferCommands: false, timestamps: true, optimisticConcurrency: true });
schema.set("toJSON", { transform(_doc, value) { for (const key of ["_id", "__v", "owner", "uploadRequestId", "fingerprint", "imageCiphertext", "detailsCiphertext", "resultCiphertext", "lease", "leaseUntil"]) Reflect.deleteProperty(value, key); return value; } });
schema.index({ owner: 1, uploadRequestId: 1 }, { unique: true });
schema.index({ owner: 1, createdAt: -1, _id: -1 });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const CropHealthImage = model("CropHealthImage", schema);
