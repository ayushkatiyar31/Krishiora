import { fields, id, version } from "../farms/farm.validation.ts";
import { AppError } from "../../utils/errors.ts";
export const consentVersion = "twin-data-1";
export function consent(value: unknown) {
  const v = fields(value, ["farmId", "consent", "consentVersion", "weatherConsent", "assessmentIds"]);
  if (v.consent !== true || v.consentVersion !== consentVersion) throw new AppError("TWIN_CONSENT_REQUIRED");
  if (typeof v.weatherConsent !== "boolean" || !Array.isArray(v.assessmentIds) || v.assessmentIds.length > 10) throw new AppError("VALIDATION_FAILED");
  const assessmentIds = v.assessmentIds.map(id);
  if (new Set(assessmentIds).size !== assessmentIds.length) throw new AppError("VALIDATION_FAILED");
  return { farmId: id(v.farmId), weatherConsent: v.weatherConsent, assessmentIds };
}
export function syncInput(value: unknown) {
  const v = fields(value, ["version", "background"]);
  if (v.background !== undefined && typeof v.background !== "boolean") throw new AppError("VALIDATION_FAILED");
  return { version: version(v.version), background: v.background === true };
}
export function page(value: unknown) {
  const q = fields(value, ["page"]); const n = q.page === undefined ? 1 : Number(q.page);
  if ((q.page !== undefined && (typeof q.page !== "string" || !/^[1-9]\d{0,3}$/.test(q.page))) || !Number.isSafeInteger(n) || n < 1 || n > 1000) throw new AppError("VALIDATION_FAILED");
  return n;
}
