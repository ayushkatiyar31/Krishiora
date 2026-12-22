import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createServer, request as proxyRequest } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { disposableMongo } from "../../backend/test/mongo.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../../backend/src/config/database.ts";
import { readAuthConfig } from "../../backend/src/config/auth.ts";
import { readCropHealthConfig } from "../../backend/src/config/crop-health.ts";
import { readRagConfig } from "../../backend/src/config/rag.ts";
import { createApp } from "../../backend/src/app.ts";
import { KnowledgeSource } from "../../backend/src/modules/rag/model.ts";
import { RagRuntime } from "../../backend/src/modules/rag/runtime.ts";
import { LandParcel } from "../../backend/src/modules/farms/farm.model.ts";
import { ParcelRecord } from "../../backend/src/modules/farms/records.model.ts";
import en from "../messages/crop-health/en.json" with { type: "json" };
import hi from "../messages/crop-health/hi.json" with { type: "json" };
const sharp = createRequire(new URL("../../backend/package.json", import.meta.url))("sharp");
async function listen(server) { server.listen(0, "127.0.0.1"); await once(server, "listening"); return server.address().port; }
async function freePort() { const s = createServer(); const p = await listen(s); s.close(); await once(s, "close"); return p; }
test("real OTP-authenticated crop health: private images, grouped findings, citations, consent, bilingual layouts and deletion", { timeout: 240000 }, async (t) => {
  const mongo = await disposableMongo(t, true); assert.ok(mongo); t.after(disconnectDatabase); await connectDatabase(mongo.uri);
  const frontPort = await freePort(), origin = `http://127.0.0.1:${frontPort}`, secret = () => randomBytes(32).toString("hex");
  const auth = readAuthConfig({ NODE_ENV: "test", SMS_PROVIDER: "test", JWT_ACCESS_SECRET: secret(), OTP_HMAC_SECRET: secret(), OTP_RESEND_COOLDOWN_SECONDS: "1" });
  const config = readCropHealthConfig({ CROP_HEALTH_STORAGE_KEY: secret(), CROP_HEALTH_UPLOADS_PER_HOUR: "100", CROP_HEALTH_ANALYSES_PER_HOUR: "100" });
  const rag = new RagRuntime({ ...readRagConfig({ NODE_ENV: "test", RAG_EMBEDDING_DIMENSIONS: "3", RAG_SOURCE_HOSTS: "fixtures.example.invalid" }), enabled: true }, { kind: "test", name: "test", model: "fixture", dimensions: 3, async embed(texts) { return { vectors: texts.map(() => [1, 0, 0]), tokens: texts.length }; } });
  let calls = 0;
  const vision = { kind: "test", name: "fixture", model: "fixture", async assess(input) { calls++; for (const b of input.images) assert.equal((await sharp(b).metadata()).exif, undefined); return { output: { language: input.language, findingState: "SUSPICIOUS", images: input.images.map((_b, imageIndex) => ({ imageIndex, imageQuality: "ASSESSABLE", visibleSymptoms: ["SPOTS"], limitations: ["SIMILAR_APPEARANCE"] })), possibleCauses: [{ code: "UNDETERMINED_CAUSE", imageIndexes: [0], contextFactIds: [] }], followUpCodes: ["EXPERT_REVIEW"] }, usage: { inputTokens: 100, outputTokens: 40 } }; } };
  const provider = { kind: "test", name: "fixture", model: "fixture", async generate(input) { const data = JSON.parse(input.messages.at(-1).content); assert.ok(!JSON.stringify(data).includes("PRIVATE")); return { output: { language: input.language, kind: "GROUNDED", selections: [{ section: "MONITORING", chunkId: data.passages[0].chunkId, quote: data.passages[0].text }] }, usage: { inputTokens: 100, outputTokens: 40 } }; } };
  const sms = new Map(); let enabled = true;
  const apps = [createApp(origin, isDatabaseReady, auth, { async send(m) { sms.set("latest", m); return { accepted: true }; } }, undefined, undefined, undefined, undefined, undefined, undefined, { config, assessmentProvider: vision, guidance: { rag, provider } }), createApp(origin, isDatabaseReady, auth, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { config })];
  const api = createServer((req, res) => apps[enabled ? 0 : 1](req, res)), apiPort = await listen(api); t.after(() => api.close());
  const nextPort = await freePort(), next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(nextPort)], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, NODE_ENV: "production", SITE_ORIGIN: origin, AUTH_API_ORIGIN: origin } });
  t.after(() => { if (next.exitCode === null) next.kill(); }); let ready = false; for (let i = 0; i < 150; i++) { if (await fetch(`http://127.0.0.1:${nextPort}/en`).then((r) => r.ok).catch(() => false)) { ready = true; break; } await delay(200); } assert.ok(ready);
  const proxy = createServer((req, res) => { const upstream = proxyRequest({ hostname: "127.0.0.1", port: req.url.startsWith("/api/") ? apiPort : nextPort, path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${frontPort}` } }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); }); upstream.on("error", () => res.destroy()); req.pipe(upstream); }); proxy.listen(frontPort, "127.0.0.1"); await once(proxy, "listening"); t.after(() => proxy.close());
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined) }); t.after(() => browser.close()); const context = await browser.newContext(); t.after(() => context.close());
  async function call(client, path, method = "GET", data, expected = 200) { const r = await client.request.fetch(origin + "/api/v1" + path, { method, headers: { Origin: origin, ...(method === "POST" ? { "Content-Type": "application/json", "X-Krishiora-CSRF": "1" } : {}) }, ...(data ? { data } : {}) }); assert.equal(r.status(), expected, path); return r.status() === 204 ? null : r.json(); }
  async function authenticate(client, phoneNumber) { const c = await call(client, "/auth/request-otp", "POST", { phoneNumber, preferredLanguage: "en" }); await call(client, "/auth/verify-otp", "POST", { phoneNumber, challengeId: c.challengeId, otp: sms.get("latest").otp }, 204); }
  async function activate(client, phone) { await authenticate(client, phone); await call(client, "/onboarding/select-role", "POST", { role: "FARMER" }, 204); await call(client, "/onboarding/farmer", "POST", { fullName: "Browser Farmer", state: "Haryana", district: "Hisar", village: "Hisar", preferredLanguage: "en" }, 204); await call(client, "/auth/logout", "POST", {}, 204); await delay(1100); await authenticate(client, phone); }
  await activate(context, "+919876543210"); const owner = await call(context, "/auth/me");
  const farm = await call(context, "/farms", "POST", { requestId: randomUUID(), name: "PRIVATE FARM", state: "Haryana", district: "Hisar", village: "Hisar", ownershipType: "OWNED" }, 201), parcel = await LandParcel.create({ farmId: farm.id, name: "PRIVATE PARCEL", area: 1, unit: "ACRE" });
  await ParcelRecord.create({ parcelId: parcel._id, kind: "irrigation", method: "drip", waterSource: "well", availability: "limited" });
  const expires = new Date(Date.now() + 86400000), source = await KnowledgeSource.create({ host: "fixtures.example.invalid", publisher: "Synthetic test-owned notes, not actual government advice", authority: "GOVERNMENT", permissionBasis: "EXPLICIT_PERMISSION", permissionEvidenceUrl: "https://fixtures.example.invalid/rights", permissionReference: "Test-owned material", rightsConfirmed: true, aiProcessingApproved: true, reviewedBy: owner.id, reviewedAt: new Date(), reviewExpiresAt: expires });
  for (const [language, quote] of [["en", "Regular leaf observation and dated photographs help record visible changes."], ["hi", "पत्तियों का अवलोकन और तारीख वाली तस्वीरें लक्षण दर्ज करने में मदद करती हैं।"]]) await rag.index({ sourceId: source.id, url: `https://fixtures.example.invalid/plant-${language}`, title: `Fixture plant note ${language}`, language, publishedAt: "2024-01-15", reviewExpiresAt: expires.toISOString(), crops: ["wheat"], states: [], topic: "plant-health", safety: "GENERAL", mimeType: "text/plain", contentBase64: Buffer.from(quote).toString("base64"), rightsConfirmed: true, permissionReference: "Test-owned material" }, owner.id, async () => undefined);
  const page = await context.newPage(), errors = []; page.on("pageerror", (e) => errors.push(e.message)); await mkdir("../.local-checks/step124", { recursive: true });
  for (const [locale, text] of [["en", en], ["hi", hi]]) {
    await page.goto(`${origin}/${locale}`); await expect(page.getByRole("link", { name: text.open, exact: true })).toHaveAttribute("href", `/${locale}/farmer/crop-health`); await page.goto(`${origin}/${locale}/farmer/dashboard`); await expect(page.getByRole("link", { name: text.open, exact: true })).toBeVisible(); await page.setViewportSize({ width: 320, height: 900 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto(`${origin}/${locale}/farmer/crop-health`); await expect(page.getByRole("heading", { name: text.title, exact: true })).toBeVisible();
    const buffers = await Promise.all(["green", "yellow"].map((background) => sharp({ create: { width: 160, height: 128, channels: 3, background } }).jpeg().withMetadata({ orientation: 6 }).toBuffer()));
    await page.getByLabel(text.gallery, { exact: true }).setInputFiles(buffers.map((buffer, i) => ({ name: `crop-${i}.jpg`, mimeType: "image/jpeg", buffer }))); await page.getByLabel(text.symptom.SPOTS, { exact: true }).check();
    await page.getByRole("button", { name: text.loadFarms, exact: true }).click(); await page.getByLabel(text.farm, { exact: true }).selectOption(farm.id); await page.getByLabel(text.parcel, { exact: true }).selectOption(parcel.id);
    await page.getByRole("combobox", { name: text.crop, exact: true }).selectOption("wheat"); await page.getByLabel(text.storageConsent, { exact: true }).check(); await page.getByRole("button", { name: text.save, exact: true }).click(); await expect(page.getByText(text.saved, { exact: true })).toBeVisible();
    await page.getByLabel(text.contextConsent, { exact: true }).check(); await page.getByLabel(text.processingConsent, { exact: true }).check(); await page.getByRole("button", { name: text.assess, exact: true }).click(); await expect(page.getByRole("heading", { name: text.result, exact: true })).toBeVisible(); await expect(page.getByLabel(text.processingConsent, { exact: true })).not.toBeChecked();
    const saved = await call(context, "/crop-health/assessments"); const current = saved.items[0]; const images = await call(context, "/crop-health/images"); assert.deepEqual(images.items[0].cropDetails.reportedSymptoms, ["SPOTS"]);
    await page.getByLabel(text.guidanceConsent, { exact: true }).check(); await page.getByRole("button", { name: text.getGuidance, exact: true }).click(); await expect(page.getByRole("link", { name: `Fixture plant note ${locale}`, exact: true })).toHaveAttribute("href", `https://fixtures.example.invalid/plant-${locale}`);
    for (const width of [320, 768, 1440]) { await page.setViewportSize({ width, height: 900 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await page.screenshot({ path: `../.local-checks/step124/crop-health-${locale}-${width}.png`, fullPage: true }); }
    assert.deepEqual((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id), []); const storage = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage })); assert.ok(!storage.includes("data:image") && !storage.includes("PRIVATE FARM") && !storage.includes(current.id));
    await page.reload(); await page.getByRole("button", { name: text.view, exact: true }).first().click(); await expect(page.getByRole("heading", { name: text.result, exact: true })).toBeVisible(); await page.getByRole("button", { name: text.readPhoto, exact: true }).first().click(); await expect(page.getByAltText(text.preview.replace("{number}", "1"))).toBeVisible();
    await page.getByRole("region", { name: text.history, exact: true }).getByRole("button", { name: text.delete, exact: true }).first().click(); await page.getByRole("alertdialog").getByRole("button", { name: text.delete, exact: true }).click(); await call(context, `/crop-health/assessments/${current.id}`, "GET", undefined, 404);
    await page.getByRole("region", { name: text.photos, exact: true }).getByRole("button", { name: text.delete, exact: true }).first().click(); await page.getByRole("alertdialog").getByRole("button", { name: text.delete, exact: true }).click();
    enabled = false; await page.reload(); await expect(page.getByText(text.availability, { exact: true })).toBeVisible(); await expect(page.getByRole("button", { name: text.assess, exact: true })).toBeDisabled(); enabled = true;
    const anonymous = await browser.newContext(); t.after(() => anonymous.close()); await call(anonymous, `/crop-health/assessments/${current.id}`, "GET", undefined, 401);
  }
  assert.equal(calls, 2); assert.deepEqual(errors, []);
  const other = await browser.newContext(); t.after(() => other.close()); await activate(other, "+919876543211"); const remaining = await call(context, "/crop-health/images"); await call(other, `/crop-health/images/${remaining.items[0].id}`, "GET", undefined, 404);
});
