import { createDecipheriv, createHmac } from "node:crypto";
import express, { Router, type Request, type RequestHandler } from "express";
import { parse } from "cookie";
import { Types } from "mongoose";
import type { AdminAuthConfig } from "../../config/admin-auth.ts";
import type { AuthConfig } from "../../config/auth.ts";
import { requireDatabase } from "../../config/database.ts";
import { AppError } from "../../utils/errors.ts";
import { RetailerProfile } from "../onboarding/retailer.model.ts";
import {
  RetailerVerification,
  RetailerVerificationAudit,
} from "../onboarding/retailer-verification.model.ts";
import { UserModel } from "../users/user.model.ts";
import { auditAdminDenial, authenticateAdmin, recordAdminAudit, type AdminIdentity } from "./admin.service.ts";

declare module "express-serve-static-core" {
  interface Request { adminIdentity?: AdminIdentity }
}

const cookies = (req: Request) => parse(req.headers.cookie ?? "");
const statuses = ["PENDING", "NEEDS_RESUBMISSION", "REJECTED", "VERIFIED"];

function decrypt(cipherText: Uint8Array, iv: Uint8Array, authTag: Uint8Array, key: Buffer) {
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv));
  decipher.setAuthTag(Buffer.from(authTag));
  return Buffer.concat([decipher.update(Buffer.from(cipherText)), decipher.final()]);
}

function storedBuffer(value: unknown) {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (
    value &&
    typeof value === "object" &&
    "value" in value &&
    typeof (value as { value?: unknown }).value === "function"
  ) {
    const binary = value as { value: (asRaw?: boolean) => unknown };
    const raw = binary.value(true);
    if (Buffer.isBuffer(raw)) return raw;
    if (raw instanceof Uint8Array) return Buffer.from(raw);
    if (typeof raw === "string") return Buffer.from(raw, "base64");
  }
  if (value && typeof value === "object" && "buffer" in value) {
    const binary = value as { buffer: Uint8Array | ArrayBuffer; position?: number; length?: number };
    const backing = binary.buffer instanceof ArrayBuffer ? Buffer.from(binary.buffer) : Buffer.from(binary.buffer);
    const start = binary.position ?? 0;
    const length = binary.length ?? backing.length - start;
    return backing.subarray(start, start + length);
  }
  return Buffer.from(value as Uint8Array);
}

