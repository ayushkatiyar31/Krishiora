import { createServer } from "node:http";
import { once } from "node:events";
import { createApp } from "./app.ts";
import { readConfig } from "./config/env.ts";
import { readAuthConfig } from "./config/auth.ts";
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseReady,
  requireDatabase,
} from "./config/database.ts";
import { AppError } from "./utils/errors.ts";
import { readRedisConfig, createRedisRuntime } from "./config/redis.ts";
import { RedisCircuitBreakers } from "./config/circuit-breaker.ts";
import { readAdminAuthConfig } from "./config/admin-auth.ts";
import { DataGovMandiProvider } from "./modules/markets/provider.ts";
import { OpenWeatherProvider } from "./modules/farms/weather.ts";
import { refreshMarketPrices } from "./modules/markets/market.service.ts";
import { createAlertService } from "./modules/alerts/alert.service.ts";
import { readSaathiConfig } from "./config/saathi.ts";
import { selectLlmProvider } from "./modules/saathi/provider.ts";
import { readRagConfig } from "./config/rag.ts";
import { selectRagRuntime } from "./modules/rag/runtime.ts";
import { readCropHealthConfig } from "./config/crop-health.ts";
import { selectVisionProvider } from "./modules/crop-health/provider.ts";
import { selectAssessmentProvider } from "./modules/crop-health/assessment.provider.ts";
import { readSpeechConfig } from "./config/speech.ts";
import { readTtsConfig } from "./config/tts.ts";
import { selectTtsProvider } from "./modules/tts/provider.ts";
import { createTwinService } from "./modules/twins/service.ts";
import { createTwinOutbox } from "./modules/twins/outbox.ts";
import { readSimulationConfig } from "./config/simulation.ts";

async function start() {
  let config;
  try {
    config = { ...readConfig(process.env), auth: readAuthConfig(process.env), adminAuth: readAdminAuthConfig(process.env), redis: readRedisConfig(process.env), saathi: readSaathiConfig(process.env), rag: readRagConfig(process.env), cropHealth: readCropHealthConfig(process.env), speech: readSpeechConfig(process.env), tts: readTtsConfig(process.env), simulation: readSimulationConfig(process.env) };
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Invalid server configuration",
    );
    process.exitCode = 1;
    return;
  }
  const { port, origin, mongoUri } = config;
  const redis = createRedisRuntime(config.redis);
  const twinOutbox = createTwinOutbox(redis.scheduler);
  const breakers = new RedisCircuitBreakers(redis.redis);
  const marketProvider = config.auth.dataGovApiKey ? new DataGovMandiProvider(config.auth.dataGovApiKey) : undefined;
  const weatherKey = process.env.OPENWEATHER_API_KEY;
  const weatherProvider = weatherKey && /^[A-Za-z0-9_-]{20,128}$/.test(weatherKey) ? new OpenWeatherProvider(weatherKey) : undefined;
  let stopping = false;
  const server = createServer(
    createApp(
      origin,
      async () => !stopping && (await isDatabaseReady()) && (await redis.healthy()),
      config.auth,
      undefined,
      marketProvider,
      weatherProvider,
      redis,
      breakers,
      config.adminAuth,
      { config: config.saathi, provider: selectLlmProvider(config.saathi), rag: selectRagRuntime(config.rag) },
      { config: config.cropHealth, provider: selectVisionProvider(config.cropHealth), assessmentProvider: selectAssessmentProvider(config.cropHealth) },
      { config: config.speech },
      { config: config.tts, provider: selectTtsProvider(config.tts) },
      config.simulation,
    ),
  );

  async function shutdown() {
    if (stopping) return;
    stopping = true;
    if (server.listening) {
      const timer = setTimeout(() => server.closeAllConnections(), 10_000);
      timer.unref();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      clearTimeout(timer);
    }
    try {
      await twinOutbox.close();
      await redis.close();
    } catch {
      console.error("Redis shutdown failed");
      process.exitCode = 1;
    }
    try {
      await disconnectDatabase();
    } catch {
      console.error("Database shutdown failed");
      process.exitCode = 1;
    }
  }

  try {
    await redis.initialize();
    await connectDatabase(mongoUri);
    await requireDatabase();
    await redis.startWorker({
      "twin.sync": async (payload) => {
        await createTwinService(config.auth, { redis, breakers, weather: weatherProvider, cropHealth: { config: config.cropHealth } }).process(payload);
      },
      "market.refresh": async ({ query }) => {
        if (!marketProvider) throw new Error("MARKET_PROVIDER_UNAVAILABLE");
        await refreshMarketPrices(marketProvider, query, redis.cache, breakers);
      },
      "alerts.refresh": async ({ ownerId }) => {
        await createAlertService(config.auth.alertRules, weatherProvider, { cache: redis.cache, scheduler: redis.scheduler, breakers }).refresh(ownerId, true);
      },
    });
    twinOutbox.start();
    if (marketProvider) await redis.scheduleMarketIngestion();
    if (!(await redis.healthy())) throw new AppError("REDIS_UNAVAILABLE");
    server.listen(port);
    await once(server, "listening");
    console.info(`Krishiora API listening on port ${port}`);
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  } catch (error) {
    console.error(
      "API startup failed",
      error instanceof AppError ? error.code : "SERVER_START_FAILED",
    );
    process.exitCode = 1;
    await shutdown();
  }
}

if (import.meta.main) await start();
