export function readSpeechConfig(env: NodeJS.ProcessEnv) {
  // No live transport has been selected or reviewed for this foundation.
  if (env.SPEECH_PROVIDER && env.SPEECH_PROVIDER !== "disabled") throw Error("No live SPEECH_PROVIDER is supported in this release");
  const storageKey = env.SPEECH_STORAGE_KEY ?? "";
  if (storageKey && (!/^[a-f0-9]{64}$/i.test(storageKey) || new Set(storageKey.toLowerCase()).size < 10 || [env.JWT_ACCESS_SECRET, env.OTP_HMAC_SECRET, env.SAATHI_STORAGE_KEY, env.CROP_HEALTH_STORAGE_KEY, env.ADMIN_MFA_ENCRYPTION_KEY, env.ADMIN_JWT_ACCESS_SECRET].some((key) => key?.toLowerCase() === storageKey.toLowerCase()))) throw Error("Use an independent random SPEECH_STORAGE_KEY");
  function integer(name: string, fallback: number, min: number, max: number) { const raw = env[name] ?? String(fallback); if (!/^\d+$/.test(raw) || Number(raw) < min || Number(raw) > max) throw Error(`Invalid ${name}`); return Number(raw); }
  return { storageKey, maxSeconds: integer("SPEECH_MAX_SECONDS", 30, 1, 60), timeoutMs: integer("SPEECH_TIMEOUT_MS", 10000, 100, 30000), requestsPerHour: integer("SPEECH_REQUESTS_PER_HOUR", 10, 1, 100), maxConcurrent: integer("SPEECH_MAX_CONCURRENT", 2, 1, 4), draftSeconds: integer("SPEECH_DRAFT_TTL_SECONDS", 300, 30, 600) };
}
export type SpeechConfig = ReturnType<typeof readSpeechConfig>;
