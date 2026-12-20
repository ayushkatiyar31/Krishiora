import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import http from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "@playwright/test";
import { disposableMongo } from "../../backend/test/mongo.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../../backend/src/config/database.ts";
import { readAuthConfig } from "../../backend/src/config/auth.ts";
import { createApp } from "../../backend/src/app.ts";

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}

test("isolated authenticated retailer dashboard and management session", { timeout: 360000 }, async (t) => {
  const mongo = await disposableMongo(t, true);
  if (!mongo) return;
  t.after(disconnectDatabase);
  await connectDatabase(mongo.uri);
  const frontendReservation = createServer();
  const frontendPort = await listen(frontendReservation);
  frontendReservation.close();
  await once(frontendReservation, "close");
  const frontendOrigin = "http://127.0.0.1:" + frontendPort;

  const config = readAuthConfig({
    NODE_ENV: "test",
    SMS_PROVIDER: "test",
    FRONTEND_ORIGIN: frontendOrigin,
    JWT_ACCESS_SECRET: randomBytes(32).toString("hex"),
    OTP_HMAC_SECRET: randomBytes(32).toString("hex"),
  });
  let latest;
  const sms = { async send(message) { latest = message; return { accepted: true }; } };
  const apiServer = createServer(createApp(frontendOrigin, isDatabaseReady, config, sms));
  const apiPort = await listen(apiServer);
  t.after(() => apiServer.close());

  const nextReservation = createServer();
  const nextPort = await listen(nextReservation);
  nextReservation.close();
  await once(nextReservation, "close");
  const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(nextPort)], {
    stdio: "inherit",
    env: { ...process.env, NODE_ENV: "production", SITE_ORIGIN: frontendOrigin, AUTH_API_ORIGIN: frontendOrigin },
  });
  t.after(() => { if (next.exitCode === null) next.kill(); });
  for (let i = 0; i < 100; i++) {
    if (await fetch("http://127.0.0.1:" + nextPort + "/hi").then((r) => r.ok).catch(() => false)) break;
    await delay(200);
  }
  const proxy = createServer((request, response) => {
    const target = request.url?.startsWith("/api/") ? apiPort : nextPort;
    const upstream = http.request({
      hostname: "127.0.0.1",
      port: target,
      method: request.method,
      path: request.url,
      headers: { ...request.headers, host: "127.0.0.1:" + frontendPort },
    }, (upstreamResponse) => {
      response.writeHead(upstreamResponse.statusCode ?? 502, upstreamResponse.headers);
      upstreamResponse.pipe(response);
    });
    upstream.on("error", () => response.destroy());
    request.pipe(upstream);
  });
  proxy.listen(frontendPort, "127.0.0.1");
  await once(proxy, "listening");
  t.after(() => proxy.close());

  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined) });
  t.after(() => browser.close());
  const context = await browser.newContext({ baseURL: frontendOrigin });
  const page = await context.newPage();
  const requests = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/v1/auth") || request.url().includes("/api/v1/onboarding"))
      requests.push({ method: request.method(), url: request.url() });
  });
  page.on("console", (message) => {
    if (message.type() === "error")
      console.log("browser-console-error", message.text());
  });
  page.on("pageerror", (error) => console.log("browser-page-error", error.message));
  page.on("response", (response) => {
    if (response.url().includes("/api/v1/auth/me") ||
        response.url().includes("/retailer/shop")) {
      response.text().then((text) => console.log("isolation-api-response", response.status(), response.url(), text.slice(0, 1000))).catch(() => undefined);
    }
    if (response.url().includes("/api/v1/auth/verify-otp")) {
      response.allHeaders().then(async (headers) => {
        console.log("isolation-verify-response", response.status(), headers);
        const setCookie = headers["set-cookie"];
        if (!setCookie) return;
        for (const cookie of setCookie.split(/\n(?=[^;\s]+=)/)) {
          const pair = cookie.split(";")[0];
          const separator = pair.indexOf("=");
          if (separator < 1) continue;
          await context.addCookies([{ name: pair.slice(0, separator), value: pair.slice(separator + 1), url: frontendOrigin, httpOnly: true, sameSite: "Strict" }]);
        }
      });
    }
  });

  await page.goto("/hi/login");
  await page.locator("input[type=tel]").fill("9876543210");
  await page.getByRole("button", { name: /OTP|कोड|भेज/ }).click();
  await page.locator("input[autocomplete=one-time-code]").waitFor();
  await page.locator("input[autocomplete=one-time-code]").fill(latest.otp);
  await page.getByRole("button", { name: /जाँच|verify/i }).click();
  await page.waitForURL(/\/(hi|en)\//);
  await delay(500);
  console.log("isolation-post-login-cookies", (await context.cookies()).map((c) => ({ name: c.name, domain: c.domain, path: c.path, httpOnly: c.httpOnly, sameSite: c.sameSite })));

  const authHeaders = { origin: frontendOrigin, "X-Krishiora-CSRF": "1", "Content-Type": "application/json" };
  const roleResult = await page.evaluate(async ({ frontendOrigin, authHeaders }) => {
    const response = await fetch(frontendOrigin + "/api/v1/onboarding/select-role", { method: "POST", credentials: "include", headers: authHeaders, body: JSON.stringify({ role: "RETAILER" }) });
    return { status: response.status, me: await (await fetch(frontendOrigin + "/api/v1/auth/me", { credentials: "include" })).text() };
  }, { frontendOrigin, authHeaders });
  console.log("isolation-role-result", roleResult);
  const profileResult = await page.evaluate(async ({ frontendOrigin, authHeaders }) => {
    const response = await fetch(frontendOrigin + "/api/v1/onboarding/retailer", {
      method: "POST", credentials: "include", headers: authHeaders,
      body: JSON.stringify({
        ownerName: "Isolation Owner", shopName: "Isolation Shop", businessCategory: "AGRI_INPUTS",
        contactNumber: "+919876543210", state: "Uttar Pradesh", district: "Meerut", villageCity: "Sardhana",
        pinCode: "250001", address: "Main Road", productCategories: ["SEEDS"],
      }),
    });
    return { status: response.status, text: await response.text() };
  }, { frontendOrigin, authHeaders });
  console.log("isolation-profile-result", profileResult);

  await page.goto("/hi/retailer/dashboard", { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Isolation Shop" }).waitFor({ timeout: 30000 });
  const dashboardCookies = await context.cookies();
  await page.goto("/hi/retailer/management", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  const managementText = await page.locator("body").innerText();
  const locks = await page.evaluate(async () => navigator.locks ? await navigator.locks.query() : null);
  const cookies = await context.cookies();
  console.log("isolation-dashboard-cookies", dashboardCookies.map((c) => ({ name: c.name, path: c.path, httpOnly: c.httpOnly, sameSite: c.sameSite })));
  console.log("isolation-management-cookies", cookies.map((c) => ({ name: c.name, path: c.path, httpOnly: c.httpOnly, sameSite: c.sameSite })));
  console.log("isolation-locks", locks);
  console.log("isolation-management-body", managementText.slice(0, 500));
  console.log("isolation-auth-requests", requests);
  assert.match(managementText, /दुकान प्रबंधन|Shop management/);
});
