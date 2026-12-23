import { Schema, model } from "mongoose";
const schema = new Schema({
  owner: { type: Schema.Types.ObjectId, required: true },
  status: { type: String, enum: ["PROCESSING", "REVIEW", "CONFIRMED"], required: true },
  language: { type: String, enum: ["hi", "en", "hi-en"], required: true },
  quality: { type: String, enum: ["CLEAR", "BACKGROUND_NOISE", "UNCLEAR", "NO_SPEECH"], default: null },
  ciphertext: { type: String, default: null, select: false },
  expiresAt: { type: Date, required: true },
}, { timestamps: true, versionKey: false, strict: "throw", autoIndex: false, autoCreate: false });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
schema.index({ owner: 1, expiresAt: 1 });
export const SpeechDraft = model("SpeechDraft", schema);
