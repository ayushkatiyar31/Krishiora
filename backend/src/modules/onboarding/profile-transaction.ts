import mongoose, { Types } from "mongoose";
import { AppError, databaseError } from "../../utils/errors.ts";
import { UserModel } from "../users/user.model.ts";
export async function profileTransaction(
  id: string,
  role: "FARMER" | "RETAILER",
  version: number,
  identity: { fullName: string; preferredLanguage?: "hi" | "en" },
  write: (
    userId: Types.ObjectId,
    session: mongoose.ClientSession,
  ) => Promise<void>,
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
            roles: { $eq: [role] },
            phoneVerifiedAt: { $type: "date" },
            accountStatus: updating ? "ACTIVE" : "PENDING",
            onboardingCompleted: updating,
          },
          {
            $set: {
              ...identity,
              accountStatus: "ACTIVE",
              onboardingCompleted: true,
            },
          },
          { session, runValidators: true },
        );
        if (!account.matchedCount) throw new AppError("PROFILE_CONFLICT");
        await write(userId, session);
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
