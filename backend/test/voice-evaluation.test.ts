import test from "node:test";
import assert from "node:assert/strict";
import { wordErrors, acousticMetrics, fraction, latency } from "./voice-evaluation/metrics.ts";
import { runVoiceEvaluation } from "./voice-evaluation/runner.ts";
import { scenarios, realSpeechManifest } from "./voice-evaluation/dataset.ts";
test("voice metrics preserve numeric/Unicode differences and never turn fixtures into measured speech accuracy", () => {
  assert.equal(wordErrors("Soil pH 6.5", "soil pH 5.6").edits, 1);
  assert.equal(wordErrors("मेरे खेत", "मेरे खेत के रिकॉर्ड").wer, 1);
  assert.equal(wordErrors("Wheat record", "wheat").wer, .5);
  assert.equal(wordErrors("", "invented words").wer, null);
  assert.equal(wordErrors("मेरे farm records।", "मेरे farm records").edits, 0);
  assert.equal(wordErrors("pH 6.5", "pH 6.5?").edits, 0);
  assert.equal(fraction(0, 0).ratio, null); assert.equal(latency([]).p95Ms, null); assert.throws(() => fraction(2, 1));
  const fixture = { licensed: true, consented: true, humanReviewed: true, realSpeech: false, liveRecognition: false, reference: "one two", hypothesis: "one two" };
  assert.equal(acousticMetrics([fixture]).wordErrorRate, null);
  assert.equal(acousticMetrics([{ ...fixture, realSpeech: true, liveRecognition: true, hypothesis: "one" }]).wordErrorRate, .5);
  assert.equal(acousticMetrics([]).pronunciationMeanOpinionScore, null);
  assert.equal(realSpeechManifest.entries.length, 0); assert.equal(realSpeechManifest.releaseApproved, false);
  assert.equal(scenarios.length, 15); assert.deepEqual([...new Set(scenarios.map((s) => s.language))].sort(), ["en", "hi", "hi-en"]);
});
test("live voice evaluation is rejected before any infrastructure access", async (t) => {
  await assert.rejects(runVoiceEvaluation(t, { live: true }), /no live STT adapter/);
});
test("repeatable complete voice workflows, security and physical TTL cleanup on disposable MongoDB", { timeout: 120000 }, async (t) => {
  const report = await runVoiceEvaluation(t);
  assert.equal(report.allPassed, true, report.rows.filter((r) => !r.passed).map((r) => r.id).join(", "));
  assert.equal(report.workflow.total, 15); assert.equal(report.fixtureTranscriptAgreement.total, 14);
  assert.equal(report.completedJourneyLatency.samples, 11);
  assert.equal(report.synthesisInputWarningsPreserved.ratio, 1);
  assert.ok(report.physicalCleanupMs !== null); assert.equal(report.acoustic.wordErrorRate, null); assert.equal(report.liveProvidersInvoked, false);
});
