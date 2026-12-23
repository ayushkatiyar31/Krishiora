import type { TtsConfig } from "../../config/tts.ts";
import { AppError } from "../../utils/errors.ts";
import type { TtsProvider } from "./types.ts";
const voices = { hi: "hi-IN-SwaraNeural", en: "en-IN-NeerjaNeural" };
const escapeXml = (text: string) => text.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[char]!);
export class AzureTtsProvider implements TtsProvider {
  readonly kind = "external" as const;
  readonly cacheVersion: string;
  private readonly config: TtsConfig;
  private readonly transport: typeof fetch;
  constructor(config: TtsConfig, transport: typeof fetch = fetch) { this.config = config; this.transport = transport; this.cacheVersion = `azure:${config.region}:Swara-Neerja:pcm16-1`; }
  async synthesize(input: Parameters<TtsProvider["synthesize"]>[0]) {
    const locale = input.language === "hi" ? "hi-IN" : "en-IN";
    const rate = `${input.speed >= 1 ? "+" : ""}${Math.round((input.speed - 1) * 100)}%`;
    const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${locale}"><voice name="${voices[input.language]}"><prosody rate="${rate}">${escapeXml(input.text)}</prosody></voice></speak>`;
    const response = await this.transport(`https://${this.config.region}.tts.speech.microsoft.com/cognitiveservices/v1`, { method: "POST", redirect: "error", signal: input.signal, headers: { "Ocp-Apim-Subscription-Key": this.config.apiKey, "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "riff-16khz-16bit-mono-pcm", "User-Agent": "Krishiora-TTS" }, body: ssml });
    if (response.status === 429) { await response.body?.cancel(); throw new AppError("TTS_PROVIDER_RATE_LIMITED", 60); }
    if (!response.ok || !response.body) { await response.body?.cancel(); throw new AppError("TTS_PROVIDER_UNAVAILABLE"); }
    const reader = response.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
    try {
      while (true) { const next = await reader.read(); if (next.done) break; size += next.value.byteLength; if (size > 2097152) { await reader.cancel(); throw new AppError("TTS_INVALID_AUDIO"); } chunks.push(next.value); }
      return Buffer.concat(chunks);
    } finally { reader.releaseLock(); }
  }
}
export const selectTtsProvider = (config: TtsConfig) => config.provider === "azure" ? new AzureTtsProvider(config) : undefined;
