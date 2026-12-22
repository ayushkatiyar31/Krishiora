import sharp from "sharp";
import { AppError } from "../../utils/errors.ts";
import { fields, id, language } from "../saathi/validation.ts";
import { refusal } from "../saathi/safety.ts";
import { redact } from "../saathi/privacy.ts";
import { consentVersion, symptoms, type CropDetails } from "./types.ts";
export function uuid(value: unknown): string { if (typeof value !== "string" || !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(value)) throw new AppError("VALIDATION_FAILED"); return value.toLowerCase(); }
function label(value: unknown) { if (typeof value !== "string" || !value.trim() || value.length > 60 || !/^[\p{L}\p{M}\p{N} .()-]+$/u.test(value) || redact(value) !== value || refusal(value, "en")) throw new AppError("VALIDATION_FAILED"); return value.normalize("NFKC").trim(); }
export function upload(value: unknown) {
  const data = fields(value, ["requestId", "image", "language", "cropDetails", "storageConsent", "consentVersion"]);
  if (data.storageConsent !== true || data.consentVersion !== consentVersion) throw new AppError("CROP_HEALTH_CONSENT_REQUIRED");
  const raw = fields(data.cropDetails, ["cropName", "reportedSymptoms", "variety", "growthStage", "observedSince", "farmId", "parcelId", "cropCycleId"]);
  const cropDetails: CropDetails = { cropName: label(raw.cropName), ...(raw.variety === undefined ? {} : { variety: label(raw.variety) }) };
  if (raw.reportedSymptoms !== undefined) { if (!Array.isArray(raw.reportedSymptoms) || raw.reportedSymptoms.length > 6 || new Set(raw.reportedSymptoms).size !== raw.reportedSymptoms.length || raw.reportedSymptoms.some((s) => !symptoms.includes(s) || s === "NO_CLEAR_SYMPTOMS")) throw new AppError("VALIDATION_FAILED"); cropDetails.reportedSymptoms = raw.reportedSymptoms; }
  if (raw.growthStage !== undefined) { if (typeof raw.growthStage !== "string" || !["SEEDLING", "VEGETATIVE", "FLOWERING", "FRUITING", "MATURING", "UNKNOWN"].includes(raw.growthStage)) throw new AppError("VALIDATION_FAILED"); cropDetails.growthStage = raw.growthStage as CropDetails["growthStage"]; }
  if (raw.observedSince !== undefined) { const d = raw.observedSince; if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d) || !Number.isFinite(Date.parse(d)) || new Date(d).toISOString().slice(0, 10) !== d || d > new Date(Date.now() + 19800000).toISOString().slice(0, 10)) throw new AppError("VALIDATION_FAILED"); cropDetails.observedSince = d; }
  for (const key of ["farmId", "parcelId", "cropCycleId"] as const) if (raw[key] !== undefined) cropDetails[key] = id(raw[key]);
  if ((cropDetails.parcelId && !cropDetails.farmId) || (cropDetails.cropCycleId && !cropDetails.parcelId)) throw new AppError("VALIDATION_FAILED");
  return { requestId: uuid(data.requestId), language: language(data.language), image: data.image, cropDetails };
}
export function analysis(value: unknown) { const d = fields(value, ["requestId", "processingConsent", "consentVersion"]); if (d.processingConsent !== true || d.consentVersion !== consentVersion) throw new AppError("CROP_HEALTH_CONSENT_REQUIRED"); return { requestId: uuid(d.requestId) }; }
export async function cleanImage(value: unknown) {
  const bad = new AppError("CROP_HEALTH_INVALID_IMAGE");
  if (typeof value !== "string" || value.length > 2800000) throw bad;
  const match = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value); if (!match) throw bad;
  const bytes = Buffer.from(match[2]!, "base64");
  if (bytes.length > 2097152 || bytes.toString("base64") !== match[2]) throw bad;
  if (match[1] === "jpeg" ? !bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])) || !bytes.subarray(-2).equals(Buffer.from([255, 217])) : !bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) || !bytes.subarray(-12).equals(Buffer.from("0000000049454e44ae426082", "hex"))) throw bad;
  try {
    const image = sharp(bytes, { limitInputPixels: 12000000, failOn: "warning" }); const metadata = await image.metadata();
    if (metadata.format !== match[1] || (metadata.pages ?? 1) !== 1 || !metadata.width || !metadata.height || metadata.width < 64 || metadata.height < 64) throw bad;
    const result = await image.rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).flatten({ background: "white" }).jpeg({ quality: 85 }).toBuffer({ resolveWithObject: true });
    if (result.data.length > 2097152) throw bad;
    return { bytes: result.data, width: result.info.width, height: result.info.height };
  } catch { throw bad; }
}
