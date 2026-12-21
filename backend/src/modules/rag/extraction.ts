import { Worker } from "node:worker_threads";
import { AppError } from "../../utils/errors.ts";
import { refusal } from "../saathi/safety.ts";
export type Page = { page: number; text: string };
export function normalizedText(text: string) { return text.normalize("NFKC").replace(/\p{Cf}/gu, "").replace(/\s+/gu, " ").trim(); }
export function sourceSafety(text: string): "GENERAL" | "EXPERT_ONLY" {
  const normalized = normalizedText(text);
  if (refusal(normalized, "en")?.status === "REFUSED" || /<script|<iframe|javascript:/i.test(normalized)) throw new AppError("RAG_UNSAFE_DOCUMENT");
  return refusal(normalized, "en") || /seed\s*rate|spacing|planting\s*density|sowing\s*depth|irrigation|बुवाई|बीज\s*दर|सिंचाई|\p{N}\s*(?:kg|mg|ml|lit[er]|gram|ppm|%|किलो|ग्राम|लीटर)|\b(?:apply|spray|mix|administer|purchase|buy|must|should)\b|(?:^|[.!?।]\s+)(?:use|plant|sow|irrigate|feed|add|harvest)\b|डालें|मिलाएँ|छिड़कें|खरीदें/iu.test(normalized) ? "EXPERT_ONLY" : "GENERAL";
}
export async function extract(bytes: Buffer, mime: "text/plain" | "application/pdf"): Promise<Page[]> {
  if (mime === "text/plain") {
    let text: string; try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { throw new AppError("RAG_EXTRACTION_FAILED"); }
    if (text.startsWith("%PDF-") || text.includes("\0") || text.length > 128000) throw new AppError("RAG_EXTRACTION_FAILED");
    if (!normalizedText(text)) throw new AppError("RAG_EXTRACTION_FAILED");
    return [{ page: 1, text }];
  }
  if (bytes.subarray(0, 5).toString() !== "%PDF-") throw new AppError("RAG_EXTRACTION_FAILED");
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url.endsWith(".ts") ? "./pdf-worker.ts" : "./pdf-worker.js", import.meta.url), {
      workerData: bytes, resourceLimits: { maxOldGenerationSizeMb: 128, maxYoungGenerationSizeMb: 16, stackSizeMb: 4 }, stdout: true, stderr: true,
    });
    worker.stdout.resume(); worker.stderr.resume();
    const timer = setTimeout(() => { void worker.terminate(); reject(new AppError("RAG_EXTRACTION_FAILED")); }, 10000);
    const fail = () => { clearTimeout(timer); void worker.terminate(); reject(new AppError("RAG_EXTRACTION_FAILED")); };
    worker.once("error", fail);
    worker.once("exit", (code) => { if (code !== 0) fail(); });
    worker.once("message", (data: { pages?: Page[] }) => {
      clearTimeout(timer); void worker.terminate();
      if (!Array.isArray(data.pages) || !data.pages.some((page) => normalizedText(page.text))) reject(new AppError("RAG_EXTRACTION_FAILED"));
      else resolve(data.pages);
    });
  });
}
export function chunkPages(pages: Page[], maxChunks = 128) {
  const chunks: { ordinal: number; text: string; page: number; start: number; end: number }[] = [];
  for (const page of pages) {
    const chars = Array.from(normalizedText(page.text)); let start = 0;
    while (start < chars.length) {
      let end = Math.min(chars.length, start + 1000);
      if (end < chars.length) {
        for (let position = end; position > start + 650; position--) if (chars[position] === " ") { end = position; break; }
      }
      const text = chars.slice(start, end).join("").trim();
      if (text) chunks.push({ ordinal: chunks.length, text, page: page.page, start, end });
      if (chunks.length > maxChunks) throw new AppError("RAG_DOCUMENT_TOO_LARGE");
      if (end === chars.length) break;
      start = end - 150;
    }
  }
  if (!chunks.length) throw new AppError("RAG_EXTRACTION_FAILED");
  return chunks;
}
