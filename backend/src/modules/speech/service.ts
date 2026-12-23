import type { AuthConfig } from "../../config/auth.ts";
import type { SpeechConfig } from "../../config/speech.ts";
import { AppError } from "../../utils/errors.ts";
import { encrypt, decrypt } from "../saathi/privacy.ts";
import { SpeechDraft } from "./model.ts";
import type { SpeechProvider, SpeechLanguage } from "./types.ts";
import { cleanAudio, providerResult } from "./validation.ts";
export type SpeechDependencies = { config: SpeechConfig; provider?: SpeechProvider };
export function createSpeechService(auth: AuthConfig, deps: SpeechDependencies) {
  const c = deps.config;
  if (auth.production && deps.provider?.kind === "test") throw Error("Test speech providers are forbidden in production");
  // There is no reviewed external transport in Step 13.1.
  if (deps.provider?.kind === "external") throw Error("Live speech transport is not configured in this release");
  const available = () => Boolean(c.storageKey && deps.provider);
  const activeControllers = new Map<string, AbortController>();
  let active = 0;
  const scope = (owner: string, id: string) => ({ _id: id, owner, expiresAt: { $gt: new Date() } });
  return {
    available,
    async requireConfirmed(owner: string, id: string, text: string) {
      if (!c.storageKey) throw new AppError("SPEECH_UNAVAILABLE");
      const row = await SpeechDraft.findOne({ ...scope(owner, id), status: "CONFIRMED" }).select("+ciphertext");
      if (!row) throw new AppError("SPEECH_CONFIRMATION_REQUIRED");
      if (!row.ciphertext || decrypt(row.ciphertext, c.storageKey, `speech:${owner}:${id}`) !== text) throw new AppError("SPEECH_CONFIRMATION_REQUIRED");
    },
    async transcribe(owner: string, input: { audio: string; language: SpeechLanguage }, confirmAccess: () => Promise<void>, signal: AbortSignal) {
      if (!available()) throw new AppError("SPEECH_UNAVAILABLE");
      if (active >= c.maxConcurrent) throw new AppError("SPEECH_BUSY", 5);
      active++;
      let audio: ReturnType<typeof cleanAudio> | undefined, draft: InstanceType<typeof SpeechDraft> | undefined, timer: NodeJS.Timeout | undefined;
      let work: Promise<unknown> | undefined, settled = true;
      const controller = new AbortController(), abort = () => controller.abort();
      signal.addEventListener("abort", abort, { once: true });
      try {
        audio = cleanAudio(input.audio, c.maxSeconds); input.audio = "";
        if (signal.aborted) throw new AppError("SPEECH_CANCELLED");
        await confirmAccess();
        draft = await SpeechDraft.create({ owner, status: "PROCESSING", language: input.language, expiresAt: new Date(Date.now() + c.draftSeconds * 1000) });
        const id = String(draft._id); activeControllers.set(id, controller);
        let result = { text: "", language: input.language, quality: "NO_SPEECH" } as ReturnType<typeof providerResult>;
        if (!audio.silent) {
          await confirmAccess();
          if (controller.signal.aborted) throw new AppError("SPEECH_CANCELLED");
          work = Promise.resolve().then(() => deps.provider!.transcribe({ audio: audio!.bytes, mimeType: "audio/wav", language: input.language, durationSeconds: audio!.seconds, signal: controller.signal }));
          settled = false; void work.then(() => { settled = true; }, () => { settled = true; });
          const output = await Promise.race([work, new Promise<never>((_resolve, reject) => {
            controller.signal.addEventListener("abort", () => reject(new AppError("SPEECH_CANCELLED")), { once: true });
            timer = setTimeout(() => reject(new AppError("SPEECH_TIMEOUT")), c.timeoutMs);
          })]);
          result = providerResult(output, input.language);
          if (audio.clipped && result.text) result.quality = "BACKGROUND_NOISE";
        }
        await confirmAccess();
        if (controller.signal.aborted) throw new AppError("SPEECH_CANCELLED");
        const stored = await SpeechDraft.findOneAndUpdate({ ...scope(owner, id), status: "PROCESSING" }, { $set: { status: "REVIEW", quality: result.quality, ciphertext: encrypt(result.text, c.storageKey, `speech:${owner}:${id}`) } }, { returnDocument: "after" });
        if (!stored) throw new AppError("SPEECH_NOT_FOUND");
        await confirmAccess();
        if (!await SpeechDraft.exists({ ...scope(owner, id), status: "REVIEW" })) throw new AppError("SPEECH_NOT_FOUND");
        return { id, ...result, confidence: null, uncertainty: "UNVERIFIED_TRANSCRIPTION", requiresConfirmation: true, expiresAt: stored.expiresAt.toISOString() };
      } catch (error) {
        if (draft) await SpeechDraft.deleteOne({ _id: draft._id, owner });
        throw error instanceof AppError ? error : new AppError("SPEECH_PROVIDER_UNAVAILABLE");
      } finally {
        clearTimeout(timer); controller.abort(); signal.removeEventListener("abort", abort);
        if (draft) activeControllers.delete(String(draft._id));
        audio?.bytes.fill(0);
        // An ignoring transport cannot release admission and spawn unbounded zombie calls.
        if (work && !settled) void work.then(() => { active--; }, () => { active--; }); else active--;
      }
    },
    async confirm(owner: string, id: string, text: string, confirmAccess: () => Promise<void>) {
      if (!c.storageKey) throw new AppError("SPEECH_UNAVAILABLE");
      await confirmAccess();
      const found = await SpeechDraft.findOne({ ...scope(owner, id), status: "REVIEW", quality: { $in: ["CLEAR", "BACKGROUND_NOISE"] } });
      if (!found) throw new AppError("SPEECH_NOT_FOUND");
      // Single atomic transition: repeated/concurrent confirmation cannot overwrite a draft.
      const row = await SpeechDraft.findOneAndUpdate({ ...scope(owner, id), status: "REVIEW" }, { $set: { status: "CONFIRMED", ciphertext: encrypt(text, c.storageKey, `speech:${owner}:${id}`) } }, { returnDocument: "after" }).select("+ciphertext");
      if (!row) throw new AppError("SPEECH_NOT_FOUND");
      await confirmAccess();
      if (!await SpeechDraft.exists({ ...scope(owner, id), status: "CONFIRMED" })) throw new AppError("SPEECH_NOT_FOUND");
      return { id, text: decrypt(row.ciphertext!, c.storageKey, `speech:${owner}:${id}`), language: row.language, confirmed: true, submittedToSaathi: false, expiresAt: row.expiresAt.toISOString() };
    },
    async remove(owner: string, id: string) {
      const row = await SpeechDraft.findOneAndDelete({ _id: id, owner });
      if (!row) throw new AppError("SPEECH_NOT_FOUND");
      activeControllers.get(id)?.abort();
    },
  };
}
