import { model, Schema } from "mongoose";
import { activities, units } from "./farmer.validation.ts";
import { languages } from "../users/user.types.ts";
const place = { type: String, required: true, maxlength: 80 };
const profile = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      unique: true,
      required: true,
      immutable: true,
    },
    fullName: { type: String, required: true, maxlength: 120 },
    state: place,
    district: place,
    village: place,
    preferredLanguage: { type: String, enum: languages, required: true },
    activities: [{ type: String, enum: activities }],
    majorCrops: [{ type: String, maxlength: 40 }],
    landSize: { type: Number, min: 0.0001, max: 1000000, default: null },
    landUnit: { type: String, enum: units, default: null },
    version: { type: Number, min: 1, required: true },
  },
  {
    timestamps: true,
    strict: "throw",
    versionKey: false,
    autoIndex: false,
    autoCreate: false,
    bufferCommands: false,
  },
);
export const FarmerProfile = model("FarmerProfile", profile);
