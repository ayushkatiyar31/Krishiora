import type { Language } from "../saathi/types.ts";
export type RagFilters = { language?: Language; crop?: string; state?: string; topic?: string; publishedAfter?: string };
export interface EmbeddingProvider {
  readonly kind: "external" | "test";
  readonly name: string;
  readonly model: string;
  readonly dimensions: number;
  embed(texts: string[], signal: AbortSignal): Promise<{ vectors: number[][]; tokens: number | null }>;
}
export type Candidate = { id: string; score: number };
export interface VectorStore {
  search(vector: number[], space: string, filters: RagFilters, signal: AbortSignal): Promise<Candidate[]>;
}
export type Citation = {
  chunkId: string; documentId: string; revision: number; title: string; publisher: string;
  url: string; publishedAt: string | null; language: Language; page: number; quote: string;
};
export type Passage = Citation & { text: string; score: number; authority: string };
