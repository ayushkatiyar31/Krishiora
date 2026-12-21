import express from "express";
import { parse } from "cookie";
import { authenticate } from "../auth/session.service.ts";
import type { AuthConfig } from "../../config/auth.ts";
import { browserRouter, requireAuth } from "../auth/auth.routes.ts";
import { requireCompletedOnboarding, requirePermission } from "../../middleware/authorization.ts";
import { permissions } from "../authorization/policy.ts";
import { limit } from "../auth/security.ts";
import { AppError } from "../../utils/errors.ts";
import { createSaathiService, type SaathiDependencies } from "./service.ts";
import { fields, id, language, parseMessage } from "./validation.ts";
import * as repository from "./repository.ts";
export function saathiRoutes(origin: string, auth: AuthConfig, dependencies?: SaathiDependencies) {
  const service = createSaathiService(auth, dependencies);
  const router = browserRouter(origin, ["/conversations", "/conversations/:id/messages", "/conversations/:id/delete"], ["/capabilities", "/conversations", "/conversations/:id"], [], true);
  router.use(requireAuth(auth), requireCompletedOnboarding, requirePermission(permissions.useSaathi));
  router.use(async (req, _res, next) => { await limit(auth, "saathi-access", req.identity!.id, 120); next(); });
  router.use(express.json({ limit: "8kb", inflate: false }));
  router.get("/capabilities", (req, res) => {
    fields(req.query, []);
    res.json({ available: Boolean(dependencies?.config.storageKey && dependencies?.provider), provider: dependencies?.provider?.name ?? null,
      topics: ["PLATFORM_HELP", "RECORD_TERMS"], retentionDays: dependencies?.config.retentionDays ?? null, consentVersion: repository.consentVersion,
      externalProcessing: dependencies?.provider?.kind === "external", expertAdviceAvailable: false });
  });
  router.post("/conversations", async (req, res) => {
    const c = service.config(); const data = fields(req.body, ["language", "storageConsent"]);
    if (data.storageConsent !== true) throw new AppError("SAATHI_CONSENT_REQUIRED");
    await limit(auth, "saathi-create", req.identity!.id, 10);
    res.status(201).json(await repository.createConversation(req.identity!.id, language(data.language ?? "hi"), c));
  });
  router.get("/conversations", async (req, res) => {
    service.config(); const data = fields(req.query, ["page"]);
    if (data.page !== undefined && (typeof data.page !== "string" || !/^[1-9]\d{0,3}$/.test(data.page))) throw new AppError("VALIDATION_FAILED");
    res.json(await repository.listConversations(req.identity!.id, Number(data.page ?? 1)));
  });
  router.get("/conversations/:id", async (req, res) => {
    const c = service.config(); fields(req.query, []);
    res.json(await repository.readConversation(req.identity!.id, id(req.params.id), c.storageKey));
  });
  router.post("/conversations/:id/messages", async (req, res) => {
    fields(req.query, []);
    res.json(await service.send(req.identity!.id, id(req.params.id), parseMessage(req.body), async () => {
      const current = await authenticate(auth, parse(req.headers.cookie ?? "").kr_access);
      if (current.scope !== "regular" || !current.permissions.includes(permissions.useSaathi)) throw new AppError("ACCESS_DENIED");
    }));
  });
  router.post("/conversations/:id/delete", async (req, res) => {
    service.config(); fields(req.query, []); fields(req.body ?? {}, []);
    await repository.deleteConversation(req.identity!.id, id(req.params.id)); res.sendStatus(204);
  });
  return router;
}