export function adminRetailerVerificationRoutes(origin: string, auth: AuthConfig, config: AdminAuthConfig) {
  const router = Router();
  router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  router.use(express.json({ limit: "16kb", inflate: false }));
  router.use(async (_req, _res, next) => { await requireDatabase(); next(); });
  const requireAdmin: RequestHandler = async (req, _res, next) => {
    try { req.adminIdentity = await authenticateAdmin(config, cookies(req).kr_admin_access); next(); }
    catch (error) {
      if (error instanceof AppError && (error.status === 401 || error.status === 403))
        await auditAdminDenial(config, req.ip ?? "unknown");
      throw error;
    }
  };
  router.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      if (req.get("origin") !== origin || req.get("X-Krishiora-CSRF") !== "1")
        throw new AppError("CSRF_REJECTED");
    }
    next();
  });
  router.use(requireAdmin);

  router.get("/retailer-verifications", async (req, res) => {
    const status = typeof req.query.status === "string" && statuses.includes(req.query.status) ? req.query.status : "PENDING";
    const search = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
    const page = Math.max(1, Number.parseInt(String(req.query.page ?? "1"), 10) || 1);
    const filter: Record<string, unknown> = { status };
    if (search) {
      const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ legalName: re }, { registrationNumber: re }, { gstNumber: re }];
    }
    const [rows, total] = await Promise.all([
      RetailerVerification.find(filter).sort({ submittedAt: -1 }).skip((page - 1) * 50).limit(50).lean().exec(),
      RetailerVerification.countDocuments(filter).exec(),
    ]);
    const ids = rows.map((row) => row.userId);
    const [users, profiles] = await Promise.all([
      UserModel.find({ _id: { $in: ids } }).select("_id fullName phoneNumber").lean().exec(),
      RetailerProfile.find({ userId: { $in: ids } }).select("userId ownerName shopName state district villageCity").lean().exec(),
    ]);
    const userById = new Map(users.map((u) => [String(u._id), u]));
    const profileById = new Map(profiles.map((p) => [String(p.userId), p]));
    res.json({
      items: rows.map((row) => ({
        id: String(row._id),
        userId: String(row.userId),
        status: row.status,
        legalName: row.legalName,
        registrationNumber: row.registrationNumber,
        gstNumber: row.gstNumber,
        submittedAt: row.submittedAt,
        reviewVersion: row.reviewVersion,
        account: userById.get(String(row.userId)),
        profile: profileById.get(String(row.userId)),
        licences: row.licences,
        documents: (row.documents ?? []).map((document) => ({
          id: String(document._id),
          kind: document.kind,
          filename: document.originalName,
          mimeType: document.mimeType,
          size: document.size,
        })),
        reviewNote: row.reviewNote,
        statusHistory: row.statusHistory,
      })),
      page,
      total,
    });
  });

  router.get("/retailer-verifications/:id/documents/:documentId", async (req, res) => {
    if (!Types.ObjectId.isValid(req.params.id) || !Types.ObjectId.isValid(req.params.documentId))
      throw new AppError("RETAILER_VERIFICATION_DOCUMENT_NOT_FOUND");
    const verification = await RetailerVerification.findById(req.params.id).lean().exec();
    if (!verification) throw new AppError("RETAILER_VERIFICATION_DOCUMENT_NOT_FOUND");
    if (req.adminIdentity!.id === String(verification.userId))
      throw new AppError("RETAILER_VERIFICATION_DOCUMENT_NOT_FOUND");
    const document = (verification.documents ?? []).find((item) => String(item._id) === req.params.documentId);
    if (!document) throw new AppError("RETAILER_VERIFICATION_DOCUMENT_NOT_FOUND");
    const key = createHmac("sha256", auth.signing).update("krishiora:retailer-document:v1").digest();
    let buffer: Buffer;
    try {
      buffer = decrypt(
        storedBuffer(document.cipherText),
        storedBuffer(document.iv),
        storedBuffer(document.authTag),
        key,
      );
    } catch {
      throw new AppError("RETAILER_VERIFICATION_DOCUMENT_NOT_FOUND");
    }
    await RetailerVerificationAudit.create({
      userId: verification.userId,
      actorId: new Types.ObjectId(req.adminIdentity!.id),
      event: "RETAILER_VERIFICATION_DOCUMENT_PREVIEWED",
    });
    await recordAdminAudit(config, "ADMIN_RETAILER_DOCUMENT_PREVIEWED", req.adminIdentity!.id, req.ip ?? "unknown");
    res.set({
      "Content-Type": document.mimeType,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    });
    res.send(buffer);
  });

  router.post("/retailer-verifications/:id/decision", async (req, res) => {
    if (!Types.ObjectId.isValid(req.params.id)) throw new AppError("RETAILER_VERIFICATION_CONFLICT");
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        Object.keys(body).some((key) => !["decision", "reason", "reviewVersion"].includes(key)))
      throw new AppError("VALIDATION_FAILED");
    const decision = body.decision;
    if (!["APPROVE", "REJECT", "REQUEST_CORRECTIONS"].includes(decision))
      throw new AppError("VALIDATION_FAILED");
    if (!Number.isSafeInteger(body.reviewVersion) || body.reviewVersion < 0)
      throw new AppError("VALIDATION_FAILED");
    const reason = typeof body.reason === "string" ? body.reason.normalize().trim() : "";
    if (["REJECT", "REQUEST_CORRECTIONS"].includes(decision) && (reason.length < 5 || reason.length > 500))
      throw new AppError("VALIDATION_FAILED");
    if (reason.length > 500) throw new AppError("VALIDATION_FAILED");
    const verification = await RetailerVerification.findById(req.params.id).lean().exec();
    if (!verification) throw new AppError("RETAILER_VERIFICATION_DOCUMENT_NOT_FOUND");
    if (req.adminIdentity!.id === String(verification.userId))
      throw new AppError("RETAILER_VERIFICATION_CONFLICT");
    if (verification.status !== "PENDING" || verification.reviewVersion !== body.reviewVersion)
      throw new AppError("RETAILER_VERIFICATION_CONFLICT");
    const status = decision === "APPROVE" ? "VERIFIED" : decision === "REJECT" ? "REJECTED" : "NEEDS_RESUBMISSION";
    const now = new Date();
    const result = await RetailerVerification.updateOne(
      { _id: verification._id, status: "PENDING", reviewVersion: body.reviewVersion },
      {
        $set: { status, reviewNote: reason || null, reviewedAt: now, reviewVersion: body.reviewVersion + 1 },
        $push: {
          statusHistory: {
            status,
            at: now,
            note: reason || null,
            actorId: new Types.ObjectId(req.adminIdentity!.id),
            reviewVersion: body.reviewVersion + 1,
          },
        },
      },
      { runValidators: true },
    ).exec();
    if (result.modifiedCount !== 1) throw new AppError("RETAILER_VERIFICATION_CONFLICT");
    await RetailerProfile.updateOne(
      { userId: verification.userId },
      { $set: { businessVerificationStatus: status } },
    ).exec();
    const event = decision === "APPROVE"
      ? "RETAILER_VERIFICATION_APPROVED"
      : decision === "REJECT"
        ? "RETAILER_VERIFICATION_REJECTED"
        : "RETAILER_VERIFICATION_CORRECTIONS_REQUESTED";
    await RetailerVerificationAudit.create({
      userId: verification.userId,
      actorId: new Types.ObjectId(req.adminIdentity!.id),
      event,
    });
    await recordAdminAudit(config, "ADMIN_" + event, req.adminIdentity!.id, req.ip ?? "unknown");
    res.json({ status, reviewVersion: body.reviewVersion + 1 });
  });
  return router;
}
