import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createServer, request as proxyRequest } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { disposableMongo } from "../../backend/test/mongo.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../../backend/src/config/database.ts";
import { readAuthConfig } from "../../backend/src/config/auth.ts";
import { createApp } from "../../backend/src/app.ts";
import { MandiPrice } from "../../backend/src/modules/markets/market.model.ts";
import { LandParcel } from "../../backend/src/modules/farms/farm.model.ts";
import { ParcelRecord } from "../../backend/src/modules/farms/records.model.ts";
import en from "../messages/demand/en.json" with {type:"json"};
import hi from "../messages/demand/hi.json" with {type:"json"};
import mandiEn from "../messages/mandi/en.json" with {type:"json"};
import mandiHi from "../messages/mandi/hi.json" with {type:"json"};
async function listen(server){server.listen(0,"127.0.0.1");await once(server,"listening");return server.address().port;}
async function freePort(){const s=createServer(),p=await listen(s);s.close();await once(s,"close");return p;}
test("authenticated bilingual Demand: observations, experimental ranges, consent, failures and accessible layouts",{timeout:240000},async t=>{
 const db=await disposableMongo(t,true);assert.ok(db);t.after(disconnectDatabase);await connectDatabase(db.uri);
 const frontPort=await freePort(),origin=`http://127.0.0.1:${frontPort}`,secret=()=>randomBytes(32).toString("hex");
 const auth=readAuthConfig({NODE_ENV:"test",SMS_PROVIDER:"test",JWT_ACCESS_SECRET:secret(),OTP_HMAC_SECRET:secret(),OTP_RESEND_COOLDOWN_SECONDS:"1",MARKET_REQUESTS_PER_HOUR:"600",MARKET_FORECASTS_ENABLED:"true"});
 const sms=new Map();let failReads=false,planningCalls=0,forecastCalls=0;
 const app=createApp(origin,isDatabaseReady,auth,{async send(m){sms.set("latest",m);return {accepted:true};}});
 const api=createServer((req,res)=>{if(req.url.startsWith("/api/v1/markets/planning"))planningCalls++;if(req.url.startsWith("/api/v1/markets/forecast?"))forecastCalls++;if(failReads&&req.url.startsWith("/api/v1/markets/analytics")){res.writeHead(503,{"content-type":"application/json"});res.end(JSON.stringify({code:"DATABASE_UNAVAILABLE"}));return;}app(req,res);});const apiPort=await listen(api);t.after(()=>api.close());
 const nextPort=await freePort(),next=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p",String(nextPort)],{windowsHide:true,stdio:["ignore","ignore","pipe"],env:{...process.env,NODE_ENV:"production",SITE_ORIGIN:origin,AUTH_API_ORIGIN:origin}});t.after(()=>{if(next.exitCode===null)next.kill();});
 let ready=false;for(let i=0;i<150;i++){if(await fetch(`http://127.0.0.1:${nextPort}/en`).then(r=>r.ok).catch(()=>false)){ready=true;break;}await delay(200);}assert.ok(ready);
 const proxy=createServer((req,res)=>{const upstream=proxyRequest({hostname:"127.0.0.1",port:req.url.startsWith("/api/")?apiPort:nextPort,path:req.url,method:req.method,headers:{...req.headers,host:`127.0.0.1:${frontPort}`}},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res);});upstream.on("error",()=>res.destroy());req.pipe(upstream);});proxy.listen(frontPort,"127.0.0.1");await once(proxy,"listening");t.after(()=>proxy.close());
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL??(process.platform==="win32"?"msedge":undefined)});t.after(()=>browser.close());const context=await browser.newContext({reducedMotion:"reduce"});t.after(()=>context.close());
 async function call(client,path,method="GET",data,status=200){const r=await client.request.fetch(origin+"/api/v1"+path,{method,headers:{Origin:origin,...(method==="POST"?{"Content-Type":"application/json","X-Krishiora-CSRF":"1"}:{})},...(data?{data}:{})});assert.equal(r.status(),status,path);return status===204?null:r.json();}
 async function signin(client,phone){const c=await call(client,"/auth/request-otp","POST",{phoneNumber:phone,preferredLanguage:"en"});await call(client,"/auth/verify-otp","POST",{challengeId:c.challengeId,phoneNumber:phone,otp:sms.get("latest").otp},204);}
 async function activate(client,phone){await signin(client,phone);await call(client,"/onboarding/select-role","POST",{role:"FARMER"},204);await call(client,"/onboarding/farmer","POST",{fullName:"Controlled Demand Farmer",state:"Haryana",district:"Hisar",village:"Hisar",preferredLanguage:"en"},204);await call(client,"/auth/logout","POST",{},204);await delay(1100);await signin(client,phone);}
 await activate(context,"+919876543210");
 const farm=await call(context,"/farms","POST",{requestId:randomUUID(),name:"PRIVATE DEMAND FARM",state:"Haryana",district:"Hisar",village:"Hisar",ownershipType:"OWNED"},201);
 const parcel=await LandParcel.create({farmId:farm.id,name:"Recorded parcel",area:2,unit:"BIGHA"});await ParcelRecord.create({parcelId:parcel._id,kind:"soil",source:"LAB",ph:6.3,testDate:"2026-10-01"});
 const records=[];for(const year of [2025,2026])for(let i=0;i<60;i++)for(const market of ["A","B"]){const date=new Date(Date.parse(`${year}-10-01`)+i*86400000).toISOString().slice(0,10);const price=100+i+(market==="B"?7:0)+(year===2025?-10:0);records.push({_id:`fixture-${year}-${i}-${market}`,commodity:"Wheat",variety:"Common",grade:"FAQ",state:"Haryana",district:"Hisar",mandi:market,minimumPrice:price-1,modalPrice:price,maximumPrice:price+1,unit:"INR/QUINTAL",reportingDate:date,source:"data.gov.in (AGMARKNET)",ingestedAt:new Date(`${date}T12:00:00Z`),...(year===2026?{arrivalsTonnes:10+i}:{})});}await MandiPrice.insertMany(records);
 await mkdir("../.local-checks/step155",{recursive:true});const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 for(const [locale,m,labels] of [["en",en,mandiEn],["hi",hi,mandiHi]]){
  await page.goto(`${origin}/${locale}`);await expect(page.getByRole("link",{name:m.open,exact:true})).toHaveAttribute("href",`/${locale}/farmer/demand`);
  await page.goto(`${origin}/${locale}/farmer/dashboard`);await expect(page.getByRole("link",{name:m.open,exact:true})).toBeVisible();
  await page.goto(`${origin}/${locale}/farmer/demand`);await expect(page.getByRole("heading",{name:m.title,exact:true})).toBeVisible();
  await page.getByLabel(labels.commodity,{exact:true}).fill("Wheat");await page.getByLabel(labels.variety,{exact:true}).fill("Common");await page.getByLabel(labels.state,{exact:true}).fill("Haryana");await page.getByLabel(labels.district,{exact:true}).fill("Hisar");await page.getByLabel(labels.from,{exact:true}).fill("2026-10-01");await page.getByLabel(labels.to,{exact:true}).fill("2026-11-29");await page.getByRole("button",{name:labels.apply,exact:true}).click();
  await expect(page.getByLabel(m.series,{exact:true})).toBeVisible();await expect(page.getByText(m.observations,{exact:false})).toBeVisible();
  const regional=page.getByRole("table",{name:m.regional,exact:true});await expect(regional).toBeVisible();assert.ok(await regional.getByRole("row").count()>1);
  await page.locator("figure").filter({has:page.locator("figcaption",{hasText:m.price})}).locator("summary").click();const history=page.getByRole("table",{name:m.price,exact:true});await expect(history.getByRole("row").nth(1)).toContainText("100");
  const bars=page.locator("figure").filter({has:page.locator("figcaption",{hasText:m.price})}).locator("svg g line");assert.equal(await bars.count(),60);assert.ok(Math.abs(Number(await bars.first().getAttribute("y2"))-(160-100/159*140))<0.001);assert.equal(Number(await bars.last().getAttribute("y2")),20);assert.equal(Number(await bars.first().getAttribute("x1")),20);assert.equal(Number(await bars.last().getAttribute("x1")),580);
  await page.getByLabel(labels.from,{exact:true}).fill("2025-10-01");await page.getByRole("button",{name:labels.apply,exact:true}).click();await expect(page.getByRole("table",{name:m.monthlyMean,exact:true})).toBeVisible();
  await page.getByLabel(labels.mandi,{exact:true}).fill("A");await page.getByLabel(m.asOf,{exact:true}).fill("2026-11-29");await page.getByRole("button",{name:labels.apply,exact:true}).click();await expect(page.getByLabel(m.series,{exact:true})).toBeVisible();
  await page.getByRole("button",{name:m.run,exact:true}).click();await expect(page.getByRole("table",{name:m.forecastOnly,exact:true})).toBeVisible();await expect(page.getByRole("table",{name:m.forecastOnly,exact:true}).getByRole("row").nth(1)).toContainText("159");await expect(page.getByRole("table",{name:m.forecastOnly,exact:true}).getByRole("row").nth(1)).toContainText("158 — 160");
  const forecastFigure=page.locator("figure").filter({has:page.locator("figcaption",{hasText:m.forecastOnly})});assert.equal(await forecastFigure.locator("svg g circle").count(),7);assert.ok(Math.abs(Number(await forecastFigure.locator("svg g circle").first().getAttribute("cy"))-(160-159/166*140))<0.001);
  await page.getByRole("button",{name:m.loadFarms,exact:true}).click();await page.getByLabel(m.farm,{exact:true}).selectOption(farm.id);const before=planningCalls;await page.getByRole("button",{name:m.plan,exact:true}).click();await expect(page.getByText(m.consentRequired,{exact:true})).toBeVisible();assert.equal(planningCalls,before);
  await page.getByLabel(m.consent,{exact:true}).check();await page.getByRole("button",{name:m.plan,exact:true}).click();await expect(page.getByRole("heading",{name:"Recorded parcel",exact:true})).toBeVisible();await expect(page.getByText(m.bigha,{exact:false})).toBeVisible();await expect(page.getByLabel(m.consent,{exact:true})).not.toBeChecked();
  for(const width of [320,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);const axe=await new AxeBuilder({page}).analyze();assert.equal(axe.violations.length,0,JSON.stringify(axe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))));await page.screenshot({path:`../.local-checks/step155/demand-${locale}-${width}.png`,fullPage:true});}
  auth.marketForecast.enabled=false;await page.getByRole("button",{name:labels.retry,exact:true}).click();await expect(page.getByText(m.disabled,{exact:true})).toBeVisible();await expect(page.getByRole("button",{name:m.run,exact:true})).toBeDisabled();const old=forecastCalls;await page.getByLabel(m.horizon,{exact:true}).selectOption("2");assert.equal(forecastCalls,old);auth.marketForecast.enabled=true;
  await page.reload();await expect(page.getByRole("button",{name:m.run,exact:true})).toBeEnabled();await page.getByLabel(labels.commodity,{exact:true}).fill("Missing");failReads=true;await page.getByRole("button",{name:labels.apply,exact:true}).click();await expect(page.getByText(m.error,{exact:true})).toBeVisible();failReads=false;await page.getByRole("button",{name:labels.apply,exact:true}).click();await expect(page.getByText(labels.empty,{exact:true})).toBeVisible();
  await page.keyboard.press("Tab");assert.notEqual(await page.evaluate(()=>document.activeElement?.tagName),"BODY");
 }
 const foreign=await browser.newContext();t.after(()=>foreign.close());await activate(foreign,"+919876543211");await call(foreign,`/markets/planning?commodity=Wheat&variety=Common&state=Haryana&district=Hisar&mandi=A&asOf=2026-11-29&farmId=${farm.id}&consent=market-planning-1`,"GET",undefined,404);
 const anonymous=await browser.newContext();t.after(()=>anonymous.close());await call(anonymous,"/markets/forecast/capabilities","GET",undefined,401);const anon=await anonymous.newPage();await anon.goto(`${origin}/hi/farmer/demand`);await expect(anon).toHaveURL(/\/hi\/login/);
 assert.equal(await page.evaluate(()=>Object.values({...localStorage,...sessionStorage}).some(v=>String(v).includes("PRIVATE DEMAND FARM")||String(v).includes("6.3"))),false);assert.deepEqual(errors,[]);
 await writeFile("../.local-checks/step155/browser-report.json",JSON.stringify({passed:true,locales:["hi","en"],widths:[320,768,1440],pageErrors:errors.length,liveProviders:false,productionForecastsEnabled:false,fixtureArithmeticOnly:true,chartScalesChecked:true,rangeValuesChecked:true,generatedAt:new Date().toISOString()}));
});
