import { Schema, model, type ClientSession } from "mongoose";
import { AppError } from "../../utils/errors.ts";
import { units } from "./farm.model.ts";

export const seasons = ["KHARIF", "RABI", "ZAID", "OTHER"] as const;
export const statuses = [
  "PLANNED",
  "SOWN",
  "GROWING",
  "HARVESTED",
  "FAILED",
  "CANCELLED",
] as const;
export const openStatuses: (typeof statuses)[number][] = [
  "PLANNED",
  "SOWN",
  "GROWING",
];
export const yields = ["kg", "quintal", "tonne"] as const;
const catalog = [
  ["wheat", "Wheat", "गेहूँ"],
  ["rice", "Rice", "धान"],
  ["maize", "Maize", "मक्का"],
  ["mustard", "Mustard", "सरसों"],
  ["chickpea", "Chickpea", "चना"],
  ["sugarcane", "Sugarcane", "गन्ना"],
  ["cotton", "Cotton", "कपास"],
  ["potato", "Potato", "आलू"],
  ["tomato", "Tomato", "टमाटर"],
  ["pearl-millet", "Pearl millet", "बाजरा"],
  ["soybean", "Soybean", "सोयाबीन"],
  ["groundnut", "Groundnut", "मूँगफली"],
  ["pigeon-pea", "Pigeon pea", "अरहर"],
  ["onion", "Onion", "प्याज़"],
  ["mung", "Green gram", "मूँग"],
  ["sorghum", "Sorghum", "ज्वार"],
] as const;
export const CropMaster = model(
  "CropMaster",
  new Schema(
    {
      _id: { type: String, required: true },
      en: { type: String, required: true },
      hi: { type: String, required: true },
    },
    { strict: "throw", bufferCommands: false },
  ),
);
const schema = new Schema(
  {
    owner: {
      type: Schema.Types.ObjectId,
      required: true,
      immutable: true,
      ref: "User",
    },
    farmId: {
      type: Schema.Types.ObjectId,
      required: true,
      immutable: true,
      ref: "Farm",
    },
    parcelId: {
      type: Schema.Types.ObjectId,
      required: true,
      immutable: true,
      ref: "LandParcel",
    },
    requestId: { type: String, required: true, immutable: true },
    crop: { type: String, ref: "CropMaster", required: true },
    variety: String,
    season: { type: String, enum: seasons, required: true },
    area: { type: Number, min: 0.000001, max: 1000000, required: true },
    unit: { type: String, enum: units, required: true },
    sowingDate: { type: String, required: true },
    expectedHarvest: String,
    actualHarvest: String,
    failureDate: String,
    actualYield: { type: Number, min: 0 },
    yieldUnit: { type: String, enum: yields },
    status: { type: String, enum: statuses, required: true },
    version: { type: Number, default: 1 },
    archived: { type: Boolean, default: false },
  },
  { strict: "throw", timestamps: true, bufferCommands: false },
);
schema.index({ owner: 1, requestId: 1 }, { unique: true });
schema.index({ owner: 1, archived: 1, sowingDate: -1, _id: -1 });
schema.index({ parcelId: 1, status: 1 });
schema.index({ farmId: 1, status: 1 });
export const CropCycle = model("CropCycle", schema);
export async function initCrops() {
  await CropCycle.createIndexes();
  await CropMaster.bulkWrite(
    catalog.map(([_id, en, hi]) => ({
      updateOne: {
        filter: { _id },
        update: { $set: { en, hi } },
        upsert: true,
      },
    })),
  );
}
export async function guardParent(
  session: ClientSession,
  filter: { farmId: string } | { parcelId: string },
) {
  if (
    await CropCycle.exists({
      ...filter,
      status: { $in: openStatuses },
    }).session(session)
  )
    throw new AppError("CROP_PARENT_LOCKED");
}
