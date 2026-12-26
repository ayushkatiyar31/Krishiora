import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createServer, request as proxyRequest } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { disposableMongo } from "../../backend/test/mongo.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../../backend/src/config/database.ts";
import { readAuthConfig } from "../../backend/src/config/auth.ts";
import { readSimulationConfig } from "../../backend/src/config/simulation.ts";
import { readCropHealthConfig } from "../../backend/src/config/crop-health.ts";
import { CropHealthAssessment } from "../../backend/src/modules/crop-health/assessment.model.ts";
import { renderFindings } from "../../backend/src/modules/crop-health/assessment.policy.ts";
import { encrypt } from "../../backend/src/modules/saathi/privacy.ts";
import { createApp } from "../../backend/src/app.ts";
import { LandParcel } from "../../backend/src/modules/farms/farm.model.ts";
import { ParcelRecord } from "../../backend/src/modules/farms/records.model.ts";
import { CropCycle } from "../../backend/src/modules/farms/crop.model.ts";
import { FarmActivity } from "../../backend/src/modules/farms/activity.model.ts";
import en from "../messages/twin/en.json" with { type: "json" };
import hi from "../messages/twin/hi.json" with { type: "json" };
async function listen(s) { s.listen(0, "127.0.0.1"); await once(s, "listening"); return s.address().port; }
async function freePort() { const s = createServer(), p = await listen(s); s.close(); await once(s, "close"); return p; }
test("real authenticated bilingual Twin: consent, snapshots, conditions, scenarios, privacy and accessible layouts", { timeout: 240000 }, async t => {
  const db = await disposableMongo(t, true); assert.ok(db); t.after(disconnectDatabase); await connectDatabase(db.uri);
  const frontPort = await freePort(), origin = `http://127.0.0.1:${frontPort}`, secret = () => randomBytes(32).toString("hex");
  const auth = readAuthConfig({ NODE_ENV: "test", SMS_PROVIDER: "test", JWT_ACCESS_SECRET: secret(), OTP_HMAC_SECRET: secret(), OTP_RESEND_COOLDOWN_SECONDS: "1" });
  const sms = new Map(); let enabled = true, failReads = false;
  const cropHealth = { config: readCropHealthConfig({ CROP_HEALTH_STORAGE_KEY: secret() }) }; let weatherCalls = 0;
  const weather = { async geocode() { return null; }, async forecast() { weatherCalls++; return { current: { at: new Date().toISOString(), temperatureC: 25, humidityPercent: 45, windSpeedMs: 3, description: null, precipitationMm: 2 }, hourly: [], daily: Array.from({ length: 7 }, (_, i) => ({ date: new Date(Date.now() + i * 86400000 + 19800000).toISOString().slice(0, 10), minC: 15, maxC: 28, humidityPercent: 45, precipitationProbability: 60, precipitationMm: 5, windSpeedMs: 3 })) }; } };
  const app = enabled => createApp(origin, isDatabaseReady, auth, { async send(m) { sms.set("latest", m); return { accepted: true }; } }, undefined, weather, undefined, undefined, undefined, undefined, cropHealth, undefined, undefined, readSimulationConfig({ NODE_ENV: "test", TWIN_SIMULATIONS_ENABLED: String(enabled) }));
  const apps = [app(false), app(true)];
  const api = createServer((req,res) => { if (failReads && req.method === "GET" && req.url.includes("/twins/")) { res.writeHead(503, { "content-type": "application/json" }); res.end(JSON.stringify({ code: "DATABASE_UNAVAILABLE" })); return; } apps[enabled ? 1 : 0](req,res); }); const apiPort = await listen(api); t.after(() => api.close());
  const nextPort = await freePort(), next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(nextPort)], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, NODE_ENV: "production", SITE_ORIGIN: origin, AUTH_API_ORIGIN: origin } }); t.after(() => { if (next.exitCode === null) next.kill(); });
  let ready = false; for (let i = 0; i < 150; i++) { if (await fetch(`http://127.0.0.1:${nextPort}/en`).then(r => r.ok).catch(() => false)) { ready = true; break; } await delay(200); } assert.ok(ready);
  const proxy = createServer((req,res) => { const upstream = proxyRequest({ hostname: "127.0.0.1", port: req.url.startsWith("/api/") ? apiPort : nextPort, path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${frontPort}` } }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); }); upstream.on("error", () => res.destroy()); req.pipe(upstream); }); proxy.listen(frontPort, "127.0.0.1"); await once(proxy, "listening"); t.after(() => proxy.close());
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined) }); t.after(() => browser.close());
  const context = await browser.newContext({ reducedMotion: "reduce" }); t.after(() => context.close());
  async function call(client, path, method = "GET", data, status = 200) { const r = await client.request.fetch(origin + "/api/v1" + path, { method, headers: { Origin: origin, ...(method === "POST" ? { "Content-Type": "application/json", "X-Krishiora-CSRF": "1" } : {}) }, ...(data ? { data } : {}) }); assert.equal(r.status(), status, path); return status === 204 ? null : r.json(); }
  async function signin(client, phoneNumber) { const c = await call(client, "/auth/request-otp", "POST", { phoneNumber, preferredLanguage: "en" }); await call(client, "/auth/verify-otp", "POST", { challengeId: c.challengeId, phoneNumber, otp: sms.get("latest").otp }, 204); }
  async function activate(client, phoneNumber, role = "FARMER") { await signin(client, phoneNumber); await call(client, "/onboarding/select-role", "POST", { role }, 204); if (role === "FARMER") { await call(client, "/onboarding/farmer", "POST", { fullName: "Twin Browser Farmer", state: "Haryana", district: "Hisar", village: "Hisar", preferredLanguage: "en" }, 204); await call(client, "/auth/logout", "POST", {}, 204); await delay(1100); await signin(client, phoneNumber); } }
  await activate(context, "+919876543210"); const owner = await call(context, "/auth/me");
  const farm = await call(context, "/farms", "POST", { requestId: randomUUID(), name: "PRIVATE TWIN FARM", state: "Haryana", district: "Hisar", village: "Hisar", ownershipType: "OWNED", latitude: 29.1, longitude: 77.4 }, 201);
  const parcel = await LandParcel.create({ farmId: farm.id, name: "PRIVATE TWIN PARCEL", area: 1, unit: "HECTARE" });
  await ParcelRecord.create({ parcelId: parcel._id, kind: "soil", source: "LAB", testDate: "2026-12-01", ph: 6.5 });
  const crop = await CropCycle.create({ owner: owner.id, farmId: farm.id, parcelId: parcel._id, requestId: randomUUID(), crop: "wheat", season: "RABI", area: 1, unit: "HECTARE", status: "GROWING", sowingDate: "2026-11-01", expectedHarvest: "2027-03-01" });
  await FarmActivity.create({ owner: owner.id, farmId: farm.id, parcelId: parcel._id, requestId: randomUUID(), activityType: "irrigation", status: "COMPLETED", scheduledDate: "2026-12-20", completedDate: "2026-12-20" });
  const sharp = createRequire(new URL("../../backend/package.json", import.meta.url))("sharp"); const bytes = await sharp({ create: { width: 128, height: 128, channels: 3, background: "green" } }).jpeg().toBuffer();
  const image = await call(context, "/crop-health/images", "POST", { requestId: randomUUID(), image: `data:image/jpeg;base64,${bytes.toString("base64")}`, language: "en", storageConsent: true, consentVersion: "crop-health-privacy-1", cropDetails: { cropName: "Wheat", farmId: farm.id, parcelId: parcel.id, cropCycleId: crop.id } }, 201);
  const assessment = new CropHealthAssessment({ owner: owner.id, requestId: randomUUID(), fingerprint: secret(), imageIds: [image.id], language: "en", consentVersion: "crop-health-privacy-1", consentAt: new Date(), state: "COMPLETED", expiresAt: new Date(Date.now() + 3600000) });
  const findings = renderFindings({ language: "en", findingState: "SUSPICIOUS", images: [{ imageIndex: 0, language: "en", imageQuality: "ASSESSABLE", visibleSymptoms: ["YELLOWING"], limitations: ["SIMILAR_APPEARANCE"] }], possibleCauses: [], followUpCodes: ["EXPERT_REVIEW"] }, { status: "NOT_REQUESTED", snapshot: null }, null);
  assessment.resultCiphertext = encrypt(JSON.stringify(findings), cropHealth.config.storageKey, `crop-health-assessment:${owner.id}:${assessment.id}`); await assessment.save();
  await mkdir("../.local-checks/step144", { recursive: true }); const page = await context.newPage(), errors = []; page.on("pageerror", e => errors.push(e.message));
  for (const [locale, m] of [["en", en], ["hi", hi]]) {
    await page.goto(`${origin}/${locale}`); await expect(page.getByRole("link", { name: m.open, exact: true })).toHaveAttribute("href", `/${locale}/farmer/twin`);
    await page.goto(`${origin}/${locale}/farmer/dashboard`); await expect(page.getByRole("link", { name: m.open, exact: true })).toBeVisible();
    await page.goto(`${origin}/${locale}/farmer/twin`); await expect(page.getByRole("heading", { name: m.title, exact: true })).toBeVisible(); await page.getByLabel(m.farm, { exact: true }).selectOption(farm.id);
    const headResponse = await context.request.get(`${origin}/api/v1/twins/${farm.id}/consent`);
    if (headResponse.status() === 404 || (await headResponse.json()).state !== "ACTIVE") { await page.getByLabel(m.consent, { exact: true }).check(); await page.getByRole("button", { name: headResponse.status() === 404 ? m.create : m.grant, exact: true }).click(); }
    await expect(page.getByRole("button", { name: m.sync, exact: true })).toBeEnabled();
    assert.equal((await call(context, `/twins/${farm.id}/consent`)).weatherConsent, false);
    await page.getByRole("button", { name: m.loadHealth, exact: true }).click(); await page.getByLabel(new RegExp(assessment.id.slice(-6))).check(); await page.getByLabel(m.weatherConsent, { exact: true }).check(); await page.getByLabel(m.consent, { exact: true }).check(); await page.getByRole("button", { name: m.grant, exact: true }).click();
    await page.getByRole("button", { name: m.sync, exact: true }).click(); await expect(page.getByRole("heading", { name: m.soil, exact: true })).toBeVisible();
    await expect(page.getByText(locale === "hi" ? "पीलापन दिखाई दे रहा है" : "Yellowing is visible", { exact: true })).toBeVisible(); assert.ok(weatherCalls > 0);
    let head = await call(context, `/twins/${farm.id}/consent`);
    await call(context, `/twins/${farm.id}/crops/${crop.id}/stages`, "POST", { version: head.version, requestId: randomUUID(), stage: "VEGETATIVE", observedOn: "2026-12-20" }, 201);
    await page.getByRole("button", { name: m.sync, exact: true }).click(); await expect(page.getByText(m.code.VEGETATIVE, { exact: false }).first()).toBeVisible();
    await expect(page.getByText(m.noBoundary, { exact: true })).toBeVisible(); await expect(page.getByText(m.noVolume, { exact: true })).toBeVisible();
    await page.getByRole("combobox", { name: m.parcel, exact: true }).last().selectOption(parcel.id);
    await page.getByRole("group", { name: m.rainChange, exact: true }).getByLabel(m.min, { exact: true }).fill("-10"); await page.getByRole("group", { name: m.rainChange, exact: true }).getByLabel(m.max, { exact: true }).fill("10");
    await page.getByRole("group", { name: m.tempChange, exact: true }).getByLabel(m.max, { exact: true }).fill("2");
    await page.getByRole("group", { name: m.irrigationDepth, exact: true }).getByLabel(m.min, { exact: true }).fill("1"); await page.getByRole("group", { name: m.irrigationDepth, exact: true }).getByLabel(m.max, { exact: true }).fill("3");
    await page.getByRole("group", { name: m.yieldBase, exact: true }).getByLabel(m.min, { exact: true }).fill("100"); await page.getByRole("group", { name: m.yieldBase, exact: true }).getByLabel(m.max, { exact: true }).fill("120");
    await page.getByRole("group", { name: m.yieldMultiplier, exact: true }).getByLabel(m.min, { exact: true }).fill("0.8"); await page.getByRole("group", { name: m.yieldMultiplier, exact: true }).getByLabel(m.max, { exact: true }).fill("1.2");
    await page.getByLabel(m.scenarioConsent, { exact: true }).check(); await page.getByRole("button", { name: m.run, exact: true }).click(); await expect(page.getByRole("heading", { name: m.simulated, exact: true })).toBeVisible(); await expect(page.getByLabel(m.scenarioConsent, { exact: true })).not.toBeChecked();
    const history = await call(context, `/twins/${farm.id}/simulations`); assert.equal(history.items.length, 1);
    await expect(page.getByText(`${m.yieldResult}: 80 – 144 kg`, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: m.view, exact: true }).click(); await expect(page.getByText(m.historical, { exact: true })).toBeVisible();
    for (const width of [320, 768, 1440]) { await page.setViewportSize({ width, height: 1000 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); const active = page.locator('nav a[aria-current="page"]'); await expect(active).toHaveText(m.title); await active.focus(); assert.deepEqual((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id), []); await page.screenshot({ path: `../.local-checks/step144/twin-${locale}-${width}.png`, fullPage: true }); }
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage })); assert.equal(stored.includes("PRIVATE TWIN"), false); assert.equal(stored.includes(history.items[0].id), false);
    await page.getByRole("button", { name: m.delete, exact: true }).click(); await page.getByRole("alertdialog").getByRole("button", { name: m.delete, exact: true }).click(); await expect(page.getByRole("button", { name: m.view, exact: true })).toHaveCount(0);
    enabled = false; await page.reload(); await page.getByLabel(m.farm, { exact: true }).selectOption(farm.id); await expect(page.getByText(m.disabled, { exact: true })).toBeVisible(); await expect(page.getByRole("button", { name: m.run, exact: true })).toBeDisabled(); enabled = true;
    failReads = true; await page.getByRole("button", { name: m.refresh, exact: true }).click(); await expect(page.getByText(m.error, { exact: true })).toBeVisible(); failReads = false; await page.getByRole("button", { name: m.refresh, exact: true }).first().click(); await expect(page.getByRole("button", { name: m.sync, exact: true })).toBeEnabled();
    await page.getByRole("button", { name: m.revoke, exact: true }).click(); await page.getByRole("alertdialog").getByRole("button", { name: m.revoke, exact: true }).click(); await expect(page.getByText(m.noTwin, { exact: true })).toBeVisible(); assert.equal((await call(context, `/twins/${farm.id}/consent`)).state, "REVOKED");
    head = await call(context, `/twins/${farm.id}/consent`); assert.ok(head.version > 1);
  }
  const anonymous = await browser.newContext(); t.after(() => anonymous.close()); await call(anonymous, `/twins/${farm.id}`, "GET", undefined, 401);
  const foreign = await browser.newContext(); t.after(() => foreign.close()); await activate(foreign, "+919876543211"); await call(foreign, `/twins/${farm.id}/consent`, "GET", undefined, 404);
  const outsider = await foreign.newPage(); await outsider.goto(`${origin}/en/farmer/twin`); await expect(outsider.getByText(en.empty, { exact: true })).toBeVisible();
  assert.deepEqual(errors, []); await writeFile("../.local-checks/step144/browser-report.json", JSON.stringify({ passed: true, locales: ["hi", "en"], widths: [320, 768, 1440], browserErrors: 0, axeViolations: 0, infrastructure: "disposable authenticated local APIs", liveProviders: false }));
});
