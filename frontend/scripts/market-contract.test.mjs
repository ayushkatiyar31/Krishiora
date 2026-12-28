import test from "node:test";
import assert from "node:assert/strict";
import { validMarketResponse } from "../src/services/market-contract.ts";
test("market client accepts explicit disabled states without weakening historical list checks",()=>{
 assert.equal(validMarketResponse("markets/forecast/capabilities",{available:false,productionValidated:false,maxHorizonDays:7}),true);
 assert.equal(validMarketResponse("markets/forecast?asOf=2026-01-01",{status:"DISABLED_UNVALIDATED",forecast:null}),true);
 assert.equal(validMarketResponse("markets/planning?farmId=x",{status:"DISABLED_UNVALIDATED",planning:null}),true);
 assert.equal(validMarketResponse("markets/history/trends",{items:[]}),true);
 assert.equal(validMarketResponse("markets/analytics",{status:"ok"}),false);
 assert.equal(validMarketResponse("markets/forecast/capabilities",{available:true,productionValidated:true,maxHorizonDays:7}),false);
});
test("experimental response validation rejects invalid ranges and false certainty",()=>{
 const f={status:"EXPERIMENTAL_ONLY",forecast:{uncertainty:"HIGH",confidenceLevel:null,guarantees:false,points:[{date:"2026-01-01",estimate:100,lower:90,upper:110}],backtest:{evaluation:[{horizonDays:1,samples:10,mae:1,rmse:1}]}}};
 assert.equal(validMarketResponse("markets/forecast",f),true);
 for(const overrides of [{guarantees:true},{confidenceLevel:0.95},{uncertainty:"LOW"},{points:[{date:"2026-01-01",estimate:100,lower:110,upper:90}]},{points:[{date:"bad",estimate:NaN,lower:null,upper:null}]}])assert.equal(validMarketResponse("markets/forecast",{...f,forecast:{...f.forecast,...overrides}}),false);
 assert.equal(validMarketResponse("markets/planning",{status:"HYPOTHETICAL_COMPARISON_ONLY",farmContext:{contextReadAt:"2026-01-01",parcels:[]},comparisons:[{...f,forecast:{...f.forecast,guarantees:true}}]}),false);
});
