import { Types, type PipelineStage } from "mongoose";
import { AppError } from "../../utils/errors.ts";
import type { RagConfig } from "../../config/rag.ts";
import { KnowledgeChunk, KnowledgeDocument, KnowledgeHead, KnowledgeSource } from "./model.ts";
import type { Candidate, Passage, RagFilters, VectorStore } from "./types.ts";
export function chunkFilter(space: string, filters: RagFilters) {
  return { space, safety: "GENERAL", ...(filters.language ? { language: filters.language } : {}), ...(filters.crop ? { crops: filters.crop } : {}), ...(filters.state ? { states: filters.state } : {}), ...(filters.topic ? { topic: filters.topic } : {}) };
}
// Shared by both vector adapters and final citation revalidation.
export function eligibility(filters: RagFilters): PipelineStage[] {
  const now = new Date();
  return [
    { $lookup: { from: KnowledgeDocument.collection.name, localField: "documentId", foreignField: "_id", as: "document" } }, { $unwind: "$document" },
    { $match: { "document.status": "PUBLISHED", "document.safety": "GENERAL", "document.reviewExpiresAt": { $gt: now }, ...(filters.publishedAfter ? { "document.publishedAt": { $gte: filters.publishedAfter } } : {}) } },
    { $lookup: { from: KnowledgeHead.collection.name, localField: "document.canonicalKey", foreignField: "_id", as: "head" } }, { $unwind: "$head" },
    { $match: { "head.active": true, $expr: { $eq: ["$head.activeVersion", "$documentId"] } } },
    { $lookup: { from: KnowledgeSource.collection.name, localField: "sourceId", foreignField: "_id", as: "source" } }, { $unwind: "$source" },
    { $match: { "source.active": true, "source.rightsConfirmed": true, "source.aiProcessingApproved": true, "source.reviewExpiresAt": { $gt: now }, $expr: { $eq: ["$source.version", "$document.sourceVersion"] } } },
  ];
}
export function cosine(a: number[], b: number[]) {
  if (a.length !== b.length) throw new AppError("RAG_EMBEDDING_FAILED");
  let product = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { product += a[i]! * b[i]!; aa += a[i]! ** 2; bb += b[i]! ** 2; }
  return aa && bb ? product / Math.sqrt(aa * bb) : -1;
}
export class MongoExactVectors implements VectorStore {
  private readonly config: RagConfig;
  constructor(config: RagConfig) { this.config = config; }
  async search(vector: number[], space: string, filters: RagFilters, signal: AbortSignal) {
    signal.throwIfAborted();
    const rows = await KnowledgeChunk.aggregate<{ _id: Types.ObjectId; embedding: number[] }>([
      { $match: chunkFilter(space, filters) }, ...eligibility(filters), { $limit: this.config.maxCandidates + 1 }, { $project: { _id: 1, embedding: 1 } },
    ]).option({ maxTimeMS: 3000 }).exec();
    signal.throwIfAborted();
    if (rows.length > this.config.maxCandidates) throw new AppError("RAG_CAPACITY_LIMIT");
    return rows.map((row) => ({ id: String(row._id), score: cosine(vector, row.embedding) })).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, 30);
  }
}
export class AtlasVectors implements VectorStore {
  private readonly config: RagConfig;
  constructor(config: RagConfig) { this.config = config; }
  async search(vector: number[], space: string, filters: RagFilters, signal: AbortSignal) {
    signal.throwIfAborted();
    try {
      const rows = await KnowledgeChunk.aggregate<{ _id: Types.ObjectId; score: number }>([
        { $vectorSearch: { index: this.config.index, path: "embedding", queryVector: vector, numCandidates: 150, limit: 30, filter: chunkFilter(space, filters) } },
        ...eligibility(filters), { $project: { _id: 1, score: { $meta: "vectorSearchScore" } } },
      ]).option({ maxTimeMS: 3000 }).exec();
      signal.throwIfAborted();
      return rows.map((row) => ({ id: String(row._id), score: 2 * row.score - 1 }));
    } catch { throw new AppError("RAG_SEARCH_UNAVAILABLE"); }
  }
}
export async function hydrate(candidates: Candidate[], space: string, filters: RagFilters): Promise<Passage[]> {
  if (!candidates.length) return [];
  const rows = await KnowledgeChunk.aggregate<{
    _id: Types.ObjectId; documentId: Types.ObjectId; page: number; text: string;
    document: { title: string; revision: number; url: string; publishedAt: string | null; language: "hi" | "en" }; source: { publisher: string; authority: string };
  }>([{ $match: { ...chunkFilter(space, filters), _id: { $in: candidates.map((c) => new Types.ObjectId(c.id)) } } }, ...eligibility(filters)]).option({ maxTimeMS: 3000 }).exec();
  const scores = new Map(candidates.map((c) => [c.id, c.score]));
  return rows.map((row) => ({ chunkId: String(row._id), documentId: String(row.documentId), revision: row.document.revision, title: row.document.title, publisher: row.source.publisher,
    url: row.document.url, publishedAt: row.document.publishedAt, language: row.document.language, page: row.page, text: row.text, quote: row.text, score: scores.get(String(row._id)) ?? -1, authority: row.source.authority }));
}
