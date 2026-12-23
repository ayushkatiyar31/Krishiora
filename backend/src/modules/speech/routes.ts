import express from "express";
import { parse } from "cookie";
import type { AuthConfig } from "../../config/auth.ts";
import { readSpeechConfig } from "../../config/speech.ts";
import { browserRouter, requireAuth } from "../auth/auth.routes.ts";
import { authenticate } from "../auth/session.service.ts";
import { limit } from "../auth/security.ts";
import { requireCompletedOnboarding, requirePermission } from "../../middleware/authorization.ts";
import { permissions } from "../authorization/policy.ts";
import { fields, id } from "../saathi/validation.ts";
import { AppError } from "../../utils/errors.ts";
import { createSpeechService, type SpeechDependencies } from "./service.ts";
import { confirmation, transcriptionInput } from "./validation.ts";
import { languages, speechConsentVersion } from "./types.ts";
export function speechRoutes(origin: string, auth: AuthConfig, input?: SpeechDependencies) {
  const deps = input ?? { config: readSpeechConfig({}) }, service = createSpeechService(auth, deps);
  const router = browserRouter(origin, ["/transcriptions", "/transcriptions/:id/confirm", "/transcriptions/:id/delete"], ["/capabilities"], [], true);
  router.use(requireAuth(auth), requireCompletedOnboarding, requirePermission(permissions.useSaathi));
  router.use(async (req, _res, next) => { await limit(auth, "speech-access", req.identity!.id, 120); next(); });
  router.get("/capabilities", (req, res) => { fields(req.query, []); res.json({ available: service.available(), supportedLanguages: languages, audioTypes: ["audio/wav"], encoding: "PCM16_MONO", sampleRates: [8000, 16000, 24000, 48000], maxAudioBytes: 2097152, maxSeconds: deps.config.maxSeconds, draftTtlSeconds: deps.config.draftSeconds, consentVersion: speechConsentVersion, requiresConfirmation: true, liveProviderConfigured: false }); });
  let receiving = 0;
  router.post("/transcriptions", async (req, res, next) => {
    if (!service.available()) throw new AppError("SPEECH_UNAVAILABLE");
    await limit(auth, "speech-transcribe", req.identity!.id, deps.config.requestsPerHour);
    if (receiving >= deps.config.maxConcurrent) throw new AppError("SPEECH_BUSY", 5);
    receiving++; let released = false;
    const release = () => { if (!released) { released = true; receiving--; } };
    res.once("finish", release); res.once("close", release); next();
  }, express.json({ limit: "2800kb", inflate: false }), async (req, res) => {
    fields(req.query, []); const data = transcriptionInput(req.body); req.body = undefined;
    const controller = new AbortController(), close = () => { if (!res.writableFinished) controller.abort(); };
    res.once("close", close);
    try { res.status(201).json(await service.transcribe(req.identity!.id, data, confirm(req.headers.cookie), controller.signal)); }
    finally { res.off("close", close); }
  });
  router.post("/transcriptions/:id/confirm", express.json({ limit: "8kb", inflate: false }), async (req, res) => { fields(req.query, []); res.json(await service.confirm(req.identity!.id, id(req.params.id), confirmation(req.body), confirm(req.headers.cookie))); });
  router.post("/transcriptions/:id/delete", express.json({ limit: "1kb", inflate: false }), async (req, res) => { fields(req.query, []); fields(req.body, []); await service.remove(req.identity!.id, id(req.params.id)); res.status(204).end(); });
  function confirm(cookie?: string) { return async () => { const current = await authenticate(auth, parse(cookie ?? "").kr_access); if (current.scope !== "regular" || !current.permissions.includes(permissions.useSaathi)) throw new AppError("ACCESS_DENIED"); }; }
  return router;
}
