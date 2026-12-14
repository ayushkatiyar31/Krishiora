import { model, Schema } from "mongoose";
import { accountStatuses, languages, roles, type User } from "./user.types.ts";
import { normalizePhoneNumber } from "./user.validation.ts";

// Explicit response allowlist. Keep identity and access-control data internal.
export function serializeUser(user: User) {
  return {
    preferredLanguage: user.preferredLanguage,
    onboardingCompleted: user.onboardingCompleted,
  };
}

const schema = new Schema<User>(
  {
    fullName: { type: String, trim: true, maxlength: 120 },
    phoneNumber: {
      type: String,
      required: true,
      set: normalizePhoneNumber,
      match: /^\+91[6-9]\d{9}$/,
    },
    roles: {
      type: [{ type: String, enum: roles, required: true }],
      required: true,
      castNonArrays: false,
      default: () => [],
      validate: (values: string[]) => new Set(values).size === values.length,
    },
    preferredLanguage: {
      type: String,
      required: true,
      enum: languages,
      default: "hi",
    },
    phoneVerifiedAt: { type: Date, default: null },
    accountStatus: {
      type: String,
      required: true,
      enum: accountStatuses,
      default: "PENDING",
    },
    onboardingCompleted: { type: Boolean, required: true, default: false },
    lastLoginAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    strict: "throw",
    bufferCommands: false,
    autoCreate: false,
    autoIndex: false,
    toJSON: { transform: (doc) => serializeUser(doc) },
    toObject: { transform: (doc) => serializeUser(doc) },
  },
);

schema.index({ phoneNumber: 1 }, { unique: true });
export const UserModel = model<User>("User", schema);
