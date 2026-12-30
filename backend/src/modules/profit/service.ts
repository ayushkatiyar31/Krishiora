import { createHash } from "node:crypto";
import type { ClientSession } from "mongoose";
import { AppError } from "../../utils/errors.ts";
import { Farm,LandParcel } from "../farms/farm.model.ts";
import { CropCycle,CropMaster } from "../farms/crop.model.ts";
import { transaction } from "../farms/farm.repository.ts";
import { id } from "../farms/farm.validation.ts";
import { encrypt,decrypt } from "../saathi/privacy.ts";
import { cleanCard } from "../farms/records.validation.ts";
import { FinancialRecord,FinancialAudit } from "./model.ts";
import { recordInput,profitQuery } from "./validation.ts";
type Row=InstanceType<typeof FinancialRecord>;
const fixed=(v:number,scale:number)=>{const n=BigInt(v),factor=10n**BigInt(scale);return `${n/factor}.${String(n%factor).padStart(scale,"0")}`;};
export function financialView(r:Row){return {id:r.id as string,farmId:String(r.farmId),parcelId:r.parcelId?String(r.parcelId):null,cropCycleId:r.cropCycleId?String(r.cropCycleId):null,cropId:r.cropId??null,kind:r.kind,category:r.category,date:r.date,notes:r.notes,currency:"INR",amount:fixed(r.amountPaise,2),amountPaise:r.amountPaise,quantity:r.quantityMilli==null?null:fixed(r.quantityMilli,3),quantityUnit:r.quantityUnit,unitPrice:r.unitPricePaise==null?null:fixed(r.unitPricePaise,2),hasReceipt:r.hasReceipt,version:r.version,archived:r.archived,createdAt:r.createdAt,updatedAt:r.updatedAt};}
async function owned(owner:string,recordId:string,s?:ClientSession){const row=await FinancialRecord.findOne({_id:id(recordId),owner}).session(s??null);if(!row)throw new AppError("PROFIT_NOT_FOUND");return row;}
async function parents(owner:string,links:Pick<Row,"farmId"|"parcelId"|"cropCycleId"|"cropId">,s:ClientSession,active=true){
 const farm=await Farm.updateOne({_id:links.farmId,userId:owner,...(active?{status:"ACTIVE"}:{})},{$currentDate:{updatedAt:true}},{session:s});if(!farm.matchedCount)throw new AppError("PROFIT_NOT_FOUND");
 if(links.parcelId){const parcel=await LandParcel.updateOne({_id:links.parcelId,farmId:links.farmId,...(active?{status:"ACTIVE"}:{})},{$currentDate:{updatedAt:true}},{session:s});if(!parcel.matchedCount)throw new AppError("PROFIT_NOT_FOUND");}
 if(links.cropCycleId){if(!links.parcelId)throw new AppError("VALIDATION_FAILED");const cycle=await CropCycle.findOne({_id:links.cropCycleId,owner,farmId:links.farmId,parcelId:links.parcelId,...(active?{archived:false}:{})}).session(s);if(!cycle||(links.cropId&&cycle.crop!==links.cropId))throw new AppError("PROFIT_NOT_FOUND");await CropCycle.updateOne({_id:cycle._id},{$currentDate:{updatedAt:true}},{session:s});return cycle.crop;}
 if(links.cropId&&!await CropMaster.exists({_id:links.cropId}).session(s))throw new AppError("PROFIT_NOT_FOUND");return links.cropId as string|null;
}
async function event(owner:string,row:Row,action:"CREATE"|"UPDATE"|"RECEIPT"|"ARCHIVE",before:ReturnType<typeof financialView>|null,s:ClientSession){await FinancialAudit.create([{owner,recordId:row._id,version:row.version,action,before,after:financialView(row),at:new Date()}],{session:s});}
export async function listFinancial(owner:string,input:unknown){const q=profitQuery(input),where={...q.filter,owner};const [rows,total]=await Promise.all([FinancialRecord.find(where).sort({date:-1,_id:-1}).skip((q.page-1)*q.pageSize).limit(q.pageSize).maxTimeMS(5000),FinancialRecord.countDocuments(where).maxTimeMS(5000)]);return {items:rows.map(financialView),total,page:q.page,pageSize:q.pageSize,more:q.page*q.pageSize<total};}
export async function readFinancial(owner:string,recordId:string){return financialView(await owned(owner,recordId));}
export async function saveFinancial(owner:string,input:unknown,recordId?:string){const parsed=recordInput(input,Boolean(recordId));const fingerprint=createHash("sha256").update(JSON.stringify({data:parsed.data,links:parsed.links})).digest("hex");
 return transaction(owner,async s=>{
  if(!recordId){const prior=await FinancialRecord.findOne({owner,requestId:parsed.requestId}).select("+fingerprint").session(s);if(prior){if(prior.fingerprint!==fingerprint)throw new AppError("PROFIT_CONFLICT");return financialView(prior);}}
  const row=recordId?await owned(owner,recordId,s):new FinancialRecord({owner,...parsed.links,requestId:parsed.requestId,fingerprint,...parsed.data});
  if(recordId&&(row.archived||row.version!==parsed.version||row.kind!==parsed.data.kind))throw new AppError("PROFIT_CONFLICT");
  const crop=await parents(owner,row,s);if(!recordId)row.cropId=crop;
  const before=recordId?financialView(row):null;if(recordId){row.set(parsed.data);row.version++;}await row.save({session:s});await event(owner,row,recordId?"UPDATE":"CREATE",before,s);return financialView(row);
 });
}
export async function archiveFinancial(owner:string,recordId:string,expected:number){return transaction(owner,async s=>{const row=await owned(owner,recordId,s);if(row.version!==expected||row.archived)throw new AppError("PROFIT_CONFLICT");await parents(owner,row,s,false);const before=financialView(row);row.archived=true;row.version++;row.hasReceipt=false;row.receiptCiphertext=undefined;row.markModified("receiptCiphertext");await row.save({session:s});await event(owner,row,"ARCHIVE",before,s);return financialView(row);});}
export async function changeReceipt(owner:string,recordId:string,expected:number,input:unknown,key?:string){
 const initial=await owned(owner,recordId);if(initial.archived||initial.version!==expected)throw new AppError("PROFIT_CONFLICT");let normalized:Buffer|null=null;if(input!==null){if(!key)throw new AppError("PROFIT_RECEIPTS_UNAVAILABLE");try{normalized=await cleanCard(input);}catch{throw new AppError("PROFIT_INVALID_RECEIPT");}}
 return transaction(owner,async s=>{const row=await owned(owner,recordId,s);if(row.version!==expected||row.archived)throw new AppError("PROFIT_CONFLICT");await parents(owner,row,s);const before=financialView(row);row.receiptCiphertext=normalized?encrypt(normalized.toString("base64"),key!,`profit:${owner}:${row.id}`):undefined;row.markModified("receiptCiphertext");row.hasReceipt=normalized!==null;row.version++;await row.save({session:s});await event(owner,row,"RECEIPT",before,s);return financialView(row);});
}
export async function receipt(owner:string,recordId:string,key?:string){const row=await FinancialRecord.findOne({_id:id(recordId),owner,archived:false}).select("+receiptCiphertext");if(!row?.hasReceipt||!row.receiptCiphertext)throw new AppError("PROFIT_NOT_FOUND");if(!key)throw new AppError("PROFIT_RECEIPTS_UNAVAILABLE");try{return Buffer.from(decrypt(row.receiptCiphertext,key,`profit:${owner}:${row.id}`),"base64");}catch{throw new AppError("PROFIT_RECEIPTS_UNAVAILABLE");}}
export async function financialHistory(owner:string,recordId:string,page:number){await owned(owner,recordId);const rows=await FinancialAudit.find({owner,recordId}).select("-owner -_id -recordId").sort({version:-1}).skip((page-1)*20).limit(21).lean();return {items:rows.slice(0,20),page,more:rows.length>20};}
