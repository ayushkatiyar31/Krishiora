import express from "express";
import {registerBudgets} from "./budget.routes.ts";
import type { AuthConfig } from "../../config/auth.ts";
import { browserRouter,requireAuth } from "../auth/auth.routes.ts";
import { requireCompletedOnboarding,requirePermission } from "../../middleware/authorization.ts";
import { permissions } from "../authorization/policy.ts";
import { limit } from "../auth/security.ts";
import { fields,version } from "../farms/farm.validation.ts";
import { AppError } from "../../utils/errors.ts";
import { archiveFinancial,changeReceipt,financialHistory,listFinancial,readFinancial,receipt,saveFinancial } from "./service.ts";
import { profitAnalytics } from "./analytics.ts";
export function profitRoutes(origin:string,config:AuthConfig){
 const router=browserRouter(origin,["/records","/records/:id/archive","/budgets","/budgets/:id/archive","/budgets/:id/scenarios"],["/budgets","/budgets/:id","/budgets/:id/history","/budgets/:id/scenarios","/analytics","/records","/records/:id","/records/:id/receipt","/records/:id/history"],["/records/:id","/records/:id/receipt","/budgets/:id"],true);
 router.use(requireAuth(config),requireCompletedOnboarding,requirePermission(permissions.manageProfit));
 router.use(async(req,_res,next)=>{await limit(config,"profit-records",req.identity!.id,120);next();});
 const json=express.json({limit:"8kb",inflate:false}),image=express.json({limit:"3mb",inflate:false});
 registerBudgets(router);
 router.get("/records",async(req,res)=>res.json(await listFinancial(req.identity!.id,req.query)));
 router.get("/analytics",async(req,res)=>res.json(await profitAnalytics(req.identity!.id,req.query)));
 router.get("/records/:id",async(req,res)=>{fields(req.query,[]);res.json(await readFinancial(req.identity!.id,String(req.params.id)));});
 router.post("/records",json,async(req,res)=>res.status(201).json(await saveFinancial(req.identity!.id,req.body)));
 router.put("/records/:id",json,async(req,res)=>res.json(await saveFinancial(req.identity!.id,req.body,String(req.params.id))));
 router.post("/records/:id/archive",json,async(req,res)=>{const d=fields(req.body,["version"]);res.json(await archiveFinancial(req.identity!.id,String(req.params.id),version(d.version)));});
 router.put("/records/:id/receipt",image,async(req,res)=>{const d=fields(req.body,["version","receipt"]);res.json(await changeReceipt(req.identity!.id,String(req.params.id),version(d.version),d.receipt,config.profit.storageKey));});
 router.get("/records/:id/receipt",async(req,res)=>{fields(req.query,[]);const bytes=await receipt(req.identity!.id,String(req.params.id),config.profit.storageKey);res.set({"Content-Type":"image/jpeg","Content-Disposition":"attachment; filename=receipt.jpg","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}).send(bytes);});
 router.get("/records/:id/history",async(req,res)=>{const q=fields(req.query,["page"]),page=q.page??"1";if(typeof page!=="string"||!/^\d{1,4}$/.test(page)||Number(page)<1)throw new AppError("VALIDATION_FAILED");res.json(await financialHistory(req.identity!.id,String(req.params.id),Number(page)));});
 return router;
}
