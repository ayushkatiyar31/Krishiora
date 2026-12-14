import { parsePhoneNumberFromString } from "libphonenumber-js/max";
import { AppError } from "../../utils/errors.ts";
import type { PendingUser } from "./user.types.ts";

export function normalizePhoneNumber(input: unknown): string {
  if (
    typeof input !== "string" ||
    input.length > 40 ||
    !/^(?:\+91[ -]?)?[6-9](?:[ -]?\d){9}$/.test(input.trim())
  ) {
    throw new AppError("INVALID_PHONE_NUMBER");
  }
  const digits = input.replace(/[ -]/g, "").trim().slice(-10);
  const phone = parsePhoneNumberFromString("+91" + digits);
  if (
    phone?.country !== "IN" ||
    !phone.isValid() ||
    phone.getType() !== "MOBILE"
  ) {
    throw new AppError("INVALID_PHONE_NUMBER");
  }
  return phone.number;
}

export function parseUserId(input: unknown): string {
  if (typeof input !== "string" || !/^[a-f\d]{24}$/i.test(input)) {
    throw new AppError("INVALID_USER_INPUT");
  }
  return input;
}

export function parsePendingUser(input: unknown): PendingUser {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    !Object.hasOwn(input, "phoneNumber") ||
    Object.keys(input).some(
      (key) => !["phoneNumber", "preferredLanguage", "fullName"].includes(key),
    )
  ) {
    throw new AppError("INVALID_USER_INPUT");
  }
  const { phoneNumber, fullName, preferredLanguage } = input as Record<
    string,
    unknown
  >;
  const user: PendingUser = { phoneNumber: normalizePhoneNumber(phoneNumber) };
  if (fullName !== undefined) {
    if (
      typeof fullName !== "string" ||
      !fullName.trim() ||
      fullName.trim().length > 120
    ) {
      throw new AppError("INVALID_USER_INPUT");
    }
    user.fullName = fullName.trim();
  }
  if (preferredLanguage !== undefined) {
    if (preferredLanguage !== "hi" && preferredLanguage !== "en") {
      throw new AppError("INVALID_USER_INPUT");
    }
    user.preferredLanguage = preferredLanguage;
  }
  return user;
}
