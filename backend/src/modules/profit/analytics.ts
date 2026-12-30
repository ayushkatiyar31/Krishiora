import mongoose from "mongoose";
import { AppError,databaseError } from "../../utils/errors.ts";
import { fields,id,text } from "../farms/farm.validation.ts";
import { activityDate } from "../farms/activity.validation.ts";
import { FinancialRecord } from "./model.ts";
import { Farm,LandParcel } from "../farms/farm.model.ts";
import { CropCycle,seasons } from "../farms/crop.model.ts";
type Rational={n:bigint;d:bigint};
function reduced(n:bigint,d:bigint):Rational{let a=n<0n?-n:n,b=d;while(b){const r=a%b;a=b;b=r;}return {n:n/(a||1n),d:d/(a||1n)};}
const add=(a:Rational,b:Rational):Rational=>reduced(a.n*b.d+b.n*a.d,a.d*b.d);
function number(value:number):Rational {if(!Number.isFinite(value)||value<0)throw new AppError("VALIDATION_FAILED");const [mantissa,exp="0"]=String(value).split("e");const [whole,fraction=""]=mantissa!.split(".");let n=BigInt(whole!+fraction),d=10n**BigInt(fraction.length);if(Number(exp)>0)n*=10n**BigInt(exp);else d*=10n**BigInt(-Number(exp));return {n,d};}
const money=(n:bigint)=>{const sign=n<0n?"-":"",v=n<0n?-n:n;return `${sign}${v/100n}.${String(v%100n).padStart(2,"0")}`;};
function ratio(n:bigint,d:bigint,scale=2,ceiling=false){if(d<=0n)return null;const negative=n<0n,v=negative?-n:n,factor=10n**BigInt(scale),rounded=ceiling?(v*factor+d-1n)/d:(v*factor*2n+d)/(2n*d);return {decimal:`${negative&&rounded?"-":""}${rounded/factor}.${String(rounded%factor).padStart(scale,"0")}`,numerator:n.toString(),denominator:d.toString(),rounding:ceiling?"CEILING":"HALF_AWAY_FROM_ZERO"};}
export type FinancialFact={farmId:string;parcelId:string|null;cropCycleId:string|null;cropId:string|null;kind:string;category:string;date:string;amountPaise:number};
export type CycleFact={id:string;farmId:string;parcelId:string;crop:string;season:string;area:number;unit:string;actualYield?:number|null;yieldUnit?:string|null};
export function analyticsInput(input:unknown){const q=fields(input,["farmId","cropId","cropCycleId","season","from","to","groupBy","page","pageSize"]);const groupBy=q.groupBy??"CROP";if(typeof groupBy!=="string"||!["CROP","CYCLE","FARM","SEASON","CATEGORY","MONTH"].includes(groupBy))throw new AppError("VALIDATION_FAILED");if(q.season!==undefined&&!seasons.some(s=>s===q.season))throw new AppError("VALIDATION_FAILED");const from=q.from===undefined?null:activityDate(q.from),to=q.to===undefined?null:activityDate(q.to);if(from&&to&&from>to)throw new AppError("VALIDATION_FAILED");const page=q.page??"1",size=q.pageSize??"20";if(typeof page!=="string"||!/^\d{1,4}$/.test(page)||Number(page)<1||typeof size!=="string"||!/^\d{1,2}$/.test(size)||Number(size)<1||Number(size)>50)throw new AppError("VALIDATION_FAILED");return {groupBy,from,to,season:q.season as string|undefined,farmId:q.farmId===undefined?null:id(q.farmId),cropId:q.cropId===undefined?null:text(q.cropId),cropCycleId:q.cropCycleId===undefined?null:id(q.cropCycleId),page:Number(page),pageSize:Number(size)};}
export function calculateProfit(facts:FinancialFact[],cycles:CycleFact[],q:ReturnType<typeof analyticsInput>){
 const catalog=new Map(cycles.map(c=>[c.id,c]));const groups=new Map<string,FinancialFact[]>();
 for(const r of facts){if(!Number.isSafeInteger(r.amountPaise)||r.amountPaise<0||r.amountPaise>1e12)throw new AppError("VALIDATION_FAILED");const c=r.cropCycleId?catalog.get(r.cropCycleId):undefined;if(q.season&&c?.season!==q.season)continue;const key=q.groupBy==="FARM"?r.farmId:q.groupBy==="CYCLE"?r.cropCycleId:q.groupBy==="SEASON"?c?.season:q.groupBy==="MONTH"?r.date.slice(0,7):q.groupBy==="CATEGORY"?r.kind==="EXPENSE"?r.category:"REVENUE":r.cropId;const label=key??"UNALLOCATED";const rows=groups.get(label)??[];rows.push(r);groups.set(label,rows);}
 const all=[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([key,rows])=>{
  let expenses=0n,revenue=0n;for(const r of rows)if(r.kind==="EXPENSE")expenses+=BigInt(r.amountPaise);else if(r.kind==="REVENUE")revenue+=BigInt(r.amountPaise);else throw new AppError("VALIDATION_FAILED");
  const ids=[...new Set(rows.map(r=>r.cropCycleId).filter((s):s is string=>Boolean(s)))];const linked=ids.map(i=>catalog.get(i));
  let acres:Rational={n:0n,d:1n},kg:Rational={n:0n,d:1n};let areaComplete=rows.every(r=>r.cropCycleId!==null)&&linked.length>0,yieldComplete=areaComplete;
  for(const c of linked){if(!c){areaComplete=false;yieldComplete=false;continue;}const a=number(c.area);if(c.unit==="ACRE")acres=add(acres,a);else if(c.unit==="HECTARE")acres=add(acres,{n:a.n*100000000000n,d:a.d*40468564224n});else areaComplete=false;
   if(c.actualYield==null||!c.yieldUnit||!["kg","quintal","tonne"].includes(c.yieldUnit))yieldComplete=false;else {const y=number(c.actualYield);kg=add(kg,{n:y.n*BigInt(c.yieldUnit==="kg"?1:c.yieldUnit==="quintal"?100:1000),d:y.d});}}
  const categoryView=q.groupBy==="CATEGORY",net=revenue-expenses,hasExpenses=rows.some(r=>r.kind==="EXPENSE");
  return {key,recordCount:rows.length,expenseINR:money(expenses),revenueINR:money(revenue),netProfitLossINR:categoryView?null:money(net),profitMarginPercent:categoryView?null:ratio(net*100n,revenue),
   costPerAcreINR:!categoryView&&hasExpenses&&areaComplete?ratio(expenses*acres.d,100n*acres.n):null,costPerKgYieldINR:!categoryView&&hasExpenses&&yieldComplete?ratio(expenses*kg.d,100n*kg.n):null,breakEvenSellingPriceINRPerKg:!categoryView&&hasExpenses&&yieldComplete?ratio(expenses*kg.d,100n*kg.n,2,true):null,
   linkedCycles:ids.length,areaAcres:areaComplete?ratio(acres.n,acres.d,6):null,recordedYieldKg:yieldComplete?ratio(kg.n,kg.d,6):null,
   missing:{expenseRecords:!hasExpenses,revenueRecords:!rows.some(r=>r.kind==="REVENUE"),area:!areaComplete,recordedYield:!yieldComplete,zeroRevenue:revenue===0n,zeroYield:yieldComplete&&kg.n===0n,zeroArea:areaComplete&&acres.n===0n,unallocatedRecords:rows.filter(r=>!r.cropCycleId).length},status:"RECORDED_TRANSACTIONS_ONLY"};
 });
 return {items:all.slice((q.page-1)*q.pageSize,q.page*q.pageSize),total:all.length,page:q.page,pageSize:q.pageSize,more:q.page*q.pageSize<all.length,groupBy:q.groupBy,period:{from:q.from,to:q.to},currency:"INR",generatedAt:new Date().toISOString(),basis:"FILTERED_RECORDED_EXPENSES_OVER_FULL_LINKED_CYCLE_AREA_AND_ACTUAL_YIELD",allocation:"UNLINKED_COSTS_NOT_APPORTIONED",completeness:"NOT_CERTIFIED_COMPLETE",yieldBasis:"ACTUAL_RECORDED_YIELD_NOT_SALES_QUANTITY",advice:false,guaranteedReturns:false};
}
export async function profitAnalytics(owner:string,input:unknown){const q=analyticsInput(input);try{return await mongoose.connection.transaction(async session=>{
 const farms=await Farm.find({userId:owner,status:"ACTIVE",...(q.farmId?{_id:q.farmId}:{})},"_id").limit(1001).maxTimeMS(5000).session(session).lean();
 const farmIds=farms.map(f=>f._id);const parcels=await LandParcel.find({farmId:{$in:farmIds},status:"ACTIVE"},"_id farmId").limit(5001).maxTimeMS(5000).session(session).lean();
 const cropRows=await CropCycle.find({owner,farmId:{$in:farmIds},parcelId:{$in:parcels.map(p=>p._id)},archived:false},"farmId parcelId crop season area unit actualYield yieldUnit").limit(5001).maxTimeMS(5000).session(session).lean();
 if(farms.length>1000||parcels.length>5000||cropRows.length>5000)throw new AppError("VALIDATION_FAILED");
 const cycleMap=new Map(cropRows.map(c=>[String(c._id),c])),parcelMap=new Map(parcels.map(p=>[String(p._id),String(p.farmId)]));
 const rows=await FinancialRecord.find({owner,archived:false,farmId:{$in:farmIds},...(q.cropId?{cropId:q.cropId}:{}),...(q.cropCycleId?{cropCycleId:q.cropCycleId}:{}),...((q.from||q.to)?{date:{...(q.from?{$gte:q.from}:{}),...(q.to?{$lte:q.to}:{})}}:{})},"farmId parcelId cropCycleId cropId kind category date amountPaise").limit(10001).maxTimeMS(5000).session(session).lean();
 if(rows.length>10000)throw new AppError("VALIDATION_FAILED");
 const eligible=rows.filter(r=>{if(r.parcelId&&parcelMap.get(String(r.parcelId))!==String(r.farmId))return false;if(!r.cropCycleId)return true;const c=cycleMap.get(String(r.cropCycleId));return c&&String(c.farmId)===String(r.farmId)&&String(c.parcelId)===String(r.parcelId)&&c.crop===r.cropId;});
 return {...calculateProfit(eligible.map(r=>({farmId:String(r.farmId),parcelId:r.parcelId?String(r.parcelId):null,cropCycleId:r.cropCycleId?String(r.cropCycleId):null,cropId:r.cropId??null,kind:r.kind,category:r.category,date:r.date,amountPaise:r.amountPaise})),cropRows.map(c=>({id:String(c._id),farmId:String(c.farmId),parcelId:String(c.parcelId),crop:c.crop,season:c.season,area:c.area,unit:c.unit,actualYield:c.actualYield,yieldUnit:c.yieldUnit})),q),excludedParentRecords:rows.length-eligible.length};
 },{readConcern:{level:"snapshot"},readPreference:"primary"});}catch(e){throw databaseError(e);}}
