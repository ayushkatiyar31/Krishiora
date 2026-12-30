import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { disposableMongo } from "../../backend/test/mongo.ts";
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseReady,
} from "../../backend/src/config/database.ts";
import { readAuthConfig } from "../../backend/src/config/auth.ts";
import { createApp } from "../../backend/src/app.ts";
import { Session, Audit } from "../../backend/src/modules/auth/models.ts";
import { RetailerProfile } from "../../backend/src/modules/onboarding/retailer.model.ts";
import { Farm } from "../../backend/src/modules/farms/farm.model.ts";
import { FarmerAlert } from "../../backend/src/modules/alerts/alert.model.ts";
import { UserModel } from "../../backend/src/modules/users/user.model.ts";
import { registerHooks } from "node:module";
// Next resolves extensionless TypeScript imports; native Node requires the extension.
// Scope this test-only resolver to the exact existing browser-client import.
const clientResolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(context.parentURL?.endsWith("/src/services/auth.ts") && specifier === "./market-contract" ? "./market-contract.ts" : specifier, context);
  },
});
const { normalizePhone, mask } = await import("../src/services/auth.ts");
clientResolver.deregister();
import hi from "../messages/auth/hi.json" with { type: "json" };
import en from "../messages/auth/en.json" with { type: "json" };
import farmsEn from "../messages/farms/en.json" with { type: "json" };
import insightsEn from "../messages/insights/en.json" with { type: "json" };
import farmsHi from "../messages/farms/hi.json" with { type: "json" };
import activitiesEn from "../messages/activities/en.json" with { type: "json" };
import activitiesHi from "../messages/activities/hi.json" with { type: "json" };
import weatherEn from "../messages/weather/en.json" with { type: "json" };
import weatherHi from "../messages/weather/hi.json" with { type: "json" };
import mandiEn from "../messages/mandi/en.json" with { type: "json" };
import mandiHi from "../messages/mandi/hi.json" with { type: "json" };
import alertsEn from "../messages/alerts/en.json" with { type: "json" };
import alertsHi from "../messages/alerts/hi.json" with { type: "json" };

test("mobile validation and masking", () => {
  for (const value of ["9876543210", "+91 98765-43210", " 98765 43210 "])
    assert.ok(normalizePhone(value) === "+919876543210");
  for (const value of ["+1-9876543210", "1234567890", "9876", "98765abc10"])
    assert.equal(normalizePhone(value), "");
  assert.equal(mask("+919876543210"), "+91 •••••• 3210");
});

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}
async function layout(page) {
  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await page.evaluate(() => document.fonts.ready);
    const layoutResult = await page.evaluate(() => ({
      fits: document.documentElement.scrollWidth <= innerWidth,
      shortTargets: [...document.querySelectorAll("input,button,a[href],summary")]
        .map((el) => el.matches('input[type="checkbox"]') ? el.closest("label") : el)
        .filter((el) => el?.offsetWidth && el.getBoundingClientRect().height < 44)
        .map((el) => ({ tag: el.tagName, text: el.textContent?.trim().slice(0, 40), height: el.getBoundingClientRect().height, width: el.getBoundingClientRect().width })),
      viewport: innerWidth,
      document: document.documentElement.scrollWidth,
    }));
    if (!layoutResult.fits || layoutResult.shortTargets.length) console.error("Layout failure", width, JSON.stringify(layoutResult));
    assert.ok(layoutResult.fits && !layoutResult.shortTargets.length, "layout " + width);
  }
  // next-intl updates metadata asynchronously after some client-side locale transitions.
  await page.waitForFunction(() => document.title.trim().length > 0);
  const results = await new AxeBuilder({ page }).analyze();
  if (results.violations.length) console.error("Accessibility violations", JSON.stringify(results.violations.map(v => ({id:v.id,nodes:v.nodes.map(n=>n.target)}))));
  assert.deepEqual(
    results.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    [],
  );
}

