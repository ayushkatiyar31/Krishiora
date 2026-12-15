import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { AuthConfig } from "../../config/auth.ts";
import { AppError } from "../../utils/errors.ts";
import { Audit, Counter } from "./models.ts";

export const randomToken = () => randomBytes(32).toString("base64url");
export const opaque = /^[A-Za-z0-9_-]{43}$/;
export const refreshDigest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const generateOtp = () => randomInt(1000000).toString().padStart(6, "0");
export const mac = (config: AuthConfig, ...parts: string[]) =>
  createHmac("sha256", config.hmac).update(JSON.stringify(parts)).digest("hex");

export function signAccess(
  c: AuthConfig,
  sub: string,
  sid: string,
  expiresAt: Date,
) {
  const exp = Math.min(
    Math.floor(Date.now() / 1000) + c.accessSeconds,
    Math.floor(expiresAt.getTime() / 1000),
  );
  return new SignJWT({ sid })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(sub)
    .setIssuer(c.issuer)
    .setAudience(c.audience)
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(c.signing);
}
export async function readAccess(c: AuthConfig, token?: string) {
  if (!token) throw new AppError("AUTHENTICATION_REQUIRED");
  try {
    const {
      payload: { sid, sub },
    } = await jwtVerify(token, c.signing, {
      algorithms: ["HS256"],
      typ: "JWT",
      issuer: c.issuer,
      audience: c.audience,
      requiredClaims: ["exp", "sub", "sid", "iat"],
      maxTokenAge: c.accessSeconds,
    });
    if (
      typeof sid === "string" &&
      opaque.test(sid) &&
      typeof sub === "string" &&
      /^[a-f0-9]{24}$/.test(sub)
    )
      return { sid, sub };
  } catch {
    /* Deliberately collapse token failures. */
  }
  throw new AppError("INVALID_SESSION");
}

type Event =
  | "ROLE_SELECTED"
  | "OTP_ACCEPTED"
  | "SMS_FAILED"
  | "OTP_FAILED"
  | "OTP_VERIFIED"
  | "THROTTLED"
  | "LOGIN"
  | "REFRESH"
  | "REPLAY"
  | "LOGOUT"
  | "REVOKED"
  | Denial;
type Denial =
  | "ROLE_SELECTION_DENIED"
  | "SUSPENDED"
  | "SMS_ROLE_DENIED"
  | "ROLE_DENIED"
  | "RESOURCE_DENIED";

// One anonymous event per account and denial category per five-minute window.
export async function auditDenial(
  c: AuthConfig,
  event: Denial,
  subject: string,
) {
  const width = 300000;
  const bucket = Math.floor(Date.now() / width);
  try {
    const result = await Counter.updateOne(
      { _id: mac(c, "denial", event, subject, String(bucket)) },
      { $setOnInsert: { count: 1, expiresAt: new Date((bucket + 1) * width) } },
      { upsert: true },
    );
    if (result.upsertedCount) await audit(c, event);
  } catch {
    console.error("AUTH_AUDIT_UNAVAILABLE");
  }
}
export async function audit(c: AuthConfig, event: Event) {
  try {
    await Audit.create({ event, expiresAt: new Date(Date.now() + c.auditMs) });
  } catch {
    console.error("AUTH_AUDIT_UNAVAILABLE");
  }
}
export const retry = (date: Date) =>
  Math.max(1, Math.ceil((date.getTime() - Date.now()) / 1000));
export const hour = 3600000;
export async function limit(
  c: AuthConfig,
  kind: string,
  key: string,
  max: number,
) {
  const window = Math.floor(Date.now() / hour);
  const expiresAt = new Date((window + 1) * hour);
  const _id = mac(c, "counter", kind, key, String(window));
  const record = await Counter.findOneAndUpdate(
    { _id },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
    { upsert: true, returnDocument: "after" },
  );
  if (record.count > max)
    throw new AppError("RATE_LIMIT_EXCEEDED", retry(expiresAt));
}
