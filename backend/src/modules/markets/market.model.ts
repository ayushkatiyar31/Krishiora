import { Schema, model } from "mongoose";

const schema = new Schema({
  _id: { type: String, required: true },
  commodity: { type: String, required: true, maxlength: 120 },
  variety: { type: String, required: true, maxlength: 120 },
  grade: { type: String, maxlength: 80 },
  state: { type: String, required: true, maxlength: 100 },
  district: { type: String, required: true, maxlength: 100 },
  mandi: { type: String, required: true, maxlength: 120 },
  minimumPrice: { type: Number, required: true, min: 0 },
  maximumPrice: { type: Number, required: true, min: 0 },
  modalPrice: { type: Number, required: true, min: 0 },
  unit: { type: String, required: true, enum: ["INR/QUINTAL"] },
  reportingDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  source: { type: String, required: true, enum: ["data.gov.in (AGMARKNET)"] },
  ingestedAt: { type: Date, required: true },
  arrivalsTonnes: { type: Number, min: 0, default: null },
}, { timestamps: true, strict: "throw", bufferCommands: false });
schema.index({ state: 1, district: 1, commodity: 1, reportingDate: -1, mandi: 1 });
schema.index({ commodity: 1, variety: 1, mandi: 1, reportingDate: -1 });
schema.index({ reportingDate: 1, state: 1, commodity: 1 });
export const MandiPrice = model("MandiPrice", schema);

