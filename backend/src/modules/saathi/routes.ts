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
import { parseFilters, text } from "../rag/validation.ts";
import { insufficient } from "../rag/runtime.ts";
import { createContextService, confirmContext } from "./context/service.ts";
import { categories, contextConsentVersion } from "./context/types.ts";
import { parseContext } from "./context/validation.ts";
import { bounded } from "../rag/bounded.ts";
import { createSpeechService, type SpeechDependencies } from "../speech/service.ts";
import { readSpeechConfig } from "../../config/speech.ts";
export function saathiRoutes(origin: string, auth: AuthConfig, dependencies?: SaathiDependencies, speech?: SpeechDependencies) {
  const service = createSaathiService(auth, dependencies);
  const speechService = createSpeechService(auth, speech ?? { config: readSpeechConfig({}) });
  const router = browserRouter(origin, ["/context/preview", "/knowledge/search", "/conversations", "/conversations/:id/messages", "/conversations/:id/delete"], ["/capabilities", "/conversations", "/conversations/:id"], [], true);
  router.use(requireAuth(auth), requireCompletedOnboarding, requirePermission(permissions.useSaathi));
  router.use(async (req, _res, next) => { await limit(auth, "saathi-access", req.identity!.id, 120); next(); });
  router.use(express.json({ limit: "8kb", inflate: false }));
  router.get("/capabilities", (req, res) => {
    fields(req.query, []);
    res.json({ available: Boolean(dependencies?.config.storageKey && dependencies?.provider), provider: dependencies?.provider?.name ?? null,
      topics: ["PLATFORM_HELP", "RECORD_TERMS", ...(dependencies?.rag ? ["AGRICULTURAL_KNOWLEDGE"] : []), ...(dependencies?.config.storageKey ? ["FARM_CONTEXT"] : [])], ragAvailable: Boolean(dependencies?.rag), retentionDays: dependencies?.config.retentionDays ?? null, consentVersion: repository.consentVersion,
      personalization: { available: Boolean(dependencies?.config.storageKey), consentVersion: contextConsentVersion, categories, maxContextTokens: dependencies?.config.contextTokens ?? null, readOnly: true, requiresWeatherConsent: true },
      externalProcessing: dependencies?.provider?.kind === "external", expertAdviceAvailable: false });
  });
  router.post("/context/preview", async (req, res) => {
    fields(req.query, []);
    const c = service.config(), data = fields(req.body, ["message", "language", "personalization"]);
    const query = text(data.message, 1500), locale = language(data.language), request = parseContext(data.personalization);
    await limit(auth, "saathi-context", req.identity!.id, 30);
    const result = await bounded((signal) => createContextService(dependencies?.context).select(req.identity!.id, query, locale, request, c.contextTokens, signal), c.timeoutMs);
    const current = await authenticate(auth, parse(req.headers.cookie ?? "").kr_access);
    if (current.scope !== "regular" || !current.permissions.includes(permissions.useSaathi)) throw new AppError("ACCESS_DENIED");
    await confirmContext(req.identity!.id, result);
    res.json(result);
  });
  router.post("/knowledge/search", async (req, res) => {
    fields(req.query, []);
    if (!dependencies?.rag) throw new AppError("RAG_UNAVAILABLE");
    const data = fields(req.body, ["query", "language", "filters", "providerConsent"]);
    if (data.providerConsent !== true) throw new AppError("SAATHI_CONSENT_REQUIRED");
    await limit(auth, "rag-retrieval", req.identity!.id, 30);
    const result = await dependencies.rag.retrieve(text(data.query, 1500), language(data.language), parseFilters(data.filters));
    res.json({ items: result.passages.map((p) => ({ chunkId: p.chunkId, documentId: p.documentId, revision: p.revision, title: p.title, publisher: p.publisher, url: p.url, publishedAt: p.publishedAt, language: p.language, page: p.page, quote: p.text, relevance: p.score })), reason: result.reason, embeddingTokens: result.embeddingTokens });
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
    const conversation = await repository.readConversation(req.identity!.id, id(req.params.id), c.storageKey);
    for (const turn of conversation.turns) if (turn.response.context) {
      try { await confirmContext(req.identity!.id, turn.response.context); }
      catch { turn.response = insufficient(turn.response.language); }
    }
    const citations = conversation.turns.flatMap((turn) => turn.response.citations ?? []);
    if (citations.length) {
      try {
        if (!dependencies?.rag) throw new AppError("RAG_UNAVAILABLE");
        await dependencies.rag.confirm(citations);
      } catch {
        for (const turn of conversation.turns) if (turn.response.citations?.length) turn.response = insufficient(turn.response.language);
      }
    }
    res.json(conversation);
  });
  router.post("/conversations/:id/messages", async (req, res) => {
    fields(req.query, []);
    const input = parseMessage(req.body);
    const confirmSpeech = async () => { if (input.speechDraftId) await speechService.requireConfirmed(req.identity!.id, input.speechDraftId, input.message); };
    await confirmSpeech();
    res.json(await service.send(req.identity!.id, id(req.params.id), input, async () => {
      const current = await authenticate(auth, parse(req.headers.cookie ?? "").kr_access);
      if (current.scope !== "regular" || !current.permissions.includes(permissions.useSaathi)) throw new AppError("ACCESS_DENIED");
      await confirmSpeech();
    }));
  });
  router.post("/conversations/:id/delete", async (req, res) => {
    service.config(); fields(req.query, []); fields(req.body ?? {}, []);
    await repository.deleteConversation(req.identity!.id, id(req.params.id)); res.sendStatus(204);
  });
  return router;
}
