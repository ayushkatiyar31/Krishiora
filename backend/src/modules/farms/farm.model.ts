import { Schema, model } from "mongoose";

export const units = ["ACRE", "HECTARE", "BIGHA"] as const;
export const ownershipTypes = ["OWNED", "LEASED", "SHARED"] as const;
const options = {
  timestamps: true,
  strict: "throw" as const,
  bufferCommands: false,
};
const farmSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      required: true,
      immutable: true,
      ref: "User",
    },
    requestId: { type: String, required: true, immutable: true },
    name: { type: String, required: true, maxlength: 100 },
    state: { type: String, required: true, maxlength: 100 },
    district: { type: String, required: true, maxlength: 100 },
    village: { type: String, required: true, maxlength: 100 },
    ownershipType: { type: String, enum: ownershipTypes, required: true },
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
    status: {
      type: String,
      enum: ["ACTIVE", "ARCHIVED"],
      default: "ACTIVE",
      required: true,
    },
    version: { type: Number, required: true, default: 1, min: 1 },
  },
  options,
);
farmSchema.index({ userId: 1, status: 1, _id: -1 });
farmSchema.index({ userId: 1, requestId: 1 }, { unique: true });
const parcelSchema = new Schema(
  {
    recordsVersion: {type:Number,default:1,min:1},
    farmId: {
      type: Schema.Types.ObjectId,
      required: true,
      immutable: true,
      ref: "Farm",
    },
    name: { type: String, required: true, maxlength: 100 },
    area: { type: Number, required: true, min: 0.000001, max: 1000000 },
    unit: { type: String, enum: units, required: true },
    description: { type: String, maxlength: 500, default: "" },
    status: {
      type: String,
      enum: ["ACTIVE", "ARCHIVED"],
      default: "ACTIVE",
      required: true,
    },
    version: { type: Number, required: true, default: 1, min: 1 },
  },
  options,
);
parcelSchema.index({ farmId: 1, status: 1, _id: -1 });
export const Farm = model("Farm", farmSchema);
export const LandParcel = model("LandParcel", parcelSchema);
