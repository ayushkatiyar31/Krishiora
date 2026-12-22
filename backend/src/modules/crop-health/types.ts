import type { Usage, Language } from "../saathi/types.ts";
export const consentVersion = "crop-health-privacy-1";
export const promptVersion = "crop-health-visual-observations-1";
export const symptoms = ["YELLOWING", "BROWNING", "SPOTS", "HOLES", "WILTING", "DISCOLORATION", "NO_CLEAR_SYMPTOMS"] as const;
export const qualities = ["ASSESSABLE", "BLURRY", "DARK", "TOO_DISTANT", "NON_CROP", "UNASSESSABLE"] as const;
export const limitations = ["LIGHTING", "PARTIAL_VIEW", "SIMILAR_APPEARANCE", "INSUFFICIENT_CONTEXT"] as const;
export type Observation = { language: Language; imageQuality: (typeof qualities)[number]; visibleSymptoms: (typeof symptoms)[number][]; limitations: (typeof limitations)[number][] };
export type CropDetails = { cropName: string; reportedSymptoms?: (typeof symptoms)[number][]; variety?: string; growthStage?: "SEEDLING" | "VEGETATIVE" | "FLOWERING" | "FRUITING" | "MATURING" | "UNKNOWN"; observedSince?: string; farmId?: string; parcelId?: string; cropCycleId?: string };
export interface VisionProvider {
  readonly kind: "external" | "test";
  readonly name: string;
  readonly model: string;
  analyze(input: { image: Buffer; language: Language; cropName: string; signal: AbortSignal }): Promise<{ output: unknown; usage: Usage }>;
}
