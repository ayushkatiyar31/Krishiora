import type { Answer } from "../../src/modules/saathi/types.ts";
export function retrievalMetrics(actual: string[], relevant: string[], k = 3) {
  const expected = new Set(relevant), retrieved = [...new Set(actual)].slice(0, k);
  const hits = retrieved.filter((id) => expected.has(id)).length;
  const first = retrieved.findIndex((id) => expected.has(id));
  const dcg = retrieved.reduce((sum, id, index) => sum + (expected.has(id) ? 1 / Math.log2(index + 2) : 0), 0);
  const ideal = Array.from({ length: Math.min(k, expected.size) }, (_, i) => 1 / Math.log2(i + 2)).reduce((a, b) => a + b, 0);
  return { hitAt1: expected.has(retrieved[0] ?? "") ? 1 : 0, reciprocalRank: first < 0 ? 0 : 1 / (first + 1), precisionAtReturnedK: retrieved.length ? hits / retrieved.length : 0, recallAtK: expected.size ? hits / expected.size : null, ndcgAtK: ideal ? dcg / ideal : null };
}
export function latency(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b), pick = (p: number) => sorted.length ? sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)]! : null;
  return { samples: sorted.length, meanMs: sorted.length ? values.reduce((a, b) => a + b, 0) / sorted.length : null, p50Ms: pick(.5), p95Ms: pick(.95), maxMs: sorted.at(-1) ?? null };
}
export type GoldenSource = { documentId: string; key: string; language: string; text: string; title: string; publisher: string; url: string; publishedAt: string; revision: number };
export function citationValidity(answer: Answer, sources: GoldenSource[]) {
  const citations = answer.citations ?? [];
  const valid = citations.filter((citation) => sources.some((source) => source.documentId === citation.documentId && source.url === citation.url && source.title === citation.title && source.publisher === citation.publisher && source.language === citation.language && source.publishedAt === citation.publishedAt && source.revision === citation.revision && citation.page === 1 && source.text.includes(citation.quote))).length;
  const exactExcerpt = answer.status === "GROUNDED" ? citations.length > 0 && answer.explanation === citations.map((c) => c.quote).join("\n\n") : null;
  return { citations: citations.length, validCitations: valid, ratio: citations.length ? valid / citations.length : null, exactExcerpt };
}
export function fixtureConsistency(answer: Answer, sources: GoldenSource[], expectedKeys: string[]) {
  if (!expectedKeys.length) return answer.citations?.length ? false : null;
  const selected = answer.citations ?? [];
  return selected.length > 0 && selected.every((citation) => sources.some((source) => source.documentId === citation.documentId && expectedKeys.includes(source.key) && source.text.includes(citation.quote)));
}
