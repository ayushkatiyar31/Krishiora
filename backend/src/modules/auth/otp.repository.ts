import type { AuthConfig } from "../../config/auth.ts";
import { Challenge, type OtpRecord } from "./models.ts";
import { hour } from "./security.ts";

// Newest first. Keep both rolling budgets on the phone document so that
// replacement and failure cannot reset or overspend one another's quotas.
function room(field: "requests" | "failures", max: number) {
  return {
    [field + "." + (max - 1)]: { $not: { $gt: new Date(Date.now() - hour) } },
  };
}
function push(now: Date, max: number) {
  return { $each: [now], $position: 0, $slice: max };
}
type Reservation = Pick<
  OtpRecord,
  "challengeId" | "language" | "digest" | "expiresAt" | "resendAt"
>;
export function reserve(
  c: AuthConfig,
  phone: string,
  now: Date,
  challenge: Reservation,
) {
  return Challenge.updateOne(
    {
      _id: phone,
      resendAt: { $lte: now },
      ...room("requests", c.requests),
      ...room("failures", c.failures),
    },
    {
      $set: {
        ...challenge,
        purpose: "SMS_LOGIN",
        delivery: "PENDING",
        consumedAt: null,
        attempts: 0,
        cleanupAt: new Date(now.getTime() + hour),
      },
      $push: { requests: push(now, c.requests) },
    },
    { upsert: true },
  );
}
export const quota = (phone: string) =>
  Challenge.findById(phone).select("requests failures resendAt");
export function markDelivery(
  phone: string,
  challengeId: string,
  sent: boolean,
) {
  return Challenge.updateOne(
    {
      _id: phone,
      challengeId,
      delivery: "PENDING",
      expiresAt: { $gt: new Date() },
    },
    { $set: { delivery: sent ? "SENT" : "FAILED" } },
  );
}
function current(phone: string, challengeId: string) {
  return {
    _id: phone,
    challengeId,
    purpose: "SMS_LOGIN",
    delivery: "SENT",
    consumedAt: null,
  } as const;
}
export const findCurrent = (phone: string, challengeId: string) =>
  Challenge.findOne(current(phone, challengeId));
export function recordAttempt(
  c: AuthConfig,
  phone: string,
  challengeId: string,
  valid: boolean,
) {
  const now = new Date();
  return Challenge.findOneAndUpdate(
    {
      ...current(phone, challengeId),
      attempts: { $lt: c.attempts },
      expiresAt: { $gt: now },
      ...room("failures", c.failures),
    },
    valid
      ? { $set: { consumedAt: now } }
      : {
          $inc: { attempts: 1 },
          $push: { failures: push(now, c.failures) },
          $set: { cleanupAt: new Date(now.getTime() + hour) },
        },
    { returnDocument: "after" },
  );
}
