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

export async function createAuthIndexes() {
  for (const model of [Challenge, Session, Counter, Audit])
    await model.createIndexes();
}
