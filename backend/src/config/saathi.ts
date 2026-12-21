export type SaathiConfig = ReturnType<typeof readSaathiConfig>;
export function readSaathiConfig(env: NodeJS.ProcessEnv) {
  const provider = env.SAATHI_PROVIDER ?? "disabled";
  if (!["disabled", "openai"].includes(provider)) throw Error("Invalid SAATHI_PROVIDER");
  function integer(key: string, fallback: number, min: number, max: number) {
    const raw = env[key] ?? String(fallback);
    if (!/^\d+$/.test(raw) || Number(raw) < min || Number(raw) > max) throw Error(`Invalid ${key}`);
    return Number(raw);
  }
  const key = env.SAATHI_STORAGE_KEY ?? "";
  if (key && (!/^[a-f0-9]{64}$/i.test(key) || new Set(key.toLowerCase()).size < 10)) throw Error("SAATHI_STORAGE_KEY must be 32 random bytes encoded as hex");
  const apiKey = env.SAATHI_OPENAI_API_KEY ?? "";
  const model = env.SAATHI_MODEL ?? "";
  if (provider === "openai" && (!key || !/^[\x21-\x7E]{20,512}$/.test(apiKey) || !/^[A-Za-z0-9._:-]{1,100}$/.test(model) || env.SAATHI_EXTERNAL_PROCESSING_ENABLED !== "true")) {
    throw Error("Configure Saathi storage, provider key, model and explicit external processing consent");
  }
  if (key && [env.JWT_ACCESS_SECRET, env.OTP_HMAC_SECRET, env.ADMIN_MFA_ENCRYPTION_KEY, env.ADMIN_JWT_ACCESS_SECRET].includes(key)) throw Error("Saathi storage key must be independent");
  return {
    provider: provider as "disabled" | "openai", apiKey, model, storageKey: key,
    timeoutMs: integer("SAATHI_TIMEOUT_MS", 12000, 100, 30000),
    maxOutputTokens: integer("SAATHI_MAX_OUTPUT_TOKENS", 768, 128, 1500),
    requestsPerHour: integer("SAATHI_REQUESTS_PER_HOUR", 20, 1, 100),
    retentionDays: integer("SAATHI_RETENTION_DAYS", 30, 1, 90),
    maxTurns: integer("SAATHI_MAX_TURNS", 12, 1, 20),
    maxConcurrent: integer("SAATHI_MAX_CONCURRENT", 4, 1, 16),
    contextTokens: integer("SAATHI_CONTEXT_MAX_TOKENS", 2000, 256, 4000),
  };
}
