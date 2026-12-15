import type { Request, RequestHandler } from "express";
import { AppError } from "../utils/errors.ts";
import {
  registered,
  smsEligible,
  type Permission,
} from "../modules/authorization/policy.ts";
import type { Role } from "../modules/users/user.types.ts";
import type { AuthConfig } from "../config/auth.ts";
import { auditDenial } from "../modules/auth/security.ts";

function verified(req: Request) {
  const user = req.identity;
  if (!user?.id) throw new AppError("AUTHENTICATION_REQUIRED");
  if (!smsEligible(user)) throw new AppError("ACCESS_DENIED");
  if (user.phoneVerified !== true)
    throw new AppError("PHONE_VERIFICATION_REQUIRED");
  return user;
}
function active(req: Request) {
  const user = verified(req);
  if (user.accountStatus !== "ACTIVE") throw new AppError("ACCOUNT_NOT_ACTIVE");
  return user;
}
function regular(req: Request) {
  const user = active(req);
  if (
    user.onboardingCompleted !== true ||
    user.requiresOnboarding !== false ||
    user.scope !== "regular" ||
    user.roles.length !== 1
  )
    throw new AppError("ONBOARDING_REQUIRED");
  return user;
}
export const requirePhoneVerification: RequestHandler = (req, _res, next) => {
  verified(req);
  next();
};
export const requireActiveAccount: RequestHandler = (req, _res, next) => {
  active(req);
  next();
};
export const requireCompletedOnboarding: RequestHandler = (req, _res, next) => {
  regular(req);
  next();
};

export function requirePermission(permission: Permission): RequestHandler {
  return (req, _res, next) => {
    const user = verified(req);
    if (
      !registered(permission) ||
      !Array.isArray(user.permissions) ||
      !user.permissions.includes(permission)
    )
      throw new AppError("INSUFFICIENT_PERMISSIONS");
    next();
  };
}

export function requireAnyRole(
  config: AuthConfig,
  ...allowed: Role[]
): RequestHandler {
  return async (req, _res, next) => {
    const user = regular(req);
    if (!user.roles.some((role) => allowed.includes(role))) {
      await auditDenial(config, "ROLE_DENIED", user.id);
      throw new AppError("ACCESS_DENIED");
    }
    next();
  };
}

// Only server adapters resolve relationships. The URL selects a candidate,
// never an owner or a membership. Pass the checked record to the handler.
type RecordRef = { id: string };
type Access<T extends RecordRef> =
  | {
      kind: "owner";
      find: (
        id: string,
        userId: string,
      ) => Promise<(T & { ownerId: string }) | null>;
    }
  | {
      kind: "organization";
      find: (
        id: string,
        userId: string,
      ) => Promise<(T & { organizationId: string }) | null>;
      isMember: (userId: string, organizationId: string) => Promise<boolean>;
    };

export function requireResourceAccess<T extends RecordRef>(
  config: AuthConfig,
  policy: Access<T>,
): RequestHandler {
  return async (req, res, next) => {
    const user = regular(req);
    const id = req.params.id;
    const resource =
      typeof id === "string" && id ? await policy.find(id, user.id) : null;
    if (resource && resource.id === id) {
      if (
        policy.kind === "owner" &&
        "ownerId" in resource &&
        resource.ownerId === user.id
      ) {
        res.locals.resource = resource;
        return next();
      }
      if (
        policy.kind === "organization" &&
        "organizationId" in resource &&
        typeof resource.organizationId === "string" &&
        resource.organizationId &&
        (await policy.isMember(user.id, resource.organizationId)) === true
      ) {
        res.locals.resource = resource;
        return next();
      }
    }
    await auditDenial(config, "RESOURCE_DENIED", user.id);
    throw new AppError("ACCESS_DENIED");
  };
}
