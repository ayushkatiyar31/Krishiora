import { fields, id, version } from "../farms/farm.validation.ts";
import { AppError } from "../../utils/errors.ts";
import { growthStages } from "./model.ts";
export const consentVersion = "twin-data-1";
export const conditionConsentVersion = "twin-data-2";
export function consent(value: unknown): { farmId: string; weatherConsent: boolean; assessmentIds: string[]; consentVersion?: typeof consentVersion | typeof conditionConsentVersion } {
  const v = fields(value, ["farmId", "consent", "consentVersion", "weatherConsent", "assessmentIds"]);
  if (v.consent !== true || (v.consentVersion !== consentVersion && v.consentVersion !== conditionConsentVersion)) throw new AppError("TWIN_CONSENT_REQUIRED");
  if (typeof v.weatherConsent !== "boolean" || !Array.isArray(v.assessmentIds) || v.assessmentIds.length > 10) throw new AppError("VALIDATION_FAILED");
  const assessmentIds = v.assessmentIds.map(id);
  if (new Set(assessmentIds).size !== assessmentIds.length) throw new AppError("VALIDATION_FAILED");
  return { farmId: id(v.farmId), weatherConsent: v.weatherConsent, assessmentIds, consentVersion: v.consentVersion };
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
export function stageInput(value: unknown) {
  const v = fields(value, ["version", "requestId", "stage", "observedOn"]);
  if (typeof v.requestId !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v.requestId) || !growthStages.includes(v.stage as typeof growthStages[number])) throw new AppError("VALIDATION_FAILED");
  if (typeof v.observedOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v.observedOn) || !Number.isFinite(Date.parse(v.observedOn)) || new Date(v.observedOn).toISOString().slice(0,10) !== v.observedOn || v.observedOn > new Date(Date.now() + 19800000).toISOString().slice(0,10)) throw new AppError("VALIDATION_FAILED");
  return { version: version(v.version), requestId: v.requestId, stage: v.stage as typeof growthStages[number], observedOn: v.observedOn };
}
export function conditionQuery(value: unknown) {
  const v = fields(value, ["lang", "snapshotVersion"]);
  if (v.lang !== undefined && v.lang !== "hi" && v.lang !== "en") throw new AppError("VALIDATION_FAILED");
  if (v.snapshotVersion !== undefined && (typeof v.snapshotVersion !== "string" || !/^[1-9]\d{0,8}$/.test(v.snapshotVersion))) throw new AppError("VALIDATION_FAILED");
  return { language: v.lang === "en" ? "en" as const : "hi" as const, snapshotVersion: v.snapshotVersion === undefined ? undefined : version(Number(v.snapshotVersion)) };
}
