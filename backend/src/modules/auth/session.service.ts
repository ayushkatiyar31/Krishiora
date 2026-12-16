import type { AuthConfig } from "../../config/auth.ts";
import { AppError } from "../../utils/errors.ts";
import {
  createPendingUser,
  findUserById,
  findUserByPhoneNumber,
} from "../users/user.service.ts";
import { recordSmsLogin } from "../users/user.repository.ts";
import type { User } from "../users/user.types.ts";
import { effectivePermissions, smsEligible } from "../authorization/policy.ts";
import * as repository from "./session.repository.ts";
import type { Stored } from "./session.repository.ts";
import {
  audit,
  auditDenial,
  limit,
  opaque,
  randomToken,
  readAccess,
  refreshDigest,
  signAccess,
} from "./security.ts";
import type { verifyOtp } from "./otp.service.ts";

async function eligible(c: AuthConfig, user: User | null) {
  if (!user) throw new AppError("INVALID_SESSION");
  if (user.accountStatus === "SUSPENDED") {
    await auditDenial(c, "SUSPENDED", user._id.toString());
    throw new AppError("ACCOUNT_SUSPENDED");
  }
  if (!smsEligible(user)) {
    await auditDenial(c, "SMS_ROLE_DENIED", user._id.toString());
    throw new AppError("SMS_AUTH_NOT_ALLOWED");
  }
  return user;
}
function scope(user: User) {
  return user.accountStatus === "ACTIVE" &&
    user.onboardingCompleted &&
    user.roles.length === 1
    ? ("regular" as const)
    : ("onboarding" as const);
}
export async function login(
  c: AuthConfig,
  verified: Awaited<ReturnType<typeof verifyOtp>>,
) {
  let found = await findUserByPhoneNumber(verified.phoneNumber);
  if (!found) {
    try {
      found = await createPendingUser(verified);
    } catch (error) {
      if (!(error instanceof AppError && error.code === "DUPLICATE_PHONE"))
        throw error;
      found = await findUserByPhoneNumber(verified.phoneNumber);
    }
  }
  const user = await recordSmsLogin(await eligible(c, found));
  if (!user) throw new AppError("INVALID_SESSION");
  const now = new Date(),
    expiresAt = new Date(now.getTime() + c.sessionMs);
  const sid = randomToken(),
    refresh = randomToken();
  const access = await signAccess(c, user._id.toString(), sid, expiresAt);
  await repository.insert({
    _id: sid,
    userId: user._id,
    scope: scope(user),
    refreshDigest: refreshDigest(refresh),
    authenticatedAt: now,
    expiresAt,
  });
  await audit(c, "LOGIN");
  return { access, refresh, expiresAt };
}

function live(session: Stored | null) {
  if (!session || session.revokedAt || session.method !== "SMS")
    throw new AppError("INVALID_SESSION");
  if (session.expiresAt.getTime() <= Date.now())
    throw new AppError("SESSION_EXPIRED");
  return session;
}
async function account(c: AuthConfig, session: Stored) {
  const user = await eligible(c, await findUserById(session.userId.toString()));
  if (!user.phoneVerifiedAt) throw new AppError("PHONE_VERIFICATION_REQUIRED");
  return user;
}
export async function authenticate(c: AuthConfig, access?: string) {
  const { sub, sid } = await readAccess(c, access);
  const session = live(await repository.byUser(sid, sub));
  const user = await account(c, session);
  const level = session.scope === "regular" ? scope(user) : "onboarding";
  return {
    id: sub,
    fullName: user.fullName,
    phoneNumber: user.phoneNumber,
    roles: user.roles,
    permissions: effectivePermissions(user),
    preferredLanguage: user.preferredLanguage,
    accountStatus: user.accountStatus,
    phoneVerified: true,
    onboardingCompleted: user.onboardingCompleted,
    requiresOnboarding: scope(user) === "onboarding",
    scope: level,
  };
}
export type Identity = Awaited<ReturnType<typeof authenticate>>;

async function revoke(c: AuthConfig, id: string, reason: string) {
  const result = await repository.revoke(id, reason);
  if (result.modifiedCount) await audit(c, "REVOKED");
}
async function replay(c: AuthConfig, id: string): Promise<never> {
  await revoke(c, id, "replay");
  await audit(c, "REPLAY");
  throw new AppError("INVALID_SESSION");
}
export async function rotate(c: AuthConfig, token?: string) {
  if (!token || !opaque.test(token)) throw new AppError("INVALID_SESSION");
  const hash = refreshDigest(token);
  const session = live(await repository.byDigest(hash));
  const sid = session._id;
  if (session.refreshDigest !== hash) return replay(c, sid);
  if (session.history.length >= 2048) {
    await revoke(c, sid, "rotation_limit");
    throw new AppError("SESSION_EXPIRED");
  }
  await limit(c, "session", sid, c.refreshSession);
  const user = await account(c, session);
  const refresh = randomToken(),
    expiresAt = session.expiresAt;
  const access = await signAccess(c, user._id.toString(), sid, expiresAt);
  const result = await repository.replaceDigest(
    sid,
    hash,
    refreshDigest(refresh),
  );
  // A concurrent winner has spent the token. Invalidate its replacement too.
  if (!result.modifiedCount) return replay(c, sid);
  await audit(c, "REFRESH");
  return { access, refresh, expiresAt };
}
export async function logout(c: AuthConfig, access?: string, refresh?: string) {
  const ids = new Set<string>();
  if (refresh && opaque.test(refresh)) {
    const session = await repository.byDigest(refreshDigest(refresh));
    if (session) ids.add(session._id);
  }
  if (access) {
    try {
      ids.add((await readAccess(c, access)).sid);
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
    }
  }
  for (const id of ids) await revoke(c, id, "logout");
  await audit(c, "LOGOUT");
}
export async function logoutAll(c: AuthConfig, userId: string) {
  await repository.revokeAll(userId);
  await audit(c, "REVOKED");
  await audit(c, "LOGOUT");
}
