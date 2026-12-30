import test from "node:test";
import assert from "node:assert/strict";
import {assumptions,hypothetical,budgetInput} from "../src/modules/profit/budget.validation.ts";
test("budget assumptions preserve exact costs, hypothetical income, losses and ceiling break-even",()=>{
 const a=assumptions({expenses:[{category:"SEEDS",amount:"20.01"}],expectedYield:{quantity:"200",unit:"KG"},assumedPrice:{amount:"0.10",unit:"KG"}}),r=hypothetical(a);assert.equal(r.estimatedExpenseINR,"20.01");assert.equal(r.hypotheticalRevenueINR,"20.00");assert.equal(r.hypotheticalNetINR,"-0.01");assert.equal(r.breakEven?.priceINR,"0.11");assert.equal(r.guaranteed,false);
 assert.equal(hypothetical(assumptions({expenses:[]})).estimatedExpenseINR,null);assert.equal(hypothetical(assumptions({expenses:[{category:"SEEDS",amount:"0"}]})).hypotheticalRevenueINR,null);
 const zero=hypothetical(assumptions({expenses:[{category:"SEEDS",amount:"100"}],expectedYield:{quantity:"0",unit:"KG"},assumedPrice:{amount:"25",unit:"KG"}}));assert.equal(zero.hypotheticalNetINR,"-100.00");assert.equal(zero.breakEven,null);
});
test("budgets reject fabricated totals, incompatible price units, duplicate categories and invalid dates",()=>{
 for(const a of [{expenses:[{category:"SEEDS",amount:"1"},{category:"SEEDS",amount:"2"}]},{expenses:[],expectedYield:{quantity:"10",unit:"KG"},assumedPrice:{amount:"2",unit:"TONNE"}},{expenses:[],expectedYield:{quantity:"-1",unit:"KG"}},{expenses:[],hypotheticalRevenue:"100"}])assert.throws(()=>assumptions(a));
 assert.throws(()=>budgetInput({owner:"forged"}));assert.throws(()=>budgetInput({title:"Budget",from:"2026-02-30",to:"2026-03-01",assumptions:{expenses:[]}}));
});
