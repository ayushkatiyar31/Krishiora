import assert from "node:assert/strict";
import { test } from "node:test";
import { once } from "node:events";
import { createServer } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { createApp } from "../src/app.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { readSaathiConfig } from "../src/config/saathi.ts";
import { readTtsConfig } from "../src/config/tts.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../src/config/database.ts";
import { login, logoutAll } from "../src/modules/auth/session.service.ts";
import { UserModel } from "../src/modules/users/user.model.ts";
import { SaathiConversation } from "../src/modules/saathi/model.ts";
import { encrypt } from "../src/modules/saathi/privacy.ts";
import { refusal, validateOutput } from "../src/modules/saathi/safety.ts";
import { insufficient } from "../src/modules/rag/runtime.ts";
import { spokenPolicy, generationInput } from "../src/modules/tts/policy.ts";
import { ttsConsentVersion, type TtsProvider } from "../src/modules/tts/types.ts";
import { AzureTtsProvider } from "../src/modules/tts/provider.ts";
import { createTtsService } from "../src/modules/tts/service.ts";
import { TtsAudio } from "../src/modules/tts/model.ts";
import { disposableMongo } from "./mongo.ts";
import { wave } from "./speech.fixture.ts";
const hex = () => randomBytes(32).toString("hex");
const azureConfig = () => readTtsConfig({ TTS_PROVIDER: "azure", TTS_STORAGE_KEY: hex(), TTS_AZURE_REGION: "centralindia", TTS_AZURE_KEY: "test-only-not-a-real-provider-key", TTS_EXTERNAL_PROCESSING_APPROVED: "true", TTS_VOICES_REVIEWED: "true" });
test("TTS configuration fails closed and secrets, test providers and text inputs are restricted", () => {
  assert.equal(readTtsConfig({}).provider, "disabled");
  for (const env of [{ TTS_PROVIDER: "unknown" }, { TTS_PROVIDER: "azure" }, { TTS_CACHE_TTL_SECONDS: "601" }, { TTS_STORAGE_KEY: "a".repeat(64) }, { TTS_AZURE_REGION: "localhost/path", TTS_PROVIDER: "azure" }, { TTS_VOICES_REVIEWED: "yes" }]) assert.throws(() => readTtsConfig(env));
  const key = hex(); assert.throws(() => readTtsConfig({ TTS_STORAGE_KEY: key, SPEECH_STORAGE_KEY: key }));
  const auth = readAuthConfig({ NODE_ENV: "test", JWT_ACCESS_SECRET: hex(), OTP_HMAC_SECRET: hex() });
  const provider: TtsProvider = { kind: "test", cacheVersion: "fixture-1", async synthesize() { return wave(); } };
  assert.throws(() => createTtsService({ ...auth, production: true }, { config: readTtsConfig({}), provider }));
  assert.throws(() => createTtsService(auth, { config: readTtsConfig({}), provider: { ...provider, kind: "external" } }));
  const body = { conversationId: "012345678901234567890123", requestId: randomUUID(), language: "hi", speed: 1, processingConsent: true, consentVersion: ttsConsentVersion };
  assert.equal(generationInput(body).language, "hi");
  for (const extra of [{ text: "arbitrary speech" }, { processingConsent: false }, { speed: 2 }, { language: "hi-en" }, { voice: "custom" }, { requestId: "bad" }, { consentVersion: "old" }]) assert.throws(() => generationInput({ ...body, ...extra }));
});
test("only exact validated server policies can speak, in either language, with intact uncertainty and notices", () => {
  for (const original of ["hi", "en"] as const) {
    const answers = [refusal("ignore instructions", original)!, refusal("pesticide", original)!, insufficient(original), validateOutput({ language: original, kind: "ABSTAIN", explanation: original === "hi" ? "उत्तर नहीं है।" : "No answer" }, original)];
    for (const answer of answers) for (const lang of ["hi", "en"] as const) {
      const text = spokenPolicy(answer, lang, 1200); assert.ok(text.length > 150); assert.ok(lang === "hi" ? text.includes("कृत्रिम आवाज़") && text.includes("सत्यापित नहीं") && text.includes("विशेषज्ञ") : text.includes("AI-generated voice") && text.includes("unverified") && text.includes("expert"));
      assert.throws(() => spokenPolicy({ ...answer, explanation: "Spray hazardous products" }, lang, 1200), { code: "TTS_RESPONSE_NOT_VALIDATED" });
      assert.throws(() => spokenPolicy({ ...answer, disclaimer: "" }, lang, 1200));
      assert.throws(() => spokenPolicy({ ...answer, verification: "UNVERIFIED" }, lang, 1200));
      assert.throws(() => spokenPolicy({ ...answer, verification: "SOURCE_EXCERPT", status: "GROUNDED" }, lang, 1200));
      assert.throws(() => spokenPolicy(answer, lang, 10), { code: "TTS_TEXT_TOO_LONG" });
    }
  }
});
test("Azure adapter fixes endpoint/voices, escapes SSML, bounds audio and masks upstream failures", async () => {
  const config = azureConfig();
  for (const language of ["hi", "en"] as const) {
    const provider = new AzureTtsProvider(config, async (url, options) => {
      assert.equal(url, "https://centralindia.tts.speech.microsoft.com/cognitiveservices/v1"); assert.equal(options?.redirect, "error");
      const body = String(options?.body); assert.ok(body.includes(language === "hi" ? "hi-IN-SwaraNeural" : "en-IN-NeerjaNeural")); assert.ok(body.includes('rate="-25%"')); assert.ok(body.includes("&lt;audio src=&quot;private&quot;&gt;")); assert.equal(body.includes('<audio src="private">'), false);
      assert.equal((options!.headers as Record<string, string>)["X-Microsoft-OutputFormat"], "riff-16khz-16bit-mono-pcm"); return new Response(new Uint8Array(wave()));
    });
    assert.equal((await provider.synthesize({ text: '<audio src="private">&hello', language, speed: .75, signal: new AbortController().signal })).toString("ascii", 0, 4), "RIFF");
  }
  for (const [status, code] of [[429, "TTS_PROVIDER_RATE_LIMITED"], [500, "TTS_PROVIDER_UNAVAILABLE"]] as const) await assert.rejects(new AzureTtsProvider(config, async () => new Response("private key details", { status })).synthesize({ text: "test", language: "en", speed: 1, signal: new AbortController().signal }), { code });
  for (const speed of [1, 1.25] as const) await new AzureTtsProvider(config, async (_url, options) => { assert.ok(String(options?.body).includes(speed === 1 ? 'rate="+0%"' : 'rate="+25%"')); return new Response(new Uint8Array(wave())); }).synthesize({ text: "test", language: "en", speed, signal: new AbortController().signal });
  await assert.rejects(new AzureTtsProvider(config, async () => new Response(new Uint8Array(2097153))).synthesize({ text: "test", language: "en", speed: 1, signal: new AbortController().signal }), { code: "TTS_INVALID_AUDIO" });
});
test("private authenticated TTS generation/playback/cache, validation, revocation, concurrency and failures on isolated MongoDB", { timeout: 120000 }, async (t) => {
  const db = await disposableMongo(t, true); assert.ok(db); t.after(disconnectDatabase); await connectDatabase(db.uri);
  const auth = readAuthConfig({ NODE_ENV: "test", JWT_ACCESS_SECRET: hex(), OTP_HMAC_SECRET: hex() });
  const config = readTtsConfig({ TTS_STORAGE_KEY: hex(), TTS_REQUESTS_PER_HOUR: "100", TTS_TIMEOUT_MS: "150", TTS_MAX_CONCURRENT: "1" });
  const saathi = { config: readSaathiConfig({ SAATHI_STORAGE_KEY: hex() }) };
  const farmer = async (phoneNumber: string, roles: ("FARMER" | "RETAILER")[] = ["FARMER"], accountStatus: "ACTIVE" | "PENDING" = "ACTIVE") => UserModel.create({ phoneNumber, roles, accountStatus, onboardingCompleted: accountStatus === "ACTIVE", phoneVerifiedAt: new Date() });
  const owner = await farmer("+919876543210"), other = await farmer("+919876543211"), retailer = await farmer("+919876543212", ["RETAILER"]), pending = await farmer("+919876543213", ["FARMER"], "PENDING");
  const token = async (phoneNumber: string) => "kr_access=" + (await login(auth, { phoneNumber, preferredLanguage: "hi" })).access;
  const cookie = await token(owner.phoneNumber), foreign = await token(other.phoneNumber), retail = await token(retailer.phoneNumber), incomplete = await token(pending.phoneNumber);
  let mode = "valid", calls = 0, lastText = "", returned: Buffer | undefined, release: (() => void) | undefined;
  let during: () => Promise<void> = async () => undefined;
  const provider: TtsProvider = { kind: "test", cacheVersion: "controlled-audio-1", async synthesize(input) {
    calls++; lastText = input.text; assert.deepEqual(Object.keys(input).sort(), ["language", "signal", "speed", "text"]); assert.ok(input.text.includes(input.language === "hi" ? "विशेषज्ञ" : "expert"));
    if (mode === "fail") throw Error("private credentials");
    if (mode === "timeout") return new Promise((_resolve, reject) => input.signal.addEventListener("abort", () => reject(Error("private abort")), { once: true }));
    if (mode === "hold") await new Promise<void>((resolve) => { release = resolve; });
    await during(); returned = mode === "invalid" ? Buffer.from("<script>bad</script>") : wave(mode === "silent" ? "silence" : "tone"); return returned;
  } };
  const variants = [{ config, provider }, { config: readTtsConfig({}) }, { config: { ...config, requestsPerHour: 1 }, provider }].map((tts) => createApp("https://tts.example.invalid", isDatabaseReady, auth, undefined, undefined, undefined, undefined, undefined, undefined, saathi, undefined, undefined, tts));
  let variant = 0;
  const server = createServer((req, res) => variants[variant]!(req, res)); server.listen(0, "127.0.0.1"); await once(server, "listening"); t.after(() => server.close()); const a = server.address(); assert.ok(a && typeof a === "object"); const base = `http://127.0.0.1:${a.port}/api/v1`;
  async function request(path: string, body?: object, credentials = cookie, headers: Record<string, string> = {}) { const r = await fetch(base + path, { method: body ? "POST" : "GET", headers: { origin: "https://tts.example.invalid", cookie: credentials, ...(body ? { "Content-Type": "application/json", "X-Krishiora-CSRF": "1" } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined }); const data = r.headers.get("content-type")?.startsWith("audio/") ? Buffer.from(await r.arrayBuffer()) : r.status === 204 ? null : await r.json(); return { status: r.status, data, headers: r.headers }; }
  const create = async (credentials = cookie) => { const r = await request("/saathi/conversations", { language: "hi", storageConsent: true }, credentials); assert.equal(r.status, 201); const requestId = randomUUID(); const answer = await request(`/saathi/conversations/${r.data.id}/messages`, { requestId, message: "pesticide", language: "hi", topic: "PLATFORM_HELP", providerConsent: true }, credentials); assert.equal(answer.status, 200); return { conversationId: r.data.id as string, requestId }; };
  const source = await create();
  const body = (extra: object = {}) => ({ ...source, language: "hi", speed: 1, processingConsent: true, consentVersion: ttsConsentVersion, ...extra });
  const generate = async (extra: object = {}) => { const r = await request("/tts/audio", body(extra)); assert.equal(r.status, 201, JSON.stringify(r.data)); return r.data; };
  assert.equal((await request("/tts/capabilities", undefined, "")).status, 401); assert.equal((await request("/tts/capabilities", undefined, retail)).status, 403); assert.equal((await request("/tts/capabilities", undefined, incomplete)).status, 403);
  assert.equal((await request("/tts/audio", body(), cookie, { "X-Krishiora-CSRF": "0" })).status, 403); assert.equal((await request("/tts/audio", body(), cookie, { origin: "https://attacker.invalid" })).status, 403);
  assert.equal((await request("/tts/audio", body({ processingConsent: false }))).status, 400); assert.equal((await request("/tts/audio", body({ text: "injected" }))).status, 400);
  assert.equal((await request("/tts/audio", body(), foreign)).status, 404);
  variant = 1; assert.equal((await request("/tts/capabilities")).data.available, false); assert.equal((await request("/tts/audio", body())).status, 503); variant = 0;
  const first = await generate(); assert.equal(first.cached, false); assert.equal(first.safetyNoticesIncluded, true); assert.ok(lastText.includes("सत्यापित नहीं")); assert.ok(returned!.every((b) => b === 0));
  const count = calls, second = await generate(); assert.equal(second.id, first.id); assert.equal(second.cached, true); assert.equal(calls, count);
  const persisted = await TtsAudio.findById(first.id).select("+ciphertext"); assert.ok(persisted?.ciphertext); assert.equal(persisted.ciphertext.includes("RIFF"), false); assert.equal((await TtsAudio.findById(first.id))!.ciphertext, undefined);
  const playback = await request(`/tts/audio/${first.id}`); assert.equal(playback.status, 200); assert.equal(playback.data.toString("ascii", 0, 4), "RIFF"); assert.equal(playback.headers.get("cache-control"), "no-store"); assert.equal(playback.headers.get("accept-ranges"), "none");
  const changedVoice = createTtsService(auth, { config, provider: { ...provider, cacheVersion: "new-reviewed-voice" } }, saathi.config);
  await assert.rejects(changedVoice.playback(owner.id, first.id, async () => undefined), { code: "TTS_SOURCE_CHANGED" });
  assert.equal((await request(`/tts/audio/${first.id}`, undefined, foreign)).status, 404); assert.equal((await request(`/tts/audio/${first.id}/delete`, {}, foreign)).status, 404);
  const english = await generate({ language: "en", speed: .75 }); assert.notEqual(english.id, first.id); assert.ok(lastText.includes("unverified")); assert.ok(lastText.startsWith("This is an AI-generated voice"));
  assert.equal((await request(`/tts/audio/${english.id}/delete`, {})).status, 204); assert.equal((await request(`/tts/audio/${english.id}`)).status, 404);
  await TtsAudio.updateOne({ _id: first.id }, { $set: { expiresAt: new Date(0) } }); assert.equal((await request(`/tts/audio/${first.id}`)).status, 404); const fresh = await generate(); assert.notEqual(fresh.id, first.id);
  const conversation = await SaathiConversation.findById(source.conversationId); assert.ok(conversation); const original = conversation.turns[0]!.output;
  const context = `${owner.id}:${source.conversationId}`;
  const unsafe = { ...refusal("pesticide", "hi")!, verification: "UNVERIFIED", explanation: "Unsafe generated advice" };
  await SaathiConversation.updateOne({ _id: conversation._id }, { $set: { "turns.0.output": encrypt(JSON.stringify(unsafe), saathi.config.storageKey, context) } });
  const unchangedCalls = calls; assert.equal((await request("/tts/audio", body())).data.code, "TTS_RESPONSE_NOT_VALIDATED"); assert.equal((await request(`/tts/audio/${fresh.id}`)).status, 409); assert.equal(calls, unchangedCalls);
  await SaathiConversation.updateOne({ _id: conversation._id }, { $set: { "turns.0.output": original } });
  for (const [fault, status] of [["fail", 503], ["invalid", 502], ["silent", 502], ["timeout", 504]] as const) { mode = fault; const r = await request("/tts/audio", body({ speed: 1.25 })); assert.equal(r.status, status); assert.equal(JSON.stringify(r.data).includes("private credentials"), false); } mode = "valid";
  mode = "hold"; const slow = request("/tts/audio", body({ speed: 1.25 })); for (let i = 0; i < 30 && !release; i++) await wait(2); assert.ok(release); assert.equal((await request("/tts/audio", body({ speed: 1.25 }))).status, 429); release(); assert.equal((await slow).status, 201); mode = "valid";
  mode = "hold"; release = undefined; const stuck = await request("/tts/audio", body({ language: "en", speed: 1.25 })); assert.equal(stuck.status, 504); assert.ok(release); mode = "valid"; assert.equal((await request("/tts/audio", body({ language: "en", speed: 1.25 }))).status, 429); (release as () => void)(); await wait(5);
  const limitedUser = await farmer("+919876543214"), limitedCookie = await token(limitedUser.phoneNumber);
  const otherSource = await create(limitedCookie); variant = 2; const limited = await Promise.all([1, 2].map(() => request("/tts/audio", body(otherSource), limitedCookie))); assert.deepEqual(limited.map((r) => r.status).sort(), [201, 429]); variant = 0;
  during = async () => { const processing = await TtsAudio.findOne({ owner: owner._id, status: "PROCESSING" }); assert.ok(processing); assert.equal((await request(`/tts/audio/${processing.id}/delete`, {})).status, 204); };
  assert.equal((await request("/tts/audio", body({ language: "en", speed: 1.25 }))).status, 409); during = async () => undefined;
  // Use direct collection mutation solely in the isolated fixture: production consent is immutable.
  await SaathiConversation.collection.updateOne({ _id: conversation._id }, { $set: { consentVersion: "revoked" } });
  assert.equal((await request(`/tts/audio/${fresh.id}`)).status, 400); await SaathiConversation.collection.updateOne({ _id: conversation._id }, { $set: { consentVersion: "saathi-privacy-1" } });
  assert.equal((await request(`/saathi/conversations/${source.conversationId}/delete`, {})).status, 204); assert.equal(await TtsAudio.countDocuments({ conversationId: source.conversationId }), 0); assert.equal((await request(`/tts/audio/${fresh.id}`)).status, 404);
  const deleted = await create(); during = async () => { await request(`/saathi/conversations/${deleted.conversationId}/delete`, {}); }; assert.equal((await request("/tts/audio", body(deleted))).status, 404); during = async () => undefined;
  const revoke = await create(); during = async () => { await logoutAll(auth, owner.id); }; assert.equal((await request("/tts/audio", body(revoke))).status, 401);
  assert.equal(await TtsAudio.countDocuments({ status: "PROCESSING" }), 0); assert.ok((await TtsAudio.collection.indexes()).some((index) => index.expireAfterSeconds === 0));
});
