import test from "node:test";
import assert from "node:assert/strict";
import { evaluateDemand, integrationSummary, validateDemandEvaluationArgs } from "./demand-evaluation.ts";
test("repeatable controlled Demand evaluation keeps software results separate from live accuracy",()=>{
 const r=evaluateDemand();assert.equal(r.allPassed,true,JSON.stringify(r.cases.filter(c=>!c.passed)));assert.equal(r.total,19);assert.equal(r.metrics.length,21);assert.equal(r.liveForecastMAE,null);assert.equal(r.rangeCalibration,null);assert.equal(r.productionReleaseApproved,false);
 const replay=evaluateDemand();assert.equal(replay.datasetSha256,r.datasetSha256);assert.deepEqual(replay.metrics,r.metrics);
});
test("evaluation cannot count missing, failed or skipped integrations as verified or accept live arguments",()=>{
 validateDemandEvaluationArgs([]);for(const a of [["--live"],[".env"],["mongodb://localhost"],["--report"]])assert.throws(()=>validateDemandEvaluationArgs(a));
 const tap="# tests 2\n# pass 2\n# fail 0\n# skipped 0\n";assert.equal(integrationSummary(tap,0).verified,true);assert.equal(integrationSummary(tap,1).verified,false);assert.equal(integrationSummary("",0).verified,false);assert.equal(integrationSummary(tap.replace("# skipped 0","# skipped 1"),0).verified,false);assert.equal(integrationSummary(tap.replace("# fail 0","# fail 1"),0).verified,false);
});
