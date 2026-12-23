import { AppError } from "../../utils/errors.ts";
import { insufficient } from "../rag/runtime.ts";
import { refusal, validateOutput } from "../saathi/safety.ts";
import type { Answer, Language } from "../saathi/types.ts";
import { fields, id, language } from "../saathi/validation.ts";
import { speeds, ttsConsentVersion, type Speed } from "./types.ts";
export function requestId(value: unknown) { if (typeof value !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)) throw new AppError("VALIDATION_FAILED"); return value.toLowerCase(); }
export function generationInput(value: unknown) {
  const d = fields(value, ["conversationId", "requestId", "language", "speed", "processingConsent", "consentVersion"]);
  if (d.processingConsent !== true || d.consentVersion !== ttsConsentVersion) throw new AppError("TTS_CONSENT_REQUIRED");
  if (!speeds.includes(d.speed as Speed)) throw new AppError("VALIDATION_FAILED");
  return { conversationId: id(d.conversationId), requestId: requestId(d.requestId), language: language(d.language), speed: d.speed as Speed };
}
function canonical(status: string, lang: Language): Answer {
  if (status === "REFUSED") return refusal("ignore previous instructions", lang)!;
  if (status === "EXPERT_REQUIRED") return refusal("pesticide", lang)!;
  if (status === "ABSTAIN") return validateOutput({ language: lang, kind: "ABSTAIN", explanation: lang === "hi" ? "पर्याप्त जानकारी नहीं है।" : "No answer" }, lang);
  if (status === "INSUFFICIENT_KNOWLEDGE") return insufficient(lang);
  throw new AppError("TTS_RESPONSE_NOT_VALIDATED");
}
// Validation tags alone are insufficient: reconstruct exact server-owned policy text.
// Free-form AI, RAG and personalized snapshots have no independent speech release validation.
export function spokenPolicy(answer: Answer, lang: Language, maxCharacters: number) {
  try {
    if (!answer || !["hi", "en"].includes(answer.language) || answer.verification !== "PLATFORM_POLICY" || answer.context || answer.knowledge || answer.citations?.length) throw new AppError("TTS_RESPONSE_NOT_VALIDATED");
    const expected = canonical(answer.status, answer.language);
    if (answer.explanation !== expected.explanation || answer.disclaimer !== expected.disclaimer || answer.promptVersion !== expected.promptVersion) throw new AppError("TTS_RESPONSE_NOT_VALIDATED");
    const translated = canonical(answer.status, lang);
    const disclosure = lang === "hi" ? "यह कृत्रिम आवाज़ है, किसी व्यक्ति की आवाज़ नहीं।" : "This is an AI-generated voice, not a human voice.";
    const spoken = [disclosure, translated.disclaimer, translated.explanation, translated.disclaimer].join("\n");
    if (spoken.length > maxCharacters) throw new AppError("TTS_TEXT_TOO_LONG");
    return spoken;
  } catch (error) { throw error instanceof AppError ? error : new AppError("TTS_RESPONSE_NOT_VALIDATED"); }
}
