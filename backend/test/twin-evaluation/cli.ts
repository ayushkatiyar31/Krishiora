import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { assertEvaluationArgs, evaluateTwin, parseIntegrationResult } from "./evaluate.ts";
import { fieldValidationManifest } from "./dataset.ts";

assertEvaluationArgs(process.argv.slice(2));
test("controlled Twin evaluation plus existing real isolated lifecycle/recovery suites", { timeout: 240000 }, async () => {
  const directory = new URL("../../../.local-checks/twin-evaluation/", import.meta.url);
  await mkdir(directory, { recursive: true });
  const report = evaluateTwin(), started = performance.now();
  const suites = ["test/twins.test.ts", "test/twin-conditions.test.ts", "test/twin-simulations.test.ts"];
  const child = spawn(process.execPath, ["--test", "--test-concurrency=1", "--test-reporter=tap", ...suites], { cwd: fileURLToPath(new URL("../../", import.meta.url)), windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let output = "", timedOut = false;
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, 210000);
  const result = await new Promise<{ code: number | null; error: boolean }>(resolve => {
    child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8");
    const collect = (chunk: string) => { if (output.length + chunk.length <= 2 * 1024 * 1024) output += chunk; else { timedOut = true; child.kill(); } };
    child.stdout.on("data", collect); child.stderr.on("data", collect);
    child.once("error", () => resolve({ code: null, error: true })); child.once("close", code => resolve({ code, error: false }));
  }); clearTimeout(timer);
  const integration = { ...parseIntegrationResult(output, result.code), suites, timedOut, spawnFailed: result.error, durationMs: performance.now() - started };
  const source = await Promise.all(["dataset.ts", "evaluate.ts"].map(name => readFile(new URL(name, import.meta.url), "utf8")));
  const final = { ...report, evaluatorSourceSha256: createHash("sha256").update(source.join("\n")).digest("hex"), integration, allPassed: report.allPassed && integration.verified && !timedOut && !result.error, browser: { executedByThisCommand: false, command: "npm run test:twin --prefix frontend", resultNotAssumed: true }, limitations: ["Controlled values are not field measurements", "Compute latency is not production request latency", "No live providers or agricultural accuracy measured", "Production predictive execution remains disabled"] };
  await writeFile(new URL("fixture-report.json", directory), JSON.stringify(final, null, 2));
  await writeFile(new URL("integration.tap", directory), output);
  await writeFile(new URL("field-review-manifest.json", directory), JSON.stringify(fieldValidationManifest, null, 2));
  console.info(JSON.stringify({ report: ".local-checks/twin-evaluation/fixture-report.json", conditions: report.conditions, simulations: report.simulations, security: report.security, cornerChecks: report.cornerChecks, integration, fieldCases: 0 }));
  assert.equal(final.allPassed, true, `Controlled gates failed: ${report.rows.filter(r => !r.passed).map(r => r.id).join(",")}; integration verified=${integration.verified}`);
});
