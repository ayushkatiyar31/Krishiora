import type { Types } from "mongoose";

export const roles = [
  "FARMER",
  "RETAILER",
  "ADMIN",
  "EXPERT",
  "BUYER",
  "FPO",
] as const;
export type Role = (typeof roles)[number];

// Eligibility for a future flow only. No role is granted at account creation.
export const publicRegistrationRoles = [
  "FARMER",
  "RETAILER",
] as const satisfies readonly Role[];
export const languages = ["hi", "en"] as const;
export const accountStatuses = ["PENDING", "ACTIVE", "SUSPENDED"] as const;

export interface User {
  _id: Types.ObjectId;
  fullName?: string;
  phoneNumber: string;
  roles: Role[];
  preferredLanguage: (typeof languages)[number];
  phoneVerifiedAt: Date | null;
  accountStatus: (typeof accountStatuses)[number];
  onboardingCompleted: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type PendingUser = Pick<User, "phoneNumber"> &
  Partial<Pick<User, "fullName" | "preferredLanguage">>;
