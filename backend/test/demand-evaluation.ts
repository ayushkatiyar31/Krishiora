import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { analyticsFilters, calculateMarketAnalytics, type Observation } from "../src/modules/markets/analytics.service.ts";
import { experimentalForecast, type Model, type PricePoint } from "../src/modules/markets/forecast.engine.ts";
import { standardizeMarketUnit } from "../src/modules/markets/history.service.ts";
import { readMarketForecastConfig } from "../src/config/market-forecast.ts";
import { forecastCapabilities } from "../src/modules/markets/forecast.service.ts";

const version="demand-controlled-1", now=Date.parse("2026-12-28T12:00:00Z");
const linear:PricePoint[]=Array.from({length:80},(_,i)=>{const date=new Date(Date.parse("2026-08-01")+i*86400000).toISOString().slice(0,10);return {date,price:100+i,availableAt:`${date}T12:00:00Z`};});
const end=linear.at(-1)!.date;
const q=()=>analyticsFilters({dateFrom:"2026-12-01",dateTo:"2026-12-03"});
const row=(date:string,price:number,extra:Partial<Observation>={}):Observation=>({commodity:"Wheat",variety:"Common",grade:"FAQ",state:"UP",district:"Meerut",mandi:"A",source:"data.gov.in (AGMARKNET)",unit:"INR/QUINTAL",reportingDate:date,modalPrice:price,ingestedAt:new Date(now),...extra});
export function evaluateDemand(){
 const cases:{id:string;passed:boolean;durationMs:number;failureCode:string|null}[]=[];
 const metrics:{model:Model;horizon:number;samples:number;mae:number|null;rmse:number|null}[]=[];
 const gate=(id:string,run:()=>void)=>{const started=performance.now();try{run();cases.push({id,passed:true,durationMs:performance.now()-started,failureCode:null});}catch{cases.push({id,passed:false,durationMs:performance.now()-started,failureCode:"ASSERTION_FAILED"});}};
 gate("empty-no-demand",()=>{const r=calculateMarketAnalytics([],q(),now);assert.equal(r.total,0);assert.equal(r.demand,null);assert.equal(r.forecast,false);});
 gate("missing-day-no-interpolation",()=>{const s=calculateMarketAnalytics([row("2026-12-01",100),row("2026-12-03",120)],q(),now).items[0]!;assert.equal(s.points.length,2);assert.equal(s.coverage.missingCalendarDays,1);assert.equal(s.dailyLogReturnSampleStdDev,null);});
 gate("duplicate-day-suppressed",()=>{const s=calculateMarketAnalytics([row("2026-12-01",100),row("2026-12-01",200),row("2026-12-03",120)],q(),now).items[0]!;assert.equal(s.points.length,1);assert.equal(s.coverage.ambiguousDays,1);});
 gate("inconsistent-unit-isolated",()=>{const r=calculateMarketAnalytics([row("2026-12-01",100),row("2026-12-02",1,{unit:"INR/KG"})],q(),now);assert.equal(r.rejectedRecords,1);assert.equal(r.items[0]!.points.length,1);assert.equal(standardizeMarketUnit(1,"KG","PRICE"),100);assert.equal(standardizeMarketUnit(10,"QUINTAL","ARRIVALS"),1);});
 gate("stale-source-not-refreshed-by-ingestion",()=>assert.equal(calculateMarketAnalytics([row("2026-12-01",100)],q(),now).items[0]!.freshness,"HISTORICAL"));
 gate("regional-same-date-and-grade",()=>{const r=calculateMarketAnalytics([row("2026-12-01",100),row("2026-12-01",120,{mandi:"B"}),row("2026-12-02",500,{mandi:"C"}),row("2026-12-01",500,{grade:"Other",mandi:"D"})],q(),now);assert.equal(r.regionalDifferences.length,1);assert.equal(r.regionalDifferences[0]!.difference,20);});
 gate("reported-arrivals-not-demand",()=>{const r=calculateMarketAnalytics([row("2026-12-01",100,{arrivalsTonnes:0}),row("2026-12-02",100,{arrivalsTonnes:2}),row("2026-12-03",100)],q(),now);assert.equal(r.items[0]!.arrivals.recordedTonnes,2);assert.equal(r.items[0]!.arrivals.status,"PARTIAL");assert.equal(r.items[0]!.arrivals.firstToLastChangePercent,null);assert.equal(r.demand,null);});
 gate("seasonal-independent-years",()=>{const s=calculateMarketAnalytics([row("2025-12-01",100),row("2026-12-01",200)],analyticsFilters({dateFrom:"2025-12-01",dateTo:"2026-12-03"}),now).items[0]!;assert.equal(s.seasonality[11]!.observedYears,2);assert.equal(s.seasonality[11]!.meanOfYearMonthlyMeans,150);assert.equal(s.yearOverYear.matchedMeanPriceChangePercent,100);});
 gate("single-year-insufficient-seasonality",()=>assert.equal(calculateMarketAnalytics([row("2026-12-01",100)],q(),now).items[0]!.seasonality[11]!.meanOfYearMonthlyMeans,null));
 gate("valid-outlier-retained-not-hidden",()=>{const s=calculateMarketAnalytics([row("2026-12-01",100),row("2026-12-02",1000000)],q(),now).items[0]!;assert.equal(s.points[1]!.price,1000000);assert.equal(s.priceChangePercent,999900);});
 for(const model of ["LAST_OBSERVED","MEAN_7","WEEKDAY_28"] as const)gate(`linear-reference-${model}`,()=>{
  const r=experimentalForecast(linear,end,7,model);
  for(const e of r.backtest.evaluation){const expected=model==="LAST_OBSERVED"?e.horizonDays:model==="MEAN_7"?e.horizonDays+3:17.5;assert.equal(e.samples,53-e.horizonDays);assert.equal(e.mae,expected);assert.equal(e.rmse,expected);const p=r.points[e.horizonDays-1]!;assert.equal(p.lower,Math.max(0,p.estimate!-expected));assert.equal(p.upper,p.estimate!+expected);metrics.push({model,horizon:e.horizonDays,samples:e.samples,mae:e.mae,rmse:e.rmse});}
  assert.equal(r.confidenceLevel,null);assert.equal(r.uncertainty,"HIGH");assert.equal(r.guarantees,false);
 });
 gate("future-holdout-poison-does-not-change-origin",()=>{const base=experimentalForecast(linear.slice(0,50),linear[49]!.date,7,"MEAN_7"),poison=experimentalForecast(linear.map((p,i)=>i>=50?{...p,price:1e9}:p),linear[49]!.date,7,"MEAN_7");assert.deepEqual(poison.points,base.points);assert.deepEqual(poison.backtest,base.backtest);});
 gate("ingestion-fenced-at-each-origin",()=>{const r=experimentalForecast(linear.map(p=>({...p,availableAt:`${end}T12:00:00Z`})),end,7,"LAST_OBSERVED");assert.equal(r.points[0]!.estimate,179);assert.ok(r.backtest.evaluation.every(e=>e.samples===0&&e.mae===null&&e.rmse===null));});
 gate("insufficient-history-and-ranges",()=>{const r=experimentalForecast(linear.slice(0,28),linear[27]!.date,7,"LAST_OBSERVED");assert.equal(r.points[0]!.estimate,127);assert.equal(r.points[0]!.lower,null);assert.equal(experimentalForecast(linear.slice(0,27),linear[26]!.date,7,"LAST_OBSERVED").points[0]!.estimate,null);});
 gate("forecast-duplicates-and-invalid-outliers",()=>{const r=experimentalForecast([...linear,linear[79]!,{...linear[78]!,price:Infinity},{...linear[78]!,price:1e10}],end,7,"LAST_OBSERVED");assert.equal(r.points[0]!.estimate,null);assert.equal(r.coverage.ambiguousDates,1);assert.equal(r.coverage.rejectedRecords,2);});
 gate("valid-price-spike-widens-unvalidated-envelope",()=>{const r=experimentalForecast(linear.map((p,i)=>i===79?{...p,price:1000000}:p),end,1,"LAST_OBSERVED");assert.equal(r.points[0]!.estimate,1000000);assert.ok(r.backtest.evaluation[0]!.rmse!>10000);assert.equal(r.uncertainty,"HIGH");assert.equal(r.guarantees,false);assert.ok(Number.isFinite(r.points[0]!.upper));});
 gate("production-hard-gates",()=>{assert.throws(()=>readMarketForecastConfig({NODE_ENV:"production",MARKET_FORECASTS_ENABLED:"true"}));assert.equal(readMarketForecastConfig({}).enabled,false);assert.equal(forecastCapabilities({enabled:true,production:true}).available,false);});
 return {version,generatedAt:new Date().toISOString(),fixtureClock:new Date(now).toISOString(),datasetSha256:createHash("sha256").update(JSON.stringify({version,linear,ids:cases.map(c=>c.id)})).digest("hex"),cases,metrics,passed:cases.filter(c=>c.passed).length,total:cases.length,allPassed:cases.every(c=>c.passed),independentLiveMarketCases:0,liveForecastMAE:null,liveForecastRMSE:null,rangeCalibration:null,productionReleaseApproved:false};
}
export function validateDemandEvaluationArgs(args:string[]){if(args.length)throw Error("Controlled evaluation accepts no live, database or environment arguments");}
export function integrationSummary(output:string,exitCode:number|null){const count=(name:string)=>{const m=new RegExp(`^# ${name} (\\d+)\\s*$`,"m").exec(output);return m?Number(m[1]):null;};const tests=count("tests"),pass=count("pass"),fail=count("fail"),skipped=count("skipped");return {tests,pass,fail,skipped,exitCode,verified:exitCode===0&&tests!==null&&tests>0&&pass===tests&&fail===0&&skipped===0};}
