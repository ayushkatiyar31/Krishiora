import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { AdminAuthConfig } from "../../config/admin-auth.ts";
import { AppError } from "../../utils/errors.ts";
import { opaque, randomToken } from "../auth/security.ts";

const STEP_SECONDS = 30;
const SCRYPT_N = 32768, SCRYPT_R = 8, SCRYPT_P = 1;
export function validateAdminPassword(password: unknown): asserts password is string {
  if (typeof password !== "string" || password.length < 14 || password.length > 128 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) throw new AppError("ADMIN_PASSWORD_POLICY");
}
export async function hashPassword(password: string, salt = randomBytes(16)) {
  const hash = await new Promise<Buffer>((resolve, reject) => scrypt(password, salt, 64, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: 64 * 1024 * 1024 }, (error, derived) => error ? reject(error) : resolve(derived)));
  return { salt: salt.toString("hex"), hash: hash.toString("hex") };
}
export async function verifyPassword(password: string, salt: string, expected: string) {
  const actual = await hashPassword(password, Buffer.from(salt, "hex"));
  const a = Buffer.from(actual.hash, "hex"), b = Buffer.from(expected, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function base32Encode(input: Buffer) {
  let bits = 0, value = 0, out = "";
  for (const byte of input) { value = (value << 8) | byte; bits += 8; while (bits >= 5) { out += alphabet[(value >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits) out += alphabet[(value << (5 - bits)) & 31];
  return out;
}
function base32Decode(input: string) {
  let bits = 0, value = 0; const out: number[] = [];
  for (const char of input.replace(/=+$/g, "").toUpperCase()) { const digit = alphabet.indexOf(char); if (digit < 0) throw new Error("Invalid encrypted TOTP secret"); value = (value << 5) | digit; bits += 5; if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
export function encryptTotpSecret(secret: string, key: Buffer) {
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return { totpCiphertext: ciphertext.toString("base64url"), totpIv: iv.toString("base64url"), totpTag: cipher.getAuthTag().toString("base64url") };
}
export function decryptTotpSecret(record: { totpCiphertext: string; totpIv: string; totpTag: string }, key: Buffer) {
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(record.totpIv, "base64url"));
  decipher.setAuthTag(Buffer.from(record.totpTag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(record.totpCiphertext, "base64url")), decipher.final()]).toString("utf8");
}
export function totpCode(secret: Buffer | string, step: number) {
  if (typeof secret === "string") secret = base32Decode(secret);
  const message = Buffer.alloc(8); message.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", secret).update(message).digest();
  const offset = digest[digest.length - 1]! & 15;
  const binary = ((digest[offset]! & 127) << 24) | ((digest[offset + 1]! & 255) << 16) | ((digest[offset + 2]! & 255) << 8) | (digest[offset + 3]! & 255);
  return String(binary % 1_000_000).padStart(6, "0");
}
export function matchingTotpStep(secret: string, supplied: unknown, now = Date.now()) {
  if (typeof supplied !== "string" || !/^\d{6}$/.test(supplied)) return null;
  const key = base32Decode(secret), current = Math.floor(now / (STEP_SECONDS * 1000)); let match: number | null = null;
  for (const step of [current - 1, current, current + 1]) { const expected = Buffer.from(totpCode(key, step)), actual = Buffer.from(supplied); if (timingSafeEqual(expected, actual)) match = step; }
  return match;
}
export function refreshHash(value: string) { return createHash("sha256").update(value).digest("hex"); }
export async function signAdminAccess(c: AdminAuthConfig, userId: string, sessionId: string, expiresAt: Date) {
  return new SignJWT({ sid: sessionId }).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setSubject(userId).setIssuer(c.issuer).setAudience(c.audience).setIssuedAt().setExpirationTime(Math.min(Math.floor(Date.now() / 1000) + c.accessSeconds, Math.floor(expiresAt.getTime() / 1000))).sign(c.signing);
}
export async function readAdminAccess(c: AdminAuthConfig, token?: string) {
  if (!token) throw new AppError("AUTHENTICATION_REQUIRED");
  try {
    const { payload } = await jwtVerify(token, c.signing, { algorithms: ["HS256"], typ: "JWT", issuer: c.issuer, audience: c.audience, requiredClaims: ["exp", "sub", "sid", "iat"], maxTokenAge: c.accessSeconds });
    if (typeof payload.sub === "string" && /^[a-f\d]{24}$/.test(payload.sub) && typeof payload.sid === "string" && opaque.test(payload.sid)) return { userId: payload.sub, sessionId: payload.sid };
  } catch { /* collapse token errors */ }
  throw new AppError("INVALID_SESSION");
}
export const newAdminSessionId = randomToken;
