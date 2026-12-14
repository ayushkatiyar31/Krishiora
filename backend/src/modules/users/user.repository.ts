import { Types } from "mongoose";
import { requireDatabase } from "../../config/database.ts";
import { databaseError } from "../../utils/errors.ts";
import { UserModel } from "./user.model.ts";
import type { PendingUser } from "./user.types.ts";

async function execute<T>(operation: () => Promise<T>): Promise<T> {
  await requireDatabase();
  try {
    return await operation();
  } catch (error) {
    throw databaseError(error);
  }
}

export function insertPendingUser({
  phoneNumber,
  fullName,
  preferredLanguage,
}: PendingUser) {
  return execute(() =>
    UserModel.create({ phoneNumber, fullName, preferredLanguage }),
  );
}

export function findByPhoneNumber(phoneNumber: string) {
  return execute(() =>
    UserModel.findOne({ phoneNumber: { $eq: phoneNumber } }).exec(),
  );
}

export function findById(id: string) {
  return execute(() => UserModel.findById(new Types.ObjectId(id)).exec());
}
