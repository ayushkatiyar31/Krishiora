export { latency } from "../saathi-evaluation/metrics.ts";
export { fraction } from "../crop-health-evaluation/metrics.ts";
function words(text: string) { return text.normalize("NFC").toLowerCase().split(/\s+/u).map((w) => w.replace(/^[.,!?;:।]+|[.,!?;:।]+$/gu, "")).filter(Boolean); }
export function wordErrors(reference: string, hypothesis: string) {
  const a = words(reference), b = words(hypothesis); let previous = b.map((_v, i) => i + 1); previous.unshift(0);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next.push(Math.min(next[j - 1]! + 1, previous[j]! + 1, previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))); previous = next; }
  return { referenceWords: a.length, edits: previous[b.length]!, wer: a.length ? previous[b.length]! / a.length : null };
}
export function acousticMetrics(rows: { licensed: boolean; consented: boolean; humanReviewed: boolean; realSpeech: boolean; liveRecognition: boolean; reference: string; hypothesis: string }[]) {
  const eligible = rows.filter((r) => r.licensed && r.consented && r.humanReviewed && r.realSpeech && r.liveRecognition);
  const scored = eligible.map((r) => wordErrors(r.reference, r.hypothesis));
  const denominator = scored.reduce((n, r) => n + r.referenceWords, 0), errors = scored.reduce((n, r) => n + r.edits, 0);
  return { eligibleRealRecordings: eligible.length, referenceWords: denominator, wordErrorRate: denominator ? errors / denominator : null, pronunciationMeanOpinionScore: null, acousticWarningFidelity: null, criticalVocabularyAccuracy: null, reason: "Synthetic tones and scripted transcripts do not establish recognition, pronunciation or acoustic warning accuracy. Independent real-speech and listening review is required." };
}
