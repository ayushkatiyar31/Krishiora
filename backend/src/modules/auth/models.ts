import { Schema, model } from "mongoose";
const options = {
  timestamps: true,
  strict: "throw",
  bufferCommands: false,
  autoIndex: false,
  autoCreate: false,
} as const;
const date = { type: Date, required: true } as const;
const text = { type: String, required: true } as const;
const ttl = { expireAfterSeconds: 0 };

export interface OtpRecord {
  _id: string;
  challengeId: string;
  digest: string;
  purpose: "SMS_LOGIN";
  language: "hi" | "en";
  expiresAt: Date;
  resendAt: Date;
  cleanupAt: Date;
  attempts: number;
  consumedAt: Date | null;
  delivery: "PENDING" | "SENT" | "FAILED";
  requests: Date[];
  failures: Date[];
}
const otp = new Schema<OtpRecord>(
  {
    _id: text, // normalized phone, one current challenge per number
    challengeId: text,
    digest: text,
    purpose: { type: String, enum: ["SMS_LOGIN"], required: true },
    language: { type: String, enum: ["hi", "en"], required: true },
    expiresAt: date,
    resendAt: date,
    cleanupAt: date,
    attempts: { type: Number, required: true },
    consumedAt: { type: Date, default: null },
    delivery: {
      type: String,
      enum: ["PENDING", "SENT", "FAILED"],
      required: true,
    },
    requests: [Date],
    failures: [Date],
  },
  options,
);
otp.index({ cleanupAt: 1 }, ttl);
export const Challenge = model("OtpChallenge", otp);

const session = new Schema(
  {
    _id: text,
    userId: { type: Schema.Types.ObjectId, required: true },
    method: { type: String, enum: ["SMS"], required: true },
    scope: { type: String, enum: ["onboarding", "regular"], required: true },
    authenticatedAt: date,
    expiresAt: date,
    lastActivityAt: date,
    refreshDigest: text,
    history: [String],
    revokedAt: { type: Date, default: null },
    reason: String,
  },
  options,
);
session.index({ refreshDigest: 1 }, { unique: true });
session.index({ history: 1 });
session.index({ userId: 1, revokedAt: 1 });
session.index({ expiresAt: 1 }, ttl);
export const Session = model("AuthSession", session);

const counter = new Schema(
  { _id: text, count: { type: Number, required: true }, expiresAt: date },
  options,
);
counter.index({ expiresAt: 1 }, ttl);
export const Counter = model("AuthCounter", counter);
const audit = new Schema({ event: text, expiresAt: date }, options);
audit.index({ expiresAt: 1 }, ttl);
export const Audit = model("AuthAudit", audit);

const adminCredential = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true, unique: true },
    passwordSalt: text,
    passwordHash: text,
    totpCiphertext: text,
    totpIv: text,
    totpTag: text,
    lastTotpStep: { type: Number, required: true, default: 0 },
    disabledAt: { type: Date, default: null },
  },
  options,
);
export const AdminCredential = model("AdminCredential", adminCredential);

const adminSession = new Schema(
  {
    _id: text,
    userId: { type: Schema.Types.ObjectId, required: true },
    refreshDigest: text,
    history: [String],
    authenticatedAt: date,
    expiresAt: date,
    lastActivityAt: date,
    revokedAt: { type: Date, default: null },
    reason: String,
  },
  options,
);
adminSession.index({ refreshDigest: 1 }, { unique: true });
adminSession.index({ history: 1 });
adminSession.index({ userId: 1, revokedAt: 1, createdAt: -1 });
adminSession.index({ expiresAt: 1 }, ttl);
export const AdminSession = model("AdminSession", adminSession);

const adminAudit = new Schema(
  {
    event: text,
    actorId: { type: Schema.Types.ObjectId, default: null },
    ipDigest: String,
    expiresAt: date,
  },
  options,
);
adminAudit.index({ expiresAt: 1 }, ttl);
adminAudit.index({ actorId: 1, createdAt: -1 });
export const AdminAudit = model("AdminAudit", adminAudit);

export async function createAuthIndexes() {
  for (const model of [Challenge, Session, Counter, Audit, AdminCredential, AdminSession, AdminAudit])
    await model.createIndexes();
}
