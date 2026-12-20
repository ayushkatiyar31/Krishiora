import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import express, { type RequestHandler } from "express";
import { Types } from "mongoose";
import type { AuthConfig } from "../../config/auth.ts";
import { AppError } from "../../utils/errors.ts";
import { requirePermission } from "../../middleware/authorization.ts";
import { permissions } from "../authorization/policy.ts";
import { browserRouter, requireAuth } from "../auth/auth.routes.ts";
import { limit } from "../auth/security.ts";
import {
  RetailerVerification,
  RetailerVerificationAudit,
} from "./retailer-verification.model.ts";
import { RetailerProfile } from "./retailer.model.ts";

const licenceTypes = ["PESTICIDE", "FERTILIZER", "SEEDS", "GENERAL", "OTHER"];
const documentKinds = ["BUSINESS_REGISTRATION", "LICENCE", "GST_CERTIFICATE", "OTHER"];
const allowedMimes = new Set(["application/pdf", "image/jpeg", "image/png"]);
type LeanDocument = {
  _id: { toString(): string };
  kind: string;
  originalName: string;
  mimeType: string;
  size: number;
  cipherText: Uint8Array;
  iv: Uint8Array;
  authTag: Uint8Array;
};

function text(value: unknown, max: number, required = true) {
  if (typeof value !== "string") {
    if (!required && (value === undefined || value === null)) return null;
    throw new AppError("INVALID_RETAILER_VERIFICATION");
  }
  const result = value.normalize().trim();
  if (!result && required) throw new AppError("INVALID_RETAILER_VERIFICATION");
  if (result.length > max || (result && !/^[\p{L}\p{M}\p{N} .,'’()&:/_-]+$/u.test(result)))
    throw new AppError("INVALID_RETAILER_VERIFICATION");
  return result || null;
}

function keyFor(config: AuthConfig) {
  return createHmac("sha256", config.signing).update("krishiora:retailer-document:v1").digest();
}

function encrypt(buffer: Buffer, key: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const cipherText = Buffer.concat([cipher.update(buffer), cipher.final()]);
  return { cipherText, iv, authTag: cipher.getAuthTag() };
}

function decrypt(cipherText: Buffer, iv: Buffer, authTag: Buffer, key: Buffer) {
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(cipherText), decipher.final()]);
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
    const backing = binary.buffer instanceof ArrayBuffer
      ? Buffer.from(binary.buffer)
      : Buffer.from(binary.buffer);
    const start = binary.position ?? 0;
    const length = binary.length ?? backing.length - start;
    return backing.subarray(start, start + length);
  }
  return Buffer.from(value as Uint8Array);
}

function magicMatches(buffer: Buffer, mimeType: string) {
  if (mimeType === "image/jpeg")
    return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === "image/png")
    return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return buffer.subarray(0, 5).toString("ascii") === "%PDF-" && buffer.length > 5;
}

function parseSubmission(body: unknown, key: Buffer) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new AppError("INVALID_RETAILER_VERIFICATION");
  const p = body as Record<string, unknown>;
  if (Object.keys(p).some((k) => !["legalName", "registrationNumber", "gstNumber", "licences", "documents"].includes(k)))
    throw new AppError("INVALID_RETAILER_VERIFICATION");
  const legalName = text(p.legalName, 120);
  const registrationNumber = text(p.registrationNumber, 64, false)?.toUpperCase() ?? null;
  const gstNumber = text(p.gstNumber, 15, false)?.toUpperCase() ?? null;
  if (gstNumber && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstNumber))
    throw new AppError("INVALID_RETAILER_VERIFICATION");
  if (!Array.isArray(p.licences) || p.licences.length > 10)
    throw new AppError("INVALID_RETAILER_VERIFICATION");
  const licences = p.licences.map((raw) => {
    if (!raw || typeof raw !== "object") throw new AppError("INVALID_RETAILER_VERIFICATION");
    const l = raw as Record<string, unknown>;
    if (Object.keys(l).some((k) => !["type", "number", "authority", "state", "expiry"].includes(k)))
      throw new AppError("INVALID_RETAILER_VERIFICATION");
    if (typeof l.type !== "string" || !licenceTypes.includes(l.type))
      throw new AppError("INVALID_RETAILER_VERIFICATION");
    if (typeof l.expiry !== "string" || !/^(\d{4})-(\d{2})-(\d{2})$/.test(l.expiry))
      throw new AppError("INVALID_RETAILER_VERIFICATION");
    return {
      type: l.type,
      number: text(l.number, 64),
      authority: text(l.authority, 120),
      state: text(l.state, 80),
      expiry: l.expiry,
    };
  });
  if (!Array.isArray(p.documents) || p.documents.length < 1 || p.documents.length > 10)
    throw new AppError("INVALID_RETAILER_VERIFICATION");
  const documents = p.documents.map((raw) => {
    if (!raw || typeof raw !== "object") throw new AppError("INVALID_RETAILER_VERIFICATION");
    const d = raw as Record<string, unknown>;
    if (Object.keys(d).some((k) => !["kind", "filename", "mimeType", "data"].includes(k)))
      throw new AppError("INVALID_RETAILER_VERIFICATION");
    if (typeof d.kind !== "string" || !documentKinds.includes(d.kind) ||
        typeof d.filename !== "string" || d.filename.length > 180 ||
        typeof d.mimeType !== "string" || !allowedMimes.has(d.mimeType) ||
        typeof d.data !== "string")
      throw new AppError("INVALID_RETAILER_VERIFICATION");
    let buffer: Buffer;
    try {
      buffer = Buffer.from(d.data, "base64");
      if (buffer.toString("base64").replace(/=+$/, "") !== d.data.replace(/=+$/, "") ||
          d.data.length > 6_700_000)
        throw new Error();
    } catch {
      throw new AppError("INVALID_RETAILER_VERIFICATION");
    }
    if (!buffer.length || buffer.length > 5_000_000 || !magicMatches(buffer, d.mimeType))
      throw new AppError("INVALID_RETAILER_VERIFICATION");
    return {
      kind: d.kind,
      originalName: d.filename.trim(),
      mimeType: d.mimeType,
      size: buffer.length,
      ...encrypt(buffer, key),
    };
  });
  return { legalName, registrationNumber, gstNumber, licences, documents };
}

