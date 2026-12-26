import { createHash, createHmac, randomUUID } from "node:crypto";
import mongoose from "mongoose";
import type { AuthConfig } from "../../config/auth.ts";
import { AppError, databaseError } from "../../utils/errors.ts";
import { limit } from "../auth/security.ts";
import { transaction } from "../farms/farm.repository.ts";
import { CropCycle } from "../farms/crop.model.ts";
import { Farm, LandParcel } from "../farms/farm.model.ts";
import { bounded } from "../rag/bounded.ts";
import { encrypt, decrypt } from "../saathi/privacy.ts";
import { readUsage } from "../saathi/provider.ts";
import { createContextService, confirmContext } from "../saathi/context/service.ts";
import { contextConsentVersion as saathiContextVersion } from "../saathi/context/types.ts";
import type { Usage } from "../saathi/types.ts";
import { createCropHealthService, type CropHealthDependencies } from "./service.ts";
import { CropHealthImage } from "./model.ts";
import { CropHealthAssessment } from "./assessment.model.ts";
import { validateObservation } from "./prompts.ts";
import type { ClientSession } from "mongoose";
import { assessmentVersion, type AssessmentInput, type ContextEvidence } from "./assessment.types.ts";
import { cropCode, renderFindings, validateFindings, type Findings } from "./assessment.policy.ts";
import { consentVersion } from "./types.ts";
type Row = InstanceType<typeof CropHealthAssessment>;
type Result = ReturnType<typeof renderFindings>;
const scope = (owner: string, id?: string) => ({ owner, ...(id ? { _id: id } : {}), expiresAt: { $gt: new Date() } });
export function createAssessmentService(auth: AuthConfig, deps: CropHealthDependencies) {
  const c = deps.config, provider = deps.assessmentProvider, images = createCropHealthService(auth, deps), selector = createContextService(deps.context);
  if (auth.production && provider?.kind === "test") throw Error("Test crop assessment providers are forbidden in production");
  const available = () => Boolean(c.storageKey && provider?.kind === "test" && !auth.production);
  let active = 0;
  const aad = (owner: string, id: string) => `crop-health-assessment:${owner}:${id}`;
  const fingerprint = (input: AssessmentInput) => createHmac("sha256", c.storageKey).update(JSON.stringify({ imageIds: input.imageIds, language: input.language, context: input.context ?? null, consentVersion: input.consentVersion })).digest("hex");
  function decode(row: Row, owner: string): Result { try { return JSON.parse(decrypt(row.resultCiphertext!, c.storageKey, aad(owner, row.id))) as Result; } catch { throw new AppError("CROP_HEALTH_STORAGE_UNAVAILABLE"); } }
  async function evidence(owner: string, ids: string[]) {
    const records = await Promise.all(ids.map((id) => images.evidence(owner, id))), first = records[0]!.cropDetails;
    for (const row of records) {
      const current = row.cropDetails;
      if ((cropCode(current.cropName) ?? current.cropName.toLowerCase()) !== (cropCode(first.cropName) ?? first.cropName.toLowerCase()) || ["farmId", "parcelId", "cropCycleId"].some((key) => current[key as "farmId"] !== first[key as "farmId"]) || (first.growthStage && current.growthStage && first.growthStage !== current.growthStage) || (first.variety && current.variety && first.variety !== current.variety)) throw new AppError("CROP_HEALTH_EVIDENCE_CONFLICT");
      if (current.cropCycleId) { const cycle = await CropCycle.findOne({ _id: current.cropCycleId, owner, farmId: current.farmId, parcelId: current.parcelId, archived: false }).select("crop").maxTimeMS(2000).lean().exec(); if (!cycle || (cropCode(current.cropName) && cycle.crop !== cropCode(current.cropName))) throw new AppError("CROP_HEALTH_EVIDENCE_CONFLICT"); }
    }
    return records;
  }
  async function selectedContext(owner: string, input: AssessmentInput, records: Awaited<ReturnType<typeof evidence>>, supported: boolean, signal: AbortSignal): Promise<ContextEvidence> {
    const request = input.context; if (!request) return { status: "NOT_REQUESTED", snapshot: null };
    const source = records[0]!.cropDetails;
    if ((source.farmId && request.farmId && source.farmId !== request.farmId) || (source.parcelId && request.parcelId && source.parcelId !== request.parcelId)) throw new AppError("CROP_HEALTH_EVIDENCE_CONFLICT");
    const farmId = source.farmId ?? request.farmId, parcelId = source.parcelId ?? request.parcelId;
    if (farmId && !(await Farm.exists({ _id: farmId, userId: owner, status: "ACTIVE" }).maxTimeMS(2000))) throw new AppError("CROP_HEALTH_REFERENCE_NOT_FOUND");
    if (parcelId && !(await LandParcel.exists({ _id: parcelId, farmId, status: "ACTIVE" }).maxTimeMS(2000))) throw new AppError("CROP_HEALTH_REFERENCE_NOT_FOUND");
    if (!supported) return { status: "NOT_SELECTED_UNSUPPORTED_CROP", snapshot: null };
    const warnings = !farmId ? ["FARM_SELECTION_REQUIRED"] : !parcelId && request.categories.some((cat) => cat !== "WEATHER") ? ["PARCEL_SELECTION_REQUIRED"] : [];
    const categories = farmId ? request.categories.filter((cat) => cat === "WEATHER" || Boolean(parcelId)) : [];
    const snapshot = await selector.select(owner, "summary", input.language, { consent: true, consentVersion: saathiContextVersion, categories, farmId, parcelId, weatherConsent: request.weatherConsent }, c.contextTokens, signal);
    snapshot.consent.categories = request.categories;
    snapshot.scope = { farmId: farmId ?? null, parcelId: parcelId ?? null };
    for (const cat of request.categories) if (!categories.includes(cat)) snapshot.gaps.push({ category: cat, reason: "MISSING" });
    snapshot.facts = snapshot.facts.filter((f) => f.category !== "CROPS" || (cropCode(String(f.values.crop ?? "")) === cropCode(source.cropName) && (!source.cropCycleId || f.citation.id === source.cropCycleId)));
    snapshot.references = snapshot.references.filter((r) => r.kind === "farm" || (r.kind === "parcel" && r.id === parcelId) || snapshot.facts.some((f) => f.citation.kind === r.kind && f.citation.id === r.id));
    if (request.categories.includes("CROPS") && !snapshot.facts.some((f) => f.category === "CROPS") && !snapshot.gaps.some((g) => g.category === "CROPS")) snapshot.gaps.push({ category: "CROPS", reason: "MISSING" });
    return { status: "SELECTED", snapshot, warnings };
  }
  async function current(owner: string, row: Row, result?: Result) {
    if (await CropHealthImage.countDocuments({ owner, _id: { $in: row.imageIds }, expiresAt: { $gt: new Date() } }).maxTimeMS(2000) !== row.imageIds.length) throw new AppError("CROP_HEALTH_EVIDENCE_CHANGED");
    await evidence(owner, row.imageIds.map(String));
    if (result?.context.snapshot) { try { await confirmContext(owner, result.context.snapshot); } catch (error) { if (error instanceof AppError && error.code === "SAATHI_CONTEXT_CHANGED") throw new AppError("CROP_HEALTH_EVIDENCE_CHANGED"); throw error; } }
  }
  const metadata = (r: Row) => ({ id: r.id as string, imageIds: r.imageIds.map(String), requestId: r.requestId, language: r.language, state: r.state, errorCode: r.errorCode, createdAt: r.createdAt, expiresAt: r.expiresAt, consentAt: r.consentAt, contextConsent: { version: r.contextConsentVersion, categories: r.contextCategories, weatherProcessing: r.weatherConsent }, usage: r.inputTokens !== null && r.outputTokens !== null ? { inputTokens: r.inputTokens, outputTokens: r.outputTokens } : null });
  async function read(owner: string, id: string) {
    images.requireStorage(); const row = await CropHealthAssessment.findOne(scope(owner, id)).select("+resultCiphertext +leaseUntil").maxTimeMS(2000).exec(); if (!row) throw new AppError("CROP_HEALTH_NOT_FOUND");
    const result = row.resultCiphertext ? decode(row, owner) : null;
    try { await current(owner, row, result ?? undefined); }
    catch (error) { if (!(error instanceof AppError) || !["CROP_HEALTH_NOT_FOUND", "CROP_HEALTH_REFERENCE_NOT_FOUND", "CROP_HEALTH_EVIDENCE_CONFLICT", "CROP_HEALTH_EVIDENCE_CHANGED"].includes(error.code)) throw error; return { ...metadata(row), result: null, evidenceAvailable: false, needsReassessment: true, evidenceCode: "CROP_HEALTH_EVIDENCE_CHANGED" }; }
    const interrupted = row.state === "PROCESSING" && (!row.leaseUntil || row.leaseUntil.getTime() <= Date.now());
    return { ...metadata(row), result, evidenceAvailable: true, needsReassessment: interrupted || row.state === "FAILED", ...(interrupted ? { evidenceCode: "CROP_HEALTH_TIMEOUT" } : {}) };
  }
  return {
    available, read,
    // Internal, code-only evidence for Twin. No diagnosis text, context facts or image bytes leave this boundary.
    async recordedObservations(owner: string, id: string, session: ClientSession) {
      images.requireStorage();
      const row = await CropHealthAssessment.findOne({ ...scope(owner, id), state: "COMPLETED" }).select("+resultCiphertext").session(session).maxTimeMS(2000);
      if (!row || !row.resultCiphertext) return [];
      const result = decode(row, owner); await current(owner, row, result);
      const output = [];
      for (let index = 0; index < result.images.length; index++) {
        const item = result.images[index]!;
        if (!("visibleSymptoms" in item)) continue;
        const validated = validateObservation({ language: row.language, imageQuality: item.imageQuality, visibleSymptoms: item.visibleSymptoms, limitations: item.limitations }, row.language);
        const imageId = String(row.imageIds[item.imageIndex]);
        if (!row.imageIds[item.imageIndex]) throw new AppError("CROP_HEALTH_EVIDENCE_CHANGED");
        const evidence = await images.evidence(owner, imageId, session);
        output.push({ assessmentId: id, imageId, parcelId: evidence.cropDetails.parcelId ?? null, cropCycleId: evidence.cropDetails.cropCycleId ?? null, recordedAt: row.updatedAt.toISOString(), expiresAt: row.expiresAt.toISOString(), imageQuality: validated.imageQuality, symptoms: validated.visibleSymptoms, limitations: [...validated.limitations, "IMAGE_CAPTURE_TIME_UNVERIFIED"] });
      }
      return output;
    },
    async list(owner: string, page: number) { images.requireStorage(); const [items, total] = await Promise.all([CropHealthAssessment.find(scope(owner)).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20).maxTimeMS(2000).exec(), CropHealthAssessment.countDocuments(scope(owner)).maxTimeMS(2000)]); return { items: items.map(metadata), total, page, pageSize: 20 }; },
    async remove(owner: string, id: string) { await transaction(owner, async (session) => { await CropHealthAssessment.deleteOne({ owner, _id: id }).session(session); }); },
    async assess(owner: string, input: AssessmentInput, confirm: () => Promise<void>) {
      images.requireStorage(); const hash = fingerprint(input);
      const previous = await CropHealthAssessment.findOne({ owner, requestId: input.requestId }).select("+fingerprint").maxTimeMS(2000).exec();
      if (previous) { if (previous.fingerprint !== hash || previous.state !== "COMPLETED" || previous.expiresAt.getTime() <= Date.now()) throw new AppError("CROP_HEALTH_CONFLICT"); const saved = await read(owner, previous.id); if (!saved.evidenceAvailable) throw new AppError("CROP_HEALTH_EVIDENCE_CHANGED"); return { ...saved, replayed: true }; }
      if (active >= c.maxConcurrent) throw new AppError("CROP_HEALTH_BUSY", 5); active++;
      let recordId: string | undefined, lease: string | undefined;
      const measured: { usage: Usage } = { usage: null };
      try {
        await limit(auth, "crop-health-analysis", owner, c.analysesPerHour);
        const records = await evidence(owner, input.imageIds), crop = cropCode(records[0]!.cropDetails.cropName), stage = records[0]!.cropDetails.growthStage, growthStage = stage && stage !== "UNKNOWN" ? stage : null;
        if (crop && !available()) throw new AppError("CROP_HEALTH_ANALYSIS_UNAVAILABLE");
        await confirm();
        const row = await transaction(owner, async (session) => {
          await confirm(); await evidence(owner, input.imageIds);
          await CropHealthAssessment.updateMany({ owner, state: "PROCESSING", leaseUntil: { $lte: new Date() } }, { $set: { state: "FAILED", errorCode: "CROP_HEALTH_TIMEOUT", lease: null, leaseUntil: null } }).session(session);
          if (await CropHealthAssessment.exists({ owner, requestId: input.requestId }).session(session)) throw new AppError("CROP_HEALTH_CONFLICT");
          if (await CropHealthAssessment.exists({ owner, fingerprint: hash, state: "PROCESSING" }).session(session)) throw new AppError("CROP_HEALTH_BUSY", 5);
          if (await CropHealthAssessment.countDocuments(scope(owner)).session(session) >= c.maxAssessments) throw new AppError("CROP_HEALTH_STORAGE_LIMIT");
          const created = new CropHealthAssessment({ owner, requestId: input.requestId, fingerprint: hash, imageIds: input.imageIds, language: input.language, consentVersion, contextConsentVersion: input.context?.consentVersion ?? null, contextCategories: input.context?.categories ?? [], weatherConsent: input.context?.weatherConsent ?? false, consentAt: new Date(), expiresAt: new Date(Math.min(...records.map((r) => r.expiresAt.getTime()), Date.now() + c.retentionDays * 86400000)), state: "PROCESSING", lease: randomUUID(), leaseUntil: new Date(Date.now() + c.timeoutMs + 5000) });
          await created.save({ session }); return created;
        });
        recordId = row.id; lease = row.lease!;
        const result = await bounded(async (signal) => {
          const context = await selectedContext(owner, input, records, Boolean(crop), signal);
          if (!crop) { const abstain: Findings = { language: input.language, findingState: "INSUFFICIENT_EVIDENCE", images: records.map((_r, imageIndex) => ({ imageIndex, language: input.language, imageQuality: "UNASSESSABLE", visibleSymptoms: [], limitations: ["INSUFFICIENT_CONTEXT"] })), possibleCauses: [], followUpCodes: ["CROP_AND_VARIETY", "EXPERT_REVIEW"] }; return renderFindings(abstain, context, growthStage, true); }
          const buffers = await Promise.all(input.imageIds.map((id) => images.image(owner, id)));
          if (new Set(buffers.map((b) => createHash("sha256").update(b).digest("hex"))).size !== buffers.length) throw new AppError("CROP_HEALTH_EVIDENCE_CONFLICT");
          await confirm(); await current(owner, row);
          if (context.snapshot) await confirmContext(owner, context.snapshot);
          const fresh = await CropHealthAssessment.exists({ ...scope(owner, row.id), lease, state: "PROCESSING", leaseUntil: { $gt: new Date() } }).maxTimeMS(2000); if (!fresh) throw new AppError("CROP_HEALTH_EVIDENCE_CHANGED");
          signal.throwIfAborted();
          const generated = await provider!.assess({ images: buffers, language: input.language, crop: { code: crop, growthStage, source: "FARMER_REPORTED" }, facts: context.snapshot?.facts.map((f) => ({ id: f.id, category: f.category, text: f.text, asOf: f.asOf, validUntil: f.validUntil })) ?? [], signal });
          measured.usage = generated.usage === null ? null : readUsage({ input_tokens: generated.usage.inputTokens, output_tokens: generated.usage.outputTokens });
          return renderFindings(validateFindings(generated.output, input.language, buffers.length, crop, context.snapshot?.facts.map((f) => ({ id: f.id, category: f.category })) ?? []), context, growthStage);
        }, c.timeoutMs);
        await confirm();
        await transaction(owner, async (session) => {
          await confirm(); await current(owner, row, result);
          const updated = await CropHealthAssessment.updateOne({ ...scope(owner, row.id), lease, state: "PROCESSING", leaseUntil: { $gt: new Date() } }, { $set: { state: "COMPLETED", lease: null, leaseUntil: null, resultCiphertext: encrypt(JSON.stringify(result), c.storageKey, aad(owner, row.id)), inputTokens: measured.usage?.inputTokens ?? null, outputTokens: measured.usage?.outputTokens ?? null } }).session(session);
          if (!updated.matchedCount) throw new AppError("CROP_HEALTH_EVIDENCE_CHANGED");
        });
        return { ...await read(owner, row.id), replayed: false, promptVersion: assessmentVersion };
      } catch (error) {
        const e = error instanceof mongoose.Error || error instanceof mongoose.mongo.MongoError ? databaseError(error) : error;
        const code = e instanceof AppError ? e.code === "RAG_PROVIDER_TIMEOUT" ? "CROP_HEALTH_TIMEOUT" : e.code === "SAATHI_INVALID_RESPONSE" ? "CROP_HEALTH_UNSAFE_RESPONSE" : e.code === "SAATHI_CONTEXT_CHANGED" ? "CROP_HEALTH_EVIDENCE_CHANGED" : e.code : "CROP_HEALTH_PROVIDER_UNAVAILABLE";
        if (recordId && lease) await CropHealthAssessment.updateOne({ owner, _id: recordId, lease, state: "PROCESSING" }, { $set: { state: "FAILED", lease: null, leaseUntil: null, errorCode: code, inputTokens: measured.usage?.inputTokens ?? null, outputTokens: measured.usage?.outputTokens ?? null } }).catch(() => console.error("Crop assessment failure status could not be persisted"));
        throw new AppError(code, e instanceof AppError ? e.retryAfter : undefined);
      } finally { active--; }
    },
  };
}
