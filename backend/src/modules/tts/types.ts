import type { Language } from "../saathi/types.ts";
export const ttsConsentVersion = "saathi-playback-1";
export const ttsPolicyVersion = "saathi-policy-speech-1";
export const speeds = [0.75, 1, 1.25] as const;
export type Speed = typeof speeds[number];
export interface TtsProvider {
  readonly kind: "external" | "test";
  readonly cacheVersion: string;
  synthesize(input: { text: string; language: Language; speed: Speed; signal: AbortSignal }): Promise<Buffer>;
}
