import { Schema, model } from "mongoose";
const options = { strict: "throw" as const, timestamps: true as const, bufferCommands: false };
const sourceSchema = new Schema({
  host: { type: String, required: true, unique: true }, publisher: { type: String, required: true },
  authority: { type: String, enum: ["ICAR", "UNIVERSITY", "GOVERNMENT"], required: true },
  permissionBasis: { type: String, enum: ["EXPLICIT_PERMISSION", "OPEN_LICENSE"], required: true },
  permissionEvidenceUrl: { type: String, required: true }, permissionReference: { type: String, required: true },
  rightsConfirmed: { type: Boolean, required: true }, aiProcessingApproved: { type: Boolean, required: true },
  reviewedBy: { type: Schema.Types.ObjectId, required: true }, reviewedAt: { type: Date, required: true }, reviewExpiresAt: { type: Date, required: true },
  active: { type: Boolean, default: true }, version: { type: Number, default: 1 },
}, options);
export const KnowledgeSource = model("KnowledgeSource", sourceSchema);
const headSchema = new Schema({
  _id: { type: String, required: true }, sourceId: { type: Schema.Types.ObjectId, required: true }, url: { type: String, required: true },
  sequence: { type: Number, default: 0 }, activeVersion: { type: Schema.Types.ObjectId, default: null },
  lease: { type: String, default: null }, leaseUntil: { type: Date, default: null }, active: { type: Boolean, default: true },
}, options);
export const KnowledgeHead = model("KnowledgeHead", headSchema);
const documentSchema = new Schema({
  canonicalKey: { type: String, required: true }, sourceId: { type: Schema.Types.ObjectId, required: true },
  sourceVersion: { type: Number, required: true },
  title: { type: String, required: true }, url: { type: String, required: true }, language: { type: String, enum: ["hi", "en"], required: true },
  permissionReference: { type: String, required: true },
  publishedAt: { type: String, default: null }, reviewExpiresAt: { type: Date, required: true },
  crops: { type: [String], default: [] }, states: { type: [String], default: [] }, topic: { type: String, required: true },
  safety: { type: String, enum: ["GENERAL", "EXPERT_ONLY"], required: true },
  contentHash: { type: String, required: true }, fingerprint: { type: String, required: true },
  fileHash: { type: String, required: true }, mimeType: { type: String, required: true }, indexVersion: { type: String, required: true },
  revision: { type: Number, required: true }, status: { type: String, enum: ["INDEXING", "PUBLISHED", "SUPERSEDED", "FAILED"], required: true },
  space: { type: String, required: true }, embeddingTokens: { type: Number, default: null }, indexedBy: { type: Schema.Types.ObjectId, required: true },
  chunkCount: { type: Number, default: 0 },
}, options);
documentSchema.index({ canonicalKey: 1, revision: 1 }, { unique: true });
documentSchema.index({ sourceId: 1, fingerprint: 1 }, { unique: true, partialFilterExpression: { status: "PUBLISHED" } });
export const KnowledgeDocument = model("KnowledgeDocument", documentSchema);
const chunkSchema = new Schema({
  documentId: { type: Schema.Types.ObjectId, required: true }, sourceId: { type: Schema.Types.ObjectId, required: true }, ordinal: { type: Number, required: true },
  text: { type: String, required: true }, page: { type: Number, required: true }, start: { type: Number, required: true }, end: { type: Number, required: true },
  embedding: { type: [Number], required: true }, space: { type: String, required: true }, language: { type: String, required: true },
  crops: { type: [String], default: [] }, states: { type: [String], default: [] }, topic: { type: String, required: true }, safety: { type: String, required: true },
}, options);
chunkSchema.index({ documentId: 1, ordinal: 1 }, { unique: true });
chunkSchema.index({ space: 1, safety: 1, language: 1 });
export const KnowledgeChunk = model("KnowledgeChunk", chunkSchema);
