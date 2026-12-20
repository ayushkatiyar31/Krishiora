import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createServer, request as proxyRequest } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { disposableMongo } from "../../backend/test/mongo.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../../backend/src/config/database.ts";
import { readAuthConfig } from "../../backend/src/config/auth.ts";
import { readAdminAuthConfig } from "../../backend/src/config/admin-auth.ts";
import { provisionAdmin } from "../../backend/src/modules/admin/admin.service.ts";
import { base32Encode, totpCode } from "../../backend/src/modules/admin/admin.security.ts";
import { createApp } from "../../backend/src/app.ts";
import { RetailerProfile } from "../../backend/src/modules/onboarding/retailer.model.ts";
import { RetailerShop } from "../../backend/src/modules/onboarding/retailer-shop.model.ts";
import { UserModel } from "../../backend/src/modules/users/user.model.ts";
import en from "../messages/shops/en.json" with { type: "json" };
import hi from "../messages/shops/hi.json" with { type: "json" };

async function listen(server) {
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  return server.address().port;
}
async function freePort() {
  const server = createServer(); const port = await listen(server);
  server.close(); await once(server, "close"); return port;
}

test("real authenticated shop publication, discovery, details and removal", { timeout: 360000 }, async (t) => {
  const mongo = await disposableMongo(t, true); assert.ok(mongo, "isolated MongoDB is required");
  t.after(disconnectDatabase); await connectDatabase(mongo.uri);
  const frontPort = await freePort(); const origin = `http://127.0.0.1:${frontPort}`;
  const secret = () => randomBytes(32).toString("hex");
  const env = { NODE_ENV: "test", SMS_PROVIDER: "test", JWT_ACCESS_SECRET: secret(), OTP_HMAC_SECRET: secret(), ADMIN_JWT_ACCESS_SECRET: secret(), ADMIN_MFA_ENCRYPTION_KEY: secret(), NEARBY_SHOP_REQUESTS_PER_HOUR: "300", OTP_RESEND_COOLDOWN_SECONDS: "1" };
  const config = readAuthConfig(env); const adminConfig = readAdminAuthConfig(env);
  const messages = new Map();
  const api = createServer(createApp(origin, isDatabaseReady, config, { async send(message) { messages.set(message.phoneNumber ?? message.to, message); messages.set("latest", message); return { accepted: true }; } }, undefined, undefined, undefined, undefined, adminConfig));
  const apiPort = await listen(api); t.after(() => api.close());
  const nextPort = await freePort();
  const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(nextPort)], {
    windowsHide: true, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, NODE_ENV: "production", SITE_ORIGIN: origin, AUTH_API_ORIGIN: origin },
  });
  t.after(() => { if (next.exitCode === null) next.kill(); });
  let ready = false;
  for (let i = 0; i < 150; i++) { if (await fetch(`http://127.0.0.1:${nextPort}/en`).then((r) => r.ok).catch(() => false)) { ready = true; break; } await delay(200); }
  assert.ok(ready, "production Next server started");
  const proxy = createServer((req, res) => {
    const upstream = proxyRequest({ hostname: "127.0.0.1", port: req.url.startsWith("/api/") ? apiPort : nextPort, path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${frontPort}` } }, (response) => { res.writeHead(response.statusCode, response.headers); response.pipe(res); });
    upstream.on("error", () => res.destroy()); req.pipe(upstream);
  });
  proxy.listen(frontPort, "127.0.0.1"); await once(proxy, "listening"); t.after(() => proxy.close());
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined) }); t.after(() => browser.close());
  const retailer = await browser.newContext({ baseURL: origin });
  const farmer = await browser.newContext({ baseURL: origin });
  await farmer.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: {
      getCurrentPosition: (_success, failure) => failure({ code: 1 }),
    } });
  });
  const administrator = await browser.newContext({ baseURL: origin });
  const headers = { origin, "X-Krishiora-CSRF": "1" };
  async function call(context, path, method = "GET", data, expected = 200) {
    const response = await context.request.fetch(origin + "/api/v1" + path, { method, headers, ...(data ? { data } : {}) });
    assert.equal(response.status(), expected, `${method} ${path}`);
    return response.status() === 204 ? null : response.json();
  }
  async function authenticate(context, phoneNumber) {
    const challenge = await call(context, "/auth/request-otp", "POST", { phoneNumber, preferredLanguage: "en" });
    await call(context, "/auth/verify-otp", "POST", { phoneNumber, challengeId: challenge.challengeId, otp: messages.get("latest").otp }, 204);
  }
  // Real OTP verification establishes HttpOnly cookies in each browser context.
  await authenticate(retailer, "+919876543210");
  await call(retailer, "/onboarding/select-role", "POST", { role: "RETAILER" }, 204);
  await call(retailer, "/onboarding/retailer", "POST", { ownerName: "Test Owner", shopName: "Journey Shop", businessCategory: "AGRI_INPUTS", contactNumber: "+919876543210", state: "Haryana", district: "Hisar", villageCity: "Hisar", pinCode: "125001", address: "Market Road", productCategories: ["SEEDS"] }, 204);
  await call(retailer, "/onboarding/retailer/verification", "POST", { legalName: "Journey Shop", licences: [], documents: [{ kind: "BUSINESS_REGISTRATION", filename: "registration.pdf", mimeType: "application/pdf", data: Buffer.from("%PDF-1.4\n% test only\n%%EOF").toString("base64") }] }, 204);
  const seed = base32Encode(randomBytes(20)); const password = randomBytes(24).toString("base64") + "aA1!";
  await provisionAdmin({ fullName: "Test Admin", phoneNumber: "+919876543212", password, totpSecret: seed }, adminConfig);
  await call(administrator, "/admin-auth/login", "POST", { phoneNumber: "+919876543212", password, totp: totpCode(seed, Math.floor(Date.now() / 30000)) });
  const applications = await call(administrator, "/admin/retailer-verifications?status=PENDING");
  await call(administrator, `/admin/retailer-verifications/${applications.items[0].id}/decision`, "POST", { decision: "APPROVE", reason: "", reviewVersion: 0 });

  const retailerPage = await retailer.newPage(); const pageErrors = [];
  retailerPage.on("pageerror", (error) => pageErrors.push(error.message));
  await retailerPage.goto(origin + "/en/retailer/management");
  await retailerPage.getByLabel(en.latitude).fill("29.15"); await retailerPage.getByLabel(en.longitude).fill("75.72");
  await retailerPage.getByRole("button", { name: en.saveLocation }).click();
  await expect(retailerPage.getByText(en.locationSaved)).toBeVisible();
  const visibility = retailerPage.getByRole("checkbox", { name: /public/i });
  await visibility.check();
  const published = retailerPage.waitForResponse((r) => r.url().endsWith("/retailer/shop") && r.request().method() === "PUT");
  await retailerPage.getByRole("button", { name: "Save shop management" }).click(); assert.equal((await published).status(), 200);
  await authenticate(farmer, "+919876543211");
  await call(farmer, "/onboarding/select-role", "POST", { role: "FARMER" }, 204);
  await call(farmer, "/onboarding/farmer", "POST", { fullName: "Test Farmer", state: "Haryana", district: "Hisar", village: "Hisar", preferredLanguage: "en" }, 204);
  // Completed onboarding does not upgrade the original limited session. Sign in again.
  await call(farmer, "/auth/logout", "POST", {}, 204);
  await delay(1100); // Honor the explicitly configured test resend cooldown.
  await authenticate(farmer, "+919876543211");
  await call(farmer, "/farms", "POST", { requestId: randomUUID(), name: "Journey Farm", state: "Haryana", district: "Hisar", village: "Hisar", ownershipType: "OWNED", latitude: 29.15, longitude: 75.72 }, 201);
  const farmerPage = await farmer.newPage(); farmerPage.on("pageerror", (error) => pageErrors.push(error.message));
  await farmerPage.route("https://tile.openstreetmap.org/**", (route) => {
    assert.equal(route.request().headers().cookie, undefined);
    return route.abort();
  });
  for (const locale of ["en", "hi"]) {
    const text = locale === "en" ? en : hi;
    await farmerPage.goto(`${origin}/${locale}/farmer/shops`);
    await farmerPage.getByRole("button", { name: text.useDevice }).click();
    await expect(farmerPage.getByText(text.denied)).toBeVisible();
    await expect(farmerPage.getByLabel(text.savedFarm)).toBeVisible();
    const farmOption = farmerPage.getByLabel(text.savedFarm).locator("option").filter({ hasText: "Journey Farm" });
    await farmerPage.getByLabel(text.savedFarm).selectOption(await farmOption.getAttribute("value"));
    await farmerPage.getByRole("link", { name: "Journey Shop", exact: true }).click();
    await expect(farmerPage.getByRole("heading", { name: "Journey Shop" })).toBeVisible();
    await expect(farmerPage.getByRole("link", { name: text.directions })).toHaveAttribute("href", "https://www.google.com/maps/dir/?api=1&destination=29.15,75.72");
    await farmerPage.getByRole("button", { name: text.loadMap }).click();
    await expect(farmerPage.getByText(text.mapError)).toBeVisible();
    await farmerPage.getByRole("button", { name: text.hideMap }).click();
    for (const width of [320, 768, 1440]) {
      await farmerPage.setViewportSize({ width, height: 850 });
      assert.ok(await farmerPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    assert.deepEqual((await new AxeBuilder({ page: farmerPage }).analyze()).violations.map((v) => v.id), []);
  }
  const profile = await RetailerProfile.findOne({ shopName: "Journey Shop" }).orFail();
  const shop = await RetailerShop.findOne({ userId: profile.userId }).orFail();
  const query = "/shops/nearby?latitude=29.15&longitude=75.72";
  const discovery = await call(farmer, query); assert.equal(discovery.total, 1);
  for (const key of ["contactNumber", "ownerName", "documents", "userId", "location"]) assert.equal(key in discovery.items[0], false);
  await call(retailer, `/shops/${shop.id}`, "GET", undefined, 403);
  // Suspension is a database fixture mutation; authentication and discovery remain real.
  await UserModel.updateOne({ _id: profile.userId }, { $set: { accountStatus: "SUSPENDED" } });
  assert.equal((await call(farmer, query)).total, 0);
  await call(farmer, `/shops/${shop.id}`, "GET", undefined, 404);
  await UserModel.updateOne({ _id: profile.userId }, { $set: { accountStatus: "ACTIVE" } });
  assert.equal((await call(farmer, query)).total, 1);
  const management = await call(retailer, "/onboarding/retailer/shop");
  const { businessVerificationStatus: _status, ...publicProfile } = management.profile;
  assert.equal(_status, "VERIFIED");
  await call(retailer, "/onboarding/retailer/shop", "PUT", { ...publicProfile, shopName: "Changed Shop", openingHours: [], serviceCategories: ["SEEDS"], availability: "AVAILABLE", publicVisible: false, profileVersion: management.profile.profileVersion, shopVersion: management.shop.shopVersion });
  assert.equal((await call(farmer, query)).total, 0);
  await call(farmer, `/shops/${shop.id}`, "GET", undefined, 404);
  await farmerPage.reload(); await expect(farmerPage.getByText(hi.detailError)).toBeVisible();
  assert.deepEqual(pageErrors, []);
});
