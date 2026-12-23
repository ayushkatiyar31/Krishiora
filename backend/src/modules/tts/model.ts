import { Schema, model } from "mongoose";
const schema = new Schema({
  owner: { type: Schema.Types.ObjectId, required: true }, conversationId: { type: Schema.Types.ObjectId, required: true },
  requestId: { type: String, required: true }, language: { type: String, enum: ["hi", "en"], required: true }, speed: { type: Number, enum: [.75, 1, 1.25], required: true },
  cacheKey: { type: String, required: true, select: false }, status: { type: String, enum: ["PROCESSING", "READY"], required: true },
  ciphertext: { type: String, default: null, select: false }, expiresAt: { type: Date, required: true }, durationSeconds: { type: Number, default: null },
}, { timestamps: true, strict: "throw", versionKey: false, autoIndex: false, autoCreate: false });
schema.index({ owner: 1, cacheKey: 1 }, { unique: true });
schema.index({ owner: 1, conversationId: 1 });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const TtsAudio = model("TtsAudio", schema);
