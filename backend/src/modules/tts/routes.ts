import express from "express";
import { parse } from "cookie";
import type { AuthConfig } from "../../config/auth.ts";
import type { SaathiConfig } from "../../config/saathi.ts";
import { readTtsConfig } from "../../config/tts.ts";
import { browserRouter, requireAuth } from "../auth/auth.routes.ts";
import { authenticate } from "../auth/session.service.ts";
import { limit } from "../auth/security.ts";
import { requireCompletedOnboarding, requirePermission } from "../../middleware/authorization.ts";
import { permissions } from "../authorization/policy.ts";
import { fields, id } from "../saathi/validation.ts";
import { AppError } from "../../utils/errors.ts";
import { createTtsService, type TtsDependencies } from "./service.ts";
import { generationInput } from "./policy.ts";
import { speeds, ttsConsentVersion } from "./types.ts";
export function ttsRoutes(origin: string, auth: AuthConfig, input?: TtsDependencies, saathi?: SaathiConfig) {
  const deps = input ?? { config: readTtsConfig({}) }, service = createTtsService(auth, deps, saathi);
  const router = browserRouter(origin, ["/audio", "/audio/:id/delete"], ["/capabilities", "/audio/:id"], [], true);
  router.use(requireAuth(auth), requireCompletedOnboarding, requirePermission(permissions.useSaathi));
  router.use(async (req, _res, next) => { await limit(auth, "tts-access", req.identity!.id, 120); next(); });
  router.get("/capabilities", (req, res) => { fields(req.query, []); res.json({ available: service.available(), languages: ["hi", "en"], speeds, consentVersion: ttsConsentVersion, cacheTtlSeconds: deps.config.cacheSeconds, maxTextCharacters: deps.config.maxTextCharacters, audioType: "audio/wav", maxAudioSeconds: 60, eligibleVerification: ["PLATFORM_POLICY"], unvalidatedResponsesAllowed: false, aiGeneratedVoice: true, externalProcessing: deps.provider?.kind === "external" }); });
  router.post("/audio", async (req, _res, next) => { await limit(auth, "tts-generate", req.identity!.id, deps.config.requestsPerHour); next(); }, express.json({ limit: "2kb", inflate: false }), async (req, res) => {
    fields(req.query, []); const data = generationInput(req.body);
    const controller = new AbortController(), close = () => { if (!res.writableFinished) controller.abort(); }; res.once("close", close);
    try { res.status(201).json(await service.generate(req.identity!.id, data, confirm(req.headers.cookie), controller.signal)); }
    finally { res.off("close", close); }
  });
  router.get("/audio/:id", async (req, res) => {
    fields(req.query, []); const audio = await service.playback(req.identity!.id, id(req.params.id), confirm(req.headers.cookie));
    let cleared = false; const clear = () => { if (!cleared) { cleared = true; audio.fill(0); } }; res.once("finish", clear); res.once("close", clear);
    res.set({ "Content-Type": "audio/wav", "Content-Disposition": 'inline; filename="saathi-response.wav"', "Accept-Ranges": "none" }).send(audio);
  });
  router.post("/audio/:id/delete", express.json({ limit: "1kb", inflate: false }), async (req, res) => { fields(req.query, []); fields(req.body, []); await service.remove(req.identity!.id, id(req.params.id)); res.status(204).end(); });
  function confirm(cookie?: string) { return async () => { const current = await authenticate(auth, parse(cookie ?? "").kr_access); if (current.scope !== "regular" || !current.permissions.includes(permissions.useSaathi)) throw new AppError("ACCESS_DENIED"); }; }
  return router;
}
