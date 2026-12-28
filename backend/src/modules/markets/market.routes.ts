import type { AuthConfig } from "../../config/auth.ts";
import { requireCompletedOnboarding, requirePermission } from "../../middleware/authorization.ts";
import { browserRouter, requireAuth } from "../auth/auth.routes.ts";
import { limit } from "../auth/security.ts";
import { permissions } from "../authorization/policy.ts";
import { AppError } from "../../utils/errors.ts";
import { DataGovMandiProvider, type MarketDataProvider } from "./provider.ts";
import { farmerMarketSummary, marketFilters, readMarketPrices } from "./market.service.ts";
import type { RedisRuntime } from "../../config/redis.ts";
import { RedisCircuitBreakers } from "../../config/circuit-breaker.ts";
import { historicalFilters, historicalMarkets } from "./history.service.ts";
import { analyticsFilters, readMarketAnalytics } from "./analytics.service.ts";
import { cropPlanning, forecastCapabilities, forecastInput, marketForecast } from "./forecast.service.ts";

export function marketRoutes(origin: string, config: AuthConfig, injected?: MarketDataProvider, redis?: RedisRuntime, breakers?: RedisCircuitBreakers) {
  const router = browserRouter(origin, [], ["/", "/summary", "/history/trends", "/history/comparisons", "/history/regions", "/history/seasonal", "/analytics", "/forecast", "/forecast/capabilities", "/planning"], [], true);
  const provider = injected ?? (config.dataGovApiKey ? new DataGovMandiProvider(config.dataGovApiKey) : undefined);
  router.use(requireAuth(config), requireCompletedOnboarding, requirePermission(permissions.manageFarms));
  router.use(async (req, _res, next) => {
    if (!(["GET", "HEAD"].includes(req.method))) throw new AppError("METHOD_NOT_ALLOWED");
    await limit(config, "market-read", req.identity!.id, config.marketRequests);
    next();
  });
  router.get("/summary", async (req, res) => {
    if (Object.keys(req.query).length) throw new AppError("VALIDATION_FAILED");
    res.json(await farmerMarketSummary(req.identity!.id, provider, { cache: redis?.cache, scheduler: redis?.scheduler, breakers }));
  });
  for (const view of ["trends", "comparisons", "regions", "seasonal"] as const) {
    router.get(`/history/${view}`, async (req, res) => res.json(await historicalMarkets(view, historicalFilters(req.query))));
  }
  router.get("/analytics", async (req, res) => res.json(await readMarketAnalytics(analyticsFilters(req.query), redis?.cache)));
  router.get("/forecast/capabilities", async (req, res) => {
    if (Object.keys(req.query).length) throw new AppError("VALIDATION_FAILED");
    res.json(forecastCapabilities(config.marketForecast));
  });
  router.get("/forecast", async (req, res) => res.json(await marketForecast(forecastInput(req.query), config.marketForecast)));
  router.get("/planning", async (req, res) => res.json(await cropPlanning(req.identity!.id, req.query, config.marketForecast)));
  router.get("/", async (req, res) => res.json(await readMarketPrices(req.identity!.id, marketFilters(req.query), provider, { cache: redis?.cache, scheduler: redis?.scheduler, breakers })));
  return router;
}