export function retailerVerificationRoutes(origin: string, c: AuthConfig) {
  const router = browserRouter(
    origin,
    ["/retailer/verification"],
    ["/retailer/verification", "/retailer/verification/documents/:documentId"],
    [],
    true,
  );
  router.use(express.json({ limit: "7mb", inflate: false }));
  const read: RequestHandler = async (req, res) => {
    const verification = await RetailerVerification.findOne({ userId: new Types.ObjectId(req.identity!.id) }).lean().exec();
    if (!verification) {
      res.json({ status: "UNVERIFIED", licences: [], documents: [] });
      return;
    }
    res.json({
      status: verification.status,
      legalName: verification.legalName,
      registrationNumber: verification.registrationNumber,
      gstNumber: verification.gstNumber,
      licences: verification.licences,
      documents: ((verification.documents ?? []) as unknown as LeanDocument[]).map((d) => ({ id: d._id.toString(), kind: d.kind, filename: d.originalName, mimeType: d.mimeType, size: d.size })),
      reviewNote: verification.reviewNote,
      submittedAt: verification.submittedAt,
      reviewedAt: verification.reviewedAt,
      statusHistory: verification.statusHistory,
    });
  };
  router.get(
    "/retailer/verification",
    requireAuth(c),
    requirePermission(permissions.readRetailer),
    read,
  );
  router.post(
    "/retailer/verification",
    requireAuth(c),
    requirePermission(permissions.updateRetailer),
    async (req, res) => {
      const userId = req.identity!.id;
      await limit(c, "retailer-verification", userId, 10);
      const key = keyFor(c);
      const data = parseSubmission(req.body, key);
      const existing = await RetailerVerification.findOne({ userId: new Types.ObjectId(userId) }).exec();
      if (existing && ["PENDING", "VERIFIED"].includes(existing.status))
        throw new AppError("RETAILER_VERIFICATION_CONFLICT");
      const resubmitting = existing && ["REJECTED", "NEEDS_RESUBMISSION"].includes(existing.status);
      const now = new Date();
      if (existing) {
        existing.set({ ...data, status: "PENDING", reviewNote: null, submittedAt: now, reviewedAt: null, reviewVersion: 0 });
        existing.statusHistory.push({
          status: "PENDING",
          at: now,
          reviewVersion: 0,
          ...(resubmitting ? { note: "Resubmitted" } : {}),
        });
        await existing.save();
      } else {
        await RetailerVerification.create({
          userId: new Types.ObjectId(userId),
          ...data,
          legalName: data.legalName as string,
          status: "PENDING",
          submittedAt: now,
          statusHistory: [{ status: "PENDING", at: now }],
        });
      }
      await RetailerProfile.updateOne(
        { userId: new Types.ObjectId(userId) },
        { $set: { businessVerificationStatus: "PENDING" } },
      ).exec();
      await RetailerVerificationAudit.create({
        userId: new Types.ObjectId(userId),
        event: resubmitting ? "RETAILER_VERIFICATION_RESUBMITTED" : "RETAILER_VERIFICATION_SUBMITTED",
      });
      res.sendStatus(204);
    },
  );
  router.get(
    "/retailer/verification/documents/:documentId",
    requireAuth(c),
    requirePermission(permissions.readRetailer),
    async (req, res) => {
      const verification = await RetailerVerification.findOne({ userId: new Types.ObjectId(req.identity!.id) }).lean().exec();
      const document = ((verification?.documents ?? []) as unknown as LeanDocument[]).find((d) => d._id.toString() === req.params.documentId);
      if (!verification || !document) {
        await RetailerVerificationAudit.create({ userId: new Types.ObjectId(req.identity!.id), event: "RETAILER_VERIFICATION_ACCESS_DENIED" });
        throw new AppError("RETAILER_VERIFICATION_DOCUMENT_NOT_FOUND");
      }
      try {
        const buffer = decrypt(
          storedBuffer(document.cipherText),
          storedBuffer(document.iv),
          storedBuffer(document.authTag),
          keyFor(c),
        );
        await RetailerVerificationAudit.create({ userId: new Types.ObjectId(req.identity!.id), event: "RETAILER_VERIFICATION_DOCUMENT_ACCESSED" });
        res.set({ "Content-Type": document.mimeType, "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" });
        res.send(buffer);
      } catch {
        throw new AppError("RETAILER_VERIFICATION_DOCUMENT_NOT_FOUND");
      }
    },
  );
  return router;
}
