import { createHash, randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { AppError } from "../../utils/errors.ts";
import type { RagConfig } from "../../config/rag.ts";
import { KnowledgeChunk, KnowledgeDocument, KnowledgeHead, KnowledgeSource } from "./model.ts";
import { extract, chunkPages, normalizedText, sourceSafety } from "./extraction.ts";
import type { EmbeddingProvider } from "./types.ts";
import { validateVectors } from "./embeddings.ts";
import { parseDocument } from "./validation.ts";
import { bounded } from "./bounded.ts";
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export const indexVersion = "pdfjs6-unicode1000-overlap150-v1";
export const embeddingSpace = (provider: EmbeddingProvider) => `${provider.name}:${provider.model}:${provider.dimensions}`;
export async function indexDocument(raw: unknown, actor: string, config: RagConfig, embeddings: EmbeddingProvider, confirmAccess: () => Promise<void>) {
  const input = parseDocument(raw, config.hosts);
  const source = await KnowledgeSource.findOne({ _id: input.sourceId, active: true, rightsConfirmed: true, aiProcessingApproved: true, reviewExpiresAt: { $gt: new Date() } }).exec();
  if (!source || new URL(input.url).hostname !== source.host) throw new AppError("RAG_PERMISSION_REQUIRED");
  const pages = await extract(input.bytes, input.mimeType);
  if (!pages.some((page) => input.language === "hi" ? /[\u0900-\u097f]/.test(page.text) : /[a-z]/i.test(page.text))) throw new AppError("RAG_EXTRACTION_FAILED");
  const contentHash = digest(pages.map((p) => normalizedText(p.text)).join("\n"));
  const safety = sourceSafety(input.title + " " + pages.map((p) => p.text).join(" ")) === "EXPERT_ONLY" ? "EXPERT_ONLY" : input.safety;
  const chunks = chunkPages(pages, config.maxChunks);
  const metadata = { indexVersion, title: input.title, permissionReference: input.permissionReference, sourceVersion: source.version, language: input.language, publishedAt: input.publishedAt, reviewExpiresAt: input.reviewExpiresAt, crops: input.crops, states: input.states, topic: input.topic, safety };
  const space = embeddingSpace(embeddings);
  const fingerprint = digest(JSON.stringify({ ...metadata, contentHash, space }));
  const key = digest(input.sourceId + input.url);
  const duplicate = await KnowledgeDocument.findOne({ sourceId: input.sourceId, fingerprint, status: "PUBLISHED" }).exec();
  if (duplicate && await KnowledgeHead.exists({ _id: duplicate.canonicalKey, activeVersion: duplicate._id, active: true })) return { id: duplicate.id, revision: duplicate.revision, duplicate: true, chunkCount: duplicate.chunkCount };
  try { await KnowledgeHead.updateOne({ _id: key }, { $setOnInsert: { sourceId: source._id, url: input.url, sequence: 0, active: true } }, { upsert: true }); }
  catch (error) { if (!(error instanceof mongoose.mongo.MongoServerError && error.code === 11000)) throw error; }
  const lease = randomUUID();
  const head = await KnowledgeHead.findOneAndUpdate({ _id: key, $or: [{ leaseUntil: null }, { leaseUntil: { $lte: new Date() } }] }, { $set: { lease, leaseUntil: new Date(Date.now() + 120000) }, $inc: { sequence: 1 } }, { returnDocument: "after" }).exec();
  if (!head) throw new AppError("RAG_INDEX_BUSY", 5);
  let version: InstanceType<typeof KnowledgeDocument> | undefined;
  try {
    // Recheck after acquiring the cross-process lease.
    const current = head.activeVersion ? await KnowledgeDocument.findById(head.activeVersion).exec() : null;
    if (current?.fingerprint === fingerprint && head.active) return { id: current.id, revision: current.revision, duplicate: true, chunkCount: current.chunkCount };
    version = await KnowledgeDocument.create({ ...metadata, mimeType: input.mimeType, fileHash: createHash("sha256").update(input.bytes).digest("hex"), canonicalKey: key, sourceId: source._id, url: input.url, contentHash, fingerprint, revision: head.sequence, status: "INDEXING", space, indexedBy: actor });
    const vectors: number[][] = []; let totalTokens: number | null = 0;
    // Bound every provider batch. There are at most eight batches per document.
    for (let i = 0; i < chunks.length; i += 16) {
      const batch = chunks.slice(i, i + 16);
      let result: Awaited<ReturnType<EmbeddingProvider["embed"]>>;
      try { result = await bounded((signal) => embeddings.embed(batch.map((chunk) => chunk.text), signal), config.timeoutMs); }
      catch { throw new AppError("RAG_EMBEDDING_FAILED"); }
      vectors.push(...validateVectors(result.vectors, batch.length, embeddings.dimensions));
      if (result.tokens === null || totalTokens === null) totalTokens = null;
      else { if (!Number.isSafeInteger(result.tokens) || result.tokens < 0) throw new AppError("RAG_EMBEDDING_FAILED"); totalTokens += result.tokens; }
    }
    await KnowledgeChunk.insertMany(chunks.map((chunk, i) => ({ ...chunk, documentId: version!._id, sourceId: source._id, embedding: vectors[i], space, language: input.language, crops: input.crops, states: input.states, topic: input.topic, safety })));
    const versionId = version._id;
    await confirmAccess();
    await mongoose.connection.transaction(async (session) => {
      const rights = await KnowledgeSource.updateOne({ _id: source._id, version: source.version, active: true, rightsConfirmed: true, aiProcessingApproved: true, reviewExpiresAt: { $gt: new Date() } }, { $currentDate: { updatedAt: true } }, { session });
      if (!rights.matchedCount) throw new AppError("RAG_PERMISSION_REQUIRED");
      const update = await KnowledgeHead.updateOne({ _id: key, lease, leaseUntil: { $gt: new Date() } }, { $set: { activeVersion: versionId, active: true, lease: null, leaseUntil: null } }, { session });
      if (!update.modifiedCount) throw new AppError("RAG_DOCUMENT_CONFLICT");
      if (head.activeVersion) await KnowledgeDocument.updateOne({ _id: head.activeVersion }, { $set: { status: "SUPERSEDED" } }, { session });
      await KnowledgeDocument.updateOne({ _id: versionId }, { $set: { status: "PUBLISHED", chunkCount: chunks.length, embeddingTokens: totalTokens } }, { session });
    });
    return { id: version.id, revision: version.revision, duplicate: false, chunkCount: chunks.length };
  } catch (error) {
    if (version) await KnowledgeDocument.updateOne({ _id: version._id, status: "INDEXING" }, { $set: { status: "FAILED" } }).catch(() => undefined);
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) throw new AppError("RAG_DOCUMENT_CONFLICT");
    throw error;
  } finally { await KnowledgeHead.updateOne({ _id: key, lease }, { $set: { lease: null, leaseUntil: null } }); }
}
