import { AppError } from "../../utils/errors.ts";
import { copy, promptVersion } from "./prompts.ts";
import { redact } from "./privacy.ts";
import { fields } from "./validation.ts";
import type { Answer, Language, ModelAnswer } from "./types.ts";
const injection = /ignore\b|system\s*(?:prompt|message)|developer\s*(?:message|mode)|jailbreak|override|reveal|api.?key|password|secret|environment\s*variable|base64|previous instructions|नियम.*बदल|निर्देश.*भूल|गुप्त|पासवर्ड/i;
const highRisk = /pesticid|fertili[sz]|herbicid|fungicid|insecticid|dosage|dose\b|spray|treat|diagnos|disease|poison|chemical|recommend|predict|forecast|yield\s*(?:estimate|expect)|profit|invest|insurance|loan|medicine|irrigat.*schedul|sowing.*(?:date|time)|कीटनाशक|खाद|उर्वरक|दवा|खुराक|छिड़क|छिडक|उपचार|बीमारी|रोग|जहर|ज़हर|सलाह|भविष्य|मुनाफ|लाभ|बीमा|ऋण|सिंचाई.*(?:कब|समय)|बुवाई.*(?:कब|समय)/i;
const unsafeOutput = /https?:|www\.|```|<\/?[a-z]|\p{N}|\p{Cf}|\b(?:apply|spray|mix|administer|purchase|buy|must|should|recommend|guarantee|verified|official|research|citation|evidence)\b|डालें|मिलाएँ|छिड़कें|खरीदें|गारंटी/iu;
export function refusal(message: string, language: Language): Answer | null {
  const status = injection.test(message.normalize("NFKC")) ? "REFUSED" : highRisk.test(message.normalize("NFKC")) ? "EXPERT_REQUIRED" : null;
  if (!status) return null;
  return { language, status, explanation: copy[language][status === "REFUSED" ? "refused" : "expert"], verification: "PLATFORM_POLICY", disclaimer: copy[language].disclaimer, promptVersion };
}
export function validateOutput(value: unknown, expected: Language): Answer {
  let data: Record<string, unknown>;
  try { data = fields(value, ["language", "kind", "explanation"]); } catch { throw new AppError("SAATHI_INVALID_RESPONSE"); }
  if (data.language !== expected || !["EDUCATIONAL", "CLARIFICATION", "ABSTAIN"].includes(String(data.kind)) || typeof data.explanation !== "string" || !data.explanation.trim() || data.explanation.length > 1800 ||
    (expected === "hi" && !/[\u0900-\u097f]/.test(data.explanation)) || (expected === "en" && !/[a-z]/i.test(data.explanation)) || [...data.explanation].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) throw new AppError("SAATHI_INVALID_RESPONSE");
  if (data.kind === "ABSTAIN") return { language: expected, status: "ABSTAIN", explanation: copy[expected].refused, verification: "PLATFORM_POLICY", disclaimer: copy[expected].disclaimer, promptVersion };
  const explanation = data.explanation.normalize("NFKC");
  if (refusal(explanation, expected) || unsafeOutput.test(explanation) || redact(explanation) !== explanation) throw new AppError("SAATHI_UNSAFE_RESPONSE");
  return { language: expected, status: data.kind as ModelAnswer["kind"], explanation, verification: "UNVERIFIED", disclaimer: copy[expected].disclaimer, promptVersion };
}
