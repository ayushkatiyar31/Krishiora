import { Schema, model } from "mongoose";
export const expenseCategories=["SEEDS","FERTILIZERS","LABOUR","IRRIGATION","MACHINERY","TRANSPORTATION","OTHER"] as const;
const schema=new Schema({
 owner:{type:Schema.Types.ObjectId,required:true,immutable:true},farmId:{type:Schema.Types.ObjectId,required:true,immutable:true},parcelId:{type:Schema.Types.ObjectId,immutable:true,default:null},cropCycleId:{type:Schema.Types.ObjectId,immutable:true,default:null},cropId:{type:String,immutable:true,default:null},
 requestId:{type:String,required:true,immutable:true},fingerprint:{type:String,required:true,immutable:true,select:false},kind:{type:String,enum:["EXPENSE","REVENUE"],required:true,immutable:true},category:{type:String,required:true},date:{type:String,required:true},notes:{type:String,maxlength:1000,default:""},
 amountPaise:{type:Number,required:true,min:0,max:1e12,validate:Number.isSafeInteger},quantityMilli:{type:Number,default:null,min:1,max:1e9,validate:(v:number|null)=>v===null||Number.isSafeInteger(v)},quantityUnit:{type:String,enum:["KG","QUINTAL","TONNE",null],default:null},unitPricePaise:{type:Number,default:null,min:0,max:1e12,validate:(v:number|null)=>v===null||Number.isSafeInteger(v)},
 receiptCiphertext:{type:String,select:false},hasReceipt:{type:Boolean,default:false},version:{type:Number,required:true,default:1,min:1},archived:{type:Boolean,default:false},
},{timestamps:true,strict:"throw",bufferCommands:false});
schema.index({owner:1,requestId:1},{unique:true});schema.index({owner:1,archived:1,date:-1,_id:-1});schema.index({owner:1,farmId:1,kind:1,date:-1});
export const FinancialRecord=model("FinancialRecord",schema);
const audit=new Schema({owner:{type:Schema.Types.ObjectId,required:true,immutable:true},recordId:{type:Schema.Types.ObjectId,required:true,immutable:true},version:{type:Number,required:true,immutable:true},action:{type:String,enum:["CREATE","UPDATE","RECEIPT","ARCHIVE"],required:true,immutable:true},before:{type:Schema.Types.Mixed,default:null,immutable:true},after:{type:Schema.Types.Mixed,required:true,immutable:true},at:{type:Date,required:true,immutable:true}},{strict:"throw",bufferCommands:false,versionKey:false});
audit.index({recordId:1,version:1},{unique:true});audit.index({owner:1,recordId:1,version:-1});
export const FinancialAudit=model("FinancialAudit",audit);
