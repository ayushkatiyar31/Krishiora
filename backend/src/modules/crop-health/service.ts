import { createHmac, randomUUID } from "node:crypto";
import mongoose, { Types, type ClientSession } from "mongoose";
import type { AuthConfig } from "../../config/auth.ts";
import type { CropHealthConfig } from "../../config/crop-health.ts";
import { AppError, databaseError } from "../../utils/errors.ts";
import { limit } from "../auth/security.ts";
import { Farm, LandParcel } from "../farms/farm.model.ts";
import { CropCycle } from "../farms/crop.model.ts";
import { transaction } from "../farms/farm.repository.ts";
import { encrypt, decrypt } from "../saathi/privacy.ts";
import { readUsage } from "../saathi/provider.ts";
import type { Usage } from "../saathi/types.ts";
import { bounded } from "../rag/bounded.ts";
import { CropHealthImage } from "./model.ts";
import { CropHealthAssessment } from "./assessment.model.ts";
import type { AssessmentProvider } from "./assessment.types.ts";
import type { ContextDependencies } from "../saathi/context/service.ts";
import type { RagRuntime } from "../rag/runtime.ts";
import type { LlmProvider } from "../saathi/types.ts";
import { consentVersion, promptVersion, type CropDetails, type VisionProvider } from "./types.ts";
import { cleanImage, type upload } from "./validation.ts";
import { validateObservation, renderObservation } from "./prompts.ts";
export type CropHealthDependencies = { config: CropHealthConfig; provider?: VisionProvider; assessmentProvider?: AssessmentProvider; context?: ContextDependencies; guidance?: { rag: RagRuntime; provider?: LlmProvider } };
const scope = (owner: string, id?: string) => ({ owner, ...(id ? { _id: id } : {}), expiresAt: { $gt: new Date() } });
type ImageRow = InstanceType<typeof CropHealthImage>;
export function createCropHealthService(auth: AuthConfig, deps: CropHealthDependencies) {
  if (auth.production && deps.provider?.kind === "test") throw Error("Test crop image providers are forbidden in production");
  const c = deps.config;
  let active = 0, decoding = 0;
  const available = () => Boolean(c.storageKey && deps.provider?.kind === "test" && !auth.production);
  const requireStorage = () => { if (!c.storageKey) throw new AppError("CROP_HEALTH_UNAVAILABLE"); };
  const context = (owner: string, id: string, kind: string) => `crop-health:${owner}:${id}:${kind}`;
  function decode<T>(value: string, owner: string, id: string, kind: string): T { try { return JSON.parse(decrypt(value, c.storageKey, context(owner, id, kind))) as T; } catch { throw new AppError("CROP_HEALTH_STORAGE_UNAVAILABLE"); } }
  const encode = (value: unknown, owner: string, id: string, kind: string) => encrypt(JSON.stringify(value), c.storageKey, context(owner, id, kind));
  const details = (row: ImageRow, owner: string) => decode<CropDetails>(row.detailsCiphertext, owner, row.id, "details");
  function view(row: ImageRow, owner: string) { return { id: row.id as string, language: row.language, cropDetails: details(row, owner), width: row.width, height: row.height, bytes: row.bytes, contentType: "image/jpeg", status: row.status, consentVersion: row.consentVersion, consentAt: row.consentAt, expiresAt: row.expiresAt, createdAt: row.createdAt, analysis: row.resultCiphertext ? decode<ReturnType<typeof renderObservation>>(row.resultCiphertext, owner, row.id, "result") : null, analysisHistory: row.operations.map((op) => ({ requestId: op.requestId, status: op.status, consentAt: op.consentAt, completedAt: op.completedAt, errorCode: op.errorCode, usage: op.inputTokens !== null && op.outputTokens !== null ? { inputTokens: op.inputTokens, outputTokens: op.outputTokens } : null })) }; }
  async function references(owner: string, data: CropDetails, session: ClientSession | null = null) {
    if (data.farmId && !(await Farm.exists({ _id: data.farmId, userId: owner, status: "ACTIVE" }).session(session).maxTimeMS(2000))) throw new AppError("CROP_HEALTH_REFERENCE_NOT_FOUND");
    if (data.parcelId && !(await LandParcel.exists({ _id: data.parcelId, farmId: data.farmId, status: "ACTIVE" }).session(session).maxTimeMS(2000))) throw new AppError("CROP_HEALTH_REFERENCE_NOT_FOUND");
    if (data.cropCycleId && !(await CropCycle.exists({ _id: data.cropCycleId, owner, farmId: data.farmId, parcelId: data.parcelId, archived: false }).session(session).maxTimeMS(2000))) throw new AppError("CROP_HEALTH_REFERENCE_NOT_FOUND");
  }
  async function find(owner: string, id: string, session: ClientSession | null = null) { const row = await CropHealthImage.findOne(scope(owner, id)).select("+detailsCiphertext +resultCiphertext +lease +leaseUntil").session(session).maxTimeMS(2000).exec(); if (!row) throw new AppError("CROP_HEALTH_NOT_FOUND"); return row; }
  async function readImage(owner: string, id: string) { requireStorage(); const row = await CropHealthImage.findOne(scope(owner, id)).select("+imageCiphertext").maxTimeMS(2000).exec(); if (!row) throw new AppError("CROP_HEALTH_NOT_FOUND"); return Buffer.from(decode<string>(row.imageCiphertext, owner, id, "image"), "base64"); }
  return {
    available, requireStorage,
    async evidence(owner: string, id: string, session: ClientSession | null = null) { requireStorage(); const row = await CropHealthImage.findOne(scope(owner, id)).select("+detailsCiphertext").session(session).maxTimeMS(2000).exec(); if (!row) throw new AppError("CROP_HEALTH_NOT_FOUND"); const data = details(row, owner); await references(owner, data, session); return { id: row.id as string, cropDetails: data, expiresAt: row.expiresAt }; },
    async upload(owner: string, input: ReturnType<typeof upload>, confirm: () => Promise<void>) {
      requireStorage();
      // Keep native decoder admission until it settles, even if the HTTP client disconnects.
      if (decoding >= c.maxConcurrent) throw new AppError("CROP_HEALTH_BUSY", 5);
      decoding++;
      let image: Awaited<ReturnType<typeof cleanImage>>;
      try { image = await cleanImage(input.image); } finally { decoding--; }
      const fingerprint = createHmac("sha256", c.storageKey).update(JSON.stringify({ language: input.language, cropDetails: input.cropDetails })).update(image.bytes).digest("hex");
      await confirm();
      return transaction(owner, async (session) => {
        await confirm(); await references(owner, input.cropDetails, session);
        const previous = await CropHealthImage.findOne({ owner, uploadRequestId: input.requestId }).select("+fingerprint +detailsCiphertext +resultCiphertext").session(session).exec();
        if (previous) { if (previous.expiresAt.getTime() <= Date.now() || previous.fingerprint !== fingerprint) throw new AppError("CROP_HEALTH_CONFLICT"); return { ...view(previous, owner), replayed: true }; }
        if (await CropHealthImage.countDocuments(scope(owner)).session(session) >= c.maxImages) throw new AppError("CROP_HEALTH_STORAGE_LIMIT");
        const id = new Types.ObjectId(), now = new Date();
        const row = new CropHealthImage({ _id: id, owner, uploadRequestId: input.requestId, fingerprint, language: input.language, consentVersion, consentAt: now, expiresAt: new Date(now.getTime() + c.retentionDays * 86400000), width: image.width, height: image.height, bytes: image.bytes.length, imageCiphertext: encode(image.bytes.toString("base64"), owner, String(id), "image"), detailsCiphertext: encode(input.cropDetails, owner, String(id), "details") });
        await row.save({ session }); return { ...view(row, owner), replayed: false };
      });
    },
    async read(owner: string, id: string) { requireStorage(); return view(await find(owner, id), owner); },
    async list(owner: string, page: number) { requireStorage(); const [items, total] = await Promise.all([CropHealthImage.find(scope(owner)).select("+detailsCiphertext +resultCiphertext").sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20).maxTimeMS(2000).exec(), CropHealthImage.countDocuments(scope(owner)).maxTimeMS(2000)]); return { items: items.map((r) => view(r, owner)), total, page, pageSize: 20 }; },
    image: readImage,
    async remove(owner: string, id: string) { await transaction(owner, async (session) => { await CropHealthAssessment.deleteMany({ owner, imageIds: id }).session(session); await CropHealthImage.deleteOne({ owner, _id: id }).session(session); }); },
    async analyze(owner: string, id: string, requestId: string, confirm: () => Promise<void>) {
      requireStorage();
      const initial = await find(owner, id);
      if (initial.status === "COMPLETED" && initial.operations.at(-1)?.requestId === requestId) return { ...view(initial, owner), replayed: true };
      // No operator flag can enable unvalidated external analysis in this release.
      if (!available()) throw new AppError("CROP_HEALTH_ANALYSIS_UNAVAILABLE");
      if (active >= c.maxConcurrent) throw new AppError("CROP_HEALTH_BUSY", 5);
      active++;
      let lease: string | undefined;
      const measured: { usage: Usage } = { usage: null };
      try {
        await limit(auth, "crop-health-analysis", owner, c.analysesPerHour);
        const acquired = await transaction(owner, async (session) => {
          await confirm(); const row = await find(owner, id, session); await references(owner, details(row, owner), session);
          if (row.status === "COMPLETED" || row.operations.some((o) => o.requestId === requestId)) throw new AppError("CROP_HEALTH_CONFLICT");
          if (row.status === "PROCESSING" && row.leaseUntil && row.leaseUntil.getTime() > Date.now()) throw new AppError("CROP_HEALTH_BUSY", 5);
          if (row.operations.length >= 3) throw new AppError("CROP_HEALTH_ATTEMPTS_EXCEEDED", 3600);
          const previous = row.operations.at(-1); if (previous?.status === "PROCESSING") { previous.status = "FAILED"; previous.errorCode = "CROP_HEALTH_TIMEOUT"; previous.completedAt = new Date(); }
          row.lease = randomUUID(); row.leaseUntil = new Date(Date.now() + c.timeoutMs + 5000); row.status = "PROCESSING";
          row.operations.push({ requestId, status: "PROCESSING", consentVersion, consentAt: new Date() });
          await row.save({ session }); return row;
        });
        lease = acquired.lease!;
        const result = await bounded(async (signal) => {
          await confirm(); const row = await find(owner, id); if (row.lease !== lease || !row.leaseUntil || row.leaseUntil.getTime() <= Date.now()) throw new AppError("CROP_HEALTH_CONFLICT");
          await references(owner, details(row, owner));
          const bytes = await readImage(owner, id); signal.throwIfAborted();
          await confirm(); // No further private record details, names, GPS or history enter the provider request.
          const current = await find(owner, id); if (current.lease !== lease || !current.leaseUntil || current.leaseUntil.getTime() <= Date.now()) throw new AppError("CROP_HEALTH_CONFLICT");
          signal.throwIfAborted();
          const generated = await deps.provider!.analyze({ image: bytes, language: row.language, cropName: details(row, owner).cropName, signal });
          measured.usage = generated.usage === null ? null : readUsage({ input_tokens: generated.usage.inputTokens, output_tokens: generated.usage.outputTokens });
          return renderObservation(validateObservation(generated.output, row.language));
        }, c.timeoutMs);
        await confirm();
        return await transaction(owner, async (session) => {
          await confirm(); const row = await find(owner, id, session); await references(owner, details(row, owner), session);
          if (row.lease !== lease || row.status !== "PROCESSING" || !row.leaseUntil || row.leaseUntil.getTime() <= Date.now()) throw new AppError("CROP_HEALTH_CONFLICT");
          const op = row.operations.at(-1)!; op.status = "COMPLETED"; op.completedAt = new Date(); op.inputTokens = measured.usage?.inputTokens ?? null; op.outputTokens = measured.usage?.outputTokens ?? null;
          row.resultCiphertext = encode(result, owner, id, "result"); row.status = "COMPLETED"; row.lease = null; row.leaseUntil = null;
          await row.save({ session }); return { ...view(row, owner), replayed: false, promptVersion };
        });
      } catch (error) {
        const failure = error instanceof mongoose.Error || error instanceof mongoose.mongo.MongoError ? databaseError(error) : error;
        const code = failure instanceof AppError ? failure.code === "RAG_PROVIDER_TIMEOUT" ? "CROP_HEALTH_TIMEOUT" : failure.code === "SAATHI_INVALID_RESPONSE" ? "CROP_HEALTH_UNSAFE_RESPONSE" : failure.code : "CROP_HEALTH_PROVIDER_UNAVAILABLE";
        if (lease) await CropHealthImage.updateOne({ ...scope(owner, id), lease, status: "PROCESSING", "operations.requestId": requestId }, { $set: { status: "FAILED", lease: null, leaseUntil: null, "operations.$.status": "FAILED", "operations.$.completedAt": new Date(), "operations.$.errorCode": code, "operations.$.inputTokens": measured.usage?.inputTokens ?? null, "operations.$.outputTokens": measured.usage?.outputTokens ?? null } }).catch(() => { console.error("Crop image failure status could not be persisted"); });
        throw new AppError(code, failure instanceof AppError ? failure.retryAfter : undefined);
      } finally { active--; }
    },
  };
}
