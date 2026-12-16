import { Types } from "mongoose";
import { AppError } from "../../utils/errors.ts";
import { profileTransaction } from "./profile-transaction.ts";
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
  return profileTransaction(
    id,
    "FARMER",
    version,
    { fullName: data.fullName, preferredLanguage: data.preferredLanguage },
    async (userId, session) => {
      if (version) {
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
  );
}
