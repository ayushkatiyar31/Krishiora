import { Schema, model } from "mongoose";

const hour = new Schema(
  {
    day: { type: String, enum: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"], required: true },
    open: { type: String, default: null, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    close: { type: String, default: null, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    closed: { type: Boolean, required: true, default: false },
  },
  { _id: false },
);

const point = new Schema(
  {
    type: { type: String, enum: ["Point"], required: true },
    coordinates: {
      type: [Number],
      required: true,
      validate: (value: number[]) => value.length === 2 && value.every(Number.isFinite) && value[0]! >= -180 && value[0]! <= 180 && value[1]! >= -90 && value[1]! <= 90,
    },
  },
  { _id: false },
);

const shopSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true, immutable: true },
    openingHours: { type: [hour], default: [] },
    serviceCategories: {
      type: [{ type: String, enum: ["SEEDS", "FERTILISERS", "CROP_PROTECTION", "TOOLS", "IRRIGATION", "PLANTS", "ANIMAL_FEED", "OTHER", "CONSULTATION", "DELIVERY"] }],
      default: [],
    },
    availability: { type: String, enum: ["AVAILABLE", "LIMITED", "UNAVAILABLE"], default: "AVAILABLE" },
    publicVisible: { type: Boolean, default: false },
    location: { type: point, default: null },
    version: { type: Number, min: 1, required: true, default: 1 },
  },
  { strict: "throw", versionKey: false, autoIndex: false, autoCreate: false, timestamps: true },
);

shopSchema.index({ location: "2dsphere" }, { name: "location_2dsphere" });
shopSchema.index({ publicVisible: 1, serviceCategories: 1 });

export const RetailerShop = model("RetailerShop", shopSchema);

const auditSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    event: { type: String, enum: ["RETAILER_SHOP_UPDATED", "RETAILER_SHOP_VISIBILITY_CHANGED", "RETAILER_SHOP_REVERIFICATION_TRIGGERED", "RETAILER_LOCATION_UPDATED"], required: true },
    at: { type: Date, required: true, default: Date.now },
  },
  { strict: "throw", versionKey: false, autoIndex: false, autoCreate: false },
);
export const RetailerShopAudit = model("RetailerShopAudit", auditSchema);
