import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createApp } from "../src/app.ts";
import { readAdminAuthConfig } from "../src/config/admin-auth.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../src/config/database.ts";
import { AdminAudit, AdminCredential, AdminSession } from "../src/modules/auth/models.ts";
import { base32Encode, encryptTotpSecret, hashPassword, matchingTotpStep, totpCode, validateAdminPassword, verifyPassword } from "../src/modules/admin/admin.security.ts";
import { changeAdminPassword, provisionAdmin, resetAdminCredentials } from "../src/modules/admin/admin.service.ts";
import type { AdminIdentity } from "../src/modules/admin/admin.service.ts";
import { UserModel } from "../src/modules/users/user.model.ts";
import { disposableMongo } from "./mongo.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { randomToken } from "../src/modules/auth/security.ts";
import { loginAdmin } from "../src/modules/admin/admin.service.ts";
import { smsEligible } from "../src/modules/authorization/policy.ts";

const key = () => randomBytes(32).toString("hex");
function configs() {
  const env = { NODE_ENV: "test", JWT_ACCESS_SECRET: key(), OTP_HMAC_SECRET: key(), ADMIN_JWT_ACCESS_SECRET: key(), ADMIN_MFA_ENCRYPTION_KEY: key() } as NodeJS.ProcessEnv;
  return { env, admin: readAdminAuthConfig(env)!, auth: readAuthConfig(env) };
}

const cookie = (headers: Headers, name: string) => headers.getSetCookie().map((value) => value.split(";", 1)[0]!).find((value) => value.startsWith(name + "="))?.split("=", 2)[1];

test("administrator config requires independent high-entropy keys and production fail-closed", () => {
  assert.throws(() => readAdminAuthConfig({ NODE_ENV: "production" }));
  assert.throws(() => readAdminAuthConfig({ NODE_ENV: "test", ADMIN_JWT_ACCESS_SECRET: key() }));
  const shared = key();
  assert.throws(() => readAdminAuthConfig({ NODE_ENV: "test", JWT_ACCESS_SECRET: key(), ADMIN_JWT_ACCESS_SECRET: shared, ADMIN_MFA_ENCRYPTION_KEY: shared }));
  const env = { NODE_ENV: "test", JWT_ACCESS_SECRET: key(), ADMIN_JWT_ACCESS_SECRET: key(), ADMIN_MFA_ENCRYPTION_KEY: key() };
  assert.equal(readAdminAuthConfig(env)?.accessSeconds, 600);
});

test("TOTP follows RFC 6238, validates a narrow clock window and rejects malformed codes", () => {
  const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  assert.equal(totpCode(secret, 1), "287082");
  assert.equal(matchingTotpStep(secret, "287082", 59000), 1);
  assert.equal(matchingTotpStep(secret, "123", 59000), null);
  assert.equal(matchingTotpStep(secret, "000000", 59000), null);
  const encoded = base32Encode(randomBytes(20));
  const encrypted = encryptTotpSecret(encoded, Buffer.alloc(32, 1));
  assert.ok(encrypted.totpCiphertext !== encoded);
});

