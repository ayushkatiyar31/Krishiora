import mongoose, { Types } from "mongoose";
import { AppError, databaseError } from "../../utils/errors.ts";
import { UserModel } from "../users/user.model.ts";
import { FarmerProfile } from "./farmer.model.ts";
import type { parseProfile } from "./farmer.validation.ts";

export async function readProfile(id: string) {
  const profile = await FarmerProfile.findOne({
    userId: new Types.ObjectId(id),
  })
    .lean()
    .exec();
  if (!profile) throw new AppError("PROFILE_NOT_FOUND");
  const {
    fullName,
    state,
    district,
    village,
    preferredLanguage,
    activities,
    majorCrops,
    landSize,
    landUnit,
    version,
  } = profile;
  return {
    fullName,
    state,
    district,
    village,
    preferredLanguage,
    activities,
    majorCrops,
    version,
    ...(landSize != null ? { landSize, landUnit } : {}),
  };
}

export async function saveProfile(
  id: string,
  { data, version }: ReturnType<typeof parseProfile>,
) {
  const userId = new Types.ObjectId(id);
  const updating = version > 0;
  try {
    // Standalone servers cannot commit an account and profile together.
    // Check before the first write regardless of driver-specific errors.
    const db = mongoose.connection.db;
    if (!db) throw new AppError("DATABASE_UNAVAILABLE");
    const hello = await db.command({ hello: 1 }, { timeoutMS: 1500 });
    if (!hello.setName && hello.msg !== "isdbgrid")
      throw new AppError("TRANSACTIONS_UNAVAILABLE");
    await mongoose.connection.transaction(
      async (session) => {
        // Recheck ownership and eligibility in the same write as the transition.
        const account = await UserModel.updateOne(
          {
            _id: userId,
            roles: { $eq: ["FARMER"] },
            phoneVerifiedAt: { $type: "date" },
            accountStatus: updating ? "ACTIVE" : "PENDING",
            onboardingCompleted: updating,
          },
          {
            $set: {
              fullName: data.fullName,
              preferredLanguage: data.preferredLanguage,
              accountStatus: "ACTIVE",
              onboardingCompleted: true,
            },
          },
          { session, runValidators: true },
        );
        if (!account.matchedCount) throw new AppError("PROFILE_CONFLICT");
        if (updating) {
          const result = await FarmerProfile.updateOne(
            { userId, version },
            { $set: data, $inc: { version: 1 } },
            { session, runValidators: true },
          );
          if (!result.modifiedCount) throw new AppError("PROFILE_CONFLICT");
        } else {
          await new FarmerProfile({ ...data, userId, version: 1 }).save({
            session,
          });
        }
      },
      { readPreference: "primary", writeConcern: { w: "majority" } },
    );
  } catch (error) {
    if (error instanceof mongoose.mongo.MongoServerError) {
      if (error.code === 11000) throw new AppError("PROFILE_CONFLICT");
      if (error.code === 20) throw new AppError("TRANSACTIONS_UNAVAILABLE");
    }
    throw databaseError(error);
  }
}
