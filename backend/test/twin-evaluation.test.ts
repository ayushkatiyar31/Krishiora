import test from "node:test";
import assert from "node:assert/strict";
import { assertEvaluationArgs, evaluateTwin, parseIntegrationResult } from "./twin-evaluation/evaluate.ts";
import { conditionCases, simulationCases, fieldValidationManifest } from "./twin-evaluation/dataset.ts";

test("versioned Twin evaluation covers missing, stale, conflicting and hypothetical scenarios with honest denominators", () => {
  const report = evaluateTwin();
  assert.equal(report.allPassed, true, report.rows.filter(r => !r.passed).map(r => r.id).join(","));
  assert.equal(report.conditions.total, conditionCases.length); assert.equal(report.simulations.total, simulationCases.length);
  assert.equal(report.conditions.passed, 14); assert.equal(report.simulations.passed, 9); assert.equal(report.security.passed, 2); assert.equal(report.cornerChecks, 216);
  assert.equal(new Set(report.rows.map(r => r.id)).size, report.rows.length);
  assert.equal(report.agronomic.independentlyReviewedFieldCases, 0); assert.equal(report.agronomic.yieldPredictionAccuracy, null); assert.equal(report.agronomic.waterDemandAccuracy, null); assert.equal(report.agronomic.intervalCalibration, null); assert.equal(report.agronomic.productionPredictiveReleaseApproved, false);
  assert.equal(fieldValidationManifest.releaseApproved, false); assert.ok(fieldValidationManifest.required.length > 5);
});
test("Twin evaluator output is repeatable apart from explicit runtime metadata", () => {
  const a = evaluateTwin(), b = evaluateTwin();
  assert.equal(a.datasetSha256, b.datasetSha256);
  assert.deepEqual(a.rows.map(r => [r.id, r.category, r.passed, r.failure]), b.rows.map(r => [r.id, r.category, r.passed, r.failure]));
  assert.deepEqual(a.agronomic, b.agronomic);
});
test("evaluation CLI arguments fail closed before any infrastructure or external action", () => {
  assert.doesNotThrow(() => assertEvaluationArgs([]));
  for (const args of [["--live"], ["mongodb://production.invalid/app"], ["--env-file=.env"], ["https://example.invalid"]]) assert.throws(() => assertEvaluationArgs(args));
});
test("isolated integration result parser rejects skips, missing summaries and nonzero exits", () => {
  const clean = "TAP version 13\n# tests 35\n# pass 35\n# fail 0\n# skipped 0\n";
  assert.equal(parseIntegrationResult(clean, 0).verified, true);
  assert.equal(parseIntegrationResult(clean, 1).verified, false);
  assert.equal(parseIntegrationResult(clean.replace("# skipped 0", "# skipped 1"), 0).verified, false);
  assert.equal(parseIntegrationResult("# tests 0\n# pass 0\n# fail 0\n# skipped 0", 0).verified, false);
  assert.equal(parseIntegrationResult("No tests executed", 0).verified, false);
});
