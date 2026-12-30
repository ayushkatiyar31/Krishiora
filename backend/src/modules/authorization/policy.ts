import {
  publicRegistrationRoles,
  type Role,
  type User,
} from "../users/user.types.ts";

export const permissions = {
  manageTwins: "twins:manage:self",
  useCropHealth: "crop-health:use:self",
  useSaathi: "saathi:use:self",
  manageFarms: "farms:manage:self",
  manageProfit: "profit:manage:self",
  createRetailer: "retailer-profile:create:self",
  readRetailer: "retailer-profile:read:self",
  updateRetailer: "retailer-profile:update:self",
  createFarmer: "farmer-profile:create:self",
  readFarmer: "farmer-profile:read:self",
  updateFarmer: "farmer-profile:update:self",
  selectRole: "onboarding:select-role:self",
  readAccount: "account:read:self",
  revokeSessions: "sessions:revoke:self",
  discoverVerifiedShops: "shops:discover:verified",
} as const;
export type Permission = (typeof permissions)[keyof typeof permissions];
const self = [permissions.readAccount, permissions.revokeSessions] as const;

// No grants are implied by seniority. Unselected is a lifecycle case, not a role.
const grants: Record<Role, readonly Permission[]> = {
  FARMER: self,
  RETAILER: self,
  ADMIN: [],
  EXPERT: [],
  BUYER: [],
  FPO: [],
};

export function smsEligible(user: Pick<User, "accountStatus" | "roles">) {
  return (
    (user.accountStatus === "ACTIVE" || user.accountStatus === "PENDING") &&
    Array.isArray(user.roles) &&
    (user.roles.length === 0 ||
      (user.roles.length === 1 &&
        publicRegistrationRoles.some((role) => role === user.roles[0])))
  );
}

export function effectivePermissions(
  user: Pick<
    User,
    "roles" | "accountStatus" | "phoneVerifiedAt" | "onboardingCompleted"
  >,
): Permission[] {
  if (
    !smsEligible(user) ||
    !(user.phoneVerifiedAt instanceof Date) ||
    !Number.isFinite(user.phoneVerifiedAt.getTime())
  )
    return [];
  const role = user.roles[0];
  if (role === "RETAILER") {
    if (user.accountStatus === "PENDING" && user.onboardingCompleted === false)
      return [...self, permissions.createRetailer];
    if (user.accountStatus === "ACTIVE" && user.onboardingCompleted === true)
      return [...self, permissions.readRetailer, permissions.updateRetailer];
  }
  if (role === "FARMER") {
    if (user.accountStatus === "PENDING" && user.onboardingCompleted === false)
      return [...self, permissions.createFarmer];
    if (user.accountStatus === "ACTIVE" && user.onboardingCompleted === true)
      return [
        ...self,
        permissions.readFarmer,
        permissions.updateFarmer,
        permissions.manageFarms,
        permissions.manageProfit,
        permissions.manageTwins,
        permissions.discoverVerifiedShops,
        permissions.useSaathi,
        permissions.useCropHealth,
      ];
  }
  if (
    user.roles.length === 0 &&
    user.accountStatus === "PENDING" &&
    user.onboardingCompleted === false
  )
    return [...self, permissions.selectRole];
  return [...(role === undefined ? self : grants[role])];
}

export function registered(permission: string): permission is Permission {
  return Object.values(permissions).some((value) => value === permission);
}
