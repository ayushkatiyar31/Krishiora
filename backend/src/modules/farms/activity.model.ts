import { Schema, model } from "mongoose";

export const activityStatuses = ["PLANNED", "COMPLETED", "CANCELLED"] as const;
const master = new Schema(
  {
    _id: String,
    en: { type: String, required: true },
    hi: { type: String, required: true },
  },
  { versionKey: false },
);
export const ActivityType = model("ActivityType", master);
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
    cropCycleId: { type: Schema.Types.ObjectId, ref: "CropCycle" },
    activityType: { type: String, required: true, ref: "ActivityType" },
    scheduledDate: { type: String, required: true },
    completedDate: String,
    notes: { type: String, maxlength: 2000 },
    status: {
      type: String,
      enum: activityStatuses,
      default: "PLANNED",
      required: true,
    },
    photos: { type: [Buffer], select: false, default: [] },
    photoCount: { type: Number, default: 0 },
    version: { type: Number, default: 1 },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true, strict: "throw" },
);
schema.index({ owner: 1, requestId: 1 }, { unique: true });
schema.index({ owner: 1, archived: 1, scheduledDate: 1, _id: 1 });
schema.index({ parcelId: 1, status: 1 });
export const FarmActivity = model("FarmActivity", schema);
export async function initActivities() {
  await ActivityType.createIndexes();
  await FarmActivity.createIndexes();
  const rows = [
    ["preparation", "Land preparation", "खेत की तैयारी"],
    ["sowing", "Sowing", "बुवाई"],
    ["irrigation", "Irrigation", "सिंचाई"],
    ["fertilization", "Fertilization", "खाद देना"],
    ["weeding", "Weeding", "निराई"],
    ["pest-management", "Pest management", "कीट प्रबंधन"],
    ["inspection", "Crop inspection", "फसल की जाँच"],
    ["harvesting", "Harvesting", "कटाई"],
  ];
  await ActivityType.bulkWrite(
    rows.map(([code, en, hi]) => ({
      updateOne: {
        filter: { _id: code },
        update: { $set: { en, hi } },
        upsert: true,
      },
    })),
  );
}
