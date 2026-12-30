import {AppError} from "../../utils/errors.ts";
import {fields,id,text,version} from "../farms/farm.validation.ts";
import {activityDate} from "../farms/activity.validation.ts";
import {seasons} from "../farms/crop.model.ts";
import {expenseCategories} from "./model.ts";
import {decimal,revenueTotal} from "./validation.ts";
function invalid():never{throw new AppError("VALIDATION_FAILED");}
export function budgetRequestId(v:unknown){if(typeof v!=="string"||!/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(v))invalid();return v.toLowerCase();}
export function assumptions(input:unknown){const d=fields(input,["expenses","expectedYield","assumedPrice"]);if(!Array.isArray(d.expenses)||d.expenses.length>7)invalid();const categories=new Set<string>();const expenses=d.expenses.map(v=>{const e=fields(v,["category","amount"]);if(!expenseCategories.some(c=>c===e.category)||categories.has(String(e.category)))invalid();categories.add(String(e.category));return {category:String(e.category),amountPaise:decimal(e.amount,2,1e12)};}).sort((a,b)=>a.category.localeCompare(b.category));
 const y=d.expectedYield===undefined?null:fields(d.expectedYield,["quantity","unit"]),p=d.assumedPrice===undefined?null:fields(d.assumedPrice,["amount","unit"]);
 for(const v of [y,p])if(v&&(typeof v.unit!=="string"||!["KG","QUINTAL","TONNE"].includes(v.unit)))invalid();if(y&&p&&y.unit!==p.unit)invalid();
 const yieldMilli=y?decimal(y.quantity,3,1e9):null,pricePaise=p?decimal(p.amount,2,1e12):null;
 if(yieldMilli!==null&&yieldMilli>0&&pricePaise!==null)revenueTotal(yieldMilli,pricePaise);
 return {expenses,yieldMilli,yieldUnit:y?String(y.unit):null,pricePaise,priceUnit:p?String(p.unit):null};}
export type Assumptions=ReturnType<typeof assumptions>;
export function budgetInput(value:unknown,edit=false){const d=fields(value,["title","from","to","assumptions",...(edit?["version"]:["requestId","farmId","cropId","cropCycleId","season"])]);const from=activityDate(d.from),to=activityDate(d.to);if(from>to||(Date.parse(to)-Date.parse(from))/86400000>1096)invalid();if(!edit&&!seasons.some(s=>s===d.season))invalid();return {data:{title:text(d.title),from,to,assumptions:assumptions(d.assumptions)},version:edit?version(d.version):null,links:edit?null:{farmId:id(d.farmId).toLowerCase(),cropId:text(d.cropId),cropCycleId:d.cropCycleId===undefined?null:id(d.cropCycleId).toLowerCase(),season:String(d.season)},requestId:edit?null:budgetRequestId(d.requestId)};}
const money=(n:bigint)=>{const v=n<0n?-n:n;return `${n<0n?"-":""}${v/100n}.${String(v%100n).padStart(2,"0")}`;};
export function hypothetical(a:Assumptions){const expense=a.expenses.length?a.expenses.reduce((s,e)=>s+BigInt(e.amountPaise),0n):null,revenue=a.yieldMilli!==null&&a.pricePaise!==null?BigInt(a.yieldMilli===0?0:revenueTotal(a.yieldMilli,a.pricePaise)):null;
 const breakEven=expense!==null&&a.yieldMilli?{numerator:(expense*1000n).toString(),denominator:String(a.yieldMilli),priceINR:money((expense*1000n+BigInt(a.yieldMilli)-1n)/BigInt(a.yieldMilli)),unit:a.yieldUnit,rounding:"CEILING_TO_PAISE"}:null;
 return {origin:"USER_DEFINED_ASSUMPTIONS",estimatedExpenseINR:expense===null?null:money(expense),hypotheticalRevenueINR:revenue===null?null:money(revenue),hypotheticalNetINR:expense===null||revenue===null?null:money(revenue-expense),breakEven,missingCategories:expenseCategories.filter(c=>!a.expenses.some(e=>e.category===c)),missing:{yield:a.yieldMilli===null,price:a.pricePaise===null,zeroYield:a.yieldMilli===0},completeness:"NOT_CERTIFIED_COMPLETE",guaranteed:false,advice:false};}
export const budgetMoney=money;
