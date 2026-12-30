import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes,randomUUID} from "node:crypto";
import {once} from "node:events";
import sharp from "sharp";
import {decimal,revenueTotal,recordInput,profitQuery} from "../src/modules/profit/validation.ts";
import {readProfitConfig} from "../src/config/profit.ts";
import {FinancialRecord,FinancialAudit} from "../src/modules/profit/model.ts";
import {CropBudget,BudgetEvent} from "../src/modules/profit/budget.model.ts";
import {MandiPrice} from "../src/modules/markets/market.model.ts";
import {createApp} from "../src/app.ts";
import {readAuthConfig} from "../src/config/auth.ts";
import {connectDatabase,disconnectDatabase,isDatabaseReady} from "../src/config/database.ts";
import {login} from "../src/modules/auth/session.service.ts";
import {UserModel} from "../src/modules/users/user.model.ts";
import {Farm,LandParcel} from "../src/modules/farms/farm.model.ts";
import {CropCycle} from "../src/modules/farms/crop.model.ts";
import {disposableMongo} from "./mongo.ts";

test("INR decimal and quantity arithmetic uses exact integers and explicit half-up rounding",()=>{
 assert.equal(decimal("0.10",2,1e12),10);assert.equal(decimal("10000000000.00",2,1e12),1e12);
 assert.equal(revenueTotal(decimal("12.345",3,1e9),decimal("25.01",2,1e12)),30875);
 assert.equal(revenueTotal(5,100),1);assert.equal(revenueTotal(15,100),2);assert.equal(revenueTotal(5,10),0);
 for(const v of [0.1,"1e2","-1","1.001","NaN","01.00","1,000",{value:"1"},"10000000000.01"])assert.throws(()=>decimal(v,2,1e12));
 assert.throws(()=>revenueTotal(1e9,1e12));assert.throws(()=>revenueTotal(0,100));
});
test("financial input boundaries prevent mass assignment, operator filters and inconsistent data",()=>{
 const d={requestId:randomUUID(),farmId:"a".repeat(24),kind:"EXPENSE",category:"SEEDS",date:"2026-12-01",amount:"1.00"};
 assert.equal(recordInput(d).data.amountPaise,100);
 for(const extra of [{owner:"forged"},{amountPaise:100},{archived:true},{date:"2026-02-30"},{date:"2999-01-01"},{category:"PAYMENT"},{quantity:"1"}])assert.throws(()=>recordInput({...d,...extra}));
 for(const q of [{kind:{$ne:null}},{archived:["true"]},{search:{$regex:".*"}},{pageSize:"51"},{from:"2026-12-20",to:"2026-12-01"}])assert.throws(()=>profitQuery(q));
 assert.throws(()=>readProfitConfig({PROFIT_STORAGE_KEY:"weak"}));assert.equal(readProfitConfig({}).storageKey,undefined);
 const shared=randomBytes(32).toString("hex");assert.throws(()=>readProfitConfig({PROFIT_STORAGE_KEY:shared.toUpperCase(),JWT_ACCESS_SECRET:shared}));
});
test("real financial CRUD, receipts, concurrency, audit rollback and authorization on isolated MongoDB",{timeout:90000},async t=>{
 const db=await disposableMongo(t,true);assert.ok(db);t.after(disconnectDatabase);await connectDatabase(db.uri);
 const key=randomBytes(32).toString("hex"),config=readAuthConfig({NODE_ENV:"test",JWT_ACCESS_SECRET:randomBytes(32).toString("hex"),OTP_HMAC_SECRET:randomBytes(32).toString("hex"),PROFIT_STORAGE_KEY:key});
 const origin="https://example.invalid",server=createApp(origin,isDatabaseReady,config).listen(0,"127.0.0.1");t.after(()=>server.close());await once(server,"listening");const address=server.address();assert.ok(address&&typeof address==="object");const base=`http://127.0.0.1:${address.port}/api/v1/profit`;
 async function account(phoneNumber:string,role:"FARMER"|"RETAILER"){const pending=await login(config,{phoneNumber,preferredLanguage:"hi"});const user=await UserModel.findOneAndUpdate({phoneNumber},{roles:[role],accountStatus:"ACTIVE",onboardingCompleted:true},{returnDocument:"after"}).orFail();const session=await login(config,{phoneNumber,preferredLanguage:"hi"});return {user,cookie:`kr_access=${session.access}`,pending:`kr_access=${pending.access}`};}
 const farmer=await account("+919876543210","FARMER"),foreign=await account("+919876543211","FARMER"),retailer=await account("+919876543212","RETAILER");
 const farm=await Farm.create({userId:farmer.user._id,requestId:randomUUID(),name:"Private accounting farm",state:"UP",district:"Meerut",village:"Village",ownershipType:"OWNED"});const parcel=await LandParcel.create({farmId:farm._id,name:"Plot",area:1,unit:"HECTARE"});const otherFarm=await Farm.create({userId:foreign.user._id,requestId:randomUUID(),name:"Other",state:"UP",district:"Meerut",village:"Village",ownershipType:"OWNED"});const otherParcel=await LandParcel.create({farmId:otherFarm._id,name:"Other",area:1,unit:"HECTARE"});
 const cycle=await CropCycle.create({owner:farmer.user._id,farmId:farm._id,parcelId:parcel._id,requestId:randomUUID(),crop:"wheat",season:"RABI",area:1,unit:"HECTARE",sowingDate:"2026-10-01",status:"HARVESTED"});
 async function call(path:string,method="GET",data?:object,status=200,cookie=farmer.cookie,csrf=true){const res=await fetch(base+path,{method,headers:{origin,cookie,...(data?{"content-type":"application/json",...(csrf?{"X-Krishiora-CSRF":"1"}:{})}:{})},...(data?{body:JSON.stringify(data)}:{})});assert.equal(res.status,status,`${method} ${path}: ${await(res.status!==status?res.clone().text():Promise.resolve(""))}`);return res;}
 await call("/records","GET",undefined,401,"");await call("/records","GET",undefined,403,retailer.cookie);await call("/records","GET",undefined,403,farmer.pending);
 const input={requestId:randomUUID(),farmId:farm.id,parcelId:parcel.id,cropCycleId:cycle.id,kind:"EXPENSE",category:"SEEDS",date:"2026-12-01",notes:"Seed bill",amount:"0.10"};
 await call("/records","POST",input,403,farmer.cookie,false);
 const creates=await Promise.all([call("/records","POST",input,201),call("/records","POST",{...input,requestId:input.requestId.toUpperCase(),farmId:input.farmId.toUpperCase(),parcelId:input.parcelId.toUpperCase(),cropCycleId:input.cropCycleId.toUpperCase()},201)]);const created=await creates[0]!.json(),duplicate=await creates[1]!.json();assert.equal(created.id,duplicate.id);assert.equal(created.amountPaise,10);assert.equal(created.cropId,"wheat");assert.equal(await FinancialRecord.countDocuments({}),1);assert.equal(await FinancialAudit.countDocuments({recordId:created.id}),1);
 await call("/records","POST",{...input,amount:"0.20"},409);await call("/records","POST",{...input,requestId:randomUUID(),parcelId:otherParcel.id},404);
 await call(`/records/${created.id}`,"GET",undefined,404,foreign.cookie);await call(`/records/${created.id}/history`,"GET",undefined,404,foreign.cookie);
 const revenue=await(await call("/records","POST",{requestId:randomUUID(),farmId:farm.id,parcelId:parcel.id,cropCycleId:cycle.id,kind:"REVENUE",category:"HARVEST_SALE",date:"2026-12-02",quantity:"12.345",quantityUnit:"KG",unitPrice:"25.01"},201)).json();assert.equal(revenue.amount,"308.75");assert.equal(revenue.quantity,"12.345");
 const update={kind:"EXPENSE",category:"LABOUR",date:"2026-12-01",amount:"20.01",notes:"Labour",version:1};
 const races=await Promise.all([fetch(base+`/records/${created.id}`,{method:"PUT",headers:{origin,cookie:farmer.cookie,"content-type":"application/json","X-Krishiora-CSRF":"1"},body:JSON.stringify(update)}),fetch(base+`/records/${created.id}`,{method:"PUT",headers:{origin,cookie:farmer.cookie,"content-type":"application/json","X-Krishiora-CSRF":"1"},body:JSON.stringify(update)})]);assert.deepEqual(races.map(r=>r.status).sort(),[200,409]);
 const original=FinancialAudit.create;FinancialAudit.create=(async()=>{throw Error("synthetic audit failure");}) as typeof FinancialAudit.create;
 try{await call(`/records/${created.id}`,"PUT",{...update,version:2,amount:"99.99"},500);}finally{FinancialAudit.create=original;}
 const unchanged=await(await call(`/records/${created.id}`)).json();assert.equal(unchanged.version,2);assert.equal(unchanged.amount,"20.01");
 await CropCycle.updateOne({_id:cycle._id},{$set:{actualYield:2,yieldUnit:"quintal"}});
 await call('/analytics','GET',undefined,401,'');await call('/analytics','GET',undefined,403,retailer.cookie);await call('/analytics','GET',undefined,403,farmer.pending);
 const statsResponse=await call('/analytics?groupBy=CROP&season=RABI');assert.equal(statsResponse.headers.get('cache-control'),'no-store');const stats=await statsResponse.json();assert.equal(stats.items[0].expenseINR,'20.01');assert.equal(stats.items[0].revenueINR,'308.75');assert.equal(stats.items[0].costPerAcreINR.decimal,'8.10');assert.equal(stats.items[0].recordedYieldKg.decimal,'200.000000');assert.equal((await(await call('/analytics','GET',undefined,200,foreign.cookie)).json()).total,0);
 await call('/analytics?owner=forged','GET',undefined,400);await call('/analytics?groupBy=CYCLE&from=2026-12-02&to=2026-12-02');
 await CropCycle.updateOne({_id:cycle._id},{$set:{archived:true}});assert.equal((await(await call('/analytics')).json()).total,0);await CropCycle.updateOne({_id:cycle._id},{$set:{archived:false}});
 const bytes=await sharp({create:{width:40,height:40,channels:3,background:"white"}}).jpeg().toBuffer();const image="data:image/jpeg;base64,"+bytes.toString("base64");
 FinancialAudit.create=(async()=>{throw Error("synthetic receipt audit failure");}) as typeof FinancialAudit.create;
 try{await call(`/records/${created.id}/receipt`,"PUT",{version:2,receipt:image},500);}finally{FinancialAudit.create=original;}
 assert.equal((await FinancialRecord.findById(created.id).orFail()).hasReceipt,false);
 await call(`/records/${created.id}/receipt`,"PUT",{version:2,receipt:"data:image/svg+xml;base64,PHN2Zz4="},400);await call(`/records/${created.id}/receipt`,"PUT",{version:2,receipt:image},404,foreign.cookie);
 await call(`/records/${created.id}/receipt`,"PUT",{version:2,receipt:image});const stored=await FinancialRecord.findById(created.id).select("+receiptCiphertext").orFail();assert.ok(stored.receiptCiphertext);assert.equal(stored.receiptCiphertext.includes(bytes.toString("base64")),false);
 const receipt=await call(`/records/${created.id}/receipt`);assert.equal(receipt.headers.get("content-type"),"image/jpeg");assert.equal(receipt.headers.get("cache-control"),"no-store");const meta=await sharp(Buffer.from(await receipt.arrayBuffer())).metadata();assert.equal(meta.exif,undefined);
 config.profit.storageKey=undefined;await call(`/records/${created.id}/receipt`,"GET",undefined,503);await call(`/records/${created.id}/receipt`,"PUT",{version:3,receipt:image},503);await call(`/records/${created.id}/receipt`,"GET",undefined,404,foreign.cookie);config.profit.storageKey=key;
 const safe=await(await call(`/records/${created.id}`)).json();assert.equal("receiptCiphertext" in safe,false);assert.equal("owner" in safe,false);assert.equal("fingerprint" in safe,false);
 const history=await(await call(`/records/${created.id}/history`)).json();assert.equal(history.items.length,3);assert.equal(JSON.stringify(history).includes("receiptCiphertext"),false);
 assert.equal((await(await call("/records?kind=REVENUE&pageSize=1")).json()).items.length,1);assert.equal((await(await call("/records?search=Labour")).json()).total,1);assert.equal((await(await call("/records", "GET",undefined,200,foreign.cookie)).json()).total,0);
 const assumed={expenses:[{category:"SEEDS",amount:"100.00"}],expectedYield:{quantity:"10",unit:"KG"},assumedPrice:{amount:"25.00",unit:"KG"}};
 const budgetData={requestId:randomUUID(),farmId:farm.id,cropId:"wheat",cropCycleId:cycle.id,season:"RABI",title:"Rabi plan",from:"2026-12-01",to:"2026-12-31",assumptions:assumed};
 await call('/budgets','POST',budgetData,403,retailer.cookie);await call('/budgets','POST',budgetData,403,farmer.cookie,false);
 const b=await(await call('/budgets','POST',budgetData,201)).json();const replay=await(await call('/budgets','POST',budgetData,201)).json();assert.equal(b.id,replay.id);assert.equal(await CropBudget.countDocuments({}),1);await call(`/budgets/${b.id}`,'GET',undefined,404,foreign.cookie);
 await MandiPrice.create({_id:'budget-market-fixture',commodity:'Wheat',variety:'Common',grade:'FAQ',state:'UP',district:'Meerut',mandi:'Fixture',minimumPrice:2000,modalPrice:2400,maximumPrice:2500,unit:'INR/QUINTAL',reportingDate:'2026-12-01',source:'data.gov.in (AGMARKNET)',ingestedAt:new Date()});
 const detail=await(await call(`/budgets/${b.id}`)).json();assert.equal(detail.actual.remainingBudgetINR,'79.99');assert.equal(detail.actual.unplannedActualExpenses[0].category,'LABOUR');assert.equal(detail.historicalMarket.items.length,1);assert.equal(detail.historicalMarket.assumedPriceAutomaticallySet,false);assert.equal(detail.assumptions.pricePaise,2500);assert.equal(detail.estimates.hypotheticalRevenueINR,'250.00');assert.equal(detail.estimates.hypotheticalNetINR,'150.00');
 await call(`/budgets/${b.id}`,'PUT',{version:1,title:'Edited',from:budgetData.from,to:budgetData.to,assumptions:assumed});await call(`/budgets/${b.id}`,'PUT',{version:1,title:'Stale',from:budgetData.from,to:budgetData.to,assumptions:assumed},409);
 const scenario={version:2,requestId:randomUUID(),cases:{WORST:{...assumed,expectedYield:{quantity:'5',unit:'KG'},assumedPrice:{amount:'10',unit:'KG'}},BASELINE:assumed,BEST:{...assumed,expectedYield:{quantity:'20',unit:'KG'}}}};
 const eventCreate=BudgetEvent.create;BudgetEvent.create=(async()=>{throw Error('synthetic budget audit failure');}) as typeof BudgetEvent.create;try{await call(`/budgets/${b.id}/scenarios`,'POST',scenario,500);}finally{BudgetEvent.create=eventCreate;}
 const [s1,s2]=await Promise.all([call(`/budgets/${b.id}/scenarios`,'POST',scenario,201),call(`/budgets/${b.id}/scenarios`,'POST',scenario,201)]);const first=await s1.json();assert.equal(first.id,(await s2.json()).id);assert.equal(first.result.cases[0].hypotheticalNetINR,'-50.00');assert.equal((await(await call(`/budgets/${b.id}/scenarios`)).json()).items.length,1);
 await call(`/budgets/${b.id}`,'PUT',{version:3,title:'Later',from:budgetData.from,to:budgetData.to,assumptions:{expenses:[]}});assert.equal((await(await call(`/budgets/${b.id}/scenarios`)).json()).items[0].result.budget.title,'Edited');await call(`/budgets/${b.id}/scenarios`,'GET',undefined,404,foreign.cookie);
 await call(`/budgets/${b.id}/archive`,'POST',{version:4});assert.equal((await(await call('/budgets')).json()).total,0);assert.equal((await(await call('/budgets?archived=true')).json()).total,1);
 await Farm.updateOne({_id:farm._id},{$set:{status:"ARCHIVED"}});await call(`/records/${created.id}`,"PUT",{...update,version:3},404);await call(`/records/${created.id}/archive`,"POST",{version:3});await call(`/records/${created.id}/receipt`,"GET",undefined,404);assert.equal((await(await call("/records?archived=true")).json()).total,1);assert.equal((await FinancialRecord.findById(created.id).select("+receiptCiphertext"))?.receiptCiphertext,undefined);
 const archived=await(await call(`/records/${created.id}`)).json();assert.equal(archived.archived,true);assert.equal(archived.version,4);
 await UserModel.updateOne({_id:farmer.user._id},{$set:{accountStatus:"SUSPENDED"}});await call("/records","GET",undefined,403);
});
