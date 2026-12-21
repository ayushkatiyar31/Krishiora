import { Schema, model } from "mongoose";
const options = { strict: "throw" as const, bufferCommands: false, timestamps: true as const };
const turnSchema = new Schema({
  requestId: { type: String, required: true }, input: { type: String, required: true }, output: { type: String, required: true },
  inputTokens: { type: Number, default: null }, outputTokens: { type: Number, default: null },
  provider: { type: String, required: true }, model: { type: String, required: true }, promptVersion: { type: String, required: true },
  createdAt: { type: Date, required: true },
}, { _id: false, strict: "throw" });
const conversationSchema = new Schema({
  owner: { type: Schema.Types.ObjectId, required: true, immutable: true },
  language: { type: String, enum: ["hi", "en"], required: true },
  consentVersion: { type: String, required: true, immutable: true },
  expiresAt: { type: Date, required: true, immutable: true },
  version: { type: Number, required: true, default: 1 },
  lease: { type: String, default: null }, leaseUntil: { type: Date, default: null },
  turns: { type: [turnSchema], default: [] },
}, options);
conversationSchema.index({ owner: 1, createdAt: -1 });
conversationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const SaathiConversation = model("SaathiConversation", conversationSchema);
const operationSchema = new Schema({
  owner: { type: Schema.Types.ObjectId, required: true, immutable: true },
  conversationId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  requestId: { type: String, required: true, immutable: true }, fingerprint: { type: String, required: true, immutable: true },
  status: { type: String, enum: ["PROCESSING", "SUCCEEDED", "FAILED"], required: true },
  provider: { type: String, required: true }, model: { type: String, required: true }, promptVersion: { type: String, required: true },
  inputTokens: { type: Number, default: null }, outputTokens: { type: Number, default: null }, errorCode: { type: String, default: null },
  expiresAt: { type: Date, required: true, immutable: true },
}, options);
operationSchema.index({ owner: 1, requestId: 1 }, { unique: true });
operationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const SaathiOperation = model("SaathiOperation", operationSchema);
