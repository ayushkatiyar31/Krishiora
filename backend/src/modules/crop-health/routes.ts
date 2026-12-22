import express from "express";
import { parse } from "cookie";
import type { AuthConfig } from "../../config/auth.ts";
import { readCropHealthConfig } from "../../config/crop-health.ts";
import { AppError } from "../../utils/errors.ts";
import { browserRouter, requireAuth } from "../auth/auth.routes.ts";
import { authenticate } from "../auth/session.service.ts";
import { limit } from "../auth/security.ts";
import { requireCompletedOnboarding, requirePermission } from "../../middleware/authorization.ts";
import { permissions } from "../authorization/policy.ts";
import { fields, id } from "../saathi/validation.ts";
import { createCropHealthService, type CropHealthDependencies } from "./service.ts";
import { upload, analysis } from "./validation.ts";
import { consentVersion } from "./types.ts";
import { createAssessmentService } from "./assessment.service.ts";
import { assessmentInput } from "./assessment.validation.ts";
import { contextConsentVersion, contextCategories } from "./assessment.types.ts";
import { createGuidanceService } from "./guidance.service.ts";
import { guidanceInput, guidanceVersion } from "./guidance.policy.ts";
export function cropHealthRoutes(origin: string, auth: AuthConfig, input?: CropHealthDependencies) {
  const deps = input ?? { config: readCropHealthConfig({}) }, c = deps.config;
  const service = createCropHealthService(auth, deps);
  const assessments = createAssessmentService(auth, deps);
  const guidance = createGuidanceService(auth, deps);
  const router = browserRouter(origin, ["/images", "/images/:id/analyze", "/images/:id/delete", "/assessments", "/assessments/:id/delete", "/assessments/:id/guidance"], ["/capabilities", "/images", "/images/:id", "/images/:id/image", "/assessments", "/assessments/:id"], [], true);
  router.use(requireAuth(auth), requireCompletedOnboarding, requirePermission(permissions.useCropHealth));
  router.use(async (req, _res, next) => { await limit(auth, "crop-health-access", req.identity!.id, 120); next(); });
  let uploading = 0;
  router.get("/capabilities", (req, res) => { fields(req.query, []); res.json({ uploadAvailable: Boolean(c.storageKey), analysisAvailable: service.available(), assessmentAvailable: assessments.available(), guidanceAvailable: guidance.available(), guidanceConsentVersion: guidanceVersion, maxImagesPerAssessment: 3, supportedAssessmentCrops: ["wheat", "rice", "tomato"], contextConsentVersion, contextCategories, liveAnalysisValidated: false, consentVersion, supportedLanguages: ["hi", "en"], imageTypes: ["image/jpeg", "image/png"], maxImageBytes: 2097152, maxStoredImages: c.maxImages, retentionDays: c.retentionDays, expertDiagnosisAvailable: false }); });
  router.post("/images", async (req, res, next) => {
    service.requireStorage(); await limit(auth, "crop-health-upload", req.identity!.id, c.uploadsPerHour);
    if (uploading >= c.maxConcurrent) throw new AppError("CROP_HEALTH_BUSY", 5);
    uploading++; let released = false; const release = () => { if (!released) { released = true; uploading--; } }; res.once("finish", release); res.once("close", release); next();
  }, express.json({ limit: "3mb", inflate: false }), async (req, res) => {
    fields(req.query, []); const owner = req.identity!.id;
    const result = await service.upload(owner, upload(req.body), confirm(req.headers.cookie)); res.status(result.replayed ? 200 : 201).json(result);
  });
  router.get("/images", async (req, res) => { const q = fields(req.query, ["page"]); if (q.page !== undefined && (typeof q.page !== "string" || !/^[1-9]\d{0,3}$/.test(q.page))) throw new AppError("VALIDATION_FAILED"); res.json(await service.list(req.identity!.id, Number(q.page ?? 1))); });
  router.get("/images/:id/image", async (req, res) => { fields(req.query, []); const bytes = await service.image(req.identity!.id, id(req.params.id)); res.set({ "Content-Type": "image/jpeg", "Content-Disposition": "inline; filename=\"crop-image.jpg\"" }).send(bytes); });
  router.get("/images/:id", async (req, res) => { fields(req.query, []); res.json(await service.read(req.identity!.id, id(req.params.id))); });
  router.post("/images/:id/analyze", express.json({ limit: "2kb", inflate: false }), async (req, res) => { fields(req.query, []); const body = analysis(req.body); res.json(await service.analyze(req.identity!.id, id(req.params.id), body.requestId, confirm(req.headers.cookie))); });
  router.post("/images/:id/delete", express.json({ limit: "1kb", inflate: false }), async (req, res) => { fields(req.query, []); fields(req.body, []); await service.remove(req.identity!.id, id(req.params.id)); res.status(204).end(); });
  router.post("/assessments", express.json({ limit: "4kb", inflate: false }), async (req, res) => { fields(req.query, []); res.json(await assessments.assess(req.identity!.id, assessmentInput(req.body), confirm(req.headers.cookie))); });
  router.post("/assessments/:id/guidance", express.json({ limit: "1kb", inflate: false }), async (req, res) => { fields(req.query, []); res.json(await guidance.generate(req.identity!.id, id(req.params.id), guidanceInput(req.body), confirm(req.headers.cookie))); });
  router.get("/assessments", async (req, res) => { const q = fields(req.query, ["page"]); if (q.page !== undefined && (typeof q.page !== "string" || !/^[1-9]\d{0,3}$/.test(q.page))) throw new AppError("VALIDATION_FAILED"); res.json(await assessments.list(req.identity!.id, Number(q.page ?? 1))); });
  router.get("/assessments/:id", async (req, res) => { fields(req.query, []); res.json(await assessments.read(req.identity!.id, id(req.params.id))); });
  router.post("/assessments/:id/delete", express.json({ limit: "1kb", inflate: false }), async (req, res) => { fields(req.query, []); fields(req.body, []); await assessments.remove(req.identity!.id, id(req.params.id)); res.status(204).end(); });
  function confirm(cookie?: string) { return async () => { const current = await authenticate(auth, parse(cookie ?? "").kr_access); if (current.scope !== "regular" || !current.permissions.includes(permissions.useCropHealth)) throw new AppError("ACCESS_DENIED"); }; }
  return router;
}
