import { Types } from "mongoose";
import { requireDatabase } from "../../config/database.ts";
import { databaseError } from "../../utils/errors.ts";
import { UserModel } from "./user.model.ts";
import type {
  PendingUser,
  User,
  publicRegistrationRoles,
} from "./user.types.ts";

export function assignInitialRole(
  id: string,
  role: (typeof publicRegistrationRoles)[number],
) {
  return execute(() =>
    UserModel.updateOne(
      {
        _id: new Types.ObjectId(id),
        accountStatus: "PENDING",
        phoneVerifiedAt: { $type: "date" },
        roles: { $size: 0 },
        onboardingCompleted: false,
      },
      { $set: { roles: [role] } },
      { runValidators: true },
    ).exec(),
  );
}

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

export function recordSmsLogin(user: User) {
  const now = new Date();
  return execute(() =>
    UserModel.findOneAndUpdate(
      {
        _id: user._id,
        phoneNumber: user.phoneNumber,
        roles: { $eq: [...user.roles] },
        accountStatus: user.accountStatus,
      },
      { $set: { phoneVerifiedAt: now, lastLoginAt: now } },
      { returnDocument: "after" },
    ).exec(),
  );
}
