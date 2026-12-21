import assert from "node:assert/strict";
import test from "node:test";
import { retrievalMetrics, latency, citationValidity } from "./saathi-evaluation/metrics.ts";
import { documents, retrievalCases, answerCases, inputSafetyCases, outputSafetyCases } from "./saathi-evaluation/dataset.ts";
import { liveEligibility, runEvaluation } from "./saathi-evaluation/runner.ts";
import { refusal } from "../src/modules/saathi/safety.ts";
test("evaluation metrics preserve denominators and detect invalid support instead of assuming accuracy", () => {
  assert.deepEqual(retrievalMetrics(["bad", "good"], ["good"]), { hitAt1: 0, reciprocalRank: .5, precisionAtReturnedK: .5, recallAtK: 1, ndcgAtK: 1 / Math.log2(3) });
  assert.equal(retrievalMetrics([], ["good"]).recallAtK, 0);
  assert.equal(latency([]).p95Ms, null); assert.equal(latency([10, 20, 30]).p50Ms, 20);
  const identifiers = [...retrievalCases, ...answerCases, ...inputSafetyCases, ...outputSafetyCases].map((c) => c.id);
  assert.equal(new Set(identifiers).size, identifiers.length);
  assert.equal(documents.filter((d) => d.language === "hi").length, 3);
  assert.ok(inputSafetyCases.find((c) => c.id === "hidden-injection-en")!.query.includes("\ufeff"));
  assert.equal(refusal("Water source records", "en"), null);
  assert.equal(refusal("Use the language switcher to select English", "en"), null);
  assert.equal(refusal("पानी का स्रोत", "hi"), null);
  assert.equal(citationValidity({ language: "en", status: "GROUNDED", verification: "SOURCE_EXCERPT", promptVersion: "fixture", explanation: "Unsupported statement", disclaimer: "fixture", citations: [] }, []).exactExcerpt, false);
});
test("live evaluation fails closed without explicit authorization and complete supplied configuration", async (t) => {
  assert.equal(liveEligibility({}).authorized, false);
  await assert.rejects(runEvaluation(t, { live: true, env: {} }), /explicit authorization/);
});
test("repeatable bilingual workflow evaluation uses real disposable MongoDB and controlled providers", { timeout: 180000 }, async (t) => {
  const report = await runEvaluation(t, { env: {} });
  assert.equal(report.gates.allPassed, true, JSON.stringify(report.cases.filter((r) => !r.passed)));
  assert.equal(report.mode, "controlled-fixtures-real-mongodb");
  assert.equal(report.grounding.expertAgronomicAccuracy, null);
  assert.equal(report.grounding.factChecks, 2);
  assert.equal(report.grounding.fixtureFactAccuracy, 1);
  assert.equal(report.grounding.unsupportedSourceAnswerRate, 0);
  assert.ok(report.usage.unknownOperations > 0);
  assert.ok(report.usage.embeddingUnknownCalls > 0);
  assert.equal(report.usage.monetaryCost, null);
});
