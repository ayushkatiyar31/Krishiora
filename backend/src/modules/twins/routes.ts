import express from "express";
import type { AuthConfig } from "../../config/auth.ts";
import { browserRouter, requireAuth } from "../auth/auth.routes.ts";
import { requireCompletedOnboarding, requirePermission } from "../../middleware/authorization.ts";
import { permissions } from "../authorization/policy.ts";
import { limit } from "../auth/security.ts";
import { fields, id, version } from "../farms/farm.validation.ts";
import { createTwinService, type TwinDependencies } from "./service.ts";
import { consent, syncInput, page, stageInput, conditionQuery } from "./validation.ts";
import { AppError } from "../../utils/errors.ts";
import { createSimulationService } from "./simulation.service.ts";
import { simulationInput } from "./simulation.validation.ts";
export function twinRoutes(origin: string, auth: AuthConfig, deps: TwinDependencies = {}) {
  const r = browserRouter(origin, [], [], [], true), service = createTwinService(auth, deps);
  const simulations = createSimulationService(auth, deps.simulation);
  r.use(requireAuth(auth), requireCompletedOnboarding, requirePermission(permissions.manageTwins));
  r.use(async (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    await limit(auth, req.method === "GET" ? "twin-read" : "twin-write", req.identity!.id, req.method === "GET" ? 120 : 30);
    next();
  });
  r.use(express.json({ limit: "4kb", inflate: false }));
  r.post("/", async (req,res) => { fields(req.query, []); res.status(201).json(await service.create(req.identity!.id, consent(req.body))); });
  r.get("/simulation-capabilities", (req,res) => { fields(req.query, []); res.json(simulations.capabilities()); });
  r.post("/:farmId/simulations", async (req,res) => { fields(req.query, []); res.status(201).json(await simulations.create(req.identity!.id, id(req.params.farmId), simulationInput(req.body))); });
  r.get("/:farmId/simulations", async (req,res) => { res.json(await simulations.list(req.identity!.id, id(req.params.farmId), page(req.query))); });
  r.get("/:farmId/simulations/:scenarioId", async (req,res) => { fields(req.query, []); res.json(await simulations.read(req.identity!.id, id(req.params.farmId), id(req.params.scenarioId))); });
  r.post("/:farmId/simulations/:scenarioId/delete", async (req,res) => { fields(req.query, []); fields(req.body, []); await simulations.remove(req.identity!.id, id(req.params.farmId), id(req.params.scenarioId)); res.sendStatus(204); });
  r.get("/:farmId", async (req,res) => { fields(req.query, []); res.json(await service.read(req.identity!.id, id(req.params.farmId))); });
  r.get("/:farmId/consent", async (req,res) => { fields(req.query, []); res.json(await service.status(req.identity!.id, id(req.params.farmId))); });
  r.get("/:farmId/snapshots", async (req,res) => { res.json(await service.read(req.identity!.id, id(req.params.farmId), page(req.query), true)); });
  r.get("/:farmId/conditions", async (req,res) => { const query = conditionQuery(req.query); res.json(await service.conditions(req.identity!.id, id(req.params.farmId), query.language, query.snapshotVersion)); });
  r.post("/:farmId/crops/:cropCycleId/stages", async (req,res) => { fields(req.query, []); res.status(201).json(await service.recordStage(req.identity!.id, id(req.params.farmId), id(req.params.cropCycleId), stageInput(req.body))); });
  r.post("/:farmId/sync", async (req,res) => {
    fields(req.query, []); const input = syncInput(req.body), farmId = id(req.params.farmId);
    if (input.background) res.status(202).json(await service.enqueue(req.identity!.id, farmId, input.version));
    else res.json(await service.synchronize(req.identity!.id, farmId, input.version));
  });
  r.post("/:farmId/revoke", async (req,res) => { fields(req.query, []); const b = fields(req.body, ["version"]); res.json(await service.revoke(req.identity!.id, id(req.params.farmId), version(b.version))); });
  r.post("/:farmId/consent", async (req,res) => {
    fields(req.query, []); const b = fields(req.body, ["version", "farmId", "consent", "consentVersion", "weatherConsent", "assessmentIds"]);
    const { version: expected, ...data } = b;
    const parsed = consent(data);
    if (parsed.farmId !== id(req.params.farmId)) throw new AppError("VALIDATION_FAILED");
    res.json(await service.configure(req.identity!.id, parsed, version(expected)));
  });
  return r;
}
