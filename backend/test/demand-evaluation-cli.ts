import test from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import {evaluateDemand,integrationSummary,validateDemandEvaluationArgs} from "./demand-evaluation.ts";
validateDemandEvaluationArgs(process.argv.slice(2));
test("controlled Demand evaluation and actual isolated market/reliability integrations",{timeout:240000},async()=>{
 const directory=new URL("../../.local-checks/demand-evaluation/",import.meta.url);await mkdir(directory,{recursive:true});const report=evaluateDemand();
 const suites=["test/market-analytics.test.ts","test/market-forecast.test.ts","test/markets.test.ts","test/reliability.test.ts"];
 const started=performance.now(),child=spawn(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap",...suites],{cwd:fileURLToPath(new URL("../",import.meta.url)),windowsHide:true,stdio:["ignore","pipe","pipe"]});
 let output="",timedOut=false,overflow=false;const timer=setTimeout(()=>{timedOut=true;child.kill();},180000);
 const result=await new Promise<{code:number|null;spawnFailed:boolean}>(resolve=>{const collect=(chunk:string)=>{if(output.length+chunk.length>2*1024*1024){overflow=true;child.kill();}else output+=chunk;};child.stdout.setEncoding("utf8");child.stderr.setEncoding("utf8");child.stdout.on("data",collect);child.stderr.on("data",collect);child.once("error",()=>resolve({code:null,spawnFailed:true}));child.once("close",code=>resolve({code,spawnFailed:false}));});clearTimeout(timer);
 const integration={...integrationSummary(output,result.code),...result,timedOut,overflow,durationMs:performance.now()-started,suites};
 const source=await readFile(new URL("demand-evaluation.ts",import.meta.url),"utf8");const allPassed=report.allPassed&&integration.verified&&!timedOut&&!overflow&&!result.spawnFailed;
 await writeFile(new URL("report.json",directory),JSON.stringify({...report,evaluatorSourceSha256:createHash("sha256").update(source).digest("hex"),integration,allPassed,browser:{executed:false,command:"npm run test:demand --prefix frontend",resultNotAssumed:true},limitations:["Controlled synthetic records only","No live provider or independent market accuracy measured","Error envelopes are not calibrated confidence bounds","Production forecasting remains disabled"]},null,2));await writeFile(new URL("integration.tap",directory),output);
 console.info(JSON.stringify({passed:report.passed,total:report.total,integration,report:".local-checks/demand-evaluation/report.json"}));assert.equal(allPassed,true,JSON.stringify(report.cases.filter(c=>!c.passed)));
});
