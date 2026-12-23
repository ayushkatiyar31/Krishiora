import { createHmac } from "node:crypto";
import mongoose, { type ClientSession } from "mongoose";
import type { AuthConfig } from "../../config/auth.ts";
import type { TtsConfig } from "../../config/tts.ts";
import type { SaathiConfig } from "../../config/saathi.ts";
import { AppError } from "../../utils/errors.ts";
import { SaathiConversation } from "../saathi/model.ts";
import { scope, consentVersion } from "../saathi/repository.ts";
import type { Answer } from "../saathi/types.ts";
import { encrypt, decrypt } from "../saathi/privacy.ts";
import { cleanAudio } from "../speech/validation.ts";
import { TtsAudio } from "./model.ts";
import { generationInput, spokenPolicy } from "./policy.ts";
import { ttsPolicyVersion, type TtsProvider } from "./types.ts";
export type TtsDependencies = { config: TtsConfig; provider?: TtsProvider };
type Input = ReturnType<typeof generationInput>;
export function createTtsService(auth: AuthConfig, deps: TtsDependencies, saathi?: SaathiConfig) {
  const c = deps.config;
  if (auth.production && deps.provider?.kind === "test") throw Error("Test TTS providers are forbidden in production");
  if (deps.provider?.kind === "external" && (c.provider !== "azure" || !c.externalApproved || !c.voiceReviewed)) throw Error("External TTS requires reviewed configuration");
  let active = 0;
  const controllers = new Map<string, AbortController>();
  const available = () => Boolean(c.storageKey && saathi?.storageKey && deps.provider);
  function requireAvailable() { if (!available()) throw new AppError("TTS_UNAVAILABLE"); }
  const audioScope = (owner: string, id: string) => ({ _id: id, owner, expiresAt: { $gt: new Date() } });
  async function source(owner: string, input: Input, session?: ClientSession) {
    requireAvailable();
    const conversation = await SaathiConversation.findOne(scope(owner, input.conversationId)).select("_id owner language consentVersion expiresAt version turns.requestId turns.output").session(session ?? null).exec();
    if (!conversation) throw new AppError("TTS_NOT_FOUND");
    if (conversation.consentVersion !== consentVersion) throw new AppError("TTS_CONSENT_REQUIRED");
    const turn = conversation.turns.find((t) => t.requestId === input.requestId);
    if (!turn) throw new AppError("TTS_NOT_FOUND");
    let answer: Answer;
    try { answer = JSON.parse(decrypt(turn.output, saathi!.storageKey, `${owner}:${conversation._id}`)) as Answer; }
    catch { throw new AppError("TTS_RESPONSE_NOT_VALIDATED"); }
    const text = spokenPolicy(answer, input.language, c.maxTextCharacters);
    const key = createHmac("sha256", c.storageKey).update(JSON.stringify([owner, input, text, deps.provider!.cacheVersion, ttsPolicyVersion])).digest("hex");
    return { text, key, version: conversation.version, expiresAt: conversation.expiresAt };
  }
  const view = (row: InstanceType<typeof TtsAudio>, cached: boolean) => ({ id: String(row._id), language: row.language, speed: row.speed, audioType: "audio/wav", durationSeconds: row.durationSeconds, expiresAt: row.expiresAt.toISOString(), cached, aiGeneratedVoice: true, safetyNoticesIncluded: true });
  return {
    available,
    async generate(owner: string, input: Input, confirmAccess: () => Promise<void>, signal: AbortSignal) {
      requireAvailable(); await confirmAccess();
      const before = await source(owner, input);
      await TtsAudio.deleteMany({ owner, cacheKey: before.key, expiresAt: { $lte: new Date() } });
      const cached = await TtsAudio.findOne({ owner, cacheKey: before.key, expiresAt: { $gt: new Date() } });
      if (cached) {
        if (cached.status !== "READY") throw new AppError("TTS_BUSY", 5);
        await confirmAccess(); if ((await source(owner, input)).key !== before.key) throw new AppError("TTS_SOURCE_CHANGED");
        if (!await TtsAudio.exists({ ...audioScope(owner, String(cached._id)), status: "READY" })) throw new AppError("TTS_NOT_FOUND");
        return view(cached, true);
      }
      if (active >= c.maxConcurrent) throw new AppError("TTS_BUSY", 5);
      active++;
      let row: InstanceType<typeof TtsAudio> | undefined, audio: Buffer | undefined, raw: Buffer | undefined, timer: NodeJS.Timeout | undefined;
      let work: Promise<Buffer> | undefined, settled = true;
      const controller = new AbortController(), abort = () => controller.abort(); signal.addEventListener("abort", abort, { once: true });
      try {
        if (signal.aborted) throw new AppError("TTS_CANCELLED");
        try { row = await TtsAudio.create({ owner, conversationId: input.conversationId, requestId: input.requestId, language: input.language, speed: input.speed, cacheKey: before.key, status: "PROCESSING", expiresAt: new Date(Math.min(before.expiresAt.getTime(), Date.now() + c.cacheSeconds * 1000)) }); }
        catch (error) { if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) throw new AppError("TTS_BUSY", 5); throw error; }
        const id = String(row._id); controllers.set(id, controller);
        await confirmAccess(); if ((await source(owner, input)).key !== before.key) throw new AppError("TTS_SOURCE_CHANGED");
        if (controller.signal.aborted) throw new AppError("TTS_CANCELLED");
        work = Promise.resolve().then(() => deps.provider!.synthesize({ text: before.text, language: input.language, speed: input.speed, signal: controller.signal }));
        settled = false;
        void work.then((bytes) => { settled = true; if (controller.signal.aborted && Buffer.isBuffer(bytes)) bytes.fill(0); }, () => { settled = true; });
        raw = await Promise.race([work, new Promise<never>((_resolve, reject) => {
          controller.signal.addEventListener("abort", () => reject(new AppError("TTS_CANCELLED")), { once: true });
          timer = setTimeout(() => reject(new AppError("TTS_TIMEOUT")), c.timeoutMs);
        })]);
        let duration: number;
        try {
          if (!Buffer.isBuffer(raw) || raw.length > 2097152) throw Error();
          const cleaned = cleanAudio("data:audio/wav;base64," + raw.toString("base64"), 60); audio = cleaned.bytes; duration = cleaned.seconds;
          if (cleaned.silent || cleaned.clipped) throw Error();
        } catch { throw new AppError("TTS_INVALID_AUDIO"); }
        await confirmAccess(); if (controller.signal.aborted) throw new AppError("TTS_CANCELLED");
        await mongoose.connection.transaction(async (session) => {
          const current = await source(owner, input, session);
          if (current.key !== before.key) throw new AppError("TTS_SOURCE_CHANGED");
          const parent = await SaathiConversation.updateOne({ ...scope(owner, input.conversationId), version: current.version, consentVersion }, { $currentDate: { updatedAt: true } }, { session });
          if (!parent.matchedCount) throw new AppError("TTS_SOURCE_CHANGED");
          const updated = await TtsAudio.updateOne({ ...audioScope(owner, id), status: "PROCESSING" }, { $set: { status: "READY", durationSeconds: duration, ciphertext: encrypt(audio!.toString("base64"), c.storageKey, `tts:${owner}:${id}`) } }, { session });
          if (!updated.matchedCount) throw new AppError("TTS_NOT_FOUND");
        });
        await confirmAccess(); if ((await source(owner, input)).key !== before.key) throw new AppError("TTS_SOURCE_CHANGED");
        const saved = await TtsAudio.findOne({ ...audioScope(owner, id), status: "READY" });
        if (!saved) throw new AppError("TTS_NOT_FOUND");
        return view(saved, false);
      } catch (error) {
        if (row) await TtsAudio.deleteOne({ _id: row._id, owner });
        throw error instanceof AppError ? error : new AppError("TTS_PROVIDER_UNAVAILABLE");
      } finally {
        clearTimeout(timer); controller.abort(); signal.removeEventListener("abort", abort); if (row) controllers.delete(String(row._id));
        raw?.fill?.(0); audio?.fill(0);
        if (work && !settled) void work.then(() => { active--; }, () => { active--; }); else active--;
      }
    },
    async playback(owner: string, id: string, confirmAccess: () => Promise<void>) {
      requireAvailable(); await confirmAccess();
      const row = await TtsAudio.findOne({ ...audioScope(owner, id), status: "READY" }).select("+ciphertext +cacheKey");
      if (!row) throw new AppError("TTS_NOT_FOUND");
      const input = { conversationId: String(row.conversationId), requestId: row.requestId, language: row.language as Input["language"], speed: row.speed as Input["speed"] };
      if ((await source(owner, input)).key !== row.cacheKey) throw new AppError("TTS_SOURCE_CHANGED");
      let bytes: Buffer | undefined;
      try {
        const text = decrypt(row.ciphertext!, c.storageKey, `tts:${owner}:${id}`);
        if (text.length > 2796204) throw Error(); bytes = Buffer.from(text, "base64");
        await confirmAccess(); if ((await source(owner, input)).key !== row.cacheKey || !await TtsAudio.exists({ ...audioScope(owner, id), status: "READY" })) throw new AppError("TTS_SOURCE_CHANGED");
        return bytes;
      } catch (error) { bytes?.fill(0); throw error instanceof AppError ? error : new AppError("TTS_UNAVAILABLE"); }
    },
    async remove(owner: string, id: string) { const row = await TtsAudio.findOneAndDelete({ _id: id, owner }); if (!row) throw new AppError("TTS_NOT_FOUND"); controllers.get(id)?.abort(); },
  };
}
