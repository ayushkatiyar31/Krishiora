import { AppError } from "../../utils/errors.ts";
import { normalizePhoneNumber } from "../users/user.validation.ts";
import { opaque } from "./security.ts";

export function fields(input: unknown, keys: string[]) {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Object.keys(input).length !== keys.length ||
    !keys.every((k) => Object.hasOwn(input, k))
  )
    throw new AppError("VALIDATION_FAILED");
  return input as Record<string, unknown>;
}
export function parseRequest(input: unknown) {
  const { phoneNumber, preferredLanguage } = fields(input, [
    "phoneNumber",
    "preferredLanguage",
  ]);
  if (preferredLanguage !== "hi" && preferredLanguage !== "en")
    throw new AppError("VALIDATION_FAILED");
  return {
    phoneNumber: normalizePhoneNumber(phoneNumber),
    language: preferredLanguage as "hi" | "en",
  };
}
export function parseVerification(input: unknown) {
  const { phoneNumber, challengeId, otp } = fields(input, [
    "phoneNumber",
    "challengeId",
    "otp",
  ]);
  if (
    typeof challengeId !== "string" ||
    !opaque.test(challengeId) ||
    typeof otp !== "string" ||
    !/^\d{6}$/.test(otp)
  )
    throw new AppError("VALIDATION_FAILED");
  return { phoneNumber: normalizePhoneNumber(phoneNumber), challengeId, otp };
}
