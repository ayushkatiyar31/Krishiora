import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { runVoiceEvaluation } from "./runner.ts";
import { realSpeechManifest } from "./dataset.ts";
if (process.argv.length > 2) throw Error("This evaluation accepts no live mode, environment files, audio URLs or database arguments");
test("controlled voice evaluation report", { timeout: 120000 }, async (t) => {
  const report = await runVoiceEvaluation(t);
  const directory = new URL("../../../.local-checks/voice-evaluation/", import.meta.url);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL("fixture-report.json", directory), JSON.stringify(report, null, 2));
  await writeFile(new URL("real-speech-manifest.json", directory), JSON.stringify(realSpeechManifest, null, 2));
  console.info(JSON.stringify({ report: ".local-checks/voice-evaluation/fixture-report.json", workflow: report.workflow, security: report.security, acoustic: report.acoustic }));
  assert.equal(report.allPassed, true, report.rows.filter((r) => !r.passed).map((r) => r.id).join(", "));
});
