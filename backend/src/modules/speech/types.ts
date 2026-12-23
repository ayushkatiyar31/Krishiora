export const speechConsentVersion = "speech-processing-1";
export const languages = ["hi", "en", "hi-en"] as const;
export type SpeechLanguage = (typeof languages)[number];
export const qualities = ["CLEAR", "BACKGROUND_NOISE", "UNCLEAR", "NO_SPEECH"] as const;
// Transport implementations receive canonical audio, no identity, credentials or farm context.
export interface SpeechProvider {
  readonly kind: "test" | "external";
  transcribe(input: { audio: Buffer; mimeType: "audio/wav"; language: SpeechLanguage; durationSeconds: number; signal: AbortSignal }): Promise<unknown>;
}
