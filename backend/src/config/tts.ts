export function readTtsConfig(env: NodeJS.ProcessEnv) {
  const provider = env.TTS_PROVIDER ?? "disabled";
  if (!["disabled", "azure"].includes(provider)) throw Error("Invalid TTS_PROVIDER");
  const storageKey = env.TTS_STORAGE_KEY ?? "";
  if (storageKey && (!/^[a-f0-9]{64}$/i.test(storageKey) || new Set(storageKey.toLowerCase()).size < 10 || [env.JWT_ACCESS_SECRET, env.OTP_HMAC_SECRET, env.ADMIN_JWT_ACCESS_SECRET, env.ADMIN_MFA_ENCRYPTION_KEY, env.SAATHI_STORAGE_KEY, env.SPEECH_STORAGE_KEY, env.CROP_HEALTH_STORAGE_KEY].some((key) => key?.toLowerCase() === storageKey.toLowerCase()))) throw Error("Use an independent random TTS_STORAGE_KEY");
  const region = env.TTS_AZURE_REGION ?? "", apiKey = env.TTS_AZURE_KEY ?? "";
  const externalApproved = env.TTS_EXTERNAL_PROCESSING_APPROVED === "true", voiceReviewed = env.TTS_VOICES_REVIEWED === "true";
  for (const key of ["TTS_EXTERNAL_PROCESSING_APPROVED", "TTS_VOICES_REVIEWED"]) if (env[key] && !["true", "false"].includes(env[key]!)) throw Error(`Invalid ${key}`);
  if (provider === "azure" && (!storageKey || !/^[a-z]{3,24}[0-9]?$/.test(region) || !/^[A-Za-z0-9_-]{20,256}$/.test(apiKey) || !externalApproved || !voiceReviewed)) throw Error("Configure private TTS storage, Azure region/key, external processing approval and reviewed voices");
  function integer(key: string, fallback: number, min: number, max: number) { const raw = env[key] ?? String(fallback); if (!/^\d+$/.test(raw) || Number(raw) < min || Number(raw) > max) throw Error(`Invalid ${key}`); return Number(raw); }
  return { provider: provider as "disabled" | "azure", storageKey, region, apiKey, externalApproved, voiceReviewed,
    cacheSeconds: integer("TTS_CACHE_TTL_SECONDS", 300, 30, 600), timeoutMs: integer("TTS_TIMEOUT_MS", 10000, 100, 30000),
    maxTextCharacters: integer("TTS_MAX_TEXT_CHARACTERS", 1200, 300, 2000), requestsPerHour: integer("TTS_REQUESTS_PER_HOUR", 10, 1, 100), maxConcurrent: integer("TTS_MAX_CONCURRENT", 2, 1, 4) };
}
export type TtsConfig = ReturnType<typeof readTtsConfig>;
