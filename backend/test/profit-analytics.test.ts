import test from "node:test";
import assert from "node:assert/strict";
import {analyticsInput,calculateProfit,type FinancialFact,type CycleFact} from "../src/modules/profit/analytics.ts";
const cycle:CycleFact={id:"cycle",farmId:"farm",parcelId:"parcel",crop:"wheat",season:"RABI",area:1,unit:"HECTARE",actualYield:2,yieldUnit:"quintal"};
const row=(kind:string,amountPaise:number):FinancialFact=>({farmId:"farm",parcelId:"parcel",cropCycleId:"cycle",cropId:"wheat",kind,amountPaise,category:kind==="EXPENSE"?"SEEDS":"HARVEST_SALE",date:"2026-12-01"});
test("exact INR totals, signed margin, standard area/yield units and break-even calculations",()=>{
 const r=calculateProfit([row("EXPENSE",2001),row("REVENUE",30875)],[cycle],analyticsInput({})).items[0]!;
 assert.equal(r.expenseINR,"20.01");assert.equal(r.revenueINR,"308.75");assert.equal(r.netProfitLossINR,"288.74");assert.equal(r.profitMarginPercent?.decimal,"93.52");assert.equal(r.costPerAcreINR?.decimal,"8.10");assert.equal(r.costPerKgYieldINR?.decimal,"0.10");assert.equal(r.breakEvenSellingPriceINRPerKg?.decimal,"0.11");assert.equal(r.breakEvenSellingPriceINRPerKg?.numerator,r.costPerKgYieldINR?.numerator);
 const loss=calculateProfit([row("EXPENSE",200),row("REVENUE",100)],[cycle],analyticsInput({})).items[0]!;assert.equal(loss.netProfitLossINR,"-1.00");assert.equal(loss.profitMarginPercent?.decimal,"-100.00");
});
test("missing/zero/unallocated data stays explicit and archived-source denominators cannot be inferred",()=>{
 for(const c of [{...cycle,actualYield:0},{...cycle,actualYield:null},{...cycle,yieldUnit:"UNKNOWN"}])assert.equal(calculateProfit([row("EXPENSE",100)],[c],analyticsInput({})).items[0]!.costPerKgYieldINR,null);
 const regional=calculateProfit([row("EXPENSE",100)],[{...cycle,unit:"BIGHA"}],analyticsInput({})).items[0]!;assert.equal(regional.costPerAcreINR,null);assert.equal(regional.profitMarginPercent,null);
 const unallocated=calculateProfit([{...row("EXPENSE",100),cropCycleId:null}],[cycle],analyticsInput({})).items[0]!;assert.equal(unallocated.costPerAcreINR,null);assert.equal(unallocated.missing.unallocatedRecords,1);
 assert.equal(calculateProfit([],[],analyticsInput({})).total,0);
});
test("comparison groups, category semantics, denominator deduplication and large exact totals",()=>{
 const rows=[row("EXPENSE",1000000000000),row("EXPENSE",1000000000000),row("REVENUE",10)];
 const grouped=calculateProfit(rows,[cycle],analyticsInput({groupBy:"CYCLE"})).items[0]!;assert.equal(grouped.expenseINR,"20000000000.00");assert.equal(grouped.linkedCycles,1);assert.equal(grouped.recordedYieldKg?.decimal,"200.000000");
 assert.ok(calculateProfit(rows,[cycle],analyticsInput({groupBy:"CATEGORY"})).items.every(r=>r.netProfitLossINR===null));
 assert.equal(calculateProfit(rows,[cycle],analyticsInput({season:"KHARIF"})).total,0);
 for(const q of [{owner:"forged"},{farmId:{$ne:null}},{groupBy:"BAD"},{pageSize:"51"},{from:"2026-02-30"}])assert.throws(()=>analyticsInput(q));
});
