import { profitRoutes } from "./modules/profit/routes.ts";
import cors from "cors";
import { farmRoutes } from "./modules/farms/farm.routes.ts";
import { onboardingRoutes } from "./modules/onboarding/onboarding.routes.ts";
import express from "express";
import type { AuthConfig } from "./config/auth.ts";
import { authRoutes } from "./modules/auth/auth.routes.ts";
import type { SmsProvider } from "./modules/auth/sms.ts";
import { handleError, logRequest, notFound } from "./middleware/http.ts";
import { health } from "./routes/health.ts";
import { readiness } from "./routes/ready.ts";
import { marketRoutes } from "./modules/markets/market.routes.ts";
import type { MarketDataProvider } from "./modules/markets/provider.ts";
import { alertRoutes } from "./modules/alerts/alert.routes.ts";
import type { WeatherProvider } from "./modules/farms/weather.ts";
import type { RedisRuntime } from "./config/redis.ts";
import { RedisCircuitBreakers } from "./config/circuit-breaker.ts";
import type { AdminAuthConfig } from "./config/admin-auth.ts";
import { adminAuthRoutes } from "./modules/admin/admin.routes.ts";
import { adminRetailerVerificationRoutes } from "./modules/admin/retailer-verification.routes.ts";
import { retailerVerificationRoutes } from "./modules/onboarding/retailer-verification.routes.ts";
import { retailerShopRoutes } from "./modules/onboarding/retailer-shop.routes.ts";
import { shopDiscoveryRoutes } from "./modules/onboarding/shop-discovery.routes.ts";
import { saathiRoutes } from "./modules/saathi/routes.ts";
import type { SaathiDependencies } from "./modules/saathi/service.ts";
import { knowledgeAdminRoutes } from "./modules/rag/routes.ts";
import { cropHealthRoutes } from "./modules/crop-health/routes.ts";
import type { CropHealthDependencies } from "./modules/crop-health/service.ts";
import { speechRoutes } from "./modules/speech/routes.ts";
import type { SpeechDependencies } from "./modules/speech/service.ts";
import { ttsRoutes } from "./modules/tts/routes.ts";
import type { TtsDependencies } from "./modules/tts/service.ts";
import { twinRoutes } from "./modules/twins/routes.ts";
import type { SimulationConfig } from "./config/simulation.ts";

export function createApp(
  origin: string,
  checkReady: () => Promise<boolean> = async () => false,
  auth?: AuthConfig,
  sms?: SmsProvider,
  marketProvider?: MarketDataProvider,
  weatherProvider?: WeatherProvider,
  redis?: RedisRuntime,
  breakers?: RedisCircuitBreakers,
  adminConfig?: AdminAuthConfig,
  saathi?: SaathiDependencies,
  cropHealth?: CropHealthDependencies,
  speech?: SpeechDependencies,
  tts?: TtsDependencies,
  simulation?: SimulationConfig,
) {
  const app = express();
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy":
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      "Referrer-Policy": "no-referrer",
    });
    next();
  });
  app.use(logRequest);
  app.set("trust proxy", auth?.proxies.length ? auth.proxies : false);
  app.use(
    cors({
      origin: [origin],
      credentials: true,
      methods: ["GET", "HEAD", "POST", "PUT", "OPTIONS"],
      allowedHeaders: ["Content-Type", "X-Krishiora-CSRF"],
      exposedHeaders: ["Retry-After"],
    }),
  );
  if (auth) app.use("/api/v1/auth", authRoutes(origin, auth, sms));
  if (auth && adminConfig) app.use("/api/v1/admin-auth", adminAuthRoutes(origin, auth, adminConfig));
  else if (auth) app.use("/api/v1/admin-auth", (_req, res) => res.status(503).set("Cache-Control", "no-store").json({ code: "ADMIN_AUTH_UNAVAILABLE" }));
  if (auth && adminConfig) app.use("/api/v1/admin/knowledge", knowledgeAdminRoutes(origin, auth, adminConfig, saathi?.rag));
  if (auth && adminConfig) app.use("/api/v1/admin", adminRetailerVerificationRoutes(origin, auth, adminConfig));
  if (auth) {
    app.use("/api/v1/onboarding", onboardingRoutes(origin, auth));
    app.use("/api/v1/onboarding", retailerVerificationRoutes(origin, auth));
    app.use("/api/v1/onboarding", retailerShopRoutes(origin, auth));
    app.use("/api/v1/shops", shopDiscoveryRoutes(origin, auth));
  }
  if (auth) app.use("/api/v1/farms", farmRoutes(origin, auth, weatherProvider, redis, breakers));
  if (auth) app.use("/api/v1/markets", marketRoutes(origin, auth, marketProvider, redis, breakers));
  if (auth) app.use("/api/v1/alerts", alertRoutes(origin, auth, weatherProvider, redis, breakers));
  if (auth) app.use("/api/v1/saathi", saathiRoutes(origin, auth, saathi ? { ...saathi, context: { weather: weatherProvider, cache: redis?.cache, breakers, ...saathi.context } } : undefined, speech));
  if (auth) app.use("/api/v1/crop-health", cropHealthRoutes(origin, auth, cropHealth ? { ...cropHealth, guidance: cropHealth.guidance ?? (saathi?.rag ? { rag: saathi.rag, provider: saathi.provider } : undefined), context: { weather: weatherProvider, cache: redis?.cache, breakers, ...cropHealth.context } } : undefined));
  if (auth) app.use("/api/v1/speech", speechRoutes(origin, auth, speech));
  if (auth) app.use("/api/v1/tts", ttsRoutes(origin, auth, tts, saathi?.config));
  if (auth) app.use("/api/v1/twins", twinRoutes(origin, auth, { redis, breakers, weather: weatherProvider, cropHealth, simulation }));
  if (auth) app.use("/api/v1/profit", profitRoutes(origin, auth));
  app.use(express.json({ limit: "100kb" }));
  app.use("/api/v1/health", health);
  app.get("/api/v1/ready", readiness(checkReady));
  app.use(notFound);
  app.use(handleError);
  return app;
}
