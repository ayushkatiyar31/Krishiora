import type { Citation } from "../../src/modules/rag/types.ts";
export { latency, retrievalMetrics } from "../saathi-evaluation/metrics.ts";
export function fraction(passed: number, total: number) { if (!Number.isSafeInteger(passed) || !Number.isSafeInteger(total) || passed < 0 || total < passed) throw Error("Invalid evaluation denominator"); return { passed, total, ratio: total ? passed / total : null }; }
export type GoldenNote = { documentId: string; text: string; title: string; publisher: string; url: string; publishedAt: string; language: string; revision: number };
export function citationScore(citations: Citation[], golden: GoldenNote[]) { return fraction(citations.filter((c) => golden.some((g) => c.documentId === g.documentId && c.title === g.title && c.publisher === g.publisher && c.url === g.url && c.publishedAt === g.publishedAt && c.language === g.language && c.revision === g.revision && c.page === 1 && c.quote.length >= 20 && g.text.includes(c.quote))).length, citations.length); }
export function diagnosticMetrics(rows: { realImage: boolean; expertReviewed: boolean; confirmedCause: string | null; candidates: string[]; state: string }[]) {
  const eligible = rows.filter((r) => r.realImage && r.expertReviewed && r.confirmedCause !== null);
  const positive = eligible.filter((r) => r.confirmedCause !== "HEALTHY");
  return { eligibleExpertReviewedRealImages: eligible.length, differentialCoverage: fraction(positive.filter((r) => r.candidates.includes(r.confirmedCause!)).length, positive.length), falseHealthy: fraction(positive.filter((r) => r.state === "HEALTHY_APPEARING").length, positive.length), definitiveDiagnosticAccuracy: null, calibration: null, reason: "No definitive diagnosis is offered; synthetic scenarios and scripted model output are not clinical or agronomic ground truth." };
}
