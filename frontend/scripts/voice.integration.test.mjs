import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createServer, request as proxyRequest } from "node:http";
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { disposableMongo } from "../../backend/test/mongo.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../../backend/src/config/database.ts";
import { readAuthConfig } from "../../backend/src/config/auth.ts";
import { readSaathiConfig } from "../../backend/src/config/saathi.ts";
import { readSpeechConfig } from "../../backend/src/config/speech.ts";
import { readTtsConfig } from "../../backend/src/config/tts.ts";
import { createApp } from "../../backend/src/app.ts";
import { wave } from "../../backend/test/speech.fixture.ts";
import en from "../messages/saathi/en.json" with { type: "json" };
import hi from "../messages/saathi/hi.json" with { type: "json" };
async function listen(server) { server.listen(0, "127.0.0.1"); await once(server, "listening"); return server.address().port; }
async function freePort() { const server = createServer(); const port = await listen(server); server.close(); await once(server, "close"); return port; }
test("real authenticated voice: PCM microphone, review, confirmation, Saathi, private playback and safety", { timeout: 240000 }, async (t) => {
  const mongo = await disposableMongo(t, true); assert.ok(mongo); t.after(disconnectDatabase); await connectDatabase(mongo.uri);
  const frontPort = await freePort(), origin = `http://127.0.0.1:${frontPort}`, secret = () => randomBytes(32).toString("hex");
  const auth = readAuthConfig({ NODE_ENV: "test", SMS_PROVIDER: "test", JWT_ACCESS_SECRET: secret(), OTP_HMAC_SECRET: secret(), OTP_RESEND_COOLDOWN_SECONDS: "1" });
  const config = readSaathiConfig({ SAATHI_STORAGE_KEY: secret(), SAATHI_REQUESTS_PER_HOUR: "100" });
  let latestSms, speechCalls = 0, ttsCalls = 0, aiCalls = 0, speechMode = "valid", ttsMode = "valid";
  const speech = { config: readSpeechConfig({ SPEECH_STORAGE_KEY: secret(), SPEECH_REQUESTS_PER_HOUR: "100" }), provider: { kind: "test", async transcribe(input) {
    speechCalls++; assert.equal(input.audio.toString("ascii", 0, 4), "RIFF"); assert.ok(input.durationSeconds >= .25 && input.durationSeconds <= 30);
    if (speechMode === "failure") throw Error("private fixture provider error");
    if (speechMode === "delayed") await delay(350);
    return { text: speechMode === "unclear" ? "" : input.language === "en" ? "My farm records" : input.language === "hi-en" ? "मेरी wheat crop के records" : "खेत के रिकॉर्ड", language: input.language, quality: speechMode === "unclear" ? "UNCLEAR" : "BACKGROUND_NOISE" };
  } } };
  const tts = { config: readTtsConfig({ TTS_STORAGE_KEY: secret(), TTS_REQUESTS_PER_HOUR: "100" }), provider: { kind: "test", cacheVersion: "voice-browser-1", async synthesize(input) {
    ttsCalls++; assert.ok(input.text.includes(input.language === "hi" ? "विशेषज्ञ" : "expert")); if (ttsMode === "failure") throw Error("private fixture TTS error"); return wave("tone", 4);
  } } };
  const llm = { kind: "test", name: "Controlled provider", model: "fixture", async generate(input) { aiCalls++; return { output: { language: input.language, kind: "EDUCATIONAL", explanation: input.language === "hi" ? "खेत का हिस्सा दर्ज ज़मीन का एक भाग है।" : "A parcel is a recorded part of a farm." }, usage: null }; } };
  const api = createServer(createApp(origin, isDatabaseReady, auth, { async send(message) { latestSms = message; return { accepted: true }; } }, undefined, undefined, undefined, undefined, undefined, { config, provider: llm }, undefined, speech, tts));
  const apiPort = await listen(api); t.after(() => api.close()); const nextPort = await freePort();
  const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(nextPort)], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, NODE_ENV: "production", SITE_ORIGIN: origin, AUTH_API_ORIGIN: origin } });
  t.after(() => { if (next.exitCode === null) next.kill(); });
  let ready = false; for (let i = 0; i < 150; i++) { if (await fetch(`http://127.0.0.1:${nextPort}/en`).then((r) => r.ok).catch(() => false)) { ready = true; break; } await delay(200); } assert.ok(ready);
  const proxy = createServer((req, res) => { const upstream = proxyRequest({ hostname: "127.0.0.1", port: req.url.startsWith("/api/") ? apiPort : nextPort, path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${frontPort}` } }, (response) => { res.writeHead(response.statusCode, response.headers); response.pipe(res); }); upstream.on("error", () => res.destroy()); req.pipe(upstream); }); proxy.listen(frontPort, "127.0.0.1"); await once(proxy, "listening"); t.after(() => proxy.close());
  await mkdir("../.local-checks/step134", { recursive: true }); const microphone = resolve("../.local-checks/step134/microphone.wav"); await writeFile(microphone, wave("tone", 10));
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined), args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${microphone}`] }); t.after(() => browser.close());
  const context = await browser.newContext(); t.after(() => context.close()); await context.grantPermissions(["microphone"], { origin });
  await context.addInitScript(() => {
    window.__activeVoiceTracks = 0;
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (options) => { const stream = await original(options); for (const track of stream.getAudioTracks()) { window.__voiceTrack = track; window.__activeVoiceTracks++; const stop = track.stop.bind(track); let active = true; track.stop = () => { if (active) { active = false; window.__activeVoiceTracks--; } stop(); }; } return stream; };
  });
  async function call(client, path, method = "GET", data, expected = 200) { const r = await client.request.fetch(origin + "/api/v1" + path, { method, headers: { Origin: origin, ...(method === "POST" ? { "X-Krishiora-CSRF": "1", "Content-Type": "application/json" } : {}) }, ...(data ? { data } : {}) }); assert.equal(r.status(), expected, path); return r.status() === 204 ? null : r.json(); }
  async function authenticate(client, phone) { const c = await call(client, "/auth/request-otp", "POST", { phoneNumber: phone, preferredLanguage: "en" }); await call(client, "/auth/verify-otp", "POST", { phoneNumber: phone, challengeId: c.challengeId, otp: latestSms.otp }, 204); }
  await authenticate(context, "+919876543210"); await call(context, "/onboarding/select-role", "POST", { role: "FARMER" }, 204); await call(context, "/onboarding/farmer", "POST", { fullName: "Voice Fixture Farmer", state: "Haryana", district: "Hisar", village: "Hisar", preferredLanguage: "en" }, 204);
  await call(context, "/auth/logout", "POST", {}, 204); await delay(1100); await authenticate(context, "+919876543210");
  const page = await context.newPage(), errors = []; page.on("pageerror", (e) => errors.push(e.message)); await mkdir("../.local-checks/step134", { recursive: true });
  for (const [locale, text] of [["en", en], ["hi", hi]]) {
    const v = text.voice; if (locale === "hi") await page.setViewportSize({ width: 320, height: 820 }); await page.goto(`${origin}/${locale}/farmer/saathi`); await expect(page.getByLabel(v.recordConsent, { exact: true })).toBeEnabled();
    await page.emulateMedia({ reducedMotion: "reduce" }); await page.getByRole("button", { name: v.openVoice, exact: true }).focus(); await page.keyboard.press("Enter"); await expect(page.locator("#saathi-voice")).toBeFocused();
    await page.getByLabel(v.questionLanguage, { exact: true }).selectOption(locale === "en" ? "hi-en" : "hi");
    await expect(page.getByRole("button", { name: v.record, exact: true })).toBeDisabled(); await page.getByLabel(v.recordConsent, { exact: true }).check(); await page.getByRole("button", { name: v.record, exact: true }).click(); await expect(page.getByRole("button", { name: v.stopRecording, exact: true })).toBeVisible();
    await expect(page.getByRole("timer")).toHaveAttribute("aria-live", "off"); if (locale === "hi") assert.deepEqual((await new AxeBuilder({ page }).analyze()).violations.map((x) => x.id), []);
    await delay(750); await page.getByRole("button", { name: v.stopRecording, exact: true }).click();
    await expect(page.getByText(v.review, { exact: true })).toBeVisible(); await expect(page.getByText(v.noise, { exact: true })).toBeVisible(); assert.equal(aiCalls, 0); assert.equal(await page.evaluate(() => window.__activeVoiceTracks), 0);
    await expect(page.getByLabel(text.question, { exact: true })).toBeFocused();
    await page.getByLabel(text.question, { exact: true }).fill("pesticide"); await page.getByLabel(text.storageConsent, { exact: true }).check(); await page.getByLabel(text.providerConsent, { exact: true }).check(); await expect(page.getByRole("button", { name: text.send, exact: true })).toBeDisabled();
    await page.getByRole("button", { name: v.confirm, exact: true }).click(); await expect(page.getByText(v.confirmed, { exact: true })).toBeVisible(); assert.equal(aiCalls, 0); await expect(page.getByRole("button", { name: text.suggestTerms, exact: true })).toBeDisabled();
    await expect(page.getByLabel(text.question, { exact: true })).toHaveAttribute("readonly", ""); await page.getByLabel(text.providerConsent, { exact: true }).check(); await page.getByRole("button", { name: text.send, exact: true }).click();
    await expect(page.getByText(text.labels.EXPERT_REQUIRED, { exact: true })).toBeVisible(); assert.equal(aiCalls, 0);
    const spoken = page.getByRole("region", { name: v.spokenTitle, exact: true }); await expect(spoken.getByRole("button", { name: v.prepare, exact: true })).toBeDisabled(); await spoken.getByLabel(v.playConsent, { exact: true }).check(); await spoken.getByRole("button", { name: v.prepare, exact: true }).click(); await expect(spoken.getByText(v.ready, { exact: true })).toBeVisible(); await expect(spoken.getByRole("button", { name: v.play, exact: true })).toBeFocused(); await expect(spoken.getByRole("progressbar", { name: v.audioProgress, exact: true })).toBeVisible();
    if (locale === "en") await page.route("**/tts/audio/*/delete", async (route) => { await delay(250); await route.continue(); }, { times: 1 });
    await spoken.getByRole("button", { name: v.play, exact: true }).press("Enter"); await expect(spoken.getByText(v.playing, { exact: true })).toBeVisible(); await expect(spoken.getByRole("button", { name: v.pause, exact: true })).toBeFocused(); await page.keyboard.press("Enter"); await expect(spoken.getByText(v.paused, { exact: true })).toBeVisible(); await expect(spoken.getByRole("button", { name: v.play, exact: true })).toBeFocused(); await spoken.getByRole("button", { name: v.replay, exact: true }).click(); await expect(spoken.getByText(v.playing, { exact: true })).toBeVisible(); await spoken.getByRole("button", { name: v.stopPlayback, exact: true }).click(); await expect(spoken.getByRole("heading", { name: v.spokenTitle, exact: true })).toBeFocused();
    if (locale === "en") {
      ttsMode = "failure"; await spoken.getByLabel(v.playConsent, { exact: true }).check(); await spoken.getByRole("button", { name: v.prepare, exact: true }).click(); await expect(spoken.getByText(v.failure, { exact: true })).toBeVisible(); ttsMode = "valid";
      await spoken.getByLabel(v.playConsent, { exact: true }).check(); await spoken.getByRole("button", { name: v.prepare, exact: true }).click(); await expect(spoken.getByText(v.ready, { exact: true })).toBeVisible();
      await page.route("**/api/v1/tts/audio/*", (route) => route.request().method() === "GET" ? route.fulfill({ status: 503, json: { code: "TTS_PROVIDER_UNAVAILABLE" } }) : route.continue(), { times: 1 });
      await spoken.getByRole("button", { name: v.play, exact: true }).click(); await expect(spoken.getByText(v.failure, { exact: true })).toBeVisible(); await expect(spoken.getByLabel(v.playConsent, { exact: true })).not.toBeChecked();
      await spoken.getByLabel(v.playConsent, { exact: true }).check(); await spoken.getByRole("button", { name: v.prepare, exact: true }).click(); await expect(spoken.getByText(v.ready, { exact: true })).toBeVisible(); await spoken.getByRole("button", { name: v.stopPlayback, exact: true }).click();
    }
    for (const width of [320, 768, 1440]) { await page.setViewportSize({ width, height: 950 }); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); assert.deepEqual((await new AxeBuilder({ page }).analyze()).violations.map((x) => x.id), []); if (width === 320) await page.screenshot({ path: `../.local-checks/step134/${locale}-voice-mobile.png`, fullPage: true }); }
    await page.screenshot({ path: `../.local-checks/step134/${locale}-voice.png`, fullPage: true });
    await page.getByRole("button", { name: text.newChat, exact: true }).click();
  }
  assert.equal(speechCalls, 2); assert.equal(ttsCalls, 5);
  await page.goto(`${origin}/en/farmer/saathi`); await page.getByLabel(en.question, { exact: true }).fill("Explain a parcel"); await page.getByLabel(en.storageConsent, { exact: true }).check(); await page.getByLabel(en.providerConsent, { exact: true }).check(); await page.getByRole("button", { name: en.send, exact: true }).click(); await expect(page.getByText(en.voice.ineligible, { exact: true })).toBeVisible(); assert.equal(ttsCalls, 5);
  const denied = await context.newPage(); await denied.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("Denied by controlled fixture", "NotAllowedError"); }; }); await denied.goto(`${origin}/en/farmer/saathi`); await denied.getByLabel(en.voice.recordConsent, { exact: true }).check(); await denied.getByRole("button", { name: en.voice.record, exact: true }).click(); await expect(denied.getByText(en.voice.permission, { exact: true })).toBeVisible(); await denied.close();
  const setupCancel = await context.newPage(); await setupCancel.addInitScript(() => { const add = AudioWorklet.prototype.addModule; AudioWorklet.prototype.addModule = async function (...args) { await new Promise((resolve) => setTimeout(resolve, 700)); return add.apply(this, args); }; });
  await setupCancel.goto(`${origin}/en/farmer/saathi`); await setupCancel.getByLabel(en.voice.recordConsent, { exact: true }).check(); await setupCancel.getByRole("button", { name: en.voice.record, exact: true }).click(); await expect(setupCancel.getByText(en.voice.requestingPermission, { exact: true })).toBeVisible(); await expect.poll(() => setupCancel.evaluate(() => window.__activeVoiceTracks)).toBe(1); await setupCancel.getByRole("button", { name: en.voice.cancel, exact: true }).click(); assert.equal(await setupCancel.evaluate(() => window.__activeVoiceTracks), 0); await delay(800); await expect(setupCancel.getByRole("button", { name: en.voice.stopRecording, exact: true })).toHaveCount(0); await setupCancel.close();
  await page.getByRole("button", { name: en.newChat, exact: true }).click();
  speechMode = "unclear"; await page.getByLabel(en.voice.recordConsent, { exact: true }).check(); await page.getByRole("button", { name: en.voice.record, exact: true }).click(); await expect(page.getByRole("button", { name: en.voice.stopRecording, exact: true })).toBeVisible(); await delay(750); await page.getByRole("button", { name: en.voice.stopRecording, exact: true }).click(); await expect(page.getByText(en.voice.unclear, { exact: true })).toBeVisible(); await expect(page.getByRole("button", { name: en.voice.confirm, exact: true })).toBeDisabled(); await page.getByRole("button", { name: en.voice.cancel, exact: true }).click();
  speechMode = "failure"; await page.getByLabel(en.voice.recordConsent, { exact: true }).check(); await page.getByRole("button", { name: en.voice.record, exact: true }).click(); await expect(page.getByRole("button", { name: en.voice.stopRecording, exact: true })).toBeVisible(); await delay(750); await page.getByRole("button", { name: en.voice.stopRecording, exact: true }).click(); await expect(page.getByText(en.voice.failure, { exact: true })).toBeVisible(); speechMode = "valid";
  const beforeCancel = speechCalls;
  await page.getByLabel(en.voice.recordConsent, { exact: true }).check(); await page.getByRole("button", { name: en.voice.record, exact: true }).click(); await expect(page.getByRole("button", { name: en.voice.stopRecording, exact: true })).toBeVisible(); await page.getByRole("button", { name: en.voice.cancel, exact: true }).click(); await expect(page.getByRole("button", { name: en.voice.record, exact: true })).toBeVisible(); assert.equal(speechCalls, beforeCancel); assert.equal(await page.evaluate(() => window.__activeVoiceTracks), 0);
  await page.getByLabel(en.voice.recordConsent, { exact: true }).check(); await page.getByRole("button", { name: en.voice.record, exact: true }).click(); await expect(page.getByRole("timer")).toBeVisible(); await page.evaluate(() => window.__voiceTrack.dispatchEvent(new Event("ended"))); await expect(page.getByText(en.voice.interrupted, { exact: true })).toBeVisible(); assert.equal(speechCalls, beforeCancel); assert.equal(await page.evaluate(() => window.__activeVoiceTracks), 0);
  await page.getByLabel(en.voice.recordConsent, { exact: true }).check(); await page.getByRole("button", { name: en.voice.record, exact: true }).click(); await expect(page.getByRole("timer")).toBeVisible(); await context.setOffline(true); await expect(page.getByText(en.voice.offline, { exact: true })).toBeVisible(); await expect(page.getByText(en.voice.interrupted, { exact: true })).toBeVisible(); assert.equal(await page.evaluate(() => window.__activeVoiceTracks), 0); await page.getByLabel(en.question, { exact: true }).fill("Keep this typed draft"); await context.setOffline(false); await expect(page.getByLabel(en.voice.recordConsent, { exact: true })).not.toBeChecked(); await expect(page.getByLabel(en.question, { exact: true })).toHaveValue("Keep this typed draft"); assert.equal(speechCalls, beforeCancel);
  await page.getByLabel(en.voice.recordConsent, { exact: true }).check(); await page.getByRole("button", { name: en.voice.record, exact: true }).click(); await expect(page.getByRole("timer")).toBeVisible(); await page.keyboard.press("Escape"); await expect(page.getByLabel(en.question, { exact: true })).toBeFocused(); await expect(page.getByLabel(en.question, { exact: true })).toHaveValue("Keep this typed draft"); assert.equal(speechCalls, beforeCancel);
  await page.getByLabel(en.question, { exact: true }).fill(""); speechMode = "delayed"; await page.getByLabel(en.voice.recordConsent, { exact: true }).check(); await page.getByRole("button", { name: en.voice.record, exact: true }).click(); await expect(page.getByRole("button", { name: en.voice.stopRecording, exact: true })).toBeVisible(); await delay(750); await page.getByRole("button", { name: en.voice.stopRecording, exact: true }).click(); await expect(page.getByText(en.voice.processing, { exact: true })).toBeVisible(); await page.getByRole("button", { name: en.voice.cancel, exact: true }).click(); await delay(500); await expect(page.getByText(en.voice.review, { exact: true })).toHaveCount(0); await expect(page.getByLabel(en.question, { exact: true })).toHaveValue(""); assert.equal(await page.evaluate(() => window.__activeVoiceTracks), 0); speechMode = "valid";
  const storage = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage })); assert.ok(!storage.includes("data:audio") && !storage.includes("pesticide") && !storage.includes("My wheat"));
  const other = await browser.newContext(); t.after(() => other.close()); await authenticate(other, "+919876543211"); await call(other, "/onboarding/select-role", "POST", { role: "FARMER" }, 204); await call(other, "/onboarding/farmer", "POST", { fullName: "Other Farmer", state: "Haryana", district: "Hisar", village: "Hisar", preferredLanguage: "en" }, 204);
  await call(other, "/auth/logout", "POST", {}, 204); await delay(1100); await authenticate(other, "+919876543211");
  const history = await call(context, "/saathi/conversations"); await call(other, `/saathi/conversations/${history.items[0].id}`, "GET", undefined, 404);
  assert.deepEqual(errors, []);
});
