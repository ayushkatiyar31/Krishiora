import { AppError } from "../../utils/errors.ts";
import type { AuthConfig } from "../../config/auth.ts";
import { requireCompletedOnboarding, requirePermission } from "../../middleware/authorization.ts";
import { requireAuth, browserRouter } from "../auth/auth.routes.ts";
import { limit } from "../auth/security.ts";
import { permissions } from "../authorization/policy.ts";
import type { WeatherProvider } from "../farms/weather.ts";
import { createAlertService } from "./alert.service.ts";
import type { RedisRuntime } from "../../config/redis.ts";
import { RedisCircuitBreakers } from "../../config/circuit-breaker.ts";

function filters(query: Record<string, unknown>) {
  const allowed = ["category", "severity", "unread"];
  if (Object.keys(query).some((key) => !allowed.includes(key))) throw new AppError("VALIDATION_FAILED");
  if (query.category !== undefined && query.category !== "WEATHER" && query.category !== "MARKET") throw new AppError("VALIDATION_FAILED");
  if (query.severity !== undefined && !["INFO", "WARNING", "URGENT"].includes(String(query.severity))) throw new AppError("VALIDATION_FAILED");
  if (query.unread !== undefined && query.unread !== "true" && query.unread !== "false") throw new AppError("VALIDATION_FAILED");
  return { category: query.category as "WEATHER" | "MARKET" | undefined, severity: query.severity as "INFO" | "WARNING" | "URGENT" | undefined, unread: query.unread === "true" };
}

export function alertRoutes(origin: string, config: AuthConfig, weather?: WeatherProvider, redis?: RedisRuntime, breakers?: RedisCircuitBreakers) {
  const router = browserRouter(origin, [], ["/"], ["/:id/read"]);
  const alerts = createAlertService(config.alertRules, weather, { cache: redis?.cache, scheduler: redis?.scheduler, breakers });
  router.use(requireAuth(config), requireCompletedOnboarding, requirePermission(permissions.manageFarms));
  router.use(async (req, _res, next) => {
    if (!(req.method === "GET" || req.method === "HEAD" || req.method === "PUT")) throw new AppError("METHOD_NOT_ALLOWED");
    await limit(config, "alerts-read", req.identity!.id, config.alertRequests);
    next();
  });
  router.get("/", async (req, res) => res.json(await alerts.list(req.identity!.id, filters(req.query))));
  router.put("/:id/read", async (req, res) => {
    if (req.body !== undefined && (!req.body || typeof req.body !== "object" || Array.isArray(req.body) || Object.keys(req.body).length)) throw new AppError("VALIDATION_FAILED");
    res.json(await alerts.markRead(req.identity!.id, req.params.id));
  });
  return router;
}