test(
  "production Next pages with isolated Express, MongoDB and in-process test SMS",
  { timeout: 360000 },
  async (t) => {
    if (process.env.NODE_ENV === "production")
      throw Error("Run the harness in a test process");
    const mongo = await disposableMongo(t, true);
    if (!mongo) return;
    t.after(disconnectDatabase);
    await connectDatabase(mongo.uri);
    const reservation = createServer();
    const port = await listen(reservation);
    const origin = "http://127.0.0.1:" + port;
    const config = readAuthConfig({
      NODE_ENV: "test",
      SMS_PROVIDER: "test",
      FRONTEND_ORIGIN: origin,
      DATA_GOV_IN_API_KEY: "a".repeat(40),
      JWT_ACCESS_SECRET: randomBytes(32).toString("hex"),
      OTP_HMAC_SECRET: randomBytes(32).toString("hex"),
      OTP_RESEND_COOLDOWN_SECONDS: "2",
      OTP_MAX_REQUESTS_PER_HOUR: "3",
    });
    const originalWeatherKey = process.env.OPENWEATHER_API_KEY;
    const originalMarketKey = process.env.DATA_GOV_IN_API_KEY;
    const originalFetch = globalThis.fetch;
    t.after(() => {
      globalThis.fetch = originalFetch;
      if (originalWeatherKey === undefined) delete process.env.OPENWEATHER_API_KEY;
      else process.env.OPENWEATHER_API_KEY = originalWeatherKey;
      if (originalMarketKey === undefined) delete process.env.DATA_GOV_IN_API_KEY;
      else process.env.DATA_GOV_IN_API_KEY = originalMarketKey;
    });
    process.env.OPENWEATHER_API_KEY = "weather-test-key-for-provider-mock";
    process.env.DATA_GOV_IN_API_KEY = "a".repeat(40);
    globalThis.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.hostname === "api.data.gov.in") {
        const day = (offset) => new Date(Date.now() - offset * 86400000).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" });
        return new Response(JSON.stringify({ records: [
          { state: "Uttar Pradesh", district: "Meerut", market: "Sardhana", commodity: "गेहूँ", variety: "साधारण", grade: "FAQ", arrival_date: day(0), min_price: "2100", max_price: "2400", modal_price: "2250" },
          { state: "Uttar Pradesh", district: "Meerut", market: "Sardhana", commodity: "गेहूँ", variety: "साधारण", grade: "FAQ", arrival_date: day(1), min_price: "2000", max_price: "2300", modal_price: "2150" },
        ] }));
      }
      if (url.hostname !== "api.openweathermap.org") return originalFetch(input, init);
      const at = Math.floor(Date.now() / 1000);
      const record = { dt: at, temp: 22, humidity: 56, wind_speed: 2.4, pop: 0.2, rain: { "1h": 0.6 }, tempDaily: { min: 17, max: 28 }, weather: [{ description: "clear sky" }] };
      if (url.pathname.endsWith("/direct")) return new Response(JSON.stringify([{ name: "Sardhana", lat: 29.15, lon: 77.62 }]));
      if (url.pathname.endsWith("/current")) return new Response(JSON.stringify({ data: [record] }));
      if (url.pathname.endsWith("/1h")) return new Response(JSON.stringify({ data: [record] }));
      if (url.pathname.endsWith("/1day")) return new Response(JSON.stringify({ data: Array.from({ length: 7 }, (_, index) => ({ ...record, dt: at + index * 86400, temp: record.tempDaily })) }));
      return new Response("{}", { status: 404 });
    };
    let latest,
      fail = false,
      disabled = true,
      refreshes = 0;
    const sms = {
      async send(message) {
        latest = message;
        return { accepted: !fail };
      },
    };
    const off = createApp(origin, isDatabaseReady, {
      ...config,
      testSms: false,
    });
    const enabled = createApp(origin, isDatabaseReady, config, sms);
    const api = createServer((req, res) => {
      if (req.url.endsWith("/refresh") && req.method === "POST") refreshes++;
      (disabled ? off : enabled)(req, res);
    });
    const apiOrigin = "http://127.0.0.1:" + (await listen(api));
    t.after(() => {
      api.closeAllConnections();
      api.close();
    });
    reservation.close();
    await once(reservation, "close");
    const child = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        String(port),
      ],
      {
        windowsHide: true,
        stdio: "ignore",
        env: {
          ...process.env,
          NODE_ENV: "production",
          SITE_ORIGIN: origin,
          AUTH_API_ORIGIN: apiOrigin,
        },
      },
    );
    t.after(async () => {
      if (child.exitCode === null) {
        const closed = once(child, "close");
        child.kill();
        await closed;
      }
    });
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null) throw Error("Next production server exited");
      if (
        await fetch(origin + "/hi")
          .then((r) => r.ok)
          .catch(() => false)
      )
        break;
      await delay(200);
    }
    const browser = await chromium.launch({
      channel:
        process.env.BROWSER_CHANNEL ??
        (process.platform === "win32" ? "msedge" : undefined),
    });
    t.after(() => browser.close());
    const context = await browser.newContext({ baseURL: origin });
    // Track failures across tabs without putting browser payloads in test logs.
    const issues = [];
    context.on("weberror", () => issues.push("uncaught exception"));
    context.on("console", (message) => {
      if (message.type() !== "error") return;
      const url = message.location().url;
      // The suite exercises deliberate 4xx/5xx responses and network loss.
      if (
        (message.text().startsWith("Failed to load resource:") &&
          (url.startsWith(apiOrigin + "/api/v1/") ||
            /server responded with a status of (?:401|403|404|409|429|502|503)\b/.test(
              message.text(),
            ))) ||
        message.text().includes("net::ERR_ABORTED")
      )
        return;
      const description =
        "console error on " +
        new URL(message.page()?.url() || "about:blank").pathname +
        ": " +
        message.text().split("\n")[0].slice(0, 120);
      if (!issues.includes(description)) issues.push(description);
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const button = (name, p = page) =>
      p.getByRole("button", { name, exact: true });
    const phone = page.locator("input[type=tel]");
    const otp = page.locator("input[autocomplete=one-time-code]");
    const alert = page.locator("main").getByRole("alert");
    const text = async (label, p = page) =>
      p.getByText(label, { exact: true }).first().waitFor();
    const number = "9876543210";
    const publicPage = await page.goto("/hi");
    assert.equal(publicPage.headers()["x-content-type-options"], "nosniff");
    assert.equal(publicPage.headers()["x-frame-options"], "DENY");
    assert.ok(
      publicPage
        .headers()
        ["content-security-policy"].includes("frame-ancestors 'none'"),
    );
    await page.locator("header a[lang=en]").click();
    await page.locator('header a[href="/en/login"]').first().click();
    await phone.waitFor();
    assert.equal(await phone.getAttribute("inputmode"), "numeric");
    assert.ok(await phone.evaluate((el) => el.labels.length > 0));
    await layout(page);
    await page.route("**/auth/request-otp", (route) => route.abort(), {
      times: 1,
    });
    await phone.fill(number);
    await button(en.send).click();
    await text(en.NETWORK);
    assert.equal(await otp.count(), 0);
    await page.goto("/en/onboarding/retailer");
    await phone.waitFor();
    assert.equal(page.url(), origin + "/en/login");
    await page.goto("/hi/onboarding/farmer");
    await phone.waitFor();
    assert.equal(page.url(), origin + "/hi/login");
    await page.goto("/en/onboarding/role?role=ADMIN");
    await phone.waitFor();
    assert.equal(page.url(), origin + "/en/login");
    await page.goto("/hi/account?returnUrl=https://example.invalid");
    await phone.waitFor();
    assert.equal(page.url(), origin + "/hi/login");
    await layout(page);
    await phone.fill("123");
    await button(hi.send).click();
    await text(hi.INVALID_PHONE_NUMBER);
    await phone.fill("+91 98765-43210");
    await button(hi.send).click();
    await text(hi.SMS_PROVIDER_UNAVAILABLE);
    assert.equal(await otp.count(), 0);
    disabled = false;
    fail = true;
    await phone.fill("9123456789");
    await button(hi.send).click();
    await text(hi.SMS_DELIVERY_FAILED);
    fail = false;
    await phone.fill(number);
    await button(hi.send).click();
    await otp.waitFor();
    assert.ok(
      latest.language === "hi" && latest.phoneNumber === "+91" + number,
    );
    assert.ok(
      await otp.evaluate(
        (el) => el === document.activeElement && el.inputMode === "numeric",
      ),
    );
    assert.equal(await button(hi.resend).count(), 0);
    await button(hi.change).click();
    await phone.waitFor();
    await phone.fill(number);
    await button(hi.send).click();
    await text(hi.OTP_RESEND_COOLDOWN);
    await button(hi.send).click();
    await otp.waitFor();
    await layout(page);
    await page.locator("main a[lang=en]").click();
    await page.waitForURL("**/en/login");
    await button(en.verify).waitFor();
    await layout(page);
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    assert.ok(
      (await context.cookies()).some(
        (c) => c.name === "krishiora_locale" && c.value === "en",
      ),
    );
    await otp.fill("012345");
    assert.ok((await otp.inputValue()) === "012345");
    await otp.fill(latest.otp === "000000" ? "000001" : "000000");
    await button(en.verify).click();
    await text(en.INVALID_OTP);
    await button(en.resend).click();
    await text(en.resent);
    assert.equal(latest.language, "en");
    await button(en.resend).click();
    await text(en.RATE_LIMIT_EXCEEDED);
    // Insert six characters in one edit without writing to the system clipboard.
    await otp.focus();
    await page.keyboard.insertText("001234");
    assert.ok((await otp.inputValue()) === "001234");
    await otp.fill(latest.otp);
    assert.ok(
      await page.evaluate(
        ({ mobile, code }) => {
          const visible = JSON.stringify([
            location.href,
            localStorage,
            sessionStorage,
            document.cookie,
            history.state,
          ]);
          return !visible.includes(mobile) && !visible.includes(code);
        },
        { mobile: number, code: latest.otp },
      ),
    );
    await button(en.verify).click();
    await text(en.roleQuestion);
    assert.equal(page.url(), origin + "/en/onboarding/role");
    assert.ok(await button(en.continueRole).isDisabled());
    await layout(page);
    await page.locator("header a[lang=hi]").click();
    await text(hi.roleQuestion);
    await layout(page);
    await page.locator("header a[lang=en]").click();
    await text(en.roleQuestion);
    const mirror = await context.newPage();
    await mirror.goto("/hi/onboarding/role?audience=retailer&role=RETAILER");
    await text(hi.roleQuestion, mirror);
    assert.equal(
      await mirror.getByRole("radio").first().getAttribute("value"),
      "RETAILER",
    );
    assert.ok(await button(hi.continueRole, mirror).isDisabled());
    const farmer = page.getByRole("radio", { name: en.chooseFarmer });
    const retailer = page.getByRole("radio", { name: en.chooseRetailer });
    await farmer.focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowRight");
    assert.ok(await retailer.isChecked());
    await page.keyboard.press("ArrowLeft");
    assert.ok(await farmer.isChecked());
    await page.route("**/onboarding/select-role", (route) => route.abort(), {
      times: 1,
    });
    await button(en.continueRole).click();
    await text(en.NETWORK);
    assert.ok(await farmer.isChecked());
    let posts = 0;
    let proceed;
    const gateRole = new Promise((resolve) => {
      proceed = resolve;
    });
    await page.route("**/onboarding/select-role", async (route) => {
      posts++;
      await gateRole;
      await route.continue();
    });
    await page.locator("form").evaluate((form) => {
      form.requestSubmit();
      form.requestSubmit();
    });
    await button(en.savingRole).waitFor();
    assert.ok(await button(en.savingRole).isDisabled());
    proceed();
    await text(en.personal);
    assert.equal(posts, 1);
    const deniedShop = await context.newPage();
    await deniedShop.goto("/en/onboarding/retailer");
    await text(en.ACCESS_DENIED, deniedShop);
    assert.equal(await deniedShop.locator("#ownerName").count(), 0);
    await deniedShop.goto("/hi/farmer/dashboard");
    await text(hi.ACCESS_DENIED, deniedShop);
    await deniedShop.goto("/hi/farmer/farms");
    await text(hi.ACCESS_DENIED, deniedShop);
    await deniedShop.goto("/en/retailer/dashboard");
    await text(en.ACCESS_DENIED, deniedShop);
    await deniedShop.close();
    assert.equal(page.url(), origin + "/en/onboarding/farmer");
    await text(hi.personal, mirror);
    await layout(mirror);
    await mirror.goto("/hi/login");
    await text(hi.personal, mirror);
    await layout(page);
    await button(en.continueRole).click();
    await text(en.invalidText);
    for (const [id, value] of Object.entries({
      fullName: "सीमा देवी",
      state: "Uttar Pradesh",
      district: "Meerut",
      village: "Sardhana",
    }))
      await page.locator("#" + id).fill(value);
    await page.locator("#preferredLanguage").selectOption("hi");
    await button(en.continueRole).click();
    await text(en.farming);
    await layout(page);
    await button(en.skipStep).click();
    await text(en.review);
    await button(en.backStep).click();
    await page.locator("#landSize").fill("२.५");
    await button(en.continueRole).click();
    await text(en.invalidLand);
    await page.locator("#landUnit").selectOption("ACRE");
    await page.locator("#majorCrops").fill("गेहूँ, धान");
    await page.getByRole("checkbox", { name: en.CROPS }).check();
    await page.reload();
    await text(en.draftRecovered);
    assert.equal(await page.locator("#majorCrops").inputValue(), "गेहूँ, धान");
    await page.locator("header a[lang=hi]").click();
    await text(hi.farming);
    await layout(page);
    await button(hi.continueRole).click();
    await text(hi.review);
    await text("सीमा देवी");
    await layout(page);
    await page.route("**/onboarding/farmer", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue(),
    );
    await button(hi.saveProfile).click();
    await text(hi.NETWORK);
    await page.unroute("**/onboarding/farmer");
    await button(hi.saveProfile).click();
    await text(hi.profileSaved);
    assert.equal(page.url(), origin + "/hi/farmer/dashboard");
    await text("Sardhana");
    await text(hi.CROPS);
    await layout(page);
    // Real farm/parcel journey uses the existing OTP-created owner and MongoDB.
    await button(farmsHi.reauthenticate).click();
    await phone.waitFor();
    // Allow one additional real OTP exchange in this isolated test configuration.
    config.requests = 4;
    await phone.fill(number);
    await button(hi.send).click();
    await otp.waitFor();
    await otp.fill(latest.otp);
    await button(hi.verify).click();
    await text(hi.profileSaved);
    config.requests = 3;
    await page.getByRole("link", { name: farmsHi.manage, exact: true }).click();
    await text(farmsHi.empty);
    await page.locator("header a[lang=en]").click();
    await text(farmsEn.empty);
    await page.getByRole("link", { name: farmsEn.create, exact: true }).click();
    await page.getByLabel(farmsEn.name, { exact: false }).fill("River farm");
    await page
      .getByLabel(farmsEn.state, { exact: false })
      .fill("Uttar Pradesh");
    await page.getByLabel(farmsEn.district, { exact: false }).fill("Meerut");
    await page.getByLabel(farmsEn.village, { exact: false }).fill("Sardhana");
    await layout(page);
    await page.route(
      "**/api/v1/farms",
      (route) =>
        route.request().method() === "POST" ? route.abort() : route.continue(),
      { times: 1 },
    );
    await button(farmsEn.save).click();
    await text(farmsEn.error);
    await button(farmsEn.save).click();
    await text(farmsEn.noParcels);
    const farmUrl = page.url();
    await button(farmsEn.addParcel).click();
    await page
      .getByLabel(farmsEn.parcelName, { exact: false })
      .fill("East parcel");
    await page.getByLabel(farmsEn.area, { exact: false }).fill("2");
    await layout(page);
    await button(farmsEn.save).click();
    await text("East parcel");
    await text("2 " + farmsEn.ACRE);
    await page
      .getByRole("article")
      .filter({ hasText: "East parcel" })
      .getByRole("button", { name: /^Edit/ })
      .click();
    await page.getByLabel(farmsEn.area, { exact: false }).fill("3");
    await button(farmsEn.save).click();
    await text("3 " + farmsEn.ACRE);
    await page.goto("/en/farmer/insights");
    await page.getByRole("heading", { name: insightsEn.title }).waitFor();
    await text(insightsEn.distribution);
    await layout(page);
    await page.goto("/en/farmer/weather");
    await page.getByRole("heading", { name: weatherEn.title, exact: true }).waitFor();
    await text("22°");
    await text(weatherEn.sevenDay);
    await page.getByText("OpenWeather", { exact: false }).first().waitFor();
    await layout(page);
    await page.goto("/en/farmer/mandi");
    await page.getByRole("heading", { name: mandiEn.title, exact: true }).waitFor();
    await text("गेहूँ");
    await text(mandiEn.modal);
    await layout(page);
    await page.locator("header a[lang=hi]").click();
    await page.getByRole("heading", { name: mandiHi.title, exact: true }).waitFor();
    await text(mandiHi.history);
    await layout(page);
    await page.goto("/en/farmer/alerts");
    await page.getByRole("heading", { name: alertsEn.title, exact: true }).waitFor();
    await text(alertsEn.empty);
    await layout(page);
    await page.locator("header a[lang=hi]").click();
    await page.getByRole("heading", { name: alertsHi.title, exact: true }).waitFor();
    await text(alertsHi.empty);
    await layout(page);
    await page.goto("/en/farmer/weather");
    await page.getByRole("heading", { name: weatherEn.title, exact: true }).waitFor();
    await page.locator("header a[lang=hi]").click();
    await page.getByRole("heading", { name: weatherHi.title, exact: true }).waitFor();
    await text(weatherHi.sevenDay);
    await layout(page);
    await page.goto(farmUrl);
    await text("East parcel");
    await page.getByRole("link", { name: farmsEn.edit, exact: true }).click();
    await page
      .getByLabel(farmsEn.name, { exact: false })
      .fill("River farm updated");
    await button(farmsEn.save).click();
    await text("River farm updated");
    await page.goto("/en/farmer/activities");
    await page.getByRole("heading", { name: activitiesEn.title }).waitFor();
    await text(activitiesEn.empty);
    await layout(page);
    await button(activitiesEn.add).click();
    await layout(page);
    await page.locator('form select[name="farmId"]').last().selectOption({ label: "River farm updated" });
    await page.locator('form select[name="parcelId"]').last().selectOption({ label: "East parcel" });
    await page.locator('form select[name="activityType"]').last().selectOption("sowing");
    await page.locator('input[name="scheduledDate"]').fill("2024-01-01");
    await button(activitiesEn.save).click();
    await page.locator("ol li").getByText("Sowing", { exact: true }).waitFor();
    await button(activitiesEn.calendar).click();
    await layout(page);
    await page.setViewportSize({ width: 360, height: 850 });
    await page.screenshot({path: ".local-checks/ui-after-activities-360.png",fullPage:true});
    await page.setViewportSize({ width: 1440, height: 850 });
    await page.screenshot({path: ".local-checks/ui-after-activities-1440.png",fullPage:true});
    await page.locator("header a[lang=hi]").click();
    await text(activitiesHi.title);
    await layout(page);
    await page.goto(farmUrl);
    await text("River farm updated");
    await page
      .getByRole("link", { name: farmsEn.cropsTitle, exact: true })
      .click();
    await button(farmsEn.registerCrop).click();
    await page.locator("select[name=crop]").selectOption("wheat");
    await page.locator("select[name=season]").selectOption("RABI");
    await page.locator("input[name=area]").fill("2");
    await page.locator("input[name=sowingDate]").fill("2024-01-01");
    await page.locator("input[name=expectedHarvest]").fill("2024-04-01");
    await layout(page);
    await button(farmsEn.save).click();
    await button(farmsEn.cycleEdit).click();
    await page.getByLabel(farmsEn.filter, { exact: true }).selectOption("SOWN");
    await button(farmsEn.save).click();
    await page.getByRole("article").getByText(farmsEn.SOWN).waitFor();
    await button(farmsEn.cycleEdit).click();
    await page
      .getByLabel(farmsEn.filter, { exact: true })
      .selectOption("HARVESTED");
    await page.locator("input[name=actualHarvest]").fill("2024-04-02");
    await page.locator("input[name=actualYield]").fill("100");
    await page.locator("select[name=yieldUnit]").selectOption("kg");
    await button(farmsEn.save).click();
    await page.getByRole("article").getByText(farmsEn.HARVESTED).waitFor();
    const alertUser = await UserModel.findOne({ phoneNumber: number }).orFail();
    const alertFarm = await Farm.findOne({ userId: alertUser._id, name: "River farm updated" }).orFail();
    const alertDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const alertExpiry = new Date(Date.now() + 86400000);
    await FarmerAlert.create([
      { dedupeKey: "browser-alert-weather-" + String(alertFarm._id), owner: alertUser._id, farmId: alertFarm._id, category: "WEATHER", severity: "WARNING", ruleCode: "HIGH_WIND", data: { farmName: alertFarm.name, value: 18, unit: "m/s", date: alertDate }, source: "Weather test fixture", noticeType: "PLATFORM_NOTICE", observedAt: new Date(), expiresAt: alertExpiry, readAt: null },
      { dedupeKey: "browser-alert-market-" + String(alertFarm._id), owner: alertUser._id, farmId: alertFarm._id, category: "MARKET", severity: "INFO", ruleCode: "PRICE_INCREASE", data: { commodity: "Wheat", variety: "Common", mandi: "Sardhana", reportingDate: alertDate, changePercent: 20, currentPrice: 2400, previousPrice: 2000 }, source: "Test mandi records", noticeType: "PLATFORM_NOTICE", observedAt: new Date(), expiresAt: alertExpiry, readAt: null },
    ]);
    await page.goto("/en/farmer/alerts");
    await page.getByRole("heading", { name: alertsEn.title, exact: true }).waitFor();
    await text("Forecast wind: 18 m/s");
    await text("Wheat modal price rose 20% in Sardhana.");
    await text(alertsEn.platformNotice);
    await page.getByText(alertsEn.forecastDate.split("{date}")[0].trim(), { exact: false }).waitFor();
    await page.getByText(alertsEn.reportDate.split("{date}")[0].trim(), { exact: false }).waitFor();
    assert.equal(await page.locator("ol > li").count(), 2);
    await page.getByRole("region", { name: alertsEn.category }).getByLabel(alertsEn.category, { exact: true }).selectOption("WEATHER");
    await text("Forecast wind: 18 m/s");
    assert.equal(await page.locator("ol > li").count(), 1);
    await page.getByRole("region", { name: alertsEn.category }).getByLabel(alertsEn.category, { exact: true }).selectOption("");
    await layout(page);
    await page.getByRole("button", { name: alertsEn.markRead, exact: true }).first().click();
    await text(alertsEn.read);
    await page.locator("header a[lang=hi]").click();
    await page.getByRole("heading", { name: alertsHi.title, exact: true }).waitFor();
    await page.getByText("Wheat", { exact: false }).first().waitFor();
    await layout(page);
    await page.goto("/en/farmer/crops");
    await page.locator("header a[lang=hi]").click();
    await text("गेहूँ");
    await layout(page);
    await page.goto(farmUrl);
    await text("River farm updated");
    const records = page
      .getByRole("article")
      .filter({ hasText: "East parcel" });
    await records.getByRole("button", { name: /Soil & water/ }).click();
    await text(farmsEn.noSoil);
    await button(farmsEn.addSoil).click();
    await records.locator("select[name=source]").selectOption("LAB");
    await records.locator("input[name=ph]").fill("16");
    await button(farmsEn.save).click();
    await text(farmsEn.badRecord);
    await records.locator("input[name=ph]").fill("6.4");
    await layout(page);
    await button(farmsEn.save).click();
    await text("6.4");
    await button(farmsEn.addWater).click();
    await records.locator("input[name=method]").fill("Drip");
    await button(farmsEn.save).click();
    await text("Drip");
    await page.locator("header a[lang=hi]").click();
    await text(farmsHi.total);
    const toggleRecords = records.getByRole("button", {
      name: farmsHi.records,
    });
    await toggleRecords.click();
    await text(farmsHi.LAB);
    await text("Drip");
    await layout(page);
    await toggleRecords.click();
    await layout(page);
    await page.screenshot({
      path: "../.local-checks/step71-farm-desktop.png",
      fullPage: true,
    });
    await page.setViewportSize({ width: 320, height: 850 });
    await page.screenshot({
      path: "../.local-checks/step71-farm-mobile.png",
      fullPage: true,
    });
    // Search/filter state and archive confirmation work without deleting data.
    const record = page.getByRole("article").filter({ hasText: "East parcel" });
    await record
      .getByRole("button", { name: farmsHi.archive, exact: true })
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: farmsHi.cancel, exact: true })
      .click();
    await record
      .getByRole("button", { name: farmsHi.archive, exact: true })
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: farmsHi.archive, exact: true })
      .click();
    await text(farmsHi.noParcels);
    await page
      .getByLabel(farmsHi.filter, { exact: true })
      .selectOption("ARCHIVED");
    await button(farmsHi.apply).click();
    await text("East parcel");
    await page.goto(farmUrl);
    await button(farmsEn.archive).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: farmsEn.archive, exact: true })
      .click();
    await text(farmsEn.archivedHint);
    assert.equal(
      await page
        .getByRole("button", { name: farmsEn.addParcel, exact: true })
        .count(),
      0,
    );
    await page.goto("/hi/farmer/dashboard");
    await text(hi.profileSaved);
    await page.setViewportSize({ width: 320, height: 800 });
    // The shared navigation now exposes Saathi and crop health; Services remains a real section.
    await page.locator('nav a[href="/hi/farmer/saathi"]').waitFor({ state: "visible" });
    await page.locator('nav a[href="/hi/farmer/crop-health"]').waitFor({ state: "visible" });
    await page.locator("#services").scrollIntoViewIfNeeded();
    // Saathi now has a real route; the other eight modules remain upcoming.
    assert.equal(await page.locator("#services details").count(), 8);
    assert.equal(await page.locator('#services a[href="/hi/farmer/saathi"]').count(), 1);
    await page.locator("summary").first().press("Enter");
    await page.locator("details[open] p").waitFor();
    await page.locator("header a[lang=en]").click();
    await text(en.profileSaved);
    assert.equal(
      await page.evaluate(() =>
        sessionStorage.getItem("krishiora.farmer.draft"),
      ),
      null,
    );
    await text(hi.profileSaved, mirror);
    await mirror.goto("/en/onboarding/farmer");
    await text(en.profileSaved, mirror);
    assert.equal(mirror.url(), origin + "/en/farmer/dashboard");
    await mirror.close();
    await page.goto("/en/onboarding/role");
    await text(en.profileSaved);
    assert.equal(page.url(), origin + "/en/farmer/dashboard");
    await page.route("**/api/v1/onboarding/farmer", (route) => route.abort(), {
      times: 1,
    });
    await page.reload();
    await text(en.UNAVAILABLE);
    await button(en.retry).click();
    await text("Sardhana");
    await page.locator('nav a[href="#profile"]').click();
    await page.locator("#profile a").click();
    await layout(page);
    await page.locator("#village").fill("Daurala");
    await button(en.continueRole).click();
    await button(en.continueRole).click();
    await button(en.saveChanges).click();
    await text(en.profileSaved);
    await text("Daurala");
    const forbiddenShop = await context.newPage();
    await forbiddenShop.goto("/hi/retailer/dashboard?edit=1");
    await text(hi.ACCESS_DENIED, forbiddenShop);
    assert.equal(await forbiddenShop.locator("form").count(), 0);
    const adminRoute = await context.request.get("/hi/admin/dashboard");
    assert.equal(adminRoute.status(), 200);
    await forbiddenShop.close();
    await text("2.5 " + en.ACRE);
    await text(en.CROPS);
    await layout(page);
    assert.ok(!(await page.locator("body").innerText()).includes(number));
    const user = await UserModel.findOne({ phoneNumber: number }).orFail();
    assert.ok(
      user.phoneVerifiedAt &&
        user.roles.length === 1 &&
        user.roles[0] === "FARMER" &&
        user.onboardingCompleted &&
        user.preferredLanguage === "hi" &&
        user.accountStatus === "ACTIVE",
    );
    const cookies = (await context.cookies()).filter((c) =>
      c.name.startsWith("kr_"),
    );
    assert.ok(
      cookies.length === 2 &&
        cookies.every((c) => c.httpOnly && c.sameSite === "Strict"),
    );
    const home = await context.newPage();
    // Pause the real identity read to verify the guard never reveals a profile early.
    let release;
    const waiting = new Promise((resolve) => {
      release = resolve;
    });
    await home.route(
      "**/auth/me",
      async (route) => {
        await waiting;
        await route.continue();
      },
      { times: 1 },
    );
    await home.goto("/en/account");
    await text(en.loading, home);
    assert.equal(await home.locator("dl").count(), 0);
    release();
    await text(en.profileSaved, home);
    await home.goto("/hi/account");
    await text(hi.profileSaved, home);
    await layout(home);
    await button(hi.all, home).click();
    await home.getByRole("alertdialog").waitFor();
    assert.ok(
      await button(hi.cancel, home).evaluate(
        (el) => el === document.activeElement,
      ),
    );
    await layout(home);
    await home.keyboard.press("Escape");
    await home.getByRole("alertdialog").waitFor({ state: "hidden" });
    const forged = await home.evaluate(async (api) => {
      const result = await fetch(api + "/api/v1/auth/logout-all", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Krishiora-CSRF": "1",
        },
        body: JSON.stringify({
          roles: ["ADMIN"],
          permissions: ["admin:user:manage"],
          accountStatus: "ACTIVE",
          onboardingCompleted: true,
          phoneVerifiedAt: true,
        }),
      });
      return result.status;
    }, apiOrigin);
    assert.equal(forged, 400);
    await UserModel.updateOne(
      { _id: user._id },
      { $set: { accountStatus: "SUSPENDED" } },
    );
    for (const [locale, copy] of [
      ["hi", hi],
      ["en", en],
    ]) {
      await home.goto("/" + locale + "/account");
      await text(copy.ACCESS_DENIED, home);
      await text(copy.ACCOUNT_SUSPENDED, home);
      assert.equal(await home.locator("dl").count(), 0);
      assert.equal(home.url(), origin + "/" + locale + "/account");
      await layout(home);
    }
    await UserModel.updateOne(
      { _id: user._id },
      { $set: { accountStatus: "ACTIVE" } },
    );
    await home.goto("/en");
    await home.locator('header a[href="/en/account"]').first().waitFor();
    await home.close();
    const other = await context.newPage();
    await other.goto("/en/login?next=//example.invalid");
    await text(en.profileSaved, other);
    assert.equal(other.url(), origin + "/en/farmer/dashboard");
    // Several restoration notifications in the same task share one /me read.
    let reads = 0;
    const countRead = (req) => {
      if (req.url().endsWith("/auth/me")) reads++;
    };
    page.on("request", countRead);
    const complete = page.waitForResponse((r) => r.url().endsWith("/auth/me"));
    await page.evaluate(() => {
      for (let i = 0; i < 3; i++)
        window.dispatchEvent(
          new PageTransitionEvent("pageshow", { persisted: true }),
        );
    });
    await complete;
    await text(en.profileSaved);
    page.off("request", countRead);
    assert.equal(reads, 1);
    await context.clearCookies({ name: "kr_access" });
    const before = refreshes;
    await Promise.all([page.reload(), other.reload()]);
    await Promise.all([text(en.profileSaved), text(en.profileSaved, other)]);
    assert.equal(refreshes - before, 1);
    assert.equal(await Audit.countDocuments({ event: "REPLAY" }), 0);
    // Hold another tab's rotation inside its lock until logout has started.
    await context.clearCookies({ name: "kr_access" });
    let allowRefresh;
    const gate = new Promise((resolve) => {
      allowRefresh = resolve;
    });
    await other.route(
      "**/auth/refresh",
      async (route) => {
        await gate;
        await route.continue();
      },
      { times: 1 },
    );
    const pendingRefresh = other.waitForRequest(
      (req) => req.url().endsWith("/auth/refresh") && req.method() === "POST",
    );
    await other.reload();
    await pendingRefresh;
    await button(en.logout).click();
    allowRefresh();
    await phone.waitFor();
    await other.locator("input[type=tel]").waitFor();
    assert.equal(await Session.countDocuments({ revokedAt: null }), 0);
    await phone.fill(number);
    await button(en.send).click();
    await text(en.RATE_LIMIT_EXCEEDED);
    await other.close();
    const returning = "9999999999";
    await UserModel.create({
      phoneNumber: returning,
      roles: ["FARMER"],
      accountStatus: "ACTIVE",
      onboardingCompleted: true,
      fullName: "Test Farmer",
    });
    async function returningLogin() {
      await phone.fill(returning);
      await button(en.send).click();
      await otp.waitFor();
      await otp.fill(latest.otp);
      await button(en.verify).click();
      await text("Test Farmer");
    }
    config.accessSeconds = 3;
    await returningLogin();
    assert.equal(page.url(), origin + "/en/farmer/dashboard");
    await text(en.missingProfile);
    config.accessSeconds = 900;
    await delay(3500);
    const prior = refreshes;
    await page.reload();
    await text("Test Farmer");
    assert.equal(refreshes - prior, 1);
    const synced = await context.newPage();
    await synced.goto("/hi/account");
    await text("Test Farmer", synced);
    await page.goto("/en/account");
    await button(en.all).click();
    const dialog = page.getByRole("alertdialog");
    await dialog.waitFor();
    await layout(page);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await button(en.all).click();
    const logoutAllResponse = page.waitForResponse((response) => response.url().endsWith("/auth/logout-all") && response.request().method() === "POST");
    await dialog.getByRole("button", { name: en.all }).click();
    assert.equal((await logoutAllResponse).status(), 204, "logout-all must be acknowledged before the session is cleared");
    try { await phone.waitFor(); }
    catch (error) {
      await page.screenshot({ path: ".local-checks/auth-logout-all-failure.png", fullPage: true });
      console.error("LOGOUT_ALL_STATE", JSON.stringify({ path: new URL(page.url()).pathname, phoneFields: await phone.count(), alerts: await page.getByRole("alert").count() }));
      throw error;
    }
    await synced.locator("input[type=tel]").waitFor();
    await synced.close();
    assert.equal(await Session.countDocuments({ revokedAt: null }), 0);
    await returningLogin();
    await Session.updateMany(
      { revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
    await page.reload();
    await phone.waitFor();
    await text(en.expired);
    await page.goto("/hi/farmer/dashboard");
    await phone.waitFor();
    await disconnectDatabase();
    await page.goto("/hi/account");
    await text(hi.UNAVAILABLE);
    assert.equal(page.url(), origin + "/hi/account");
    await connectDatabase(mongo.uri);
    await button(hi.retry).click();
    await phone.waitFor();
    assert.equal(await alert.count(), 0);
    // Disable Web Locks in one document only. No replacement may be attempted.
    await returningLoginInHindi();
    async function returningLoginInHindi() {
      await page.goto("/hi");
      await page.locator('main a[href="/hi/retailers"]').click();
      await page
        .locator('#retailers a[href="/hi/login?audience=retailer"]')
        .click();
      await phone.waitFor();
      await phone.fill("8123456789");
      await page.locator("form").evaluate((form) => {
        form.requestSubmit();
        form.requestSubmit();
      });
      await otp.waitFor();
      await otp.fill(latest.otp);
      await button(hi.verify).click();
      await text(hi.roleQuestion);
      assert.equal(
        page.url(),
        origin + "/hi/onboarding/role?audience=retailer",
      );
      assert.ok(await button(hi.continueRole).isDisabled());
      assert.equal(
        await page.getByRole("radio").first().getAttribute("value"),
        "RETAILER",
      );
      await page.getByRole("radio", { name: hi.chooseRetailer }).click();
      await button(hi.continueRole).click();
      await text(hi.ownerStep);
      assert.equal(page.url(), origin + "/hi/onboarding/retailer");
      await layout(page);
      await page.goto("/hi/onboarding/farmer");
      await text(hi.ACCESS_DENIED);
      assert.equal(await page.locator("#fullName").count(), 0);
      await page.goto("/hi/account");
      await text(hi.retailerNext);
      await page.goto("/hi/retailer/dashboard");
      await text(hi.ACCESS_DENIED);
      await page.goto("/hi/login");
      await text(hi.ownerStep);
      await button(hi.continueRole).click();
      await text(hi.invalidText);
      await page.locator("#ownerName").fill("सीमा सिंह");
      await page.locator("#contactNumber").fill("9876543210");
      await button(hi.continueRole).click();
      await text(hi.shopStepTitle);
      await layout(page);
      for (const [key, value] of Object.entries({
        shopName: "कृषि सेवा केंद्र",
        state: "बिहार",
        district: "पटना",
        villageCity: "पटना",
        pinCode: "012345",
        address: "12, Main Road",
      }))
        await page.locator("#" + key).fill(value);
      await page.locator("#businessCategory").selectOption("MIXED");
      await button(hi.continueRole).click();
      await text(hi.badPin);
      await page.locator("#pinCode").fill("८००००१");
      await button(hi.continueRole).click();
      await text(hi.productStep);
      await button(hi.continueRole).click();
      await text(hi.badProducts);
      await page.getByRole("checkbox", { name: hi.TOOLS }).check();
      await page.locator("#licenceNumber").fill("DRAFT-ONLY-123");
      await page.reload();
      await text(hi.draftRecovered);
      assert.equal(await page.locator("#licenceNumber").inputValue(), "");
      assert.ok(
        await page.getByRole("checkbox", { name: hi.TOOLS }).isChecked(),
      );
      await page.locator("header a[lang=en]").click();
      await text(en.productStep);
      await layout(page);
      await button(en.backStep).click();
      assert.equal(await page.locator("#shopName").inputValue(), "कृषि सेवा केंद्र");
      await button(en.continueRole).click();
      await page.locator("#registrationNumber").fill("TEST-42");
      await button(en.continueRole).click();
      await text(en.shopConfirm);
      await layout(page);
      await page.route(
        "**/api/v1/onboarding/retailer",
        (route) => route.abort(),
        { times: 1 },
      );
      await button(en.saveProfile).click();
      await text(en.NETWORK);
      await button(en.saveProfile).click();
      await text(en.unverified);
      const denied = await context.newPage();
      await denied.goto("/en/farmer/dashboard?edit=1");
      await text(en.ACCESS_DENIED, denied);
      await denied.goto("/en/farmer/farms/new");
      await text(en.ACCESS_DENIED, denied);
      assert.equal(await denied.locator("form").count(), 0);
      assert.equal(
        (await context.request.get("/en/admin/dashboard?role=ADMIN")).status(),
        200,
      );
      await denied.close();
      await text(en.ACTIVE);
      assert.equal(page.url(), origin + "/en/retailer/dashboard");
      await text(en.TOOLS);
      await text("800001");
      await text(en.MIXED);
      await layout(page);
      await page.setViewportSize({ width: 320, height: 780 });
      await page.locator('nav a[href="#tools"]').click();
      assert.equal(await page.locator("#tools li").count(), 7);
      assert.equal(await page.locator("#tools a,#tools button").count(), 0);
      await page.locator('nav a[href="#profile"]').click();
      const editShop = async () => {
        await page.locator("#profile a").first().click();
        await button(en.continueRole).click();
        await page.locator("#address").fill("17, Market Road");
        await button(en.continueRole).click();
        assert.equal(
          await page.locator("#registrationNumber").inputValue(),
          "TEST-42",
        );
        await button(en.continueRole).click();
        await text(en.confirmEdit);
      };
      await editShop();
      const shop = await RetailerProfile.findOne({
        registrationNumber: "TEST-42",
      }).orFail();
      await RetailerProfile.updateOne(
        { _id: shop._id },
        { $inc: { version: 1 } },
      );
      await button(en.saveChanges).click();
      await text(en.profileConflict);
      await page.getByRole("link", { name: en.cancel, exact: true }).click();
      await text("12, Main Road");
      await editShop();
      await layout(page);
      await button(en.saveChanges).click();
      await text("17, Market Road");
      await text(en.unverified);
      const saved = await RetailerProfile.findById(shop._id).orFail();
      assert.equal(saved.version, 3);
      assert.equal(saved.businessVerificationStatus, "UNVERIFIED");
      assert.equal(saved.registrationNumber, "TEST-42");
      assert.equal(
        await page.evaluate(() =>
          sessionStorage.getItem("krishiora.retailer.draft"),
        ),
        null,
      );
      assert.ok(!(await page.locator("body").innerText()).includes("TEST-42"));
      await page.locator("header a[lang=hi]").click();
      await text(hi.TOOLS);
      await text(hi.unverified);
      await text("17, Market Road");
      await RetailerProfile.updateOne(
        { _id: saved._id },
        { $set: { businessVerificationStatus: "VERIFIED" } },
      );
      await page.goto("/hi/retailer/management");
      await page.getByRole("heading", { name: /दुकान प्रबंधन|Shop management/ }).waitFor();
      await layout(page);
      await page.setViewportSize({ width: 320, height: 780 });
      await page
        .getByRole("checkbox", { name: /सार्वजनिक दुकान दृश्यता|Public shop visibility/ })
        .check();
      await page
        .getByRole("button", { name: /दुकान प्रबंधन सहेजें|Save shop management/ })
        .click();
      await page.goto(page.url());
      await page.getByRole("heading", { name: /दुकान प्रबंधन|Shop management/ }).waitFor();
      await page.goto("/hi/onboarding/retailer");
      await text(hi.statusUnknown);
      assert.equal(page.url(), origin + "/hi/retailer/dashboard");
      await page.goto("/hi/login");
      await text(hi.verificationNote);
      assert.equal(page.url(), origin + "/hi/retailer/dashboard");
      await page.getByRole("link", { name: hi.account, exact: true }).click();
      await text(hi.statusUnknown);
      assert.equal(page.url(), origin + "/hi/account");
      await page.getByRole("link", { name: hi.shopDashboard }).click();
      await text(hi.verificationNote);
      await layout(page);
    }
    await context.clearCookies({ name: "kr_access" });
    const unlocked = await context.newPage();
    await unlocked.addInitScript(() =>
      Object.defineProperty(navigator, "locks", { value: undefined }),
    );
    const atStart = refreshes;
    await unlocked.goto("/hi/account");
    await unlocked.locator("input[type=tel]").waitFor();
    assert.equal(refreshes, atStart);
    await unlocked.close();
    await button(hi.logout).click();
    await phone.waitFor();
    // Drop the refresh response after the API has processed it. A retry of
    // the page must never automatically spend this token again.
    await page.goto("/en/login");
    const finalNumber = "9876500000";
    await phone.fill(finalNumber);
    await button(en.send).click();
    await otp.waitFor();
    await otp.fill(latest.otp);
    await button(en.verify).click();
    await text(en.roleQuestion);
    await page.getByRole("link", { name: en.account }).click();
    await text(en.pending);
    await text(en.chooseRole);
    await context.clearCookies({ name: "kr_access" });
    const baseline = refreshes;
    await page.route("**/auth/refresh", async (route) => {
      await route.fetch();
      await route.abort();
    });
    await page.reload();
    await text(en.UNAVAILABLE);
    await context.clearCookies({ name: "kr_access" });
    await button(en.retry).click();
    await phone.waitFor();
    assert.equal(refreshes - baseline, 1);
    assert.equal(await Audit.countDocuments({ event: "REPLAY" }), 0);
    assert.deepEqual(issues, []);
  },
);
