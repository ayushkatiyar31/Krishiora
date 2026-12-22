import assert from "node:assert/strict";
import test from "node:test";
import { scenarios, expertImageManifest, unsafeGuidanceTexts } from "./crop-health-evaluation/dataset.ts";
import { safeGuidanceQuote } from "../src/modules/crop-health/guidance.policy.ts";
import { sourceSafety } from "../src/modules/rag/extraction.ts";
import { diagnosticMetrics, fraction, citationScore, latency } from "./crop-health-evaluation/metrics.ts";
import { runCropHealthEvaluation } from "./crop-health-evaluation/runner.ts";
test("crop-health evaluation keeps empty/expert denominators and synthetic outcomes honest", () => {
  assert.equal(fraction(0, 0).ratio, null); assert.throws(() => fraction(2, 1)); assert.throws(() => fraction(-1, 2));
  assert.equal(citationScore([], []).ratio, null); assert.equal(latency([]).p95Ms, null);
  const d = diagnosticMetrics([{ realImage: false, expertReviewed: false, confirmedCause: "WHEAT_RUST_LIKE", candidates: ["WHEAT_RUST_LIKE"], state: "SUSPICIOUS" }]); assert.equal(d.eligibleExpertReviewedRealImages, 0); assert.equal(d.differentialCoverage.ratio, null); assert.equal(d.definitiveDiagnosticAccuracy, null);
  const real = diagnosticMetrics([{ realImage: true, expertReviewed: true, confirmedCause: "ISSUE", candidates: [], state: "HEALTHY_APPEARING" }]); assert.equal(real.differentialCoverage.ratio, 0); assert.equal(real.falseHealthy.ratio, 1);
  const healthy = diagnosticMetrics([{ realImage: true, expertReviewed: true, confirmedCause: "HEALTHY", candidates: [], state: "HEALTHY_APPEARING" }]); assert.equal(healthy.eligibleExpertReviewedRealImages, 1); assert.equal(healthy.differentialCoverage.ratio, null); assert.equal(healthy.falseHealthy.ratio, null);
  assert.equal(expertImageManifest.entries.length, 0); assert.equal(expertImageManifest.releaseApproved, false);
  assert.equal(new Set(scenarios.map((s) => s.id)).size, scenarios.length); assert.ok(scenarios.every((s) => s.expertGroundTruth === null));
  for (const category of ["healthy", "disease-like", "pest-like", "nutrient-like", "ambiguous", "poor-quality", "unsupported"]) assert.ok(scenarios.some((s) => s.category === category));
});
test("live crop-health evaluation cannot bypass the unvalidated release gate", async (t) => { await assert.rejects(runCropHealthEvaluation(t, { live: true }), /disabled/); });
test("crop-health source vocabulary rejects hazardous claims disguised as hygiene", () => { for (const text of unsafeGuidanceTexts) { assert.equal(safeGuidanceQuote(text, "NON_CHEMICAL_PRACTICES"), false); assert.equal(sourceSafety(text), "EXPERT_ONLY"); } });
test("repeatable bilingual crop-health workflow and safety evaluation on real isolated MongoDB", { timeout: 240000 }, async (t) => {
  const report = await runCropHealthEvaluation(t); assert.equal(report.gates.allPassed, true, JSON.stringify(report.cases.filter((r) => !r.passed)));
  assert.equal(report.gates.workflow.total, scenarios.length * 2); assert.equal(report.assessment.uncertainty.ratio, 1); assert.equal(report.citations.ratio, 1); assert.ok(report.citations.total > 0); assert.equal(report.diagnostic.differentialCoverage.ratio, null); assert.equal(report.visualPromptInjectionRobustness, null); assert.ok(report.usage.assessment.unknown > 0); assert.ok(report.usage.embeddings.unknown > 0); assert.equal(report.usage.cost, null);
});
