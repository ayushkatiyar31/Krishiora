import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import express, { type RequestHandler } from "express";
import { readAuthConfig } from "../src/config/auth.ts";
import {
  connectDatabase,
  disconnectDatabase,
  requireDatabase,
} from "../src/config/database.ts";
import {
  requireActiveAccount,
  requireAnyRole,
  requireCompletedOnboarding,
  requirePermission,
  requirePhoneVerification,
  requireResourceAccess,
} from "../src/middleware/authorization.ts";
import { handleError } from "../src/middleware/http.ts";
import { requireAuth } from "../src/modules/auth/auth.routes.ts";
import { login } from "../src/modules/auth/session.service.ts";
import { Session, Audit } from "../src/modules/auth/models.ts";
import {
  effectivePermissions,
  permissions,
  registered,
  type Permission,
} from "../src/modules/authorization/policy.ts";
import { UserModel } from "../src/modules/users/user.model.ts";
import type { Role } from "../src/modules/users/user.types.ts";
import {
  parseRequest,
  parseVerification,
} from "../src/modules/auth/auth.validation.ts";
import { disposableMongo } from "./mongo.ts";

test("SMS grants are explicit and unknown, privileged and mixed roles fail closed", () => {
  const base = {
    onboardingCompleted: false,
    accountStatus: "ACTIVE" as const,
    phoneVerifiedAt: new Date(),
  };
  for (const roles of [[], ["FARMER"], ["RETAILER"]] as Role[][])
    assert.deepEqual(effectivePermissions({ ...base, roles }), [
      "account:read:self",
      "sessions:revoke:self",
    ]);
  for (const roles of [
    ["UNKNOWN"],
    ["ADMIN"],
    ["BUYER"],
    ["EXPERT"],
    ["FPO"],
    ["RETAILER", "FARMER"],
    ["FARMER", "ADMIN"],
  ] as Role[][])
    assert.deepEqual(effectivePermissions({ ...base, roles }), []);
  assert.deepEqual(
    effectivePermissions({ ...base, roles: [], accountStatus: "SUSPENDED" }),
    [],
  );
  assert.deepEqual(
    effectivePermissions({ ...base, roles: [], phoneVerifiedAt: null }),
    [],
  );
  for (const key of [
    "*",
    "__proto__",
    "admin:user:manage",
    "account:read:other",
  ])
    assert.equal(registered(key), false);
});

test("neither OTP payload accepts client-supplied authorization fields", () => {
  const phoneNumber = "9876543210";
  for (const key of [
    "roles",
    "permissions",
    "accountStatus",
    "phoneVerifiedAt",
    "onboardingCompleted",
  ]) {
    assert.throws(
      () => parseRequest({ phoneNumber, preferredLanguage: "en", [key]: true }),
      { code: "VALIDATION_FAILED" },
    );
    assert.throws(
      () =>
        parseVerification({
          phoneNumber,
          challengeId: randomBytes(32).toString("base64url"),
          otp: "000000",
          [key]: true,
        }),
      { code: "VALIDATION_FAILED" },
    );
  }
});

