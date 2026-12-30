import { isIP } from "node:net";
import { readAlertConfig } from "../modules/alerts/rules.ts";
import { readMarketForecastConfig } from "./market-forecast.ts";
import { readProfitConfig } from "./profit.ts";

export function readAuthConfig(env: NodeJS.ProcessEnv) {
  const mode = env.NODE_ENV ?? "development";
  const production = mode === "production";
  if (
    !["production", "development", "test"].includes(mode) ||
    (production && !env.FRONTEND_ORIGIN?.startsWith("https://"))
  ) {
    throw new Error("Check NODE_ENV and use HTTPS in production.");
  }
  const provider = env.SMS_PROVIDER ?? "disabled";
  if (provider !== "disabled" && !(mode === "test" && provider === "test"))
    throw new Error("Unsupported SMS_PROVIDER for this environment.");
  const proxies = env.TRUSTED_PROXY_IPS?.trim()
    ? env.TRUSTED_PROXY_IPS.split(",").map((ip) => ip.trim())
    : [];
  if (proxies.some((ip) => !isIP(ip)))
    throw new Error("Invalid TRUSTED_PROXY_IPS");
  function secret(key: string) {
    const value = env[key];
    if (
      !value ||
      !/^[a-f0-9]{64}$/i.test(value) ||
      new Set(value.toLowerCase()).size < 10 ||
      /^(.{1,32})\1+$/i.test(value)
    )
      throw new Error("Generate 32 random bytes as hex for " + key);
    return Buffer.from(value, "hex");
  }
  const signing = secret("JWT_ACCESS_SECRET");
  const hmac = secret("OTP_HMAC_SECRET");
  if (signing.equals(hmac))
    throw new Error("Use separate authentication keys.");
  function number(key: string, fallback: number, max = 100000) {
    const value = env[key] ?? String(fallback);
    if (!/^[1-9]\d*$/.test(value) || Number(value) > max)
      throw new Error("Invalid " + key);
    return Number(value);
  }
  const issuer = env.JWT_ISSUER ?? "krishiora";
  const audience = env.JWT_AUDIENCE ?? "krishiora-web";
  if (!issuer.trim() || !audience.trim())
    throw new Error("Invalid JWT issuer or audience");
  const dataGovApiKey = env.DATA_GOV_IN_API_KEY?.trim() || undefined;
  const alertRules = readAlertConfig(env);
  return {
    production,
    testSms: mode === "test" && provider === "test",
    proxies,
    signing,
    hmac,
    issuer,
    audience,
    accessSeconds: number("JWT_ACCESS_TTL_MINUTES", 15, 60) * 60,
    sessionMs: number("AUTH_SESSION_TTL_DAYS", 7, 30) * 86400000,
    otpSeconds: number("OTP_TTL_SECONDS", 300, 600),
    cooldown: number("OTP_RESEND_COOLDOWN_SECONDS", 60, 3600),
    attempts: number("OTP_MAX_ATTEMPTS", 5, 10),
    requests: number("OTP_MAX_REQUESTS_PER_HOUR", 5, 100),
    weatherRequests: number("WEATHER_REQUESTS_PER_HOUR", 60, 600),
    marketRequests: number("MARKET_REQUESTS_PER_HOUR", 60, 600),
    marketForecast: readMarketForecastConfig(env),
    profit: readProfitConfig(env),
    nearbyShopRequests: number("NEARBY_SHOP_REQUESTS_PER_HOUR", 60, 300),
    alertRequests: alertRules.requestsPerHour,
    alertRules,
    dataGovApiKey,
    failures: number("OTP_FAILURES_PER_HOUR", 15, 100),
    requestIp: number("OTP_REQUESTS_PER_IP_HOUR", 120),
    verifyIp: number("OTP_VERIFICATIONS_PER_IP_HOUR", 600),
    refreshIp: number("REFRESH_PER_IP_HOUR", 1200),
    refreshSession: number("REFRESH_PER_SESSION_HOUR", 60),
    auditMs: number("AUTH_AUDIT_DAYS", 30, 365) * 86400000,
  };
}
export type AuthConfig = ReturnType<typeof readAuthConfig>;
