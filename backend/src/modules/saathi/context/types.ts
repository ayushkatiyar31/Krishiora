import type { Language } from "../types.ts";
export const categories = ["PROFILE", "FARMS", "CROPS", "SOIL", "IRRIGATION", "ACTIVITIES", "WEATHER", "MANDI", "ALERTS"] as const;
export type Category = typeof categories[number];
export const contextConsentVersion = "saathi-farm-context-1";
export type ContextRequest = { consent: true; consentVersion: typeof contextConsentVersion; categories: Category[]; farmId?: string; parcelId?: string; weatherConsent: boolean };
export type Reference = { kind: "profile" | "farm" | "parcel" | "crop" | "soil" | "irrigation" | "activity" | "market" | "alert"; id: string; updatedAt: string };
export type Fact = { id: string; category: Category; text: string; values: Record<string, string | number | string[]>; citation: Reference; source: string; asOf: string; validUntil: string; uncertainty: string[] };
export type FarmContext = {
  consentVersion: typeof contextConsentVersion; language: Language; selectedAt: string; expiresAt: string;
  consent: { categories: Category[]; weatherProcessing: boolean };
  scope: { farmId: string | null; parcelId: string | null }; references: Reference[];
  facts: Fact[]; gaps: { category: Category; reason: "MISSING" | "STALE" | "UNAVAILABLE" | "CONSENT_REQUIRED" | "FARM_SELECTION_REQUIRED" | "NO_RELEVANT_FIELDS" | "NO_RELEVANT_INTENT" }[];
  truncated: boolean; tokenLimit: number; tokenUpperBound: number; uncertainty: string[];
};
