import { timingSafeEqual } from "node:crypto";
import type { AuthConfig } from "../../config/auth.ts";
import { AppError, databaseError } from "../../utils/errors.ts";
import * as repository from "./otp.repository.ts";
import {
  audit,
  generateOtp,
  hour,
  mac,
  randomToken,
  retry,
} from "./security.ts";
import { message, type SmsProvider } from "./sms.ts";
import type { parseRequest, parseVerification } from "./auth.validation.ts";

function checkWindow(times: Date[], max: number) {
  const oldest = times[max - 1];
  if (oldest && oldest.getTime() + hour > Date.now())
    throw new AppError(
      "RATE_LIMIT_EXCEEDED",
      retry(new Date(oldest.getTime() + hour)),
    );
}

export async function requestOtp(
  c: AuthConfig,
  sms: SmsProvider | undefined,
  { phoneNumber, language }: ReturnType<typeof parseRequest>,
) {
  if (!sms) throw new AppError("SMS_PROVIDER_UNAVAILABLE");
  const now = new Date();
  const challengeId = randomToken(),
    otp = generateOtp();
  const expiresAt = new Date(now.getTime() + c.otpSeconds * 1000);
  const resendAt = new Date(now.getTime() + c.cooldown * 1000);
  try {
    await repository.reserve(c, phoneNumber, now, {
      challengeId,
      language,
      digest: mac(c, "SMS_LOGIN", phoneNumber, challengeId, otp),
      expiresAt,
      resendAt,
    });
  } catch (error) {
    if (databaseError(error).code !== "DUPLICATE_KEY") throw error;
    const current = await repository.quota(phoneNumber);
    if (current) {
      checkWindow(current.requests, c.requests);
      checkWindow(current.failures, c.failures);
    }
    throw new AppError(
      "OTP_RESEND_COOLDOWN",
      current ? retry(current.resendAt) : 1,
    );
  }
  let sent = false;
  try {
    sent =
      (
        await sms.send({
          phoneNumber,
          otp,
          language,
          message: message(language, otp),
        })
      ).accepted === true;
  } catch {
    /* Provider errors may contain the complete SMS. */
  }
  const result = await repository.markDelivery(phoneNumber, challengeId, sent);
  if (!sent || !result.modifiedCount) {
    await audit(c, "SMS_FAILED");
    throw new AppError("SMS_DELIVERY_FAILED");
  }
  await audit(c, "OTP_ACCEPTED");
  return { challengeId, expiresAt, resendAt };
}

export async function verifyOtp(
  c: AuthConfig,
  { phoneNumber, challengeId, otp }: ReturnType<typeof parseVerification>,
) {
  const current = await repository.findCurrent(phoneNumber, challengeId);
  if (!current) throw new AppError("INVALID_OTP");
  if (current.expiresAt.getTime() <= Date.now())
    throw new AppError("OTP_EXPIRED");
  checkWindow(current.failures, c.failures);
  if (current.attempts >= c.attempts)
    throw new AppError("OTP_ATTEMPTS_EXCEEDED", retry(current.resendAt));
  const valid = timingSafeEqual(
    Buffer.from(current.digest, "hex"),
    Buffer.from(mac(c, "SMS_LOGIN", phoneNumber, challengeId, otp), "hex"),
  );
  const result = await repository.recordAttempt(
    c,
    phoneNumber,
    challengeId,
    valid,
  );
  if (!result) throw new AppError("INVALID_OTP");
  if (!valid) {
    checkWindow(result.failures, c.failures);
    if (result.attempts >= c.attempts)
      throw new AppError("OTP_ATTEMPTS_EXCEEDED", retry(result.resendAt));
    throw new AppError("INVALID_OTP");
  }
  await audit(c, "OTP_VERIFIED");
  return { phoneNumber, preferredLanguage: result.language };
}
