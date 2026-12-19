import { createHmac, randomBytes } from "node:crypto";
import { Types } from "mongoose";
import mongoose from "mongoose";
import type { AdminAuthConfig } from "../../config/admin-auth.ts";
import type { AuthConfig } from "../../config/auth.ts";
import { limit, randomToken } from "../auth/security.ts";
import { AdminAudit, AdminCredential, AdminSession, Counter } from "../auth/models.ts";
import { normalizePhoneNumber } from "../users/user.validation.ts";
import { UserModel } from "../users/user.model.ts";
import { AppError, databaseError } from "../../utils/errors.ts";
import { base32Encode, decryptTotpSecret, encryptTotpSecret, hashPassword, matchingTotpStep, readAdminAccess, refreshHash, signAdminAccess, validateAdminPassword, verifyPassword } from "./admin.security.ts";

const ipDigest = (c: AdminAuthConfig, ip: string) => createHmac("sha256", c.signing).update(`admin-audit|${ip}`).digest("hex");
const dummyTotpSecret = base32Encode(randomBytes(20));
const dummyPassword = randomBytes(32).toString("hex");
const dummyPasswordHash = hashPassword(dummyPassword);
export async function recordAdminAudit(c: AdminAuthConfig, event: string, actorId: string | null, ip: string) {
  try { await AdminAudit.create({ event, actorId: actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : null, ipDigest: ipDigest(c, ip), expiresAt: new Date(Date.now() + c.auditMs) }); }
  catch { throw new AppError("ADMIN_AUTH_UNAVAILABLE"); }
}
export async function auditAdminDenial(c: AdminAuthConfig, ip: string) {
  const width = 300000, bucket = Math.floor(Date.now() / width);
  const id = createHmac("sha256", c.signing).update(`admin-denial|${ip}|${bucket}`).digest("hex");
  try {
    const result = await Counter.updateOne({ _id: id }, { $setOnInsert: { count: 1, expiresAt: new Date((bucket + 1) * width) } }, { upsert: true });
    if (result.upsertedCount) await recordAdminAudit(c, "ADMIN_ACCESS_DENIED", null, ip);
  } catch { console.error("ADMIN_AUDIT_UNAVAILABLE"); }
}
function cleanUser(user: { _id: unknown; fullName?: string; preferredLanguage?: string }) {
  return { id: String(user._id), fullName: user.fullName ?? "", preferredLanguage: user.preferredLanguage === "en" ? "en" : "hi", role: "ADMIN" as const };
}
function live(session: InstanceType<typeof AdminSession>) {
  if (session.revokedAt) throw new AppError("ADMIN_SESSION_REVOKED");
  if (session.expiresAt.getTime() <= Date.now()) throw new AppError("ADMIN_SESSION_EXPIRED");
}
async function eligibleAdmin(userId: string) {
  const user = await UserModel.findById(userId).select("fullName preferredLanguage roles accountStatus").lean();
  if (!user || user.accountStatus !== "ACTIVE" || user.roles.length !== 1 || user.roles[0] !== "ADMIN") throw new AppError("ADMIN_INVALID_CREDENTIALS");
  const credential = await AdminCredential.findOne({ userId: new Types.ObjectId(userId), disabledAt: null }).select("_id").lean();
  if (!credential) throw new AppError("ADMIN_INVALID_CREDENTIALS");
  return user;
}
export async function loginAdmin(c: AdminAuthConfig, auth: AuthConfig, input: { phoneNumber: unknown; password: unknown; totp: unknown }, ip: string) {
  await limit(auth, "admin-login-ip", ip || "unknown", c.loginIpLimit);
  let phone: string;
  try { phone = normalizePhoneNumber(input.phoneNumber); } catch { phone = "invalid"; }
  await limit(auth, "admin-login-account", phone, c.loginAccountLimit);
  if (typeof input.password !== "string" || input.password.length > 128) throw new AppError("ADMIN_INVALID_CREDENTIALS");
  try {
    const user = phone === "invalid" ? null : await UserModel.findOne({ phoneNumber: phone, roles: ["ADMIN"], accountStatus: "ACTIVE" }).select("_id fullName preferredLanguage roles accountStatus").lean();
    const credential = user ? await AdminCredential.findOne({ userId: user._id, disabledAt: null }).lean() : null;
    let passwordOk: boolean;
    if (credential) passwordOk = await verifyPassword(input.password, credential.passwordSalt, credential.passwordHash);
    else { const dummy = await dummyPasswordHash; passwordOk = await verifyPassword(input.password, dummy.salt, dummy.hash); }
    let step: number | null = null;
    try { step = matchingTotpStep(credential ? decryptTotpSecret(credential, c.encryption) : dummyTotpSecret, input.totp); } catch { step = null; }
    if (!user || !credential || !passwordOk || step === null) {
      await recordAdminAudit(c, "ADMIN_LOGIN_FAILED", user ? String(user._id) : null, ip);
      throw new AppError("ADMIN_INVALID_CREDENTIALS");
    }
    const accepted = await AdminCredential.updateOne({ _id: credential._id, disabledAt: null, lastTotpStep: { $lt: step } }, { $set: { lastTotpStep: step } });
    if (!accepted.modifiedCount) {
      await recordAdminAudit(c, "ADMIN_TOTP_REPLAY_REJECTED", String(user._id), ip);
      throw new AppError("ADMIN_INVALID_CREDENTIALS");
    }
    const now = new Date(), expiresAt = new Date(now.getTime() + c.sessionMs), sessionId = randomToken(), refresh = randomToken();
    const access = await signAdminAccess(c, String(user._id), sessionId, expiresAt);
    await AdminSession.create({ _id: sessionId, userId: user._id, refreshDigest: refreshHash(refresh), history: [], authenticatedAt: now, expiresAt, lastActivityAt: now, revokedAt: null });
    try { await recordAdminAudit(c, "ADMIN_LOGIN_SUCCEEDED", String(user._id), ip); }
    catch (error) { await AdminSession.updateOne({ _id: sessionId }, { $set: { revokedAt: new Date(), reason: "audit_unavailable" } }); throw error; }
    return { access, refresh, expiresAt, user: cleanUser(user) };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw databaseError(error);
  }
}
export async function authenticateAdmin(c: AdminAuthConfig, access?: string) {
  const claims = await readAdminAccess(c, access);
  const session = await AdminSession.findOne({ _id: claims.sessionId, userId: new Types.ObjectId(claims.userId) });
  if (!session) throw new AppError("INVALID_SESSION");
  live(session);
  const user = await eligibleAdmin(claims.userId);
  await AdminSession.updateOne({ _id: session._id, revokedAt: null, expiresAt: { $gt: new Date() } }, { $set: { lastActivityAt: new Date() } });
  return { ...cleanUser(user), sessionId: session._id, expiresAt: session.expiresAt };
}
export type AdminIdentity = Awaited<ReturnType<typeof authenticateAdmin>>;
async function revokeSession(id: string, reason: string, actor: string, c: AdminAuthConfig, ip: string) {
  const result = await AdminSession.updateOne({ _id: id, userId: new Types.ObjectId(actor), revokedAt: null }, { $set: { revokedAt: new Date(), reason } });
  if (!result.matchedCount) throw new AppError("ADMIN_SESSION_NOT_FOUND");
  await recordAdminAudit(c, "ADMIN_SESSION_REVOKED", actor, ip);
}
export async function listAdminSessions(userId: string, currentId: string) {
  const rows = await AdminSession.find({ userId: new Types.ObjectId(userId), revokedAt: null, expiresAt: { $gt: new Date() } }).select("_id authenticatedAt expiresAt lastActivityAt").sort({ authenticatedAt: -1 }).limit(30).lean();
  return rows.map((row) => ({ id: row._id, authenticatedAt: row.authenticatedAt, expiresAt: row.expiresAt, lastActivityAt: row.lastActivityAt, current: row._id === currentId }));
}
export async function revokeAdminSession(id: string, identity: AdminIdentity, c: AdminAuthConfig, ip: string) {
  await revokeSession(id, "admin_revoked", identity.id, c, ip);
}
export async function revokeAllAdminSessions(identity: AdminIdentity, c: AdminAuthConfig, ip: string) {
  await AdminSession.updateMany({ userId: new Types.ObjectId(identity.id), revokedAt: null }, { $set: { revokedAt: new Date(), reason: "admin_logout_all" } });
  await recordAdminAudit(c, "ADMIN_LOGOUT_ALL", identity.id, ip);
}
export async function logoutAdmin(c: AdminAuthConfig, access?: string, refresh?: string, ip = "unknown") {
  let session: InstanceType<typeof AdminSession> | null = null;
  if (refresh && /^[A-Za-z0-9_-]{43}$/.test(refresh)) session = await AdminSession.findOne({ $or: [{ refreshDigest: refreshHash(refresh) }, { history: refreshHash(refresh) }] });
  if (!session && access) {
    try { const claims = await readAdminAccess(c, access); session = await AdminSession.findOne({ _id: claims.sessionId, userId: claims.userId }); } catch { /* expired access may still use the refresh session */ }
  }
  if (session && !session.revokedAt) await revokeSession(session._id, "admin_logout", String(session.userId), c, ip);
}
export async function rotateAdmin(c: AdminAuthConfig, auth: AuthConfig, token: string | undefined, ip: string) {
  await limit(auth, "admin-refresh-ip", ip || "unknown", c.refreshIpLimit);
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new AppError("INVALID_SESSION");
  const digest = refreshHash(token);
  const session = await AdminSession.findOne({ $or: [{ refreshDigest: digest }, { history: digest }] });
  if (!session) throw new AppError("INVALID_SESSION");
  await limit(auth, "admin-refresh-session", session._id, c.refreshSessionLimit);
  if (session.history.includes(digest)) {
    await AdminSession.updateOne({ _id: session._id }, { $set: { revokedAt: new Date(), reason: "refresh_replay" } });
    await recordAdminAudit(c, "ADMIN_REFRESH_REPLAY", String(session.userId), ip);
    throw new AppError("INVALID_SESSION");
  }
  live(session);
  const user = await eligibleAdmin(String(session.userId));
  const refresh = randomToken(), access = await signAdminAccess(c, String(session.userId), session._id, session.expiresAt);
  const rotated = await AdminSession.updateOne({ _id: session._id, refreshDigest: digest, revokedAt: null, expiresAt: { $gt: new Date() } }, { $push: { history: digest }, $set: { refreshDigest: refreshHash(refresh), lastActivityAt: new Date() } });
  if (!rotated.modifiedCount) {
    await AdminSession.updateOne({ _id: session._id, revokedAt: null }, { $set: { revokedAt: new Date(), reason: "refresh_race" } });
    await recordAdminAudit(c, "ADMIN_REFRESH_REPLAY", String(session.userId), ip);
    throw new AppError("INVALID_SESSION");
  }
  await recordAdminAudit(c, "ADMIN_SESSION_REFRESHED", String(session.userId), ip);
  return { access, refresh, expiresAt: session.expiresAt, user: cleanUser(user) };
}
export async function changeAdminPassword(input: { identity: AdminIdentity; currentPassword: unknown; newPassword: unknown; totp: unknown }, c: AdminAuthConfig, ip: string) {
  validateAdminPassword(input.newPassword);
  const credential = await AdminCredential.findOne({ userId: new Types.ObjectId(input.identity.id), disabledAt: null });
  if (!credential || typeof input.currentPassword !== "string" || !(await verifyPassword(input.currentPassword, credential.passwordSalt, credential.passwordHash))) throw new AppError("ADMIN_INVALID_CREDENTIALS");
  const secret = decryptTotpSecret(credential, c.encryption), step = matchingTotpStep(secret, input.totp);
  if (step === null) throw new AppError("ADMIN_INVALID_CREDENTIALS");
  const password = await hashPassword(input.newPassword);
  const transaction = await mongoose.startSession();
  try {
    await transaction.withTransaction(async () => {
      const consumed = await AdminCredential.updateOne({ _id: credential._id, disabledAt: null, lastTotpStep: { $lt: step } }, { $set: { lastTotpStep: step, passwordSalt: password.salt, passwordHash: password.hash } }, { session: transaction });
      if (!consumed.modifiedCount) throw new AppError("ADMIN_INVALID_CREDENTIALS");
      await AdminSession.updateMany({ userId: new Types.ObjectId(input.identity.id), revokedAt: null }, { $set: { revokedAt: new Date(), reason: "password_changed" } }, { session: transaction });
      await AdminAudit.create([{ event: "ADMIN_PASSWORD_CHANGED", actorId: new Types.ObjectId(input.identity.id), ipDigest: ipDigest(c, ip), expiresAt: new Date(Date.now() + c.auditMs) }], { session: transaction });
    });
  } catch (error) { if (error instanceof AppError) throw error; throw databaseError(error); }
  finally { await transaction.endSession(); }
}
export async function provisionAdmin(input: { fullName: string; phoneNumber: string; password: string; totpSecret: string }, c: AdminAuthConfig, ip = "local-cli") {
  validateAdminPassword(input.password);
  const phoneNumber = normalizePhoneNumber(input.phoneNumber);
  if (!/^[\p{L}\p{M} .'-]{2,120}$/u.test(input.fullName.trim())) throw new AppError("VALIDATION_FAILED");
  const password = await hashPassword(input.password);
  const totp = encryptTotpSecret(input.totpSecret, c.encryption);
  const session = await mongoose.startSession();
  let userId = "";
  try {
    await session.withTransaction(async () => {
      const [user] = await UserModel.create([{ fullName: input.fullName.trim(), phoneNumber, roles: ["ADMIN"], preferredLanguage: "hi", phoneVerifiedAt: null, accountStatus: "ACTIVE", onboardingCompleted: true, lastLoginAt: null }], { session });
      if (!user) throw new AppError("ADMIN_AUTH_UNAVAILABLE");
      userId = String(user._id);
      await AdminCredential.create([{ userId: user._id, passwordSalt: password.salt, passwordHash: password.hash, ...totp, lastTotpStep: 0, disabledAt: null }], { session });
      await AdminAudit.create([{ event: "ADMIN_ACCOUNT_PROVISIONED", actorId: user._id, ipDigest: ipDigest(c, ip), expiresAt: new Date(Date.now() + c.auditMs) }], { session });
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw databaseError(error);
  } finally { await session.endSession(); }
  return userId;
}

export async function resetAdminCredentials(phoneInput: string, newPassword: string, totpSecret: string, c: AdminAuthConfig, ip = "local-cli") {
  validateAdminPassword(newPassword);
  const phoneNumber = normalizePhoneNumber(phoneInput);
  const user = await UserModel.findOne({ phoneNumber, roles: { $eq: ["ADMIN"] }, accountStatus: "ACTIVE" }).select("_id").lean();
  if (!user) throw new AppError("ADMIN_INVALID_CREDENTIALS");
  const password = await hashPassword(newPassword), totp = encryptTotpSecret(totpSecret, c.encryption), session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const credential = await AdminCredential.updateOne({ userId: user._id, disabledAt: null }, { $set: { passwordSalt: password.salt, passwordHash: password.hash, ...totp, lastTotpStep: 0 } }, { session });
      if (!credential.matchedCount) throw new AppError("ADMIN_INVALID_CREDENTIALS");
      await AdminSession.updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date(), reason: "operator_credential_reset" } }, { session });
      await AdminAudit.create([{ event: "ADMIN_CREDENTIALS_RESET_BY_OPERATOR", actorId: user._id, ipDigest: ipDigest(c, ip), expiresAt: new Date(Date.now() + c.auditMs) }], { session });
    });
  } catch (error) { if (error instanceof AppError) throw error; throw databaseError(error); }
  finally { await session.endSession(); }
  return String(user._id);
}