test("administrator provisioning, password+TOTP login, sessions, replay revocation and role isolation", { timeout: 120000 }, async (t) => {
  const db = await disposableMongo(t, true);
  if (!db) return;
  t.after(disconnectDatabase);
  await connectDatabase(db.uri);
  const { admin, auth } = configs(), secret = base32Encode(randomBytes(20));
  const phone = "+919876543210", password = "Krishi0ra!StrongPassphrase";
  const userId = await provisionAdmin({ fullName: "Platform Admin", phoneNumber: phone, password, totpSecret: secret }, admin);
  const user = await UserModel.findById(userId).orFail();
  assert.deepEqual(user.roles, ["ADMIN"]);
  assert.equal(user.accountStatus, "ACTIVE");
  assert.equal(user.phoneVerifiedAt, null);
  assert.equal(smsEligible(user), false);
  const credential = await AdminCredential.findOne({ userId }).orFail();
  assert.ok(!credential.passwordHash.includes(password));
  assert.ok(!credential.totpCiphertext.includes(secret));
  assert.equal(await AdminAudit.countDocuments({ actorId: userId, event: "ADMIN_ACCOUNT_PROVISIONED" }), 1);

  const server = createApp("https://example.invalid", isDatabaseReady, auth, undefined, undefined, undefined, undefined, undefined, admin).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address(); assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}/api/v1`;
  const request = (path: string, method = "GET", body?: object, cookieHeader?: string) => fetch(base + path, { method, headers: { origin: "https://example.invalid", ...(body ? { "content-type": "application/json", "X-Krishiora-CSRF": "1" } : {}), ...(cookieHeader ? { cookie: cookieHeader } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const loginBody = { phoneNumber: phone, password, totp: totpCode(secret, Math.floor(Date.now() / 30000)) };
  const missingCsrf = await fetch(base + "/admin-auth/login", { method: "POST", headers: { origin: "https://example.invalid", "content-type": "application/json" }, body: JSON.stringify(loginBody) });
  assert.equal(missingCsrf.status, 403);
  const loggedIn = await request("/admin-auth/login", "POST", loginBody);
  assert.equal(loggedIn.status, 200);
  const userPayload = await loggedIn.json();
  assert.deepEqual(userPayload.user, { id: userId, fullName: "Platform Admin", preferredLanguage: "hi", role: "ADMIN" });
  assert.equal(JSON.stringify(userPayload).includes("refresh"), false);
  const access = cookie(loggedIn.headers, "kr_admin_access"), refresh = cookie(loggedIn.headers, "kr_admin_refresh");
  assert.ok(access && refresh);
  const adminCookie = `kr_admin_access=${access}`;
  assert.equal((await request("/admin-auth/me", "GET", undefined, adminCookie)).status, 200);
  assert.equal((await request("/auth/me", "GET", undefined, adminCookie)).status, 401);
  assert.equal((await request("/admin-auth/me", "GET", undefined, `kr_access=${access}`)).status, 401);
  await UserModel.updateOne({ _id: userId }, { $set: { roles: ["ADMIN", "FARMER"] } });
  assert.equal((await request("/admin-auth/me", "GET", undefined, adminCookie)).status, 401);
  await UserModel.updateOne({ _id: userId }, { $set: { roles: ["ADMIN"], accountStatus: "SUSPENDED" } });
  assert.equal((await request("/admin-auth/me", "GET", undefined, adminCookie)).status, 401);
  await UserModel.updateOne({ _id: userId }, { $set: { roles: ["ADMIN"], accountStatus: "ACTIVE" } });
  assert.equal((await request("/admin-auth/me", "GET", undefined, adminCookie)).status, 200);
  const oldSessionId = randomToken();
  await AdminSession.create({ _id: oldSessionId, userId, refreshDigest: randomBytes(32).toString("hex"), history: [], authenticatedAt: new Date(Date.now() - 60000), expiresAt: new Date(Date.now() + 60000), lastActivityAt: new Date(Date.now() - 60000), revokedAt: null });
  const sessions = await request("/admin-auth/sessions", "GET", undefined, adminCookie);
  assert.equal((await sessions.json()).items.length, 2);
  assert.equal((await request("/admin-auth/sessions/revoke", "POST", { sessionId: oldSessionId }, adminCookie)).status, 204);
  assert.equal((await request("/admin-auth/sessions/revoke", "POST", { sessionId: randomToken() }, adminCookie)).status, 404);
  assert.equal((await (await request("/admin-auth/sessions", "GET", undefined, adminCookie)).json()).items.length, 1);
  const replayOtp = await request("/admin-auth/login", "POST", loginBody);
  assert.equal(replayOtp.status, 401);

  const refreshResult = await request("/admin-auth/refresh", "POST", {}, `kr_admin_refresh=${refresh}`);
  assert.equal(refreshResult.status, 204);
  const rotatedAccess = cookie(refreshResult.headers, "kr_admin_access"), rotatedRefresh = cookie(refreshResult.headers, "kr_admin_refresh");
  assert.ok(rotatedAccess && rotatedRefresh);
  const replayedRefresh = await request("/admin-auth/refresh", "POST", {}, `kr_admin_refresh=${refresh}`);
  assert.equal(replayedRefresh.status, 401);
  assert.equal((await request("/admin-auth/me", "GET", undefined, `kr_admin_access=${rotatedAccess}`)).status, 401);
  assert.equal((await AdminSession.findOne({ userId }).orFail()).revokedAt instanceof Date, true);
  assert.ok(await AdminAudit.exists({ actorId: userId, event: "ADMIN_REFRESH_REPLAY" }));

  const farmer = await UserModel.create({ phoneNumber: "+919876543211", roles: ["FARMER"], accountStatus: "ACTIVE", onboardingCompleted: true, phoneVerifiedAt: new Date() });
  assert.equal((await AdminCredential.countDocuments({ userId: farmer._id })), 0);
  const mismatch = await request("/admin-auth/login", "POST", { phoneNumber: farmer.phoneNumber, password, totp: loginBody.totp });
  assert.equal(mismatch.status, 401);

  const lowLimit = { ...admin, loginIpLimit: 20, loginAccountLimit: 1 };
  await assert.rejects(loginAdmin(lowLimit, auth, { phoneNumber: "+919876543219", password: "incorrect", totp: "000000" }, "unique-admin-rate-ip-one"), { code: "ADMIN_INVALID_CREDENTIALS" });
  await assert.rejects(loginAdmin(lowLimit, auth, { phoneNumber: "+919876543219", password: "incorrect", totp: "000000" }, "unique-admin-rate-ip-two"), { code: "RATE_LIMIT_EXCEEDED" });

  const secondSecret = base32Encode(randomBytes(20)), secondPhone = "+919876543215";
  await provisionAdmin({ fullName: "Operations Admin", phoneNumber: secondPhone, password, totpSecret: secondSecret }, admin);
  const secondLogin = await request("/admin-auth/login", "POST", { phoneNumber: secondPhone, password, totp: totpCode(secondSecret, Math.floor(Date.now() / 30000)) });
  assert.equal(secondLogin.status, 200);
  const secondAccess = cookie(secondLogin.headers, "kr_admin_access"), secondRefresh = cookie(secondLogin.headers, "kr_admin_refresh");
  assert.ok(secondAccess && secondRefresh);
  const logout = await request("/admin-auth/logout", "POST", {}, `kr_admin_refresh=${secondRefresh}`);
  assert.equal(logout.status, 204);
  assert.ok(logout.headers.getSetCookie().some((value) => value.includes("kr_admin_access=") && value.includes("Expires=Thu, 01 Jan 1970") && value.includes("Path=/api/v1")));
  assert.equal((await request("/admin-auth/me", "GET", undefined, `kr_admin_access=${secondAccess}`)).status, 401);

  const thirdSecret = base32Encode(randomBytes(20)), thirdPhone = "+919876543216";
  await provisionAdmin({ fullName: "Review Admin", phoneNumber: thirdPhone, password, totpSecret: thirdSecret }, admin);
  const thirdLogin = await request("/admin-auth/login", "POST", { phoneNumber: thirdPhone, password, totp: totpCode(thirdSecret, Math.floor(Date.now() / 30000)) });
  assert.equal(thirdLogin.status, 200);
  const thirdAccess = cookie(thirdLogin.headers, "kr_admin_access");
  assert.ok(thirdAccess);
  const logoutAll = await request("/admin-auth/logout-all", "POST", {}, `kr_admin_access=${thirdAccess}`);
  assert.equal(logoutAll.status, 204);
  assert.ok(logoutAll.headers.getSetCookie().some((value) => value.includes("kr_admin_refresh=") && value.includes("Expires=Thu, 01 Jan 1970") && value.includes("Path=/api/v1/admin-auth")));
  assert.equal((await request("/admin-auth/me", "GET", undefined, `kr_admin_access=${thirdAccess}`)).status, 401);
});

test("password replacement and operator MFA reset revoke sessions and record audit transactionally", { timeout: 90000 }, async (t) => {
  const db = await disposableMongo(t, true);
  if (!db) return;
  t.after(disconnectDatabase);
  await connectDatabase(db.uri);
  const { admin } = configs(), phone = "+919876543214", oldPassword = "Krishi0ra!OldPassphrase", secret = base32Encode(randomBytes(20));
  const userId = await provisionAdmin({ fullName: "Security Admin", phoneNumber: phone, password: oldPassword, totpSecret: secret }, admin);
  const sessionId = randomToken(), now = new Date(), expiresAt = new Date(now.getTime() + admin.sessionMs);
  await AdminSession.create({ _id: sessionId, userId, refreshDigest: randomBytes(32).toString("hex"), history: [], authenticatedAt: now, expiresAt, lastActivityAt: now, revokedAt: null });
  const identity: AdminIdentity = { id: userId, fullName: "Security Admin", preferredLanguage: "hi", role: "ADMIN", sessionId, expiresAt };
  const replacement = "Krishi0ra!NewPassphrase2026";
  await changeAdminPassword({ identity, currentPassword: oldPassword, newPassword: replacement, totp: totpCode(secret, Math.floor(Date.now() / 30000)) }, admin, "127.0.0.1");
  let credential = await AdminCredential.findOne({ userId }).orFail();
  assert.equal(await verifyPassword(oldPassword, credential.passwordSalt, credential.passwordHash), false);
  assert.equal(await verifyPassword(replacement, credential.passwordSalt, credential.passwordHash), true);
  assert.ok((await AdminSession.findById(sessionId).orFail()).revokedAt);
  assert.ok(await AdminAudit.exists({ event: "ADMIN_PASSWORD_CHANGED", actorId: userId }));
  const oldSecret = credential.totpCiphertext, rotatedSecret = base32Encode(randomBytes(20));
  await resetAdminCredentials(phone, "Krishi0ra!ResetPassphrase2026", rotatedSecret, admin);
  credential = await AdminCredential.findOne({ userId }).orFail();
  assert.notEqual(credential.totpCiphertext, oldSecret);
  assert.equal(await verifyPassword("Krishi0ra!ResetPassphrase2026", credential.passwordSalt, credential.passwordHash), true);
  assert.ok(await AdminAudit.exists({ event: "ADMIN_CREDENTIALS_RESET_BY_OPERATOR", actorId: userId }));
});

test("admin password policy and scrypt password verifier reject weak or incorrect credentials", async () => {
  const password = "Krishi0ra!StrongPassphrase", stored = await hashPassword(password);
  assert.equal(stored.hash.length, 128);
  assert.equal(await verifyPassword(password, stored.salt, stored.hash), true);
  assert.equal(await verifyPassword("wrong password", stored.salt, stored.hash), false);
  assert.throws(() => validateAdminPassword("short"));
});