test(
  "isolated HTTP guards consult live MongoDB and server-owned relationships",
  { timeout: 90000 },
  async (t) => {
    const db = await disposableMongo(t);
    if (!db) return;
    t.after(disconnectDatabase);
    await connectDatabase(db.uri);
    const config = readAuthConfig({
      NODE_ENV: "test",
      JWT_ACCESS_SECRET: randomBytes(32).toString("hex"),
      OTP_HMAC_SECRET: randomBytes(32).toString("hex"),
    });
    const verified = {
      phoneNumber: "+919876543210",
      preferredLanguage: "en" as const,
    };
    const pending = await login(config, verified);
    const user = await UserModel.findOne({
      phoneNumber: verified.phoneNumber,
    }).orFail();
    const id = user._id.toString();
    const update = async (changes: Record<string, unknown>) =>
      UserModel.updateOne({ _id: user._id }, { $set: changes });
    const app = express();
    const ok: RequestHandler = (_req, res) => {
      res.sendStatus(204);
    };
    app.get("/missing", requirePermission(permissions.readAccount), ok);
    app.use(async (_req, _res, next) => {
      await requireDatabase();
      next();
    }, requireAuth(config));
    app.get(
      "/self",
      requirePhoneVerification,
      requirePermission(permissions.readAccount),
      ok,
    );
    app.get("/active", requireActiveAccount, ok);
    app.get("/onboarded", requireCompletedOnboarding, ok);
    app.get("/farmer", requireAnyRole(config, "FARMER"), ok);
    app.get("/either", requireAnyRole(config, "RETAILER", "FARMER"), ok);
    app.get(
      "/unknown",
      requirePermission("admin:user:manage" as Permission),
      ok,
    );
    app.get(
      "/missing-grant",
      (req, _res, next) => {
        req.identity!.permissions = [];
        next();
      },
      requirePermission(permissions.readAccount),
      ok,
    );
    const scoped: RequestHandler = (_req, res) => {
      assert.ok(res.locals.resource);
      res.sendStatus(204);
    };
    app.get(
      "/records/:id",
      requireAnyRole(config, "FARMER"),
      requireResourceAccess(config, {
        kind: "owner",
        find: async (key) =>
          key === "absent"
            ? null
            : { id: key, ownerId: key === "mine" ? id : "someone-else" },
      }),
      scoped,
    );
    const memberships = new Set(["village-a"]);
    app.get(
      "/groups/:id",
      requireAnyRole(config, "FARMER"),
      requireResourceAccess(config, {
        kind: "organization",
        find: async (key) => ({ id: key, organizationId: key }),
        isMember: async (subject, org) =>
          subject === id && memberships.has(org),
      }),
      scoped,
    );
    app.use(handleError);
    const server = app.listen(0, "127.0.0.1");
    t.after(() => server.close());
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const base = "http://127.0.0.1:" + address.port;
    let token = pending.access;
    async function check(
      path: string,
      status: number,
      code?: string,
      access = token,
    ) {
      const response = await fetch(base + path, {
        headers: { cookie: access ? "kr_access=" + access : "" },
      });
      assert.equal(response.status, status, path);
      if (code) assert.deepEqual(await response.json(), { code });
    }
    await check("/missing", 401, "AUTHENTICATION_REQUIRED");
    await check("/self", 401, "AUTHENTICATION_REQUIRED", "");
    await check("/self", 401, "INVALID_SESSION", "invalid");
    await check("/self", 204);
    await check("/active", 403, "ACCOUNT_NOT_ACTIVE");
    await check(
      "/farmer?roles=FARMER&accountStatus=ACTIVE",
      403,
      "ACCOUNT_NOT_ACTIVE",
    );
    await check(
      "/missing-grant?permissions=account:read:self",
      403,
      "INSUFFICIENT_PERMISSIONS",
    );
    await check("/unknown", 403, "INSUFFICIENT_PERMISSIONS");
    await update({ accountStatus: "ACTIVE", roles: ["FARMER"] });
    await check("/active", 204);
    await check("/onboarded", 403, "ONBOARDING_REQUIRED");
    await update({ onboardingCompleted: true });
    await check("/farmer", 403, "ONBOARDING_REQUIRED"); // no silent scope upgrade
    token = (await login(config, verified)).access;
    await check("/farmer", 204);
    await check("/either", 204);
    await check("/records/mine", 204);
    await check("/records/other?ownerId=" + id, 403, "ACCESS_DENIED");
    await check("/records/absent", 403, "ACCESS_DENIED");
    await check("/groups/village-a", 204);
    await check(
      "/groups/village-b?organizationId=village-a",
      403,
      "ACCESS_DENIED",
    );
    memberships.clear();
    await check("/groups/village-a", 403, "ACCESS_DENIED");
    await update({ roles: ["RETAILER"] });
    await check("/farmer?roles=FARMER", 403, "ACCESS_DENIED");
    await check("/either", 204);
    await update({ roles: ["ADMIN"] });
    await check("/self", 403, "SMS_AUTH_NOT_ALLOWED");
    await update({ roles: ["FARMER", "RETAILER"] });
    await check("/either", 403, "SMS_AUTH_NOT_ALLOWED");
    await update({ roles: ["FARMER"], accountStatus: "SUSPENDED" });
    await check("/self", 403, "ACCOUNT_SUSPENDED");
    await update({ accountStatus: "ACTIVE", phoneVerifiedAt: null });
    await check("/self", 403, "PHONE_VERIFICATION_REQUIRED");
    await update({ phoneVerifiedAt: new Date() });
    for (const event of [
      "ROLE_DENIED",
      "RESOURCE_DENIED",
      "SUSPENDED",
      "SMS_ROLE_DENIED",
    ])
      assert.ok(await Audit.exists({ event }));
    await Session.updateMany(
      { userId: user._id },
      { $set: { revokedAt: new Date() } },
    );
    await check("/self", 401, "INVALID_SESSION");
    token = (await login(config, verified)).access;
    await Session.updateMany(
      { revokedAt: null },
      { $set: { expiresAt: new Date(0) } },
    );
    await check("/farmer", 401);
    await disconnectDatabase();
    await check("/self", 503, "DATABASE_UNAVAILABLE");
  },
);
