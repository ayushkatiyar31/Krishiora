import type { Language, Usage } from "../saathi/types.ts";
import type { FarmContext } from "../saathi/context/types.ts";
import type { Observation } from "./types.ts";
export const assessmentVersion = "crop-health-assessment-1";
export const contextConsentVersion = "crop-health-context-1";
export const contextCategories = ["CROPS", "SOIL", "IRRIGATION", "WEATHER"] as const;
export type CropCode = "wheat" | "rice" | "tomato";
export type AssessmentInput = { requestId: string; language: Language; imageIds: string[]; storageConsent: true; processingConsent: true; consentVersion: "crop-health-privacy-1"; context?: { consent: true; consentVersion: typeof contextConsentVersion; categories: (typeof contextCategories)[number][]; farmId?: string; parcelId?: string; weatherConsent: boolean } };
export type ContextEvidence = { status: "NOT_REQUESTED" | "SELECTED" | "NOT_SELECTED_UNSUPPORTED_CROP"; snapshot: FarmContext | null; warnings?: string[] };
export type AssessmentRequest = { images: Buffer[]; language: Language; crop: { code: CropCode; growthStage: string | null; source: "FARMER_REPORTED" }; facts: { id: string; category: string; text: string; asOf: string; validUntil: string }[]; signal: AbortSignal };
export interface AssessmentProvider { readonly kind: "external" | "test"; readonly name: string; readonly model: string; assess(input: AssessmentRequest): Promise<{ output: unknown; usage: Usage }>; }
export type ImageFinding = Observation & { imageIndex: number };
