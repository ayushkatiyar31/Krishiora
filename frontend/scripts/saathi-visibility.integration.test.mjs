import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { disposableMongo } from "../../backend/test/mongo.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../../backend/src/config/database.ts";
import { createApp } from "../../backend/src/app.ts";
import { readAuthConfig } from "../../backend/src/config/auth.ts";
import { readSaathiConfig } from "../../backend/src/config/saathi.ts";
import en from "../messages/saathi/en.json" with { type: "json" };
import hi from "../messages/saathi/hi.json" with { type: "json" };
import authEn from "../messages/auth/en.json" with { type: "json" };
import homeEn from "../messages/home/en.json" with { type: "json" };
import homeHi from "../messages/home/hi.json" with { type: "json" };
async function freePort() { const s = createServer().listen(0, "127.0.0.1"); await once(s, "listening"); const p = s.address().port; await new Promise((r) => s.close(r)); return p; }

test("real authenticated Saathi discovery across disabled, record-only and controlled-provider states", { timeout: 240000 }, async (t) => {
  const running = process.env.VERIFY_RUNNING_SAATHI === "1";
  const frontPort = running ? 3000 : await freePort(), apiPort = running ? 4000 : await freePort();
  const host = running ? "localhost" : "127.0.0.1", origin = `http://${host}:${frontPort}`, apiOrigin = `http://${host}:${apiPort}`;
  if (running) {
    assert.equal((await fetch(origin + "/en")).status, 200, "existing local frontend must be running");
    const occupied = await fetch(apiOrigin + "/api/v1/health", { signal: AbortSignal.timeout(1000) }).then(() => true).catch(() => false);
    assert.equal(occupied, false, "never replace an existing backend");
  }
  const mongo = await disposableMongo(t, true); assert.ok(mongo); t.after(disconnectDatabase); await connectDatabase(mongo.uri);
  const secret = () => randomBytes(32).toString("hex");
  const auth = readAuthConfig({ NODE_ENV: "test", SMS_PROVIDER: "test", JWT_ACCESS_SECRET: secret(), OTP_HMAC_SECRET: secret(), OTP_RESEND_COOLDOWN_SECONDS: "1" });
  const disabled = readSaathiConfig({}), configured = readSaathiConfig({ SAATHI_STORAGE_KEY: secret() });
  let latest, phase = 0, generationCalls = 0;
  const sms = { async send(message) { latest = message; return { accepted: true }; } };
  const provider = { kind: "test", name: "Controlled test provider", model: "visibility-fixture", async generate(input) { generationCalls++; return { output: { language: input.language, kind: "EDUCATIONAL", explanation: input.language === "hi" ? "खेत का हिस्सा रिकॉर्ड में दर्ज ज़मीन का एक भाग है।" : "A parcel is a named part of a farm record." }, usage: { inputTokens: 20, outputTokens: 15 } }; } };
  const apps = [{ config: disabled }, { config: configured }, { config: configured, provider }].map((deps) => createApp(origin, isDatabaseReady, auth, sms, undefined, undefined, undefined, undefined, undefined, deps));
  const api = createServer((req, res) => apps[phase](req, res)); api.listen(apiPort, "127.0.0.1"); await once(api, "listening"); t.after(() => api.close());
  if (!running) {
    const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(frontPort)], { windowsHide: true, stdio: "ignore", env: { ...process.env, NODE_ENV: "production", AUTH_API_ORIGIN: apiOrigin, SITE_ORIGIN: origin } });
    t.after(() => { if (next.exitCode === null) next.kill(); });
    let ready = false; for (let i = 0; i < 150; i++) { if (await fetch(origin + "/en").then((r) => r.ok).catch(() => false)) { ready = true; break; } await delay(200); } assert.ok(ready, "production Next started");
  }
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined) }); t.after(() => browser.close());
  const context = await browser.newContext(); t.after(() => context.close());
  async function post(path, body, expected = 204) { const r = await context.request.post(apiOrigin + "/api/v1" + path, { headers: { Origin: origin, "X-Krishiora-CSRF": "1" }, data: body }); assert.equal(r.status(), expected, path); return expected === 204 ? null : r.json(); }
  const phoneNumber = "+919876543210";
  const challenge = await post("/auth/request-otp", { phoneNumber, preferredLanguage: "en" }, 200);
  await post("/auth/verify-otp", { phoneNumber, challengeId: challenge.challengeId, otp: latest.otp });
  await post("/onboarding/select-role", { role: "FARMER" });
  await post("/onboarding/farmer", { fullName: "Saathi Discovery Farmer", state: "Haryana", district: "Hisar", village: "Hisar", preferredLanguage: "en" });
  await post("/auth/logout", {}); await delay(1100);
  const page = await context.newPage(), errors = []; page.on("pageerror", (e) => errors.push(e.message));
  const connectivity = [];
  page.on("requestfailed", (req) => { if (req.url().includes("/api/v1/")) connectivity.push({ url: req.url(), failure: req.failure()?.errorText }); });
  page.on("response", (res) => { if (res.url().endsWith("/auth/me")) connectivity.push({ url: res.url(), status: res.status(), allowedOrigin: res.headers()["access-control-allow-origin"], credentials: res.headers()["access-control-allow-credentials"] }); });
  page.on("console", (message) => { if (message.type() === "error") connectivity.push({ browserError: message.text().replace(/https?:\/\/\S+/g, "[URL]").slice(0, 250) }); });
  await page.goto(origin + "/en/login");
  await page.getByRole("textbox", { name: new RegExp(authEn.phone) }).fill("9876543210").catch(async (error) => { await mkdir("../.local-checks/saathi-visibility", { recursive: true }); await page.screenshot({ path: "../.local-checks/saathi-visibility/login-failure.png", fullPage: true }); console.info("VISIBILITY_LOGIN_DIAGNOSTICS", JSON.stringify({ connectivity, pageErrors: errors })); throw error; });
  await page.getByRole("button", { name: authEn.send, exact: true }).click();
  const otp = page.getByRole("textbox", { name: authEn.otp, exact: true }); await otp.waitFor(); await otp.fill(latest.otp);
  await page.getByRole("button", { name: authEn.verify, exact: true }).click();
  await expect(page).toHaveURL(origin + "/en/farmer/dashboard");
  const folder = `../.local-checks/saathi-visibility/${running ? "running" : "production"}`; await mkdir(folder, { recursive: true });
  for (const [locale, text, publicText] of [["en", en, homeEn], ["hi", hi, homeHi]]) {
    for (const width of [1440, 320]) {
      await page.setViewportSize({ width, height: 900 }); await page.goto(`${origin}/${locale}/farmer/dashboard`);
      const card = page.getByRole("region", { name: text.title, exact: true });
      await expect(card.getByText(text.discovery.disabled, { exact: true })).toBeVisible();
      await expect(card.getByRole("link", { name: text.discovery.open, exact: true })).toBeInViewport();
      const nav = page.locator(`nav a[href='/${locale}/farmer/saathi']`); await expect(nav).toHaveCount(1); await expect(nav).toBeInViewport();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.deepEqual((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id), []);
      await page.screenshot({ path: `${folder}/dashboard-${locale}-${width}.png`, fullPage: true });
      await nav.click(); await expect(page).toHaveURL(`${origin}/${locale}/farmer/saathi`);
      await expect(page.getByText(text.serviceUnavailable, { exact: true })).toBeVisible();
      await expect(page.getByText(text.providerNone, { exact: true })).toBeVisible();
      await expect(page.getByLabel(text.question, { exact: true })).toBeDisabled();
      await expect(page.getByRole("alert").filter({ hasText: text.error.unavailable })).toHaveCount(0);
      await expect(page.locator(`nav a[href='/${locale}/farmer/saathi']`)).toHaveAttribute("aria-current", "page");
      await page.screenshot({ path: `${folder}/saathi-disabled-${locale}-${width}.png`, fullPage: true });
      assert.deepEqual((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id), []);
    }
    await page.goto(`${origin}/${locale}`);
    for (const width of [320, 1440]) { await page.setViewportSize({ width, height: 900 }); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${folder}/homepage-${locale}-${width}.png`, fullPage: true }); }
    await page.getByRole("link", { name: publicText.saathiDiscovery.open, exact: true }).click();
    await expect(page).toHaveURL(`${origin}/${locale}/farmer/saathi`);
    await page.goto(`${origin}/${locale}/services`); await expect(page.getByRole("link", { name: publicText.saathiDiscovery.open, exact: true })).toHaveAttribute("href", `/${locale}/farmer/saathi`);
  }
  for (const [stage, key] of [[1, "records"], [2, "ready"]]) {
    phase = stage;
    for (const [locale, text] of [["en", en], ["hi", hi]]) {
      await page.goto(`${origin}/${locale}/farmer/dashboard`); await expect(page.getByText(text.discovery[key], { exact: true })).toBeVisible();
      await page.getByRole("link", { name: text.discovery.open, exact: true }).click();
      if (stage === 1) await expect(page.getByText(text.recordsOnly, { exact: true })).toBeVisible();
      else {
        await page.getByLabel(text.question, { exact: true }).fill(locale === "en" ? "Explain a parcel record" : "खेत का हिस्सा समझाएँ");
        await page.getByLabel(text.storageConsent, { exact: true }).check(); await page.getByLabel(text.providerConsent, { exact: true }).check();
        await page.getByRole("button", { name: text.send, exact: true }).click();
        await expect(page.getByText(text.labels.EDUCATIONAL, { exact: true })).toBeVisible();
      }
      await page.screenshot({ path: `${folder}/saathi-${key}-${locale}.png`, fullPage: true });
    }
  }
  assert.equal(generationCalls, 2, "only explicitly consented questions invoke the controlled model");
  assert.deepEqual(errors, []);
  await post("/auth/logout", {});
  console.info(`SAATHI_VISIBILITY_VERIFIED frontend=${origin} api=${apiOrigin} infrastructure=disposable providers=controlled screenshots=${folder}`);
});
