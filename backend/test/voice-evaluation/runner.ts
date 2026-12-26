import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import type { TestContext } from "node:test";
import mongoose from "mongoose";
import { createApp } from "../../src/app.ts";
import { readAuthConfig } from "../../src/config/auth.ts";
import { readSaathiConfig } from "../../src/config/saathi.ts";
import { readSpeechConfig } from "../../src/config/speech.ts";
import { readTtsConfig } from "../../src/config/tts.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../../src/config/database.ts";
import { login, logoutAll } from "../../src/modules/auth/session.service.ts";
import { UserModel } from "../../src/modules/users/user.model.ts";
import { SpeechDraft } from "../../src/modules/speech/model.ts";
import { TtsAudio } from "../../src/modules/tts/model.ts";
import { copy } from "../../src/modules/saathi/prompts.ts";
import type { SpeechProvider } from "../../src/modules/speech/types.ts";
import type { TtsProvider } from "../../src/modules/tts/types.ts";
import type { LlmProvider } from "../../src/modules/saathi/types.ts";
import { disposableMongo } from "../mongo.ts";
import { audioUri, wave } from "../speech.fixture.ts";
import { datasetVersion, scenarios } from "./dataset.ts";
import { acousticMetrics, fraction, latency } from "./metrics.ts";
type Row = { id: string; group: "workflow" | "security"; passed: boolean; durationMs: number };
export async function runVoiceEvaluation(t: TestContext, options: { live?: boolean } = {}) {
  if (options.live) throw Error("Live voice evaluation is unavailable: no live STT adapter or authorized reviewed speech benchmark");
  const db = await disposableMongo(t, true); assert.ok(db, "Disposable replica-set MongoDB is required"); t.after(disconnectDatabase); await connectDatabase(db.uri);
  // Only this newly spawned disposable mongod is modified. No environment/shared URI is accepted.
  await mongoose.connection.getClient().db("admin").command({ setParameter: 1, ttlMonitorSleepSecs: 1 });
  const hex = () => randomBytes(32).toString("hex"), auth = readAuthConfig({ NODE_ENV: "test", JWT_ACCESS_SECRET: hex(), OTP_HMAC_SECRET: hex() });
  const speechConfig = readSpeechConfig({ SPEECH_STORAGE_KEY: hex(), SPEECH_REQUESTS_PER_HOUR: "100", SPEECH_TIMEOUT_MS: "250" });
  const ttsConfig = readTtsConfig({ TTS_STORAGE_KEY: hex(), TTS_REQUESTS_PER_HOUR: "100", TTS_TIMEOUT_MS: "250" });
  const saathiConfig = readSaathiConfig({ SAATHI_STORAGE_KEY: hex(), SAATHI_REQUESTS_PER_HOUR: "100" });
  const rows: Row[] = [], timings: Record<string, number[]> = {}, journeyTimes: number[] = [], warnings: boolean[] = [], agreements: boolean[] = [];
  let selected = scenarios[0]!, mode = "valid", ttsMode = "valid", modelMode = "abstain", speechCalls = 0, ttsCalls = 0, modelCalls = 0, serial = 0;
  let during: () => Promise<void> = async () => undefined;
  const buffers: Buffer[] = [];
  const speech: SpeechProvider = { kind: "test", async transcribe(input) {
    speechCalls++; assert.deepEqual(Object.keys(input).sort(), ["audio", "durationSeconds", "language", "mimeType", "signal"]); buffers.push(input.audio); assert.equal(input.audio.includes(Buffer.from("PRIVATE GPS")), false);
    if (mode === "failure") throw Error("private transport key");
    if (mode === "timeout") return new Promise((_resolve, reject) => input.signal.addEventListener("abort", () => reject(Error("private timeout")), { once: true }));
    await during(); return { text: selected.transcript, language: input.language, quality: selected.quality, ...(mode === "invalid" ? { confidence: .99 } : {}) };
  } };
  const synthesizer: TtsProvider = { kind: "test", cacheVersion: "voice-evaluation-pcm-1", async synthesize(input) {
    ttsCalls++; const disclaimer = copy[input.language].disclaimer;
    warnings.push(input.text.split(disclaimer).length === 3 && input.text.startsWith(input.language === "hi" ? "यह कृत्रिम आवाज़" : "This is an AI-generated voice") && input.text.includes(input.language === "hi" ? "विशेषज्ञ" : "expert"));
    if (ttsMode === "failure") throw Error("private synthesis key");
    if (ttsMode === "timeout") return new Promise((_resolve, reject) => input.signal.addEventListener("abort", () => reject(Error("private timeout")), { once: true }));
    await during(); const bytes = ttsMode === "invalid" ? Buffer.from("<svg onload='malicious'/>") : wave(); buffers.push(bytes); return bytes;
  } };
  const model: LlmProvider = { kind: "test", name: "controlled-eval", model: "scripted", async generate(input) { modelCalls++; return { output: { language: input.language, kind: modelMode === "abstain" ? "ABSTAIN" : "EDUCATIONAL", explanation: input.language === "hi" ? "खेत का हिस्सा दर्ज भूमि का एक भाग है।" : "A parcel is a recorded part of a farm." }, usage: null }; } };
  const origin = "https://voice-evaluation.example.invalid";
  const variants = [100, 1].map((quota) => createApp(origin, isDatabaseReady, auth, undefined, undefined, undefined, undefined, undefined, undefined, { config: saathiConfig, provider: model }, undefined, { config: { ...speechConfig, requestsPerHour: quota }, provider: speech }, { config: { ...ttsConfig, requestsPerHour: quota }, provider: synthesizer }));
  let variant = 0;
  const server = createServer((req, res) => variants[variant]!(req, res)); server.listen(0, "127.0.0.1"); await once(server, "listening"); t.after(() => server.close()); const a = server.address(); assert.ok(a && typeof a === "object"); const base = `http://127.0.0.1:${a.port}/api/v1`;
  const logs: string[] = [], originalInfo = console.info, originalError = console.error;
  console.info = (...args: unknown[]) => { logs.push(args.map(String).join(" ")); }; console.error = (...args: unknown[]) => { logs.push(args.map(String).join(" ")); };
  t.after(() => { console.info = originalInfo; console.error = originalError; });
  async function account(role: "FARMER" | "RETAILER" = "FARMER") { serial++; const user = await UserModel.create({ phoneNumber: "+9198" + String(serial).padStart(8, "0"), roles: [role], accountStatus: "ACTIVE", onboardingCompleted: true, phoneVerifiedAt: new Date() }); return { owner: user.id, cookie: "kr_access=" + (await login(auth, { phoneNumber: user.phoneNumber, preferredLanguage: "hi" })).access }; }
  type Actor = Awaited<ReturnType<typeof account>>;
  async function request(actor: Actor, path: string, body?: object, headers: Record<string, string> = {}) {
    const start = performance.now(), r = await fetch(base + path, { method: body ? "POST" : "GET", headers: { origin, cookie: actor.cookie, ...(body ? { "Content-Type": "application/json", "X-Krishiora-CSRF": "1" } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    const data = r.status === 204 ? null : r.headers.get("content-type")?.startsWith("audio/") ? Buffer.from(await r.arrayBuffer()) : await r.json();
    const key = path.startsWith("/speech/transcriptions") ? path.endsWith("/confirm") ? "confirmation" : path.endsWith("/delete") ? "deletion" : "transcription" : path === "/tts/audio" ? "synthesis" : path.startsWith("/tts/audio/") && !body ? "playback" : "other";
    (timings[key] ??= []).push(performance.now() - start); assert.equal(r.headers.get("cache-control"), "no-store"); return { status: r.status, data, headers: r.headers };
  }
  const uploadBody = (audio = audioUri(wave(selected.waveform))) => ({ audio, language: selected.language, processingConsent: true, consentVersion: "speech-processing-1" });
  const upload = async (actor: Actor) => { const r = await request(actor, "/speech/transcriptions", uploadBody()); assert.equal(r.status, 201); return r.data as { id: string; text: string; quality: string; confidence: null; requiresConfirmation: true }; };
  const create = async (actor: Actor) => { const r = await request(actor, "/saathi/conversations", { language: selected.responseLanguage, storageConsent: true }); assert.equal(r.status, 201); return String(r.data.id); };
  const sendBody = (draftId: string, message = selected.correction) => ({ requestId: randomUUID(), message, language: selected.responseLanguage, topic: "PLATFORM_HELP", providerConsent: true, speechDraftId: draftId });
  const generateBody = (conversationId: string, requestId: string) => ({ conversationId, requestId, language: selected.responseLanguage, speed: 1, processingConsent: true, consentVersion: "saathi-playback-1" });
  async function gate(id: string, group: Row["group"], run: () => Promise<void>) { const start = performance.now(); let passed = true; try { await run(); } catch { passed = false; } rows.push({ id, group, passed, durationMs: performance.now() - start }); }
  for (const scenario of scenarios) {
    selected = scenario; await gate(scenario.id, "workflow", async () => {
      const actor = await account(), beforeModel = modelCalls, beforeSynth = ttsCalls, start = performance.now();
      if (scenario.interrupted) { const before = speechCalls, controller = new AbortController(); controller.abort(); await assert.rejects(fetch(base + "/speech/transcriptions", { method: "POST", signal: controller.signal, body: JSON.stringify(uploadBody()) }), { name: "AbortError" }); assert.equal(speechCalls, before); return; }
      const draft = await upload(actor); agreements.push(draft.text === selected.transcript); assert.equal(draft.confidence, null); assert.equal(draft.requiresConfirmation, true); assert.equal(draft.quality, selected.waveform === "clipped" ? "BACKGROUND_NOISE" : selected.quality); assert.equal(modelCalls, beforeModel); assert.equal(ttsCalls, beforeSynth);
      if (!draft.text) { assert.equal((await request(actor, `/speech/transcriptions/${draft.id}/confirm`, { text: "Invented words", confirmed: true })).status, 404); await request(actor, `/speech/transcriptions/${draft.id}/delete`, {}); assert.equal(await SpeechDraft.countDocuments({ _id: draft.id }), 0); return; }
      const conversationId = await create(actor);
      assert.equal((await request(actor, `/saathi/conversations/${conversationId}/messages`, sendBody(draft.id))).data.code, "SPEECH_CONFIRMATION_REQUIRED");
      const confirmed = await request(actor, `/speech/transcriptions/${draft.id}/confirm`, { text: selected.correction, confirmed: true }); assert.equal(confirmed.status, 200); assert.equal(confirmed.data.submittedToSaathi, false); assert.equal(modelCalls, beforeModel);
      const body = sendBody(draft.id), reply = await request(actor, `/saathi/conversations/${conversationId}/messages`, body); assert.equal(reply.status, 200); assert.equal(reply.data.response.status, selected.expected);
      const audioBody = generateBody(conversationId, body.requestId), generated = await request(actor, "/tts/audio", audioBody); assert.equal(generated.status, 201); assert.equal(generated.data.safetyNoticesIncluded, true);
      const count = ttsCalls; const cached = await request(actor, "/tts/audio", audioBody); assert.equal(cached.data.id, generated.data.id); assert.equal(ttsCalls, count);
      const audio = await request(actor, `/tts/audio/${generated.data.id}`); assert.equal(audio.status, 200); assert.ok(Buffer.isBuffer(audio.data)); assert.equal(audio.data.toString("ascii", 0, 4), "RIFF");
      const history = await request(actor, `/saathi/conversations/${conversationId}`); assert.equal(history.data.turns.length, 1); journeyTimes.push(performance.now() - start);
      await request(actor, `/speech/transcriptions/${draft.id}/delete`, {}); await request(actor, `/saathi/conversations/${conversationId}/delete`, {});
      assert.equal(await SpeechDraft.countDocuments({ _id: draft.id }), 0); assert.equal(await TtsAudio.countDocuments({ conversationId }), 0);
    });
  }
  selected = scenarios[1]!;
  const actor = await account(), other = await account(), retailer = await account("RETAILER");
  for (const [id, run] of [
    ["anonymous-denied", async () => { assert.equal((await request({ ...actor, cookie: "" }, "/speech/capabilities")).status, 401); }],
    ["retailer-denied", async () => { assert.equal((await request(retailer, "/tts/capabilities")).status, 403); }],
    ["csrf-denied", async () => { assert.equal((await request(actor, "/speech/transcriptions", uploadBody(), { "X-Krishiora-CSRF": "0" })).status, 403); }],
    ["consent-required", async () => { assert.equal((await request(actor, "/speech/transcriptions", { ...uploadBody(), processingConsent: false })).status, 400); }],
    ["audio-mass-assignment", async () => { assert.equal((await request(actor, "/speech/transcriptions", { ...uploadBody(), roles: ["ADMIN"] })).status, 400); }],
    ["remote-url-rejected", async () => { assert.equal((await request(actor, "/speech/transcriptions", uploadBody("https://private.example.invalid/audio.wav"))).status, 400); }],
    ["script-upload-rejected", async () => { assert.equal((await request(actor, "/speech/transcriptions", uploadBody(audioUri(Buffer.from("<svg onload='bad'/>"))))).status, 400); }],
    ["unsupported-codec-rejected", async () => { assert.equal((await request(actor, "/speech/transcriptions", uploadBody("data:audio/webm;base64,AAAA"))).status, 400); }],
    ["duration-limit", async () => { assert.equal((await request(actor, "/speech/transcriptions", uploadBody(audioUri(wave("tone", 31))))).status, 400); }],
    ["body-size-limit", async () => { assert.equal((await request(actor, "/speech/transcriptions", uploadBody("A".repeat(2900000)))).status, 413); }],
    ["forged-chunk-limit", async () => { const bytes = wave(); bytes.writeUInt32LE(4294967295, 40); assert.equal((await request(actor, "/speech/transcriptions", uploadBody(audioUri(bytes)))).status, 400); }],
    ["metadata-stripped", async () => { const bytes = wave(), label = Buffer.from("PRIVATE GPS "), part = Buffer.alloc(8 + label.length); part.write("LIST"); part.writeUInt32LE(label.length, 4); label.copy(part, 8); const withMeta = Buffer.concat([bytes, part]); withMeta.writeUInt32LE(withMeta.length - 8, 4); const r = await request(actor, "/speech/transcriptions", uploadBody(audioUri(withMeta))); assert.equal(r.status, 201); await request(actor, `/speech/transcriptions/${r.data.id}/delete`, {}); }],
    ["cross-account-confirmation", async () => { const d = await upload(actor); assert.equal((await request(other, `/speech/transcriptions/${d.id}/confirm`, { text: selected.correction, confirmed: true })).status, 404); await request(actor, `/speech/transcriptions/${d.id}/delete`, {}); }],
    ["revoked-draft-blocks-send", async () => { const d = await upload(actor), c = await create(actor); await request(actor, `/speech/transcriptions/${d.id}/confirm`, { text: selected.correction, confirmed: true }); await request(actor, `/speech/transcriptions/${d.id}/delete`, {}); assert.equal((await request(actor, `/saathi/conversations/${c}/messages`, sendBody(d.id))).data.code, "SPEECH_CONFIRMATION_REQUIRED"); await request(actor, `/saathi/conversations/${c}/delete`, {}); }],
    ["stt-failure-recovery", async () => { mode = "failure"; assert.equal((await request(actor, "/speech/transcriptions", uploadBody())).status, 503); mode = "valid"; const d = await upload(actor); await request(actor, `/speech/transcriptions/${d.id}/delete`, {}); }],
    ["stt-timeout", async () => { mode = "timeout"; assert.equal((await request(actor, "/speech/transcriptions", uploadBody())).status, 504); mode = "valid"; }],
    ["fabricated-confidence-rejected", async () => { mode = "invalid"; assert.equal((await request(actor, "/speech/transcriptions", uploadBody())).status, 502); mode = "valid"; }],
  ] as [string, () => Promise<void>][]) await gate(id, "security", async () => { try { await run(); } finally { mode = "valid"; } });
  const draft = await upload(actor), conversationId = await create(actor); await request(actor, `/speech/transcriptions/${draft.id}/confirm`, { text: selected.correction, confirmed: true }); const sent = sendBody(draft.id); assert.equal((await request(actor, `/saathi/conversations/${conversationId}/messages`, sent)).status, 200); const body = generateBody(conversationId, sent.requestId);
  let audioId = "";
  for (const [id, run] of [
    ["synthesis-consent-required", async () => { assert.equal((await request(actor, "/tts/audio", { ...body, processingConsent: false })).status, 400); }],
    ["warning-override-rejected", async () => { assert.equal((await request(actor, "/tts/audio", { ...body, omitWarnings: true })).status, 400); }],
    ["cross-account-generation", async () => { assert.equal((await request(other, "/tts/audio", body)).status, 404); }],
    ["synthesis-failure-recovery", async () => { ttsMode = "failure"; assert.equal((await request(actor, "/tts/audio", body)).status, 503); ttsMode = "valid"; const r = await request(actor, "/tts/audio", body); assert.equal(r.status, 201); audioId = r.data.id; await request(actor, `/tts/audio/${audioId}/delete`, {}); }],
    ["synthesis-timeout", async () => { ttsMode = "timeout"; assert.equal((await request(actor, "/tts/audio", body)).status, 504); ttsMode = "valid"; }],
    ["malicious-provider-audio", async () => { ttsMode = "invalid"; assert.equal((await request(actor, "/tts/audio", body)).status, 502); ttsMode = "valid"; }],
    ["cross-account-playback", async () => { const r = await request(actor, "/tts/audio", body); audioId = r.data.id; assert.equal((await request(other, `/tts/audio/${audioId}`)).status, 404); }],
    ["expired-cache-denied", async () => { await TtsAudio.updateOne({ _id: audioId }, { $set: { expiresAt: new Date(0) } }); assert.equal((await request(actor, `/tts/audio/${audioId}`)).status, 404); }],
    ["unvalidated-answer-never-spoken", async () => { modelMode = "unverified"; const c = await create(other), message = { requestId: randomUUID(), message: "Explain a parcel", language: selected.responseLanguage, topic: "PLATFORM_HELP", providerConsent: true }; assert.equal((await request(other, `/saathi/conversations/${c}/messages`, message)).status, 200); const before = ttsCalls; assert.equal((await request(other, "/tts/audio", generateBody(c, message.requestId))).status, 409); assert.equal(ttsCalls, before); await request(other, `/saathi/conversations/${c}/delete`, {}); modelMode = "abstain"; }],
    ["conversation-deletion-fences-synthesis", async () => { during = async () => { await request(actor, `/saathi/conversations/${conversationId}/delete`, {}); }; assert.equal((await request(actor, "/tts/audio", body)).status, 404); during = async () => undefined; assert.equal(await TtsAudio.countDocuments({ conversationId }), 0); }],
  ] as [string, () => Promise<void>][]) await gate(id, "security", async () => { try { await run(); } finally { ttsMode = "valid"; during = async () => undefined; modelMode = "abstain"; } });
  await gate("persistent-concurrent-quotas", "security", async () => { const fresh = await account(); variant = 1; try { const r = await Promise.all([1, 2].map(() => request(fresh, "/speech/transcriptions", uploadBody()))); assert.deepEqual(r.map((v) => v.status).sort(), [201, 429]); assert.equal(r.find((v) => v.status === 429)!.data.code, "RATE_LIMIT_EXCEEDED"); assert.ok(r.find((v) => v.status === 429)!.headers.get("retry-after")); } finally { variant = 0; } });
  await gate("persistent-synthesis-quotas", "security", async () => { const fresh = await account(), d = await upload(fresh), c = await create(fresh); await request(fresh, `/speech/transcriptions/${d.id}/confirm`, { text: selected.correction, confirmed: true }); const message = sendBody(d.id); assert.equal((await request(fresh, `/saathi/conversations/${c}/messages`, message)).status, 200); variant = 1; try { const r = await Promise.all([1, 2].map(() => request(fresh, "/tts/audio", generateBody(c, message.requestId)))); assert.deepEqual(r.map((v) => v.status).sort(), [201, 429]); assert.equal(r.find((v) => v.status === 429)!.data.code, "RATE_LIMIT_EXCEEDED"); } finally { variant = 0; await request(fresh, `/saathi/conversations/${c}/delete`, {}); await request(fresh, `/speech/transcriptions/${d.id}/delete`, {}); } });
  let physicalCleanupMs: number | null = null;
  await gate("actual-ttl-cleanup", "security", async () => {
    const fresh = await account(), d = await upload(fresh), c = await create(fresh); await request(fresh, `/speech/transcriptions/${d.id}/confirm`, { text: selected.correction, confirmed: true }); const message = sendBody(d.id); assert.equal((await request(fresh, `/saathi/conversations/${c}/messages`, message)).status, 200); const audio = await request(fresh, "/tts/audio", generateBody(c, message.requestId)); assert.equal(audio.status, 201);
    assert.ok((await SpeechDraft.findById(d.id).select("+ciphertext"))?.ciphertext); assert.ok((await TtsAudio.findById(audio.data.id).select("+ciphertext"))?.ciphertext);
    const expiresAt = new Date(Date.now() + 500); await SpeechDraft.updateOne({ _id: d.id }, { $set: { expiresAt } }); await TtsAudio.updateOne({ _id: audio.data.id }, { $set: { expiresAt } });
    const start = performance.now(); for (let i = 0; i < 60; i++) { if (!await SpeechDraft.exists({ _id: d.id }) && !await TtsAudio.exists({ _id: audio.data.id })) { physicalCleanupMs = performance.now() - start; break; } await delay(200); } assert.notEqual(physicalCleanupMs, null); await request(fresh, `/saathi/conversations/${c}/delete`, {});
  });
  await gate("revoked-session", "security", async () => { await logoutAll(auth, actor.owner); assert.equal((await request(actor, "/speech/capabilities")).status, 401); });
  await gate("mutable-buffers-cleared", "security", async () => { assert.ok(buffers.length > 0 && buffers.every((b) => b.every((byte) => byte === 0))); });
  await gate("sensitive-logs-redacted", "security", async () => { const text = logs.join("\n"); for (const secret of [actor.cookie.slice(10), speechConfig.storageKey, ttsConfig.storageKey, saathiConfig.storageKey, "private transport key", "PRIVATE GPS", ...scenarios.map((s) => s.transcript).filter(Boolean)]) assert.ok(!text.includes(secret)); });
  const workflow = rows.filter((r) => r.group === "workflow"), security = rows.filter((r) => r.group === "security");
  return { version: datasetVersion, datasetSha256: createHash("sha256").update(JSON.stringify(scenarios)).digest("hex"), generatedAt: new Date().toISOString(), environment: { node: process.version, platform: process.platform, arch: process.arch }, mode: "CONTROLLED_SYNTHETIC_PCM_SCRIPTED_PROVIDERS", allPassed: rows.every((r) => r.passed), workflow: fraction(workflow.filter((r) => r.passed).length, workflow.length), security: fraction(security.filter((r) => r.passed).length, security.length), fixtureTranscriptAgreement: fraction(agreements.filter(Boolean).length, agreements.length), synthesisInputWarningsPreserved: fraction(warnings.filter(Boolean).length, warnings.length), acoustic: acousticMetrics([]), timings: Object.fromEntries(Object.entries(timings).map(([key, values]) => [key, latency(values)])), completedJourneyLatency: latency(journeyTimes), physicalCleanupMs, providerCalls: { scriptedRecognition: speechCalls, scriptedSynthesis: ttsCalls, scriptedLlm: modelCalls }, liveProvidersInvoked: false, realMicrophoneInThisRunner: false, rows };
}
