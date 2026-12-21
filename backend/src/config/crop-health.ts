export function readCropHealthConfig(env: NodeJS.ProcessEnv) {
  const provider = env.CROP_HEALTH_PROVIDER ?? "disabled";
  if (!["disabled", "openai"].includes(provider)) throw Error("Invalid CROP_HEALTH_PROVIDER");
  // This release has no validated live model. An environment flag cannot bypass the release gate.
  if (env.CROP_HEALTH_LIVE_ANALYSIS_ENABLED && env.CROP_HEALTH_LIVE_ANALYSIS_ENABLED !== "false") throw Error("Live crop analysis is not validated in this release");
  const storageKey = env.CROP_HEALTH_STORAGE_KEY ?? "";
  if (storageKey && (!/^[a-f0-9]{64}$/i.test(storageKey) || new Set(storageKey.toLowerCase()).size < 10 || [env.JWT_ACCESS_SECRET, env.OTP_HMAC_SECRET, env.SAATHI_STORAGE_KEY, env.ADMIN_MFA_ENCRYPTION_KEY, env.ADMIN_JWT_ACCESS_SECRET].some((key) => key?.toLowerCase() === storageKey.toLowerCase()))) throw Error("Use an independent random CROP_HEALTH_STORAGE_KEY");
  const apiKey = env.CROP_HEALTH_OPENAI_API_KEY ?? "", model = env.CROP_HEALTH_MODEL ?? "";
  if (provider === "openai" && (!storageKey || !/^[\x21-\x7e]{20,512}$/.test(apiKey) || !/^[A-Za-z0-9._:-]{1,100}$/.test(model) || env.CROP_HEALTH_EXTERNAL_PROCESSING_ENABLED !== "true")) throw Error("Configure crop image storage, model, provider key and external-processing approval");
  function integer(name: string, fallback: number, min: number, max: number) { const raw = env[name] ?? String(fallback); if (!/^\d+$/.test(raw) || Number(raw) < min || Number(raw) > max) throw Error(`Invalid ${name}`); return Number(raw); }
  return { provider: provider as "disabled" | "openai", storageKey, apiKey, model,
    retentionDays: integer("CROP_HEALTH_RETENTION_DAYS", 14, 1, 30),
    uploadsPerHour: integer("CROP_HEALTH_UPLOADS_PER_HOUR", 5, 1, 100),
    analysesPerHour: integer("CROP_HEALTH_ANALYSES_PER_HOUR", 5, 1, 100),
    maxImages: integer("CROP_HEALTH_MAX_IMAGES", 20, 1, 50),
    maxAssessments: integer("CROP_HEALTH_MAX_ASSESSMENTS", 20, 1, 100),
    contextTokens: integer("CROP_HEALTH_CONTEXT_MAX_TOKENS", 1500, 256, 2500),
    timeoutMs: integer("CROP_HEALTH_TIMEOUT_MS", 15000, 100, 30000),
    maxConcurrent: integer("CROP_HEALTH_MAX_CONCURRENT", 2, 1, 4),
  };
}
export type CropHealthConfig = ReturnType<typeof readCropHealthConfig>;
