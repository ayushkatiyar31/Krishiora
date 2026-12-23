import { AppError } from "../../utils/errors.ts";
import { fields } from "../saathi/validation.ts";
import { languages, qualities, speechConsentVersion, type SpeechLanguage } from "./types.ts";
export function transcriptionInput(value: unknown) {
  const d = fields(value, ["audio", "language", "processingConsent", "consentVersion"]);
  if (d.processingConsent !== true || d.consentVersion !== speechConsentVersion) throw new AppError("SPEECH_CONSENT_REQUIRED");
  if (typeof d.language !== "string" || !languages.includes(d.language as SpeechLanguage) || typeof d.audio !== "string") throw new AppError("VALIDATION_FAILED");
  return { audio: d.audio, language: d.language as SpeechLanguage };
}
export function transcriptText(value: unknown) {
  if (typeof value !== "string" || !value.trim() || value.length > 1500 || /[\p{Cc}\p{Cf}<>]/u.test(value) || /https?:\/\/|www\.|```/iu.test(value)) throw new AppError("SPEECH_INVALID_RESPONSE");
  return value.trim().normalize("NFC");
}
export function providerResult(value: unknown, requested: SpeechLanguage) {
  try {
    const d = fields(value, ["text", "language", "quality"]);
    if (d.language !== requested || !qualities.includes(d.quality as typeof qualities[number])) throw Error();
    if (d.quality === "NO_SPEECH" || d.quality === "UNCLEAR") { if (d.text !== "") throw Error(); return { text: "", language: requested, quality: d.quality as "NO_SPEECH" | "UNCLEAR" }; }
    return { text: transcriptText(d.text), language: requested, quality: d.quality as "CLEAR" | "BACKGROUND_NOISE" };
  } catch { throw new AppError("SPEECH_INVALID_RESPONSE"); }
}
export function confirmation(value: unknown) {
  const d = fields(value, ["confirmed", "text"]);
  if (d.confirmed !== true) throw new AppError("SPEECH_CONFIRMATION_REQUIRED");
  return transcriptText(d.text);
}

// Deliberately narrow decoder: uncompressed little-endian PCM16 mono only.
// Duration comes from validated frames, never a client field or container claim.
export function cleanAudio(value: string, maxSeconds: number) {
  const prefix = "data:audio/wav;base64,", encoded = value.slice(prefix.length);
  if (!value.startsWith(prefix) || encoded.length > 2796204 || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) throw new AppError("SPEECH_INVALID_AUDIO");
  const raw = Buffer.from(encoded, "base64");
  try {
    if (raw.toString("base64") !== encoded || raw.length < 44 || raw.length > 2097152 || raw.toString("ascii", 0, 4) !== "RIFF" || raw.toString("ascii", 8, 12) !== "WAVE" || raw.readUInt32LE(4) !== raw.length - 8) throw Error();
    let offset = 12, rate = 0, data: Buffer | undefined;
    while (offset < raw.length) {
      if (offset + 8 > raw.length) throw Error();
      const tag = raw.toString("ascii", offset, offset + 4), size = raw.readUInt32LE(offset + 4), start = offset + 8, end = start + size;
      if (end + (size % 2) > raw.length) throw Error();
      if (tag === "fmt ") {
        if (rate || size !== 16 || raw.readUInt16LE(start) !== 1 || raw.readUInt16LE(start + 2) !== 1 || raw.readUInt16LE(start + 14) !== 16 || raw.readUInt16LE(start + 12) !== 2) throw Error();
        rate = raw.readUInt32LE(start + 4);
        if (![8000, 16000, 24000, 48000].includes(rate) || raw.readUInt32LE(start + 8) !== rate * 2) throw Error();
      } else if (tag === "data") { if (data || !rate || size % 2) throw Error(); data = raw.subarray(start, end); }
      else if (tag !== "LIST" && tag !== "JUNK") throw Error();
      offset = end + (size % 2);
    }
    if (!data || data.length / (rate * 2) < 0.25 || data.length / (rate * 2) > maxSeconds) throw Error();
    const bytes = Buffer.alloc(44 + data.length);
    bytes.write("RIFF"); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write("WAVEfmt ", 8); bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22); bytes.writeUInt32LE(rate, 24); bytes.writeUInt32LE(rate * 2, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34); bytes.write("data", 36); bytes.writeUInt32LE(data.length, 40); data.copy(bytes, 44);
    let energy = 0, clipped = 0;
    for (let i = 0; i < data.length; i += 2) { const sample = data.readInt16LE(i) / 32768; energy += sample * sample; if (Math.abs(sample) > 0.99) clipped++; }
    return { bytes, seconds: data.length / (rate * 2), silent: Math.sqrt(energy / (data.length / 2)) < 0.0005, clipped: clipped / (data.length / 2) > 0.02 };
  } catch { throw new AppError("SPEECH_INVALID_AUDIO"); }
  finally { raw.fill(0); }
}
