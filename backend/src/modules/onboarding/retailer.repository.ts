import { Types } from "mongoose";
import { AppError } from "../../utils/errors.ts";
import { RetailerProfile } from "./retailer.model.ts";
import { profileTransaction } from "./profile-transaction.ts";
import type { parseRetailer } from "./retailer.validation.ts";

export async function readRetailer(id: string) {
  const profile = await RetailerProfile.findOne({
    userId: new Types.ObjectId(id),
  })
    .lean()
    .exec();
  if (!profile) throw new AppError("PROFILE_NOT_FOUND");
  const {
    ownerName,
    shopName,
    businessCategory,
    contactNumber,
    state,
    district,
    villageCity,
    pinCode,
    address,
    productCategories,
    registrationNumber,
    licenceNumber,
    version,
    businessVerificationStatus,
  } = profile;
  return {
    ownerName,
    shopName,
    businessCategory,
    contactNumber,
    state,
    district,
    villageCity,
    pinCode,
    address,
    productCategories,
    version,
    businessVerificationStatus,
    ...(registrationNumber ? { registrationNumber } : {}),
    ...(licenceNumber ? { licenceNumber } : {}),
  };
}

export async function retailerStatus(id: string) {
  const profile = await RetailerProfile.findOne({
    userId: new Types.ObjectId(id),
  })
    .select("businessVerificationStatus")
    .lean()
    .exec();
  return profile?.businessVerificationStatus;
}

export function saveRetailer(
  id: string,
  { data, version }: ReturnType<typeof parseRetailer>,
) {
  return profileTransaction(
    id,
    "RETAILER",
    version,
    { fullName: data.ownerName },
    async (userId, session) => {
      if (!version) {
        await new RetailerProfile({ ...data, userId, version: 1 }).save({
          session,
        });
        return;
      }
      const result = await RetailerProfile.updateOne(
        {
          userId,
          version,
          businessVerificationStatus: {
            $in: ["UNVERIFIED", "REJECTED", "NEEDS_RESUBMISSION"],
          },
        },
        { $set: data, $inc: { version: 1 } },
        { session, runValidators: true },
      );
      if (!result.modifiedCount) throw new AppError("PROFILE_CONFLICT");
    },
  );
}
