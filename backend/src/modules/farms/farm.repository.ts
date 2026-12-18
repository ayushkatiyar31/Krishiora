import mongoose, { Types } from "mongoose";
import { AppError, databaseError } from "../../utils/errors.ts";
import { UserModel } from "../users/user.model.ts";
import { Farm, LandParcel } from "./farm.model.ts";
import { guardParent, CropCycle } from "./crop.model.ts";
import { fits } from "./crop.validation.ts";
import type { parseFarm, parseParcel, listing } from "./farm.validation.ts";

type FarmData = ReturnType<typeof parseFarm>["data"];
type ParcelData = ReturnType<typeof parseParcel>["data"];
type Query = ReturnType<typeof listing>;
const oid = (id: string) => new Types.ObjectId(id);
const literal = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const filter = (q: Query) => ({
  status: q.status,
  ...(q.search ? { name: { $regex: literal(q.search), $options: "i" } } : {}),
});
const pageSize = 12;
export function areaTotals(rows: { area: number; unit: string }[]) {
  const byUnit: Record<string, number> = {};
  let hectares = 0;
  for (const row of rows) {
    byUnit[row.unit] = (byUnit[row.unit] ?? 0) + row.area;
    if (row.unit === "HECTARE") hectares += row.area;
    if (row.unit === "ACRE") hectares += row.area * 0.40468564224;
  }
  return {
    byUnit,
    hectares,
    complete: !rows.some(
      (row) => row.unit !== "ACRE" && row.unit !== "HECTARE",
    ),
  };
}
function farmView(f: InstanceType<typeof Farm>) {
  return {
    id: f.id as string,
    name: f.name,
    state: f.state,
    district: f.district,
    village: f.village,
    ownershipType: f.ownershipType,
    latitude: f.latitude,
    longitude: f.longitude,
    status: f.status,
    version: f.version,
  };
}
function parcelView(p: InstanceType<typeof LandParcel>) {
  return {
    id: p.id as string,
    name: p.name,
    area: p.area,
    unit: p.unit,
    description: p.description,
    status: p.status,
    version: p.version,
  };
}
export async function transaction<T>(
  userId: string,
  work: (s: mongoose.ClientSession) => Promise<T>,
) {
  try {
    return await mongoose.connection.transaction(
      async (s) => {
        const eligible = await UserModel.updateOne(
          {
            _id: oid(userId),
            roles: { $eq: ["FARMER"] },
            accountStatus: "ACTIVE",
            onboardingCompleted: true,
            phoneVerifiedAt: { $type: "date" },
          },
          { $currentDate: { updatedAt: true } },
          { session: s },
        );
        if (!eligible.matchedCount) throw new AppError("ACCESS_DENIED");
        return work(s);
      },
      {
        readPreference: "primary",
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
      },
    );
  } catch (error) {
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 20)
      throw new AppError("TRANSACTIONS_UNAVAILABLE");
    throw databaseError(error);
  }
}
export async function listFarms(userId: string, q: Query) {
  const where = { userId: oid(userId), ...filter(q) };
  const [items, total] = await Promise.all([
    Farm.find(where)
      .sort({ _id: -1 })
      .skip((q.page - 1) * pageSize)
      .limit(pageSize),
    Farm.countDocuments(where),
  ]);
  return { items: items.map(farmView), total, page: q.page, pageSize };
}
export async function detail(userId: string, farmId: string, q: Query) {
  // Snapshot keeps parcel totals and parent version consistent with each other.
  try {
    return await mongoose.connection.transaction(
      async (s) => {
        const farm = await Farm.findOne({
          _id: oid(farmId),
          userId: oid(userId),
        }).session(s);
        if (!farm) throw new AppError("FARM_NOT_FOUND");
        const where = { farmId: farm._id, ...filter(q) };
        const parcels = await LandParcel.find(where)
          .sort({ _id: -1 })
          .skip((q.page - 1) * pageSize)
          .limit(pageSize)
          .session(s);
        const total = await LandParcel.countDocuments(where).session(s);
        const areas = await LandParcel.aggregate<{
          unit: string;
          area: number;
        }>([
          { $match: { farmId: farm._id, status: "ACTIVE" } },
          { $group: { _id: "$unit", area: { $sum: "$area" } } },
          { $project: { _id: 0, unit: "$_id", area: 1 } },
        ]).session(s);
        return {
          ...farmView(farm),
          totals: areaTotals(areas),
          parcels: {
            items: parcels.map(parcelView),
            total,
            page: q.page,
            pageSize,
          },
        };
      },
      { readConcern: { level: "snapshot" }, readPreference: "primary" },
    );
  } catch (error) {
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 20)
      throw new AppError("TRANSACTIONS_UNAVAILABLE");
    throw databaseError(error);
  }
}
export async function createFarm(
  userId: string,
  data: FarmData,
  requestId: string,
) {
  return transaction(userId, async (s) => {
    const previous = await Farm.findOne({
      userId: oid(userId),
      requestId,
    }).session(s);
    if (previous) return farmView(previous);
    const farm = new Farm({ ...data, userId: oid(userId), requestId });
    await farm.save({ session: s });
    return farmView(farm);
  });
}
export async function updateFarm(
  userId: string,
  farmId: string,
  version: number,
  data?: FarmData,
) {
  return transaction(userId, async (s) => {
    const farm = await Farm.findOneAndUpdate(
      { _id: oid(farmId), userId: oid(userId), status: "ACTIVE", version },
      {
        $set: data ?? { status: "ARCHIVED" },
        ...(data && data.latitude === undefined
          ? { $unset: { latitude: 1, longitude: 1 } }
          : {}),
        $inc: { version: 1 },
      },
      { session: s, returnDocument: "after", runValidators: true },
    );
    if (!farm) throw new AppError("FARM_CONFLICT");
    if (!data) await guardParent(s, { farmId });
    return farmView(farm);
  });
}
export async function saveParcel(
  userId: string,
  farmId: string,
  farmVersion: number,
  data?: ParcelData,
  parcelId?: string,
  version?: number,
) {
  return transaction(userId, async (s) => {
    const parent = await Farm.updateOne(
      {
        _id: oid(farmId),
        userId: oid(userId),
        status: "ACTIVE",
        version: farmVersion,
      },
      { $inc: { version: 1 } },
      { session: s },
    );
    if (!parent.modifiedCount) throw new AppError("FARM_CONFLICT");
    if (parcelId) {
      const parcel = await LandParcel.findOneAndUpdate(
        { _id: oid(parcelId), farmId: oid(farmId), status: "ACTIVE", version },
        { $set: data ?? { status: "ARCHIVED" }, $inc: { version: 1 } },
        { session: s, returnDocument: "after", runValidators: true },
      );
      if (!parcel) throw new AppError("FARM_CONFLICT");
      if (!data) await guardParent(s, { parcelId });
      else
        fits(
          await CropCycle.find({ parcelId, status: { $ne: "CANCELLED" } })
            .session(s)
            .lean(),
          data,
        );
      return parcelView(parcel);
    }
    const parcel = new LandParcel({ ...data, farmId: oid(farmId) });
    await parcel.save({ session: s });
    return parcelView(parcel);
  });
}
