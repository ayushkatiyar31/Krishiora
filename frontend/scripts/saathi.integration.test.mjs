import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createServer, request as proxyRequest } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { mkdir } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { disposableMongo } from "../../backend/test/mongo.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../../backend/src/config/database.ts";
import { readAuthConfig } from "../../backend/src/config/auth.ts";
import { readSaathiConfig } from "../../backend/src/config/saathi.ts";
import { readRagConfig } from "../../backend/src/config/rag.ts";
import { createApp } from "../../backend/src/app.ts";
import { KnowledgeSource } from "../../backend/src/modules/rag/model.ts";
import { RagRuntime } from "../../backend/src/modules/rag/runtime.ts";
import { LandParcel } from "../../backend/src/modules/farms/farm.model.ts";
import { ParcelRecord } from "../../backend/src/modules/farms/records.model.ts";
import en from "../messages/saathi/en.json" with { type: "json" };
import hi from "../messages/saathi/hi.json" with { type: "json" };
async function listen(server) { server.listen(0, "127.0.0.1"); await once(server, "listening"); return server.address().port; }
async function freePort() { const server = createServer(); const port = await listen(server); server.close(); await once(server, "close"); return port; }
test("real OTP-authenticated bilingual Saathi, farm consent, RAG citations, recovery, privacy and deletion", { timeout: 240000 }, async (t) => {
  const mongo = await disposableMongo(t, true); assert.ok(mongo); t.after(disconnectDatabase); await connectDatabase(mongo.uri);
  const frontPort = await freePort(), origin = `http://127.0.0.1:${frontPort}`, secret = () => randomBytes(32).toString("hex");
  const auth = readAuthConfig({ NODE_ENV: "test", SMS_PROVIDER: "test", JWT_ACCESS_SECRET: secret(), OTP_HMAC_SECRET: secret(), OTP_RESEND_COOLDOWN_SECONDS: "1" });
  const config = readSaathiConfig({ SAATHI_STORAGE_KEY: secret(), SAATHI_REQUESTS_PER_HOUR: "100" });
  const rag = new RagRuntime({ ...readRagConfig({ NODE_ENV: "test", RAG_EMBEDDING_DIMENSIONS: "3", RAG_SOURCE_HOSTS: "fixtures.example.invalid" }), enabled: true }, { kind: "test", name: "test-only-embeddings", model: "fixture", dimensions: 3, async embed() { return { vectors: [[1, 0, 0]], tokens: 10 }; } });
  let modelCalls = 0;
  const provider = { kind: "test", name: "Controlled test provider", model: "fixture", async generate(input) {
    modelCalls++;
    if (input.schema) {
      const data = JSON.parse(input.messages.at(-1).content), raw = JSON.stringify(data);
      assert.ok(data.farmFacts.some((f) => f.text.includes("6.5")));
      for (const privateValue of ["Saathi Fixture Farm", "Browser Farmer", "+919876543210", "PRIVATE SOIL CARD"]) assert.ok(!raw.includes(privateValue));
      return { output: { language: input.language, kind: "GROUNDED", selections: [{ chunkId: data.passages[0].chunkId, quote: data.passages[0].text }] }, usage: { inputTokens: 100, outputTokens: 30 } };
    }
    return { output: { language: input.language, kind: "EDUCATIONAL", explanation: input.language === "hi" ? "खेत का हिस्सा किसान के रिकॉर्ड में दर्ज ज़मीन का एक भाग है।" : "A parcel is a recorded part of a farm." }, usage: { inputTokens: 30, outputTokens: 20 } };
  } };
  const sms = new Map();
  const api = createServer(createApp(origin, isDatabaseReady, auth, { async send(message) { sms.set("latest", message); return { accepted: true }; } }, undefined, undefined, undefined, undefined, undefined, { config, rag, provider }));
  const apiPort = await listen(api); t.after(() => api.close());
  const nextPort = await freePort();
  const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(nextPort)], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, NODE_ENV: "production", SITE_ORIGIN: origin, AUTH_API_ORIGIN: origin } });
  t.after(() => { if (next.exitCode === null) next.kill(); });
  let ready = false;
  for (let i = 0; i < 150; i++) { if (await fetch(`http://127.0.0.1:${nextPort}/en`).then((r) => r.ok).catch(() => false)) { ready = true; break; } await delay(200); }
  assert.ok(ready, "production Next started");
  const proxy = createServer((req, res) => { const upstream = proxyRequest({ hostname: "127.0.0.1", port: req.url.startsWith("/api/") ? apiPort : nextPort, path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${frontPort}` } }, (response) => { res.writeHead(response.statusCode, response.headers); response.pipe(res); }); upstream.on("error", () => res.destroy()); req.pipe(upstream); });
  proxy.listen(frontPort, "127.0.0.1"); await once(proxy, "listening"); t.after(() => proxy.close());
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined) }); t.after(() => browser.close());
  const context = await browser.newContext(); t.after(() => context.close());
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  async function call(client, path, method = "GET", data, expected = 200) { const result = await client.request.fetch(origin + "/api/v1" + path, { method, headers: { Origin: origin, ...(method === "POST" ? { "X-Krishiora-CSRF": "1", "Content-Type": "application/json" } : {}) }, ...(data ? { data } : {}) }); assert.equal(result.status(), expected, path); return result.status() === 204 ? null : result.json(); }
  async function authenticate(client, phoneNumber) { const c = await call(client, "/auth/request-otp", "POST", { phoneNumber, preferredLanguage: "en" }); await call(client, "/auth/verify-otp", "POST", { phoneNumber, challengeId: c.challengeId, otp: sms.get("latest").otp }, 204); }
  await authenticate(context, "+919876543210");
  await call(context, "/onboarding/select-role", "POST", { role: "FARMER" }, 204);
  await call(context, "/onboarding/farmer", "POST", { fullName: "Browser Farmer", state: "Haryana", district: "Hisar", village: "Hisar", preferredLanguage: "en" }, 204);
  await call(context, "/auth/logout", "POST", {}, 204); await delay(1100); await authenticate(context, "+919876543210");
  const owner = await call(context, "/auth/me");
  const farm = await call(context, "/farms", "POST", { requestId: randomUUID(), name: "Saathi Fixture Farm", state: "Haryana", district: "Hisar", village: "Hisar", ownershipType: "OWNED" }, 201);
  const parcel = await LandParcel.create({ farmId: farm.id, name: "Fixture parcel", area: 2, unit: "ACRE" });
  await ParcelRecord.create({ parcelId: parcel._id, kind: "soil", source: "LAB", testDate: new Date(Date.now() + 19800000).toISOString().slice(0, 10), ph: 6.5, card: Buffer.from("PRIVATE SOIL CARD") });
  const source = await KnowledgeSource.create({ host: "fixtures.example.invalid", publisher: "Original synthetic fixture, not an actual publication", authority: "GOVERNMENT", permissionBasis: "EXPLICIT_PERMISSION", permissionEvidenceUrl: "https://fixtures.example.invalid/rights", permissionReference: "Test-owned material", rightsConfirmed: true, aiProcessingApproved: true, reviewedBy: owner.id, reviewedAt: new Date(), reviewExpiresAt: new Date(Date.now() + 86400000) });
  for (const [language, quote] of [["en", "Soil texture describes the proportions of sand, silt and clay in a soil sample."], ["hi", "मिट्टी की बनावट में रेत, गाद और चिकनी मिट्टी का अनुपात शामिल होता है। यह मिट्टी के नमूने की एक विशेषता है।"]]) await rag.index({ sourceId: source.id, url: `https://fixtures.example.invalid/soil-${language}`, title: `Fixture soil guide ${language}`, language, publishedAt: "2024-01-15", reviewExpiresAt: new Date(Date.now() + 86400000).toISOString(), crops: [], states: [], topic: "general", safety: "GENERAL", mimeType: "text/plain", contentBase64: Buffer.from(quote).toString("base64"), rightsConfirmed: true, permissionReference: "Test-owned material" }, owner.id, async () => undefined);
  const page = await context.newPage(), errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await mkdir("../.local-checks/step114", { recursive: true });
  for (const [locale, text] of [["en", en], ["hi", hi]]) {
    await page.goto(`${origin}/${locale}/farmer/saathi`);
    await expect(page.getByRole("heading", { name: text.title, exact: true })).toBeVisible();
    await page.getByLabel(text.mode, { exact: true }).selectOption("FARM_CONTEXT");
    await page.getByLabel(text.farm, { exact: true }).selectOption(farm.id);
    await page.getByLabel(text.category.SOIL, { exact: true }).check();
    await page.getByLabel(text.question, { exact: true }).fill(locale === "en" ? "Explain my soil texture records" : "मेरी मिट्टी की बनावट के रिकॉर्ड समझाएँ");
    await page.getByLabel(text.storageConsent, { exact: true }).check(); await page.getByLabel(text.contextConsent, { exact: true }).check();
    await page.getByRole("button", { name: text.preview, exact: true }).click();
    await expect(page.getByRole("heading", { name: text.previewTitle, exact: true })).toBeVisible();
    await expect(page.getByLabel(text.contextConsent, { exact: true })).not.toBeChecked();
    await page.getByLabel(text.contextConsent, { exact: true }).check(); await page.getByLabel(text.providerConsent, { exact: true }).check();
    await page.getByRole("button", { name: text.send, exact: true }).click();
    await expect(page.getByText(text.labels.PERSONALIZED_RECORDS, { exact: true })).toBeVisible();
    await page.getByText(text.sources, { exact: true }).click();
    await expect(page.getByRole("link", { name: `Fixture soil guide ${locale}`, exact: true })).toHaveAttribute("href", `https://fixtures.example.invalid/soil-${locale}`);
    await page.getByText(text.freshness, { exact: true }).click(); await expect(page.getByText(text.uncertain, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: text.copy, exact: true }).click(); await expect(page.getByText(text.copied, { exact: true })).toBeVisible();
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /fixtures.example.invalid/);
    for (const width of [320, 768, 1440]) { await page.setViewportSize({ width, height: 900 }); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); await page.screenshot({ path: `../.local-checks/step114/saathi-${locale}-${width}.png`, fullPage: true }); }
    assert.deepEqual((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id), []);
    const saved = await call(context, "/saathi/conversations"); const currentId = saved.items[0].id;
    await page.getByRole("button", { name: text.newChat, exact: true }).click(); await page.getByRole("button", { name: new RegExp(locale === "en" ? "Chat from" : "की बातचीत") }).first().click();
    await expect(page.getByText(text.labels.PERSONALIZED_RECORDS, { exact: true })).toBeVisible();
    const before = modelCalls;
    await page.getByLabel(text.mode, { exact: true }).selectOption("RECORD_TERMS"); await page.getByLabel(text.question, { exact: true }).fill(locale === "en" ? "Explain a parcel" : "खेत का हिस्सा क्या है"); await page.getByLabel(text.providerConsent, { exact: true }).check();
    await page.route(`**/conversations/${currentId}/messages`, async (route) => { await route.fetch(); await route.abort("failed"); }, { times: 1 });
    await page.getByRole("button", { name: text.send, exact: true }).click(); await expect(page.getByRole("alert").filter({ hasText: text.error.network })).toContainText(text.error.network);
    await page.getByLabel(text.providerConsent, { exact: true }).check(); await page.getByRole("button", { name: text.retry, exact: true }).click();
    await expect(page.getByText(text.labels.EDUCATIONAL, { exact: true })).toBeVisible(); assert.equal(modelCalls, before + 1, "lost delivery recovery must not generate twice");
    const browserStorage = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage })); assert.ok(!browserStorage.includes("Soil texture") && !browserStorage.includes("Browser Farmer") && !browserStorage.includes("6.5"));
    const anonymous = await browser.newContext(); t.after(() => anonymous.close()); await call(anonymous, `/saathi/conversations/${currentId}`, "GET", undefined, 401);
    const crossOwner = await browser.newContext(); t.after(() => crossOwner.close()); await authenticate(crossOwner, locale === "en" ? "+919876543211" : "+919876543212"); await call(crossOwner, "/onboarding/select-role", "POST", { role: "FARMER" }, 204); await call(crossOwner, "/onboarding/farmer", "POST", { fullName: "Other Farmer", state: "Haryana", district: "Hisar", village: "Hisar", preferredLanguage: "en" }, 204); await call(crossOwner, "/auth/logout", "POST", {}, 204); await delay(1100); await authenticate(crossOwner, locale === "en" ? "+919876543211" : "+919876543212"); await call(crossOwner, `/saathi/conversations/${currentId}`, "GET", undefined, 404);
    await page.getByRole("button", { name: text.delete, exact: true }).first().click(); await page.getByRole("alertdialog").getByRole("button", { name: text.delete, exact: true }).click();
    await expect(page.getByRole("heading", { name: text.welcome, exact: true })).toBeVisible(); await call(context, `/saathi/conversations/${currentId}`, "GET", undefined, 404);
  }
  await page.getByRole("button", { name: "लॉगआउट", exact: true }).count().then(async (count) => { if (count) await page.getByRole("button", { name: "लॉगआउट", exact: true }).click(); else await call(context, "/auth/logout", "POST", {}, 204); });
  assert.deepEqual(errors, []);
});
