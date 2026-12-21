import { AppError } from "../../utils/errors.ts";
import { fields, id, language } from "../saathi/validation.ts";
import { uuid } from "./validation.ts";
import { consentVersion } from "./types.ts";
import { contextConsentVersion, contextCategories, type AssessmentInput } from "./assessment.types.ts";
export function assessmentInput(value: unknown): AssessmentInput {
  const d = fields(value, ["requestId", "language", "imageIds", "storageConsent", "processingConsent", "consentVersion", "context"]);
  if (d.storageConsent !== true || d.processingConsent !== true || d.consentVersion !== consentVersion) throw new AppError("CROP_HEALTH_CONSENT_REQUIRED");
  if (!Array.isArray(d.imageIds) || d.imageIds.length < 1 || d.imageIds.length > 3) throw new AppError("VALIDATION_FAILED");
  const imageIds = d.imageIds.map(id); if (new Set(imageIds).size !== imageIds.length) throw new AppError("VALIDATION_FAILED");
  const result: AssessmentInput = { requestId: uuid(d.requestId), language: language(d.language), imageIds, storageConsent: true, processingConsent: true, consentVersion };
  if (d.context !== undefined) {
    const c = fields(d.context, ["consent", "consentVersion", "categories", "farmId", "parcelId", "weatherConsent"]);
    if (c.consent !== true || c.consentVersion !== contextConsentVersion) throw new AppError("CROP_HEALTH_CONSENT_REQUIRED");
    if (!Array.isArray(c.categories) || !c.categories.length || c.categories.length > 4 || new Set(c.categories).size !== c.categories.length || c.categories.some((v) => typeof v !== "string" || !contextCategories.includes(v as typeof contextCategories[number])) || (c.weatherConsent !== undefined && typeof c.weatherConsent !== "boolean") || (c.parcelId !== undefined && c.farmId === undefined)) throw new AppError("VALIDATION_FAILED");
    if (c.categories.includes("WEATHER") && c.weatherConsent !== true) throw new AppError("CROP_HEALTH_CONSENT_REQUIRED");
    result.context = { consent: true, consentVersion: contextConsentVersion, categories: c.categories as typeof contextCategories[number][], ...(c.farmId === undefined ? {} : { farmId: id(c.farmId) }), ...(c.parcelId === undefined ? {} : { parcelId: id(c.parcelId) }), weatherConsent: c.weatherConsent === true };
  }
  return result;
}
