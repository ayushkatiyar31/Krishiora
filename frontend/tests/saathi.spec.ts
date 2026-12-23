import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import en from "../messages/saathi/en.json";
import hi from "../messages/saathi/hi.json";
const id = "000000000000000000000041", farmId = "000000000000000000000042";
const farmer = { id: "000000000000000000000001", phoneNumber: "+919876543210", roles: ["FARMER"], permissions: ["saathi:use:self", "farms:manage:self"], preferredLanguage: "en", accountStatus: "ACTIVE", phoneVerified: true, onboardingCompleted: true, requiresOnboarding: false, scope: "regular" };
const categories = ["PROFILE", "FARMS", "CROPS", "SOIL", "IRRIGATION", "ACTIVITIES", "WEATHER", "MANDI", "ALERTS"];
const capabilities = { available: true, provider: "Controlled fixture", externalProcessing: false, topics: ["PLATFORM_HELP", "RECORD_TERMS", "AGRICULTURAL_KNOWLEDGE", "FARM_CONTEXT"], ragAvailable: true, retentionDays: 30, consentVersion: "saathi-privacy-1", expertAdviceAvailable: false, personalization: { available: true, consentVersion: "saathi-farm-context-1", categories, maxContextTokens: 2000 } };
type Fixture = { requestId: string; message: string; response: { language: string; status: string; verification: string; explanation: string; disclaimer: string; citations?: object[]; context?: object }; createdAt: string };
async function setup(page: Page, options: { language?: "hi" | "en"; unavailable?: boolean; failure?: "known" | "uncertain"; unsafe?: boolean; stale?: boolean } = {}) {
  const lang = options.language ?? "en", turns: Fixture[] = [], requests: Record<string, unknown>[] = [];
  let created = false, failures = 0;
  const metadata = () => ({ id, language: lang, version: 1 + turns.length, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86400000).toISOString(), turnCount: turns.length });
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname;
    if (path.endsWith("/auth/me")) return route.fulfill({ json: farmer });
    if (path === "/api/v1/speech/capabilities") return route.fulfill({ json: { available: false, maxSeconds: 30, maxAudioBytes: 2097152, consentVersion: "speech-processing-1" } });
    if (path === "/api/v1/tts/capabilities") return route.fulfill({ json: { available: false, consentVersion: "saathi-playback-1", unvalidatedResponsesAllowed: false } });
    if (path.endsWith("/capabilities")) return route.fulfill({ json: { ...capabilities, ...(options.unavailable ? { available: false, personalization: { ...capabilities.personalization, available: false } } : {}) } });
    if (path.endsWith("/farms")) return route.fulfill({ json: { items: [{ id: farmId, name: "Fixture farm", district: "Hisar", status: "ACTIVE" }], total: 1, page: 1, pageSize: 20 } });
    if (path.endsWith("/conversations") && req.method() === "GET") return route.fulfill({ json: { items: created ? [metadata()] : [], total: created ? 1 : 0, page: 1, pageSize: 20 } });
    if (path.endsWith("/conversations") && req.method() === "POST") { created = true; return route.fulfill({ status: 201, json: metadata() }); }
    if (path.endsWith("/delete")) { created = false; turns.length = 0; return route.fulfill({ status: 204 }); }
    if (path.endsWith("/messages")) {
      const data = req.postDataJSON(); requests.push(data);
      expect(req.headers()["x-krishiora-csrf"]).toBe("1"); expect(data.providerConsent).toBe(true);
      if (options.failure === "known" && failures++ === 0) return route.fulfill({ status: 503, json: { code: "SAATHI_PROVIDER_UNAVAILABLE" } });
      const response: Fixture["response"] = { language: lang, status: "EDUCATIONAL", verification: "UNVERIFIED", explanation: lang === "hi" ? "खेत का हिस्सा किसान के रिकॉर्ड में दर्ज ज़मीन का एक भाग है।" : "A parcel is a recorded part of a farm.", disclaimer: lang === "hi" ? hi.safety : en.safety };
      if (options.unsafe) { response.explanation = "**Readable fixture**\n\n- A record\n- Another record\n\n<img src=x onerror=alert('unsafe')>\n\n[bad](javascript:alert(1)) ![remote](https://unsafe.example.invalid/tracker.png)"; response.citations = [{ title: "Unsafe fixture link", publisher: "Fixture", url: "javascript:alert(1)", quote: "Fixture source text", publishedAt: null, page: 1, language: "en" }]; }
      if (options.stale) response.context = { language: lang, selectedAt: new Date(Date.now() - 5000).toISOString(), expiresAt: new Date(Date.now() - 1000).toISOString(), scope: { farmId, parcelId: null }, facts: [], gaps: [], uncertainty: [], truncated: false };
      const turn = { requestId: data.requestId, message: data.message, response, createdAt: new Date().toISOString() }; turns.push(turn);
      if (options.failure === "uncertain" && failures++ === 0) return route.abort("failed");
      return route.fulfill({ json: turn });
    }
    if (path.endsWith(id)) return route.fulfill({ json: { ...metadata(), turns } });
    return route.fulfill({ status: 404, json: { code: "NOT_FOUND" } });
  });
  return { requests, turns };
}
for (const locale of ["en", "hi"] as const) test(`Saathi is responsive, keyboard accessible and localized in ${locale}`, async ({ page }) => {
  const t = locale === "hi" ? hi : en;
  await setup(page, { language: locale }); await page.goto(`/${locale}/farmer/saathi`);
  await expect(page.getByRole("heading", { name: t.title, exact: true })).toBeVisible();
  await expect(page.getByLabel(t.question, { exact: true })).toBeVisible();
  await expect(page.getByText(t.voice.sttDisabled, { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: t.voice.record, exact: true })).toBeDisabled();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: t.voice.openVoice, exact: true }).focus(); await page.keyboard.press("Enter"); await expect(page.locator("#saathi-voice")).toBeFocused();
  await expect(page.getByRole("list", { name: t.voice.steps, exact: true })).toBeVisible();
  const micBounds = await page.getByRole("button", { name: t.voice.record, exact: true }).boundingBox(); expect(micBounds!.height).toBeGreaterThanOrEqual(48);
  await page.getByText(t.voice.permissionHelp, { exact: true }).click(); await expect(page.getByText(t.voice.permissionSteps, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: t.voice.typeInstead, exact: true }).focus(); await page.keyboard.press("Enter"); await expect(page.getByLabel(t.question, { exact: true })).toBeFocused();
  await expect(page.locator("#saathi-voice-status")).toHaveAttribute("aria-atomic", "true");
  for (const width of [320, 390, 768, 1440]) { await page.setViewportSize({ width, height: 900 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByLabel(t.question, { exact: true }).focus(); await page.keyboard.type("Soil record");
  await expect(page.getByLabel(t.question, { exact: true })).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
  await page.setViewportSize({ width: 320, height: 900 }); expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
});
test("no question is sent without consent; confirmed failures need fresh consent and a new request", async ({ page }) => {
  const fixture = await setup(page, { failure: "known" }); await page.goto("/en/farmer/saathi");
  await page.getByLabel(en.question, { exact: true }).fill("Explain a parcel");
  await expect(page.getByRole("button", { name: en.send, exact: true })).toBeDisabled();
  await page.getByLabel(en.storageConsent, { exact: true }).check(); await page.getByLabel(en.providerConsent, { exact: true }).check();
  await page.getByRole("button", { name: en.send, exact: true }).click(); await expect(page.getByRole("alert").filter({ hasText: en.error.unavailable })).toContainText(en.error.unavailable);
  await expect(page.getByLabel(en.providerConsent, { exact: true })).not.toBeChecked();
  await expect(page.getByRole("button", { name: en.retry, exact: true })).toBeDisabled();
  await page.getByLabel(en.providerConsent, { exact: true }).check(); await page.getByRole("button", { name: en.retry, exact: true }).click();
  await expect(page.getByText("A parcel is a recorded part of a farm.", { exact: true })).toBeVisible();
  expect(fixture.requests).toHaveLength(2); expect(fixture.requests[0].requestId).not.toBe(fixture.requests[1].requestId);
  const storage = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage })); expect(storage).not.toContain("Explain a parcel");
});
test("uncertain delivery is recovered by reading the original request without a second generation", async ({ page }) => {
  const fixture = await setup(page, { failure: "uncertain" }); await page.goto("/en/farmer/saathi");
  await page.getByLabel(en.question, { exact: true }).fill("Explain a parcel"); await page.getByLabel(en.storageConsent, { exact: true }).check(); await page.getByLabel(en.providerConsent, { exact: true }).check(); await page.getByRole("button", { name: en.send, exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: en.error.network })).toContainText(en.error.network);
  await page.getByLabel(en.providerConsent, { exact: true }).check(); await page.getByRole("button", { name: en.retry, exact: true }).click();
  await expect(page.getByText("A parcel is a recorded part of a farm.", { exact: true })).toBeVisible(); expect(fixture.requests).toHaveLength(1);
});
test("Markdown cannot load trackers or execute HTML, and untrusted citations are not links", async ({ page }) => {
  const calls: string[] = []; page.on("request", (r) => { if (r.url().includes("unsafe.example")) calls.push(r.url()); });
  await setup(page, { unsafe: true }); await page.goto("/en/farmer/saathi"); await page.getByLabel(en.question, { exact: true }).fill("Explain a parcel"); await page.getByLabel(en.storageConsent, { exact: true }).check(); await page.getByLabel(en.providerConsent, { exact: true }).check(); await page.getByRole("button", { name: en.send, exact: true }).click();
  await expect(page.locator("strong").filter({ hasText: "Readable fixture" })).toBeVisible();
  await page.getByText(en.sources, { exact: true }).click();
  await expect(page.getByText(en.sourceUnavailable, { exact: false })).toBeVisible();
  expect(await page.locator('a[href^="javascript:"],img[src*="unsafe.example"],script:not([src])').evaluateAll((elements) => elements.some((e) => e.textContent?.includes("alert('unsafe')") || e.tagName !== "SCRIPT"))).toBe(false); expect(calls).toEqual([]);
});
test("expired farm snapshots are hidden and disabled services remain honest", async ({ page }) => {
  await setup(page, { stale: true }); await page.goto("/en/farmer/saathi"); await page.getByLabel(en.question, { exact: true }).fill("Explain a parcel"); await page.getByLabel(en.storageConsent, { exact: true }).check(); await page.getByLabel(en.providerConsent, { exact: true }).check(); await page.getByRole("button", { name: en.send, exact: true }).click();
  await expect(page.getByText(en.stale, { exact: true })).toBeVisible(); await expect(page.getByText("A parcel is a recorded part of a farm.", { exact: true })).toHaveCount(0);
  await page.unrouteAll(); await setup(page, { unavailable: true }); await page.reload(); await expect(page.getByText(en.serviceUnavailable, { exact: true })).toBeVisible(); await expect(page.getByRole("button", { name: en.send, exact: true })).toBeDisabled();
});
test("Saathi denies retailer access", async ({ page }) => {
  await page.route("**/api/v1/auth/me", (r) => r.fulfill({ json: { ...farmer, roles: ["RETAILER"], permissions: ["account:read:self"] } }));
  await page.goto("/en/farmer/saathi"); await expect(page.getByLabel(en.question, { exact: true })).toHaveCount(0);
});
test("weather context requires separate consent and clears permission after each attempt", async ({ page }) => {
  const fixture = await setup(page); await page.goto("/en/farmer/saathi");
  await page.getByLabel(en.mode, { exact: true }).selectOption("FARM_CONTEXT");
  await page.getByLabel(en.farm, { exact: true }).selectOption(farmId);
  await page.getByLabel(en.category.WEATHER, { exact: true }).check();
  await page.getByLabel(en.question, { exact: true }).fill("Show weather records");
  await page.getByLabel(en.storageConsent, { exact: true }).check(); await page.getByLabel(en.providerConsent, { exact: true }).check(); await page.getByLabel(en.contextConsent, { exact: true }).check();
  await expect(page.getByRole("button", { name: en.send, exact: true })).toBeDisabled();
  await page.getByLabel(en.weatherConsent, { exact: true }).check(); await page.getByRole("button", { name: en.send, exact: true }).click();
  await expect(page.getByText("A parcel is a recorded part of a farm.", { exact: true })).toBeVisible();
  expect(fixture.requests[0].personalization).toMatchObject({ categories: ["WEATHER"], weatherConsent: true, consent: true, farmId });
  await expect(page.getByLabel(en.weatherConsent, { exact: true })).not.toBeChecked(); await expect(page.getByLabel(en.contextConsent, { exact: true })).not.toBeChecked();
});
