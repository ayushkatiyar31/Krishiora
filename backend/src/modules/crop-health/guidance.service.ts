import type { AuthConfig } from "../../config/auth.ts";
import mongoose from "mongoose";
import { AppError, databaseError } from "../../utils/errors.ts";
import { limit } from "../auth/security.ts";
import { transaction } from "../farms/farm.repository.ts";
import { bounded } from "../rag/bounded.ts";
import type { Passage } from "../rag/types.ts";
import { readUsage } from "../saathi/provider.ts";
import { createAssessmentService } from "./assessment.service.ts";
import { createCropHealthService, type CropHealthDependencies } from "./service.ts";
import { cropCode } from "./assessment.policy.ts";
import { guidanceInput, guidancePrompt, guidanceSchema, guidanceSections, guidanceVersion, renderGuidance, safeGuidanceQuote, validateGuidance } from "./guidance.policy.ts";
export function createGuidanceService(auth: AuthConfig, deps: CropHealthDependencies) {
  const assessments = createAssessmentService(auth, deps), images = createCropHealthService(auth, deps), g = deps.guidance;
  if (auth.production && g?.provider?.kind === "test") throw Error("Test guidance providers are forbidden in production");
  const available = () => Boolean(deps.config.storageKey && g?.rag && g.provider?.kind === "test" && !auth.production);
  let active = 0;
  return { available, async generate(owner: string, assessmentId: string, input: ReturnType<typeof guidanceInput>, confirm: () => Promise<void>) {
    if (active >= deps.config.maxConcurrent) throw new AppError("CROP_HEALTH_BUSY", 5);
    active++;
    try {
      await limit(auth, "crop-health-guidance", owner, deps.config.analysesPerHour);
      await confirm(); const assessment = await assessments.read(owner, assessmentId);
      if (assessment.language !== input.language) throw new AppError("VALIDATION_FAILED");
      if (assessment.state !== "COMPLETED" || !assessment.evidenceAvailable || !assessment.result) throw new AppError("CROP_HEALTH_EVIDENCE_CHANGED");
      const result = assessment.result, source = await images.evidence(owner, assessment.imageIds[0]!);
      const crop = cropCode(source.cropDetails.cropName), context = input.useFarmContext ? result.context.snapshot : null;
      if (input.useFarmContext && !context) throw new AppError("CROP_HEALTH_CONSENT_REQUIRED");
      const evidence = { crop, growthStage: source.cropDetails.growthStage ?? null, findingState: result.findingState, symptoms: [...new Set(result.images.flatMap((i) => "observations" in i ? i.observations.map((o) => o.code) : []))], possibleCauses: result.possibleCauses.map((c) => c.code) };
      const base = { assessmentId, assessedAt: assessment.createdAt, findingState: result.findingState, conflictingViews: evidence.symptoms.includes("NO_CLEAR_SYMPTOMS") && evidence.symptoms.some((s) => s !== "NO_CLEAR_SYMPTOMS"), contextUsed: Boolean(context), contextAsOf: context?.selectedAt ?? null, contextExpiresAt: context?.expiresAt ?? null, liveAnalysisValidated: false };
      if (!crop || result.findingState === "INSUFFICIENT_EVIDENCE") return { ...base, ...renderGuidance(input.language, "INSUFFICIENT_EVIDENCE"), retrieval: { passages: 0, embeddingTokens: null }, usage: null };
      if (!available()) return { ...base, ...renderGuidance(input.language, "NOT_CONFIGURED"), retrieval: { passages: 0, embeddingTokens: null }, usage: null };
      return await bounded(async (signal) => {
        // Only controlled public descriptors enter the embedding provider. No private fact text or identifiers.
        const query = `${crop} ${evidence.symptoms.join(" ")} ${evidence.possibleCauses.join(" ")} ${evidence.growthStage ?? ""} ${[...new Set(context?.facts.map((f) => f.category) ?? [])].join(" ")} observation monitoring hygiene`.replaceAll("_", " ");
        const filters = { language: input.language, crop, topic: "plant-health" };
        await limit(auth, "rag-retrieval", owner, 30);
        const found = await g!.rag.retrieve(query, input.language, filters, signal);
        const passages = found.passages.filter((p) => guidanceSections.some((s) => safeGuidanceQuote(p.text, s)));
        const check = async () => { await confirm(); try { const current = await assessments.read(owner, assessmentId); if (!current.result || !current.evidenceAvailable || current.state !== "COMPLETED") throw new AppError("CROP_HEALTH_EVIDENCE_CHANGED"); } catch (error) { if (error instanceof AppError && error.code === "CROP_HEALTH_NOT_FOUND") throw new AppError("CROP_HEALTH_EVIDENCE_CHANGED"); throw error; } };
        await check();
        if (!passages.length) return { ...base, ...renderGuidance(input.language, "INSUFFICIENT_KNOWLEDGE"), retrieval: { passages: 0, embeddingTokens: found.embeddingTokens }, usage: null };
        const facts = context?.facts.map((f) => ({ id: f.id, category: f.category, text: f.text, asOf: f.asOf, validUntil: f.validUntil })) ?? [], originalFactCount = facts.length;
        // Context may help select excerpts but is never itself treated as a knowledge citation.
        while (facts.length && Buffer.byteLength(JSON.stringify(facts)) > 4000) facts.pop();
        const payload = { evidence, facts, passages: passages.map((p: Passage) => ({ chunkId: p.chunkId, language: p.language, text: p.text })) };
        if (Buffer.byteLength(guidancePrompt + JSON.stringify(payload)) > 22000) throw new AppError("SAATHI_CONTEXT_LIMIT");
        await check(); await g!.rag.confirm(passages, filters); signal.throwIfAborted();
        const generated = await g!.provider!.generate({ system: guidancePrompt, schema: guidanceSchema, messages: [{ role: "user", content: JSON.stringify(payload) }], language: input.language, maxOutputTokens: 1500, signal });
        signal.throwIfAborted();
        const usage = generated.usage === null ? null : readUsage({ input_tokens: generated.usage.inputTokens, output_tokens: generated.usage.outputTokens });
        if (usage && usage.outputTokens > 1500) throw new AppError("CROP_HEALTH_UNSAFE_GUIDANCE");
        const selected = validateGuidance(generated.output, input.language, passages), citations = selected.map((s) => s.citation);
        await check(); await g!.rag.confirm(citations, filters);
        signal.throwIfAborted();
        await transaction(owner, async (session) => { signal.throwIfAborted(); await check(); await g!.rag.commitGuard(citations, session); });
        await check(); await g!.rag.confirm(citations, filters);
        signal.throwIfAborted();
        return { ...base, ...renderGuidance(input.language, selected.length ? "GROUNDED" : "INSUFFICIENT_KNOWLEDGE", selected), contextTruncated: Boolean(context?.truncated) || facts.length < originalFactCount, retrieval: { passages: passages.length, embeddingTokens: found.embeddingTokens }, usage, consentVersion: guidanceVersion };
      }, deps.config.timeoutMs);
    } catch (error) {
      if (error instanceof mongoose.Error || error instanceof mongoose.mongo.MongoError) throw databaseError(error);
      if (error instanceof AppError) throw error.code === "RAG_PROVIDER_TIMEOUT" ? new AppError("CROP_HEALTH_TIMEOUT") : error;
      throw new AppError("CROP_HEALTH_PROVIDER_UNAVAILABLE");
    } finally { active--; }
  } };
}
