import { AppError } from "../../utils/errors.ts";
import type { Language, Topic } from "./types.ts";
import { parseContext } from "./context/validation.ts";
export function fields(value: unknown, allowed: string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new AppError("VALIDATION_FAILED");
  const data = value as Record<string, unknown>;
  if (Object.keys(data).some((key) => !allowed.includes(key))) throw new AppError("VALIDATION_FAILED");
  return data;
}
export function language(value: unknown): Language {
  if (value !== "hi" && value !== "en") throw new AppError("VALIDATION_FAILED");
  return value;
}
export function id(value: unknown) {
  if (typeof value !== "string" || !/^[a-f0-9]{24}$/i.test(value)) throw new AppError("VALIDATION_FAILED");
  return value.toLowerCase();
}
export function parseMessage(value: unknown) {
  const data = fields(value, ["requestId", "message", "language", "topic", "providerConsent", "filters", "personalization", "speechDraftId"]);
  if (typeof data.requestId !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(data.requestId) ||
    typeof data.message !== "string" || !data.message.trim() || data.message.length > 1500 || /\p{Cf}/u.test(data.message) || [...data.message].some((char) => { const n = char.charCodeAt(0); return n < 9 || (n > 10 && n < 32) || n === 127; }) ||
    !["PLATFORM_HELP", "RECORD_TERMS", "AGRICULTURAL_KNOWLEDGE", "FARM_CONTEXT"].includes(String(data.topic)) || (data.filters !== undefined && !["AGRICULTURAL_KNOWLEDGE", "FARM_CONTEXT"].includes(String(data.topic))) || (data.personalization !== undefined && data.topic !== "FARM_CONTEXT")) throw new AppError("VALIDATION_FAILED");
  if (data.providerConsent !== true) throw new AppError("SAATHI_CONSENT_REQUIRED");
  return { requestId: data.requestId.toLowerCase(), message: data.message.trim(), language: language(data.language), topic: data.topic as Topic, ...(data.speechDraftId === undefined ? {} : { speechDraftId: id(data.speechDraftId) }), ...(data.filters === undefined ? {} : { filters: data.filters }), ...(data.topic === "FARM_CONTEXT" ? { personalization: parseContext(data.personalization) } : {}) };
}
