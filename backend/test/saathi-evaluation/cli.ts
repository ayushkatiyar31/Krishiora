import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { runEvaluation } from "./runner.ts";
const args = process.argv.slice(2);
if (args.some((arg) => arg !== "--live")) throw Error("Supported option: --live; default evaluation never uses live providers");
const live = args.includes("--live");
test(`Saathi bilingual evaluation (${live ? "authorized live" : "controlled fixtures"})`, { timeout: live ? 600000 : 180000 }, async (t) => {
  const report = await runEvaluation(t, { live });
  const folder = new URL("../../../.local-checks/saathi-evaluation/", import.meta.url);
  await mkdir(folder, { recursive: true });
  const path = new URL(live ? "live-report.json" : "fixture-report.json", folder);
  await writeFile(path, JSON.stringify(report, null, 2) + "\n", "utf8");
  console.info("SAATHI_EVALUATION_REPORT", fileURLToPath(path));
  console.info(JSON.stringify({ mode: report.mode, gates: report.gates, retrieval: report.retrieval, grounding: report.grounding, latency: report.latency, usage: report.usage }));
  assert.equal(report.gates.allPassed, true, JSON.stringify(report.cases.filter((row) => !row.passed)));
});
