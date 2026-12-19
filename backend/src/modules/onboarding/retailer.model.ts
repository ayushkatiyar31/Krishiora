import { Schema, model } from "mongoose";
import { businesses, products } from "./retailer.validation.ts";

const place = { type: String, required: true, maxlength: 80 };
const reference = { type: String, default: null, maxlength: 64 };
const schema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      immutable: true,
    },
    ownerName: { type: String, required: true, maxlength: 120 },
    shopName: { type: String, required: true, maxlength: 120 },
    businessCategory: { type: String, required: true, enum: businesses },
    contactNumber: { type: String, required: true, match: /^\+91[6-9]\d{9}$/ },
    state: place,
    district: place,
    villageCity: place,
    pinCode: { type: String, required: true, match: /^[1-9]\d{5}$/ },
    address: { type: String, required: true, maxlength: 250 },
    productCategories: {
      type: [{ type: String, enum: products }],
      required: true,
      castNonArrays: false,
      validate: (v: string[]) => v.length > 0 && new Set(v).size === v.length,
    },
    registrationNumber: reference,
    licenceNumber: reference,
    businessVerificationStatus: {
      type: String,
      enum: ["UNVERIFIED", "PENDING", "NEEDS_RESUBMISSION", "REJECTED", "VERIFIED"],
      default: "UNVERIFIED",
      required: true,
    },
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
export const RetailerProfile = model("RetailerProfile", schema);
