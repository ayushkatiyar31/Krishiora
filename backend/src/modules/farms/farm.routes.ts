import type { AuthConfig } from "../../config/auth.ts";
import express from "express";
import { registerActivities } from "./activity.routes.ts";
import { registerCrops } from "./crop.routes.ts";
import { registerRecords } from "./records.routes.ts";
import { farmInsights, insightFilters } from "./insights.ts";
import { farmWeather, type WeatherProvider } from "./weather.ts";
import type { RedisRuntime } from "../../config/redis.ts";
import { RedisCircuitBreakers } from "../../config/circuit-breaker.ts";
import { browserRouter, requireAuth } from "../auth/auth.routes.ts";
import {
  requirePermission,
  requireCompletedOnboarding,
} from "../../middleware/authorization.ts";
import { permissions } from "../authorization/policy.ts";
import { limit } from "../auth/security.ts";
import { AppError } from "../../utils/errors.ts";
import {
  fields,
  id,
  listing,
  parseFarm,
  parseParcel, 
  version,
} from "./farm.validation.ts";
import {
  createFarm,
  detail,
  listFarms,
  saveParcel,
  updateFarm,
} from "./farm.repository.ts";

export function farmRoutes(origin: string, c: AuthConfig, weatherProvider?: WeatherProvider, redis?: RedisRuntime, breakers?: RedisCircuitBreakers) {
  const router = browserRouter(origin, [], [], [], true);
  router.use(
    requireAuth(c),
    requireCompletedOnboarding,
    requirePermission(permissions.manageFarms),
  );
  router.use(async (req, _res, next) => {
    if (!["GET", "HEAD", "POST", "PUT"].includes(req.method))
      throw new AppError("METHOD_NOT_ALLOWED");
    if (req.method === "POST" || req.method === "PUT")
      await limit(c, "farm-write", req.identity!.id, 120);
    next();
  });
  registerRecords(router);
  registerActivities(router);
  router.use(express.json({ limit: "4kb", inflate: false }));
  registerCrops(router);
  router.get("/insights", async (req, res) => {
    res.json(await farmInsights(req.identity!.id, insightFilters(req.query)));
  });
  router.get("/:id/weather", async (req, res) => {
    await limit(c, "weather-read", req.identity!.id, c.weatherRequests);
    if (Object.keys(req.query).some((key) => key !== "lang") || (req.query.lang !== undefined && req.query.lang !== "hi" && req.query.lang !== "en"))
      throw new AppError("VALIDATION_FAILED");
    res.set("Cache-Control", "private, no-store");
    res.json(await farmWeather(req.identity!.id, id(req.params.id), req.query.lang === "en" ? "en" : "hi", weatherProvider, redis?.cache, breakers));
  });
  router.get("/", async (req, res) => {
    res.json(await listFarms(req.identity!.id, listing(req.query)));
  });
  router.post("/", async (req, res) => {
    const body = fields(req.body, [
      "name",
      "state",
      "district",
      "village",
      "ownershipType",
      "latitude",
      "longitude",
      "requestId",
    ]);
    const { requestId, ...values } = body;
    if (
      typeof requestId !== "string" ||
      !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(
        requestId,
      )
    )
      throw new AppError("VALIDATION_FAILED");
    res
      .status(201)
      .json(
        await createFarm(req.identity!.id, parseFarm(values).data, requestId),
      );
  });
  router.get("/:id", async (req, res) => {
    res.json(
      await detail(req.identity!.id, id(req.params.id), listing(req.query)),
    );
  });
  router.put("/:id", async (req, res) => {
    const parsed = parseFarm(req.body, true);
    res.json(
      await updateFarm(
        req.identity!.id,
        id(req.params.id),
        parsed.version!,
        parsed.data,
      ),
    );
  });
  router.post("/:id/archive", async (req, res) => {
    const body = fields(req.body, ["version"]);
    res.json(
      await updateFarm(
        req.identity!.id,
        id(req.params.id),
        version(body.version),
      ),
    );
  });
  router.post("/:id/parcels", async (req, res) => {
    const parsed = parseParcel(req.body);
    res
      .status(201)
      .json(
        await saveParcel(
          req.identity!.id,
          id(req.params.id),
          parsed.farmVersion,
          parsed.data,
        ),
      );
  });
  router.put("/:id/parcels/:parcelId", async (req, res) => {
    const parsed = parseParcel(req.body, true);
    res.json(
      await saveParcel(
        req.identity!.id,
        id(req.params.id),
        parsed.farmVersion,
        parsed.data,
        id(req.params.parcelId),
        parsed.version,
      ),
    );
  });
  router.post("/:id/parcels/:parcelId/archive", async (req, res) => {
    const body = fields(req.body, ["version", "farmVersion"]);
    res.json(
      await saveParcel(
        req.identity!.id,
        id(req.params.id),
        version(body.farmVersion),
        undefined,
        id(req.params.parcelId),
        version(body.version),
      ),
    );
  });
  return router;
}
