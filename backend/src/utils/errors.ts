import mongoose from "mongoose";

const statuses = {
  INVALID_PHONE_NUMBER: 400,
  INVALID_USER_INPUT: 400,
  VALIDATION_FAILED: 400,
  DUPLICATE_PHONE: 409,
  DUPLICATE_KEY: 409,
  DATABASE_UNAVAILABLE: 503,
  DATABASE_INDEX_ERROR: 503,
  DATABASE_OPERATION_FAILED: 500,
} as const;

export class AppError extends Error {
  readonly code: keyof typeof statuses;
  readonly status: number;

  constructor(code: keyof typeof statuses) {
    super(code);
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
