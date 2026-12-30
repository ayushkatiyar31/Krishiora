import { createRequire } from "node:module";
import { CropCycle } from "../../backend/src/modules/farms/crop.model.ts";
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
import { LandParcel } from "../../backend/src/modules/farms/farm.model.ts";
import { ParcelRecord } from "../../backend/src/modules/farms/records.model.ts";
import en from "../messages/profit/en.json" with { type: "json" };
import hi from "../messages/profit/hi.json" with { type: "json" };
async function listen(server) { server.listen(0, "127.0.0.1"); await once(server, "listening"); return server.address().port; }
async function freePort() { const s = createServer(), p = await listen(s); s.close(); await once(s, "close"); return p; }
test("authenticated bilingual Profit: records, private receipts, analytics, budgets and accessible layouts", { timeout: 240000 }, async (t) => {
    const db = await disposableMongo(t, true);
    assert.ok(db);
    t.after(disconnectDatabase);
    await connectDatabase(db.uri);
    const frontPort = await freePort(), origin = `http://127.0.0.1:${frontPort}`, secret = () => randomBytes(32).toString("hex");
    const auth = readAuthConfig({ NODE_ENV: "test", SMS_PROVIDER: "test", JWT_ACCESS_SECRET: secret(), OTP_HMAC_SECRET: secret(), OTP_RESEND_COOLDOWN_SECONDS: "1", PROFIT_STORAGE_KEY: secret() });
    const receiptKey = auth.profit.storageKey;
    const sms = new Map();
    let failReads = false;
    const app = createApp(origin, isDatabaseReady, auth, { async send(m) { sms.set("latest", m); return { accepted: true }; } });
    const api = createServer((req, res) => { if (failReads && req.url.startsWith("/api/v1/profit/records?")) {
        res.writeHead(503, { "content-type": "application/json" });
        res.end(JSON.stringify({ code: "DATABASE_UNAVAILABLE" }));
        return;
    } app(req, res); });
    const apiPort = await listen(api);
    t.after(() => api.close());
    const nextPort = await freePort(), next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(nextPort)], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, NODE_ENV: "production", SITE_ORIGIN: origin, AUTH_API_ORIGIN: origin } });
    t.after(() => { if (next.exitCode === null)
        next.kill(); });
    let ready = false;
    for (let i = 0; i < 150; i++) {
        if (await fetch(`http://127.0.0.1:${nextPort}/en`).then(r => r.ok).catch(() => false)) {
            ready = true;
            break;
        }
        await delay(200);
    }
    assert.ok(ready);
    const proxy = createServer((req, res) => { const upstream = proxyRequest({ hostname: "127.0.0.1", port: req.url.startsWith("/api/") ? apiPort : nextPort, path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${frontPort}` } }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); }); upstream.on("error", () => res.destroy()); req.pipe(upstream); });
    proxy.listen(frontPort, "127.0.0.1");
    await once(proxy, "listening");
    t.after(() => proxy.close());
    const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined) });
    t.after(() => browser.close());
    const context = await browser.newContext({ reducedMotion: "reduce" });
    t.after(() => context.close());
    async function call(client, path, method = "GET", data, status = 200) { const r = await client.request.fetch(origin + "/api/v1" + path, { method, headers: { Origin: origin, ...(method === "POST" ? { "Content-Type": "application/json", "X-Krishiora-CSRF": "1" } : {}) }, ...(data ? { data } : {}) }); assert.equal(r.status(), status, path); return status === 204 ? null : r.json(); }
    async function signin(client, phone) { const c = await call(client, "/auth/request-otp", "POST", { phoneNumber: phone, preferredLanguage: "en" }); await call(client, "/auth/verify-otp", "POST", { challengeId: c.challengeId, phoneNumber: phone, otp: sms.get("latest").otp }, 204); }
    async function activate(client, phone) { await signin(client, phone); await call(client, "/onboarding/select-role", "POST", { role: "FARMER" }, 204); await call(client, "/onboarding/farmer", "POST", { fullName: "Controlled Profit Farmer", state: "Haryana", district: "Hisar", village: "Hisar", preferredLanguage: "en" }, 204); await call(client, "/auth/logout", "POST", {}, 204); await delay(1100); await signin(client, phone); }
    await activate(context, "+919876543210");
    const farm = await call(context, "/farms", "POST", { requestId: randomUUID(), name: "PRIVATE PROFIT FARM", state: "Haryana", district: "Hisar", village: "Hisar", ownershipType: "OWNED" }, 201);
    const parcel = await LandParcel.create({ farmId: farm.id, name: "Recorded parcel", area: 2, unit: "BIGHA" });
    await ParcelRecord.create({ parcelId: parcel._id, kind: "soil", source: "LAB", ph: 6.3, testDate: "2026-10-01" });
    const owner = await call(context, "/auth/me");
    const cycle = await CropCycle.create({ owner: owner.id, farmId: farm.id, parcelId: parcel.id, requestId: randomUUID(), crop: "wheat", season: "RABI", area: 2, unit: "BIGHA", status: "HARVESTED", sowingDate: "2026-10-01", actualYield: 100, yieldUnit: "kg" });
    const sharp = createRequire(new URL("../../backend/package.json", import.meta.url))("sharp");
    const bytes = await sharp({ create: { width: 40, height: 40, channels: 3, background: "white" } }).jpeg().toBuffer();
    await mkdir("../.local-checks/step164", { recursive: true });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", e => errors.push(e.message));
    async function layout(locale, view, width) { await page.setViewportSize({ width, height: 900 }); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); const axe = await new AxeBuilder({ page }).analyze(); assert.equal(axe.violations.length, 0, JSON.stringify(axe.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })))); await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: "../.local-checks/step164/profit-" + locale + "-" + view + "-" + width + ".png", fullPage: true }); }
    for (const [locale, m] of [["en", en], ["hi", hi]]) {
        let dropCreate = locale === "en";
        await page.route("**/api/v1/profit/records", async (route) => { if (dropCreate && route.request().method() === "POST") {
            dropCreate = false;
            await route.fetch();
            await route.abort("failed");
        }
        else
            await route.continue(); });
        await page.goto(origin + "/" + locale);
        await expect(page.getByRole("link", { name: m.open, exact: true })).toHaveAttribute("href", "/" + locale + "/farmer/profit");
        await page.goto(origin + "/" + locale + "/farmer/dashboard");
        await expect(page.getByRole("link", { name: m.open, exact: true })).toBeVisible();
        await page.goto(origin + "/" + locale + "/farmer/profit");
        await expect(page.getByRole("heading", { name: m.title, exact: true })).toBeVisible();
        await page.getByLabel(m.farm, { exact: true }).selectOption(farm.id);
        await page.getByRole("button", { name: m.add, exact: true }).click();
        let form = page.locator("form").filter({ has: page.getByLabel(m.amount) });
        for (const width of [320, 768, 1440])
            await layout(locale, "transaction-form", width);
        await form.getByLabel(m.amount).fill("100.10");
        await form.getByLabel(m.notes).fill("PRIVATE expense " + locale);
        await form.getByLabel(m.cycle).selectOption(cycle.id);
        await form.getByRole("button", { name: m.save, exact: true }).click();
        if (locale === "en") {
            await expect(form.getByText(m.uncertain, { exact: true })).toBeVisible();
            await form.getByRole("button", { name: m.retry, exact: true }).click();
        }
        let article = page.locator("article").filter({ hasText: "PRIVATE expense " + locale });
        await expect(article).toBeVisible();
        await article.getByRole("button", { name: m.edit, exact: true }).click();
        form = page.locator("form").filter({ has: page.getByLabel(m.amount) });
        await form.getByLabel(m.amount).fill("120.10");
        await form.getByRole("button", { name: m.save, exact: true }).click();
        await expect(article).toContainText("120.10");
        await article.locator("summary").click();
        await layout(locale, "receipt", 320);
        await page.setViewportSize({ width: 1440, height: 900 });
        await article.locator('input[type=file]').setInputFiles({ name: "fixture.jpg", mimeType: "image/jpeg", buffer: bytes });
        await article.getByRole("button", { name: m.upload, exact: true }).click();
        await expect(article.getByRole("button", { name: m.download, exact: true, includeHidden: true })).toHaveCount(1);
        if (!await article.getByRole("button", { name: m.download, exact: true }).isVisible())
            await article.locator("summary").click();
        await expect(article.getByRole("button", { name: m.download, exact: true })).toBeVisible();
        const downloadPromise = page.waitForEvent("download");
        await article.getByRole("button", { name: m.download, exact: true }).click();
        const download = await downloadPromise;
        assert.equal(download.suggestedFilename(), "receipt.jpg");
        auth.profit.storageKey = undefined;
        await article.getByRole("button", { name: m.download, exact: true }).click();
        await expect(article.getByText(m.storage, { exact: true })).toBeVisible();
        auth.profit.storageKey = receiptKey;
        await article.getByRole("button", { name: m.remove, exact: true }).click();
        await expect(article.getByRole("button", { name: m.download, exact: true, includeHidden: true })).toHaveCount(0);
        await expect(article).toBeVisible();
        await article.getByRole("button", { name: m.history, exact: true }).click();
        await expect(page.getByRole("table", { name: m.history, exact: true })).toBeVisible();
        await page.getByRole("button", { name: m.add, exact: true }).click();
        form = page.locator("form").filter({ has: page.getByLabel(m.kind) }).last();
        await form.getByLabel(m.kind).selectOption("REVENUE");
        await form.getByRole("textbox", { name: m.quantity, exact: true }).fill("10");
        await form.getByLabel(m.rate).fill("25.01");
        await form.getByLabel(m.cycle).selectOption(cycle.id);
        await form.getByRole("button", { name: m.save, exact: true }).click();
        await expect(page.locator("article").filter({ hasText: m.revenue }).first()).toContainText("250.10");
        await page.getByRole("button", { name: m.analytics, exact: true }).click();
        await expect(page.getByRole("figure")).toBeVisible();
        if (locale === "en") {
            await expect(page.getByText("₹130.00", { exact: true }).first()).toBeVisible();
            await expect(page.getByText("51.98%", { exact: true })).toBeVisible();
        }
        for (const width of [320, 768, 1440])
            await layout(locale, "analytics", width);
        await page.getByLabel(m.analytics).selectOption("CATEGORY");
        await expect(page.getByRole("figure")).toBeVisible();
        await page.getByLabel(m.analytics).selectOption("MONTH");
        await expect(page.getByRole("figure")).toBeVisible();
        await page.getByRole("button", { name: m.budgets, exact: true }).click();
        await page.getByRole("button", { name: m.budgetNew, exact: true }).click();
        form = page.locator("form").filter({ has: page.getByLabel(m.budgetName) });
        await form.getByLabel(m.budgetName).fill("PRIVATE budget " + locale);
        await form.getByLabel(m.crop).selectOption("wheat");
        await form.getByLabel(m.codes.SEEDS).fill("200");
        await form.getByLabel(m.yield).fill("20");
        await form.getByLabel(m.price).fill("30");
        await form.getByRole("button", { name: m.save, exact: true }).click();
        const budget = page.locator("article").filter({ has: page.getByRole("heading", { name: "PRIVATE budget " + locale, exact: true }) });
        await expect(budget).toBeVisible();
        await expect(budget).toContainText("600.00");
        await budget.getByRole("button", { name: m.edit, exact: true }).click();
        form = page.locator("form").filter({ has: page.getByLabel(m.budgetName) });
        await form.getByLabel(m.codes.SEEDS).fill("220");
        await form.getByRole("button", { name: m.save, exact: true }).click();
        await expect(budget).toContainText("220.00");
        await budget.getByRole("button", { name: m.details, exact: true }).click();
        await expect(page.getByRole("heading", { name: m.scenario, exact: true })).toBeVisible();
        const sf = page.locator("form").filter({ has: page.getByRole("group", { name: m.worst, exact: true }) });
        for (const name of [m.worst, m.baseline, m.best]) {
            const g = sf.getByRole("group", { name, exact: true });
            await g.getByLabel(m.codes.SEEDS).fill("100");
            await g.getByLabel(m.yield).fill("10");
            await g.getByLabel(m.price).fill("20");
        }
        await sf.getByRole("button", { name: m.save, exact: true }).click();
        await expect(page.getByRole("heading", { name: m.scenarios, exact: true })).toBeVisible();
        await expect(page.locator("article").filter({ hasText: m.worst }).last()).toContainText("100.00");
        for (const width of [320, 768, 1440])
            await layout(locale, "budgets", width);
        await page.getByRole("button", { name: m.records, exact: true }).click();
        await page.getByLabel(m.search).fill("PRIVATE expense " + locale);
        await page.getByRole("button", { name: m.apply, exact: true }).click();
        await expect(page.locator("article")).toHaveCount(1);
        await page.locator("article").getByRole("button", { name: m.archive, exact: true }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: m.archive, exact: true }).click();
        await expect(page.getByText(m.empty, { exact: true })).toBeVisible();
        failReads = true;
        await page.getByRole("button", { name: m.retry, exact: true }).last().click();
        await expect(page.getByText(m.error, { exact: true })).toBeVisible();
        failReads = false;
        await page.getByRole("button", { name: m.retry, exact: true }).last().click();
        await expect(page.getByText(m.empty, { exact: true })).toBeVisible();
        assert.equal(await page.evaluate(() => Object.values({ ...localStorage, ...sessionStorage }).some(v => String(v).includes("PRIVATE expense") || String(v).includes("PRIVATE budget"))), false);
    }
    const foreign = await browser.newContext();
    t.after(() => foreign.close());
    await activate(foreign, "+919876543211");
    assert.equal((await call(foreign, "/profit/records")).total, 0);
    const anon = await browser.newContext();
    t.after(() => anon.close());
    await call(anon, "/profit/records", "GET", undefined, 401);
    const anonymous = await anon.newPage();
    await anonymous.goto(origin + "/hi/farmer/profit");
    await expect(anonymous).toHaveURL(/\/hi\/login/);
    assert.deepEqual(errors, []);
    await writeFile("../.local-checks/step164/browser-report.json", JSON.stringify({ passed: true, locales: ["en", "hi"], widths: [320, 768, 1440], pageErrors: errors.length, liveProviders: false, generatedAt: new Date().toISOString() }));
});
