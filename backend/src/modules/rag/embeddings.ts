import type { RagConfig } from "../../config/rag.ts";
import { AppError } from "../../utils/errors.ts";
import type { EmbeddingProvider } from "./types.ts";
export function validateVectors(vectors: unknown, count: number, dimensions: number): number[][] {
  if (!Array.isArray(vectors) || vectors.length !== count || vectors.some((vector) => !Array.isArray(vector) || vector.length !== dimensions || vector.some((n) => typeof n !== "number" || !Number.isFinite(n) || Math.abs(n) > 1000000) || !vector.some((n) => n !== 0))) throw new AppError("RAG_EMBEDDING_FAILED");
  return vectors as number[][];
}
export class OpenAiEmbeddings implements EmbeddingProvider {
  readonly kind = "external" as const; readonly name = "openai";
  readonly model: string; readonly dimensions: number;
  private readonly config: RagConfig; private readonly transport: typeof fetch;
  constructor(config: RagConfig, transport: typeof fetch = fetch) { this.config = config; this.transport = transport; this.model = config.model; this.dimensions = config.dimensions; }
  async embed(texts: string[], signal: AbortSignal) {
    const response = await this.transport("https://api.openai.com/v1/embeddings", { method: "POST", redirect: "error", signal,
      headers: { Authorization: `Bearer ${this.config.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: this.model, input: texts, dimensions: this.dimensions, encoding_format: "float" }),
    });
    if (!response.ok || !response.body) throw new AppError("RAG_EMBEDDING_FAILED");
    const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
    try { while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > 5000000) { await reader.cancel(); throw new AppError("RAG_EMBEDDING_FAILED"); } chunks.push(value); } }
    finally { reader.releaseLock(); }
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { data?: { index: number; embedding: unknown }[]; usage?: { total_tokens?: number } };
    if (!Array.isArray(data.data) || data.data.length !== texts.length || new Set(data.data.map((item) => item.index)).size !== texts.length || data.data.some((item) => !Number.isSafeInteger(item.index) || item.index < 0 || item.index >= texts.length)) throw new AppError("RAG_EMBEDDING_FAILED");
    const tokens = data.usage?.total_tokens ?? null;
    if (tokens !== null && (!Number.isSafeInteger(tokens) || tokens < 0)) throw new AppError("RAG_EMBEDDING_FAILED");
    return { vectors: validateVectors(data.data.sort((a, b) => a.index - b.index).map((item) => item.embedding), texts.length, this.dimensions), tokens };
  }
}
