import mongoose from "mongoose";

const statuses = {
  SHOP_NOT_FOUND: 404,
  CROP_AREA: 409,
  CROP_PARENT_LOCKED: 409,
  INVALID_CYCLE: 400,
  CYCLE_TRANSITION: 409,
  INVALID_SOIL_CARD: 400,
  FARM_NOT_FOUND: 404,
  FARM_CONFLICT: 409,
  INVALID_RETAILER_PROFILE: 400,
  INVALID_RETAILER_VERIFICATION: 400,
  RETAILER_VERIFICATION_CONFLICT: 409,
  RETAILER_VERIFICATION_DOCUMENT_NOT_FOUND: 404,
  INVALID_RETAILER_SHOP: 400,
  RETAILER_SHOP_CONFLICT: 409,
  RETAILER_SHOP_VERIFICATION_REQUIRED: 403,
  INVALID_FARMER_PROFILE: 400,
  PROFILE_CONFLICT: 409,
  PROFILE_NOT_FOUND: 404,
  TRANSACTIONS_UNAVAILABLE: 503,
  INVALID_ROLE_SELECTION: 400,
  ROLE_ALREADY_SELECTED: 409,
  ONBOARDING_NOT_ELIGIBLE: 403,
  ACCOUNT_NOT_PENDING: 403,
  METHOD_NOT_ALLOWED: 405,
  UNSUPPORTED_MEDIA_TYPE: 415,
  INVALID_OTP: 400,
  OTP_EXPIRED: 400,
  OTP_ATTEMPTS_EXCEEDED: 429,
  OTP_RESEND_COOLDOWN: 429,
  RATE_LIMIT_EXCEEDED: 429,
  SMS_DELIVERY_FAILED: 502,
  SMS_PROVIDER_UNAVAILABLE: 503,
  AUTHENTICATION_REQUIRED: 401,
  INVALID_SESSION: 401,
  SESSION_EXPIRED: 401,
  ACCOUNT_SUSPENDED: 403,
  ACCESS_DENIED: 403,
  INSUFFICIENT_PERMISSIONS: 403,
  ACCOUNT_NOT_ACTIVE: 403,
  PHONE_VERIFICATION_REQUIRED: 403,
  ONBOARDING_REQUIRED: 403,
  SMS_AUTH_NOT_ALLOWED: 403,
  CSRF_REJECTED: 403,
  INVALID_PHONE_NUMBER: 400,
  INVALID_USER_INPUT: 400,
  VALIDATION_FAILED: 400,
  DUPLICATE_PHONE: 409,
  DUPLICATE_KEY: 409,
  DATABASE_UNAVAILABLE: 503,
  DATABASE_INDEX_ERROR: 503,
  DATABASE_OPERATION_FAILED: 500,
  REDIS_UNAVAILABLE: 503,
  WEATHER_PROVIDER_UNAVAILABLE: 503,
  WEATHER_LOCATION_UNAVAILABLE: 422,
  WEATHER_UNAVAILABLE: 502,
  MARKET_PROVIDER_UNAVAILABLE: 503,
  MARKET_DATA_UNAVAILABLE: 502,
  ALERT_NOT_FOUND: 404,
  ADMIN_AUTH_UNAVAILABLE: 503,
  ADMIN_INVALID_CREDENTIALS: 401,
  ADMIN_PASSWORD_POLICY: 400,
  ADMIN_SESSION_REVOKED: 401,
  ADMIN_SESSION_EXPIRED: 401,
  ADMIN_SESSION_NOT_FOUND: 404,
} as const;

export class AppError extends Error {
  readonly code: keyof typeof statuses;
  readonly status: number;

  readonly retryAfter?: number;
  constructor(code: keyof typeof statuses, retryAfter?: number) {
    super(code);
    this.retryAfter = retryAfter;
    this.code = code;
    this.status = statuses[code];
  }
}

// Never forward driver messages, keyValue, rejected values or connection details.
export function databaseError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (
    error instanceof mongoose.Error.ValidationError ||
    error instanceof mongoose.Error.CastError
  ) {
    return new AppError("VALIDATION_FAILED");
  }
  if (
    error instanceof mongoose.mongo.MongoServerError &&
    error.code === 11000
  ) {
    return new AppError(
      error.keyPattern?.phoneNumber === 1 ? "DUPLICATE_PHONE" : "DUPLICATE_KEY",
    );
  }
  if (
    error instanceof mongoose.mongo.MongoNetworkError ||
    error instanceof mongoose.mongo.MongoServerSelectionError ||
    error instanceof mongoose.Error.MongooseServerSelectionError ||
    error instanceof mongoose.mongo.MongoOperationTimeoutError
  ) {
    return new AppError("DATABASE_UNAVAILABLE");
  }
  return new AppError("DATABASE_OPERATION_FAILED");
}
