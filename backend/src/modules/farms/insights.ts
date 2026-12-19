import { Types } from "mongoose";
import { AppError, databaseError } from "../../utils/errors.ts";
import { Farm, LandParcel } from "./farm.model.ts";
import { CropCycle, CropMaster, seasons } from "./crop.model.ts";
import { FarmActivity } from "./activity.model.ts";
import { ParcelRecord } from "./records.model.ts";
import { areaTotals } from "./farm.repository.ts";
import { indiaToday } from "./activity.validation.ts";
import { id } from "./farm.validation.ts";

export function insightFilters(query: Record<string, unknown>) {
  if (Object.keys(query).some((key) => !["farmId", "season"].includes(key)))
    throw new AppError("VALIDATION_FAILED");
  const farmId = query.farmId === undefined ? undefined : id(query.farmId);
  const season = query.season === undefined ? undefined : seasons.find((s) => s === query.season);
  if (query.season !== undefined && !season) throw new AppError("VALIDATION_FAILED");
  return { farmId, season };
}

type Filter = ReturnType<typeof insightFilters>;
type Group = { _id: string; count: number; area?: number };
export async function farmInsights(userId: string, filters: Filter) {
  try {
    const owner = new Types.ObjectId(userId);
    const farms = await Farm.find({ userId: owner, status: "ACTIVE" }, "name state district village")
      .sort({ name: 1, _id: 1 }).lean();
    if (filters.farmId && !farms.some((farm) => String(farm._id) === filters.farmId))
      throw new AppError("FARM_NOT_FOUND");
    const farmIds = filters.farmId ? [new Types.ObjectId(filters.farmId)] : farms.map((farm) => farm._id);
    const parcels = await LandParcel.find({ farmId: { $in: farmIds }, status: "ACTIVE" }, "farmId area unit").lean();
    const parcelIds = parcels.map((parcel) => parcel._id);
    const today = indiaToday();
    const cycleMatch = { owner, farmId: { $in: farmIds }, parcelId: { $in: parcelIds }, archived: false,
      ...(filters.season ? { season: filters.season } : {}) };
    const activityMatch = { owner, farmId: { $in: farmIds }, parcelId: { $in: parcelIds }, archived: false };
    const [cropStatus, cropDistribution, seasonal, yields, timeline, activityCounts, soil, irrigation, masters] = await Promise.all([
      CropCycle.aggregate<Group>([{ $match: cycleMatch }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
      CropCycle.aggregate<Group>([{ $match: { ...cycleMatch, status: { $nin: ["CANCELLED", "FAILED"] } } }, { $group: { _id: "$crop", count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }, { $limit: 12 }]),
      CropCycle.aggregate<Group>([{ $match: cycleMatch }, { $group: { _id: "$season", count: { $sum: 1 } } }]),
      CropCycle.aggregate<Group>([{ $match: { ...cycleMatch, status: "HARVESTED", actualYield: { $type: "number" }, yieldUnit: { $type: "string" } } }, { $group: { _id: "$yieldUnit", count: { $sum: 1 }, area: { $sum: "$actualYield" } } }]),
      CropCycle.find(cycleMatch, "crop season status sowingDate expectedHarvest actualHarvest area unit")
        .sort({ sowingDate: -1, _id: -1 }).limit(12).lean(),
      FarmActivity.aggregate<{ _id: string; count: number }>([{ $match: { ...activityMatch, status: "PLANNED" } }, { $group: { _id: { $cond: [{ $lt: ["$scheduledDate", today] }, "overdue", "upcoming"] }, count: { $sum: 1 } } }]),
      ParcelRecord.aggregate<{ _id: null; count: number; lab: number }>([{ $match: { parcelId: { $in: parcelIds }, kind: "soil", archived: false } }, { $group: { _id: null, count: { $sum: 1 }, lab: { $sum: { $cond: [{ $eq: ["$source", "LAB"] }, 1, 0] } } } }]),
      ParcelRecord.distinct("parcelId", { parcelId: { $in: parcelIds }, kind: "irrigation", archived: false }),
      CropMaster.find({}, "en hi").lean(),
    ]);
    const counts = Object.fromEntries(cropStatus.map((row) => [row._id, row.count]));
    const activities = Object.fromEntries(activityCounts.map((row) => [row._id, row.count]));
    const labels = new Map(masters.map((master) => [String(master._id), { en: master.en, hi: master.hi }]));
    return {
      farms: farms.map((farm) => ({ id: String(farm._id), name: farm.name })),
      selectedFarmId: filters.farmId ?? null,
      selectedSeason: filters.season ?? null,
      totalFarms: filters.farmId ? 1 : farms.length,
      totalParcels: parcels.length,
      area: areaTotals(parcels.map(({ area, unit }) => ({ area, unit }))),
      activeCrops: (counts.SOWN ?? 0) + (counts.GROWING ?? 0),
      harvestedCrops: counts.HARVESTED ?? 0,
      recordedYields: yields.map((row) => ({ unit: row._id, count: row.count, amount: row.area ?? 0 })),
      upcomingActivities: activities.upcoming ?? 0,
      overdueTasks: activities.overdue ?? 0,
      soilTests: soil[0]?.count ?? 0,
      labTests: soil[0]?.lab ?? 0,
      irrigatedParcels: irrigation.length,
      cropDistribution: cropDistribution.map((row) => ({ crop: row._id, name: labels.get(row._id), count: row.count })),
      seasons: seasonal.map((row) => ({ season: row._id, count: row.count })),
      timeline: timeline.map((row) => ({ id: String(row._id), crop: row.crop, name: labels.get(row.crop), season: row.season,
        status: row.status, sowingDate: row.sowingDate, expectedHarvest: row.expectedHarvest, actualHarvest: row.actualHarvest,
        area: row.area, unit: row.unit })),
    };
  } catch (error) {
    throw databaseError(error);
  }
}
