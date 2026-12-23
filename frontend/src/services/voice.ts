import { AuthError } from "./auth";
export type SpeechLanguage = "hi" | "en" | "hi-en";
export type Speed = .75 | 1 | 1.25;
export type SpeechCaps = { available: boolean; maxSeconds: number; maxAudioBytes: number; consentVersion: "speech-processing-1" };
export type TtsCaps = { available: boolean; consentVersion: "saathi-playback-1"; unvalidatedResponsesAllowed: false };
export type Draft = { id: string; text: string; language: SpeechLanguage; quality: "CLEAR" | "BACKGROUND_NOISE" | "UNCLEAR" | "NO_SPEECH"; expiresAt: string; confirmed?: boolean };
export type AudioMeta = { id: string; expiresAt: string; language: "hi" | "en"; speed: Speed; durationSeconds: number };
type Transport = <T>(kind: "speech" | "tts", path: string, body?: object, signal?: AbortSignal) => Promise<T>;
const obj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const id = (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
const date = (v: unknown) => typeof v === "string" && Number.isFinite(Date.parse(v));
function valid(v: unknown): asserts v { if (!v) throw new AuthError("INVALID_RESPONSE"); }
export function voiceApi(transport: Transport) {
  return {
    async speechCaps() { const v = await transport<SpeechCaps>("speech", "/capabilities"); valid(obj(v) && typeof v.available === "boolean" && v.consentVersion === "speech-processing-1" && Number.isFinite(v.maxSeconds) && v.maxSeconds >= 1 && v.maxSeconds <= 60 && v.maxAudioBytes === 2097152); return v; },
    async ttsCaps() { const v = await transport<TtsCaps>("tts", "/capabilities"); valid(obj(v) && typeof v.available === "boolean" && v.consentVersion === "saathi-playback-1" && v.unvalidatedResponsesAllowed === false); return v; },
    async transcribe(audio: string, language: SpeechLanguage, signal: AbortSignal) { const v = await transport<Draft & Record<string, unknown>>("speech", "/transcriptions", { audio, language, processingConsent: true, consentVersion: "speech-processing-1" }, signal); valid(obj(v) && id(v.id) && date(v.expiresAt) && v.language === language && typeof v.text === "string" && v.text.length <= 1500 && ["CLEAR", "BACKGROUND_NOISE", "UNCLEAR", "NO_SPEECH"].includes(v.quality) && v.confidence === null && v.requiresConfirmation === true && v.uncertainty === "UNVERIFIED_TRANSCRIPTION"); if (["UNCLEAR", "NO_SPEECH"].includes(v.quality)) valid(v.text === ""); return v; },
    async confirm(draft: Draft, text: string, signal: AbortSignal) { const v = await transport<Draft & Record<string, unknown>>("speech", `/transcriptions/${draft.id}/confirm`, { text, confirmed: true }, signal); valid(obj(v) && v.id === draft.id && v.text === text.trim().normalize("NFC") && v.confirmed === true && v.submittedToSaathi === false && v.language === draft.language && date(v.expiresAt)); return { ...draft, text: v.text, expiresAt: v.expiresAt, confirmed: true }; },
    removeDraft: (id: string) => transport("speech", `/transcriptions/${id}/delete`, {}),
    async generate(conversationId: string, requestId: string, language: "hi" | "en", speed: Speed, signal: AbortSignal) { const v = await transport<AudioMeta & Record<string, unknown>>("tts", "/audio", { conversationId, requestId, language, speed, processingConsent: true, consentVersion: "saathi-playback-1" }, signal); valid(obj(v) && id(v.id) && date(v.expiresAt) && v.language === language && v.speed === speed && v.aiGeneratedVoice === true && v.safetyNoticesIncluded === true && v.audioType === "audio/wav" && Number.isFinite(v.durationSeconds) && v.durationSeconds >= 0.25 && v.durationSeconds <= 60); return v; },
    removeAudio: (id: string) => transport("tts", `/audio/${id}/delete`, {}),
  };
}
