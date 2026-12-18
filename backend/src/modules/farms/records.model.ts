import { Schema, model } from "mongoose";

const measurement = new Schema(
  {
    value: { type: Number, required: true, min: 0 },
    unit: {
      type: String,
      required: true,
      enum: ["%", "g/kg", "mg/kg", "kg/ha", "ppm"],
    },
  },
  { _id: false, strict: "throw" },
);
const schema = new Schema(
  {
    parcelId: {
      type: Schema.Types.ObjectId,
      ref: "LandParcel",
      required: true,
      immutable: true,
    },
    kind: {
      type: String,
      enum: ["soil", "irrigation"],
      required: true,
      immutable: true,
    },
    archived: { type: Boolean, default: false },
    source: { type: String, enum: ["FARMER", "LAB"] },
    soilType: String,
    ph: { type: Number, min: 0, max: 14 },
    testDate: String,
    organicCarbon: measurement,
    nitrogen: measurement,
    phosphorus: measurement,
    potassium: measurement,
    method: String,
    waterSource: String,
    availability: String,
    frequency: String,
    card: { type: Buffer, select: false },
    hasCard: { type: Boolean, default: false },
  },
  { timestamps: true, strict: "throw", bufferCommands: false },
);
schema.index({ parcelId: 1, kind: 1, archived: 1, _id: -1 });
schema.index(
  { parcelId: 1 },
  {
    unique: true,
    partialFilterExpression: { kind: "irrigation", archived: false },
  },
);
export const ParcelRecord = model("ParcelRecord", schema);
