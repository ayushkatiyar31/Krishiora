import { AppError } from "../../utils/errors.ts";
import { fields,id,text,version } from "../farms/farm.validation.ts";
import { activityDate,indiaToday } from "../farms/activity.validation.ts";
import { expenseCategories } from "./model.ts";
function invalid():never{throw new AppError("VALIDATION_FAILED");}
export function decimal(value:unknown,scale:number,max:number):number {
 if(typeof value!=="string"||!new RegExp(`^(0|[1-9]\\d{0,12})(\\.\\d{1,${scale}})?$`).test(value))invalid();
 const [whole,fraction=""]=value.split(".");const result=BigInt(whole!)*10n**BigInt(scale)+BigInt(fraction.padEnd(scale,"0"));if(result>BigInt(max))invalid();return Number(result);
}
export function revenueTotal(quantityMilli:number,pricePaise:number){if(!Number.isSafeInteger(quantityMilli)||quantityMilli<1||quantityMilli>1e9||!Number.isSafeInteger(pricePaise)||pricePaise<0||pricePaise>1e12)invalid();const result=(BigInt(quantityMilli)*BigInt(pricePaise)+500n)/1000n;if(result>1000000000000n)invalid();return Number(result);}
export function recordInput(input:unknown,edit=false){
 const d=fields(input,["kind","category","date","notes","amount","quantity","quantityUnit","unitPrice",...(edit?["version"]:["requestId","farmId","parcelId","cropCycleId","cropId"])]);
 if(d.kind!=="EXPENSE"&&d.kind!=="REVENUE")invalid();const date=activityDate(d.date);if(date>indiaToday())invalid();
 let quantityMilli:number|null=null,quantityUnit:"KG"|"QUINTAL"|"TONNE"|null=null,unitPricePaise:number|null=null,amountPaise:number;
 if(d.kind==="EXPENSE"){if(!expenseCategories.some(c=>c===d.category)||[d.quantity,d.quantityUnit,d.unitPrice].some(v=>v!==undefined))invalid();amountPaise=decimal(d.amount,2,1e12);}
 else{if(d.category!=="HARVEST_SALE"||d.amount!==undefined||(typeof d.quantityUnit!=="string"||!["KG","QUINTAL","TONNE"].includes(d.quantityUnit)))invalid();quantityMilli=decimal(d.quantity,3,1e9);quantityUnit=d.quantityUnit as "KG"|"QUINTAL"|"TONNE";unitPricePaise=decimal(d.unitPrice,2,1e12);amountPaise=revenueTotal(quantityMilli,unitPricePaise);}
 if(!edit&&(typeof d.requestId!=="string"||! /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(d.requestId)))invalid();
 return {data:{kind:d.kind,category:d.category as string,date,notes:text(d.notes,1000,true),amountPaise,quantityMilli,quantityUnit,unitPricePaise},version:edit?version(d.version):null,
  links:edit?null:{farmId:id(d.farmId).toLowerCase(),parcelId:d.parcelId===undefined?null:id(d.parcelId).toLowerCase(),cropCycleId:d.cropCycleId===undefined?null:id(d.cropCycleId).toLowerCase(),cropId:d.cropId===undefined?null:text(d.cropId,100)},requestId:edit?null:(d.requestId as string).toLowerCase()};
}
export function profitQuery(input:unknown){const d=fields(input,["page","pageSize","farmId","parcelId","cropCycleId","cropId","kind","category","from","to","search","archived"]);const filter:Record<string,unknown>={archived:d.archived==="true"};if(d.archived!==undefined&&(typeof d.archived!=="string"||! ["true","false"].includes(d.archived)))invalid();
 for(const k of ["farmId","parcelId","cropCycleId"] as const)if(d[k]!==undefined)filter[k]=id(d[k]);if(d.cropId!==undefined)filter.cropId=text(d.cropId,100);
 if(d.kind!==undefined){if(typeof d.kind!=="string"||!["EXPENSE","REVENUE"].includes(d.kind))invalid();filter.kind=d.kind;}
 if(d.category!==undefined){if(![...expenseCategories,"HARVEST_SALE"].includes(d.category as typeof expenseCategories[number]))invalid();filter.category=d.category;}
 const from=d.from===undefined?undefined:activityDate(d.from),to=d.to===undefined?undefined:activityDate(d.to);if(from&&to&&from>to)invalid();if(from||to)filter.date={...(from?{$gte:from}:{}),...(to?{$lte:to}:{})};
 if(d.search!==undefined){const search=text(d.search,100).replace(/[.*+?^${}()|[\]\\]/g,"\\$&");filter.notes={$regex:search,$options:"i"};}
 const page=d.page??"1",size=d.pageSize??"20";if(typeof page!=="string"||!/^\d{1,4}$/.test(page)||Number(page)<1||typeof size!=="string"||!/^\d{1,2}$/.test(size)||Number(size)<1||Number(size)>50)invalid();return {filter,page:Number(page),pageSize:Number(size)};
}
