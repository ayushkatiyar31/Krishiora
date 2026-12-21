import express from "express";
import { parse } from "cookie";
import type { AuthConfig } from "../../config/auth.ts";
import type { AdminAuthConfig } from "../../config/admin-auth.ts";
import { AppError } from "../../utils/errors.ts";
import { browserRouter } from "../auth/auth.routes.ts";
import { authenticateAdmin, recordAdminAudit } from "../admin/admin.service.ts";
import { limit } from "../auth/security.ts";
import { fields, id } from "../saathi/validation.ts";
import { KnowledgeDocument, KnowledgeHead, KnowledgeSource } from "./model.ts";
import { parseSource } from "./validation.ts";
import type { RagRuntime } from "./runtime.ts";
export function knowledgeAdminRoutes(origin: string, auth: AuthConfig, admin: AdminAuthConfig, runtime?: RagRuntime) {
  const router = browserRouter(origin, ["/sources", "/sources/:id/revoke", "/sources/:id/review", "/documents", "/documents/:id/withdraw"], ["/sources", "/documents"], [], true);
  router.use(async (req, _res, next) => { req.adminIdentity = await authenticateAdmin(admin, parse(req.headers.cookie ?? "").kr_admin_access); next(); });
  router.use(async (req, _res, next) => { await limit(auth, "rag-admin", req.adminIdentity!.id, 60); next(); });
  router.use(express.json({ limit: "1450kb", inflate: false }));
  router.use((req, _res, next) => { if (req.method === "POST") fields(req.query, []); next(); });
  router.use((_req, _res, next) => { if (!runtime) throw new AppError("RAG_UNAVAILABLE"); next(); });
  router.post("/sources", async (req, res) => {
    const source = parseSource(req.body, runtime!.config);
    await recordAdminAudit(admin, "RAG_SOURCE_APPROVAL", req.adminIdentity!.id, req.ip ?? "unknown");
    const created = await KnowledgeSource.create({ ...source, reviewedBy: req.adminIdentity!.id, reviewedAt: new Date() });
    res.status(201).json({ id: created.id, version: created.version });
  });
  router.post("/sources/:id/review", async (req, res) => {
    const raw = fields(req.body, ["host", "publisher", "authority", "permissionBasis", "permissionEvidenceUrl", "permissionReference", "rightsConfirmed", "aiProcessingApproved", "reviewExpiresAt", "version"]);
    const { version, ...values } = raw;
    if (!Number.isSafeInteger(version) || (version as number) < 1) throw new AppError("VALIDATION_FAILED");
    const data = parseSource(values, runtime!.config);
    await recordAdminAudit(admin, "RAG_SOURCE_REVIEW", req.adminIdentity!.id, req.ip ?? "unknown");
    const source = await KnowledgeSource.findOneAndUpdate({ _id: id(req.params.id), host: data.host, version: Number(version) }, { $set: { ...data, active: true, reviewedBy: req.adminIdentity!.id, reviewedAt: new Date() }, $inc: { version: 1 } }, { returnDocument: "after" });
    if (!source) throw new AppError("RAG_DOCUMENT_CONFLICT");
    res.json({ id: source.id, version: source.version, requiresReindex: true });
  });
  router.post("/sources/:id/revoke", async (req, res) => {
    fields(req.body ?? {}, []);
    await recordAdminAudit(admin, "RAG_SOURCE_REVOKE", req.adminIdentity!.id, req.ip ?? "unknown");
    await KnowledgeSource.updateOne({ _id: id(req.params.id), active: true }, { $set: { active: false }, $inc: { version: 1 } }); res.sendStatus(204);
  });
  router.get("/sources", async (req, res) => {
    fields(req.query, []);
    res.json({ items: await KnowledgeSource.find().select("-__v -reviewedBy").sort({ createdAt: -1 }).limit(100).lean().exec() });
  });
  router.post("/documents", async (req, res) => {
    await limit(auth, "rag-ingest", req.adminIdentity!.id, 10);
    await recordAdminAudit(admin, "RAG_DOCUMENT_INDEX_REQUEST", req.adminIdentity!.id, req.ip ?? "unknown");
    const result = await runtime!.index(req.body, req.adminIdentity!.id, async () => { await authenticateAdmin(admin, parse(req.headers.cookie ?? "").kr_admin_access); });
    res.status(result.duplicate ? 200 : 201).json(result);
  });
  router.post("/documents/:id/withdraw", async (req, res) => {
    fields(req.body ?? {}, []);
    await recordAdminAudit(admin, "RAG_DOCUMENT_WITHDRAW", req.adminIdentity!.id, req.ip ?? "unknown");
    const document = await KnowledgeDocument.findById(id(req.params.id)).exec();
    if (!document) throw new AppError("RAG_DOCUMENT_NOT_FOUND");
    await KnowledgeHead.updateOne({ _id: document.canonicalKey, activeVersion: document._id }, { $set: { active: false } }); res.sendStatus(204);
  });
  router.get("/documents", async (req, res) => {
    const query = fields(req.query, ["page"]);
    if (query.page !== undefined && (typeof query.page !== "string" || !/^[1-9]\d{0,3}$/.test(query.page))) throw new AppError("VALIDATION_FAILED");
    const page = Number(query.page ?? 1);
    const [items, total] = await Promise.all([KnowledgeDocument.find().select("title url language publishedAt revision status safety chunkCount sourceId embeddingTokens createdAt").sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20).lean().exec(), KnowledgeDocument.countDocuments()]);
    res.json({ items, total, page, pageSize: 20 });
  });
  return router;
}
