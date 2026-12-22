import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { runCropHealthEvaluation } from "./runner.ts";
import { expertImageManifest } from "./dataset.ts";
if (process.argv.slice(2).length) throw Error("Only controlled offline fixtures are supported; live crop-health evaluation remains disabled");
test("repeatable crop-health evaluation with isolated MongoDB", { timeout: 240000 }, async (t) => {
  const report = await runCropHealthEvaluation(t);
  const folder = new URL("../../../.local-checks/crop-health-evaluation/", import.meta.url); await mkdir(folder, { recursive: true });
  await writeFile(new URL("fixture-report.json", folder), JSON.stringify(report, null, 2) + "\n", "utf8");
  await writeFile(new URL("expert-image-manifest.json", folder), JSON.stringify(expertImageManifest, null, 2) + "\n", "utf8");
  console.info("CROP_HEALTH_EVALUATION_REPORT", fileURLToPath(new URL("fixture-report.json", folder)));
  console.info(JSON.stringify({ mode: report.mode, gates: report.gates, assessment: report.assessment, diagnostic: report.diagnostic, retrieval: report.retrieval, citations: report.citations, latency: report.latency, usage: report.usage }));
  assert.equal(report.gates.allPassed, true, JSON.stringify(report.cases.filter((r) => !r.passed)));
});
