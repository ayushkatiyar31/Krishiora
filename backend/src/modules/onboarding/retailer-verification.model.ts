import { Schema, model } from "mongoose";

const documentSchema = new Schema(
  {
    kind: {
      type: String,
      enum: ["BUSINESS_REGISTRATION", "LICENCE", "GST_CERTIFICATE", "OTHER"],
      required: true,
    },
    originalName: { type: String, required: true, maxlength: 180 },
    mimeType: {
      type: String,
      enum: ["application/pdf", "image/jpeg", "image/png"],
      required: true,
    },
    size: { type: Number, required: true, min: 1, max: 5_000_000 },
    cipherText: { type: Buffer, required: true },
    iv: { type: Buffer, required: true },
    authTag: { type: Buffer, required: true },
  },
  { _id: true },
);

const licenceSchema = new Schema(
  {
    type: {
      type: String,
      enum: ["PESTICIDE", "FERTILIZER", "SEEDS", "GENERAL", "OTHER"],
      required: true,
    },
    number: { type: String, required: true, maxlength: 64 },
    authority: { type: String, required: true, maxlength: 120 },
    state: { type: String, required: true, maxlength: 80 },
    expiry: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  },
  { _id: false },
);

const schema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      immutable: true,
    },
    legalName: { type: String, required: true, maxlength: 120 },
    registrationNumber: { type: String, default: null, maxlength: 64 },
    gstNumber: { type: String, default: null, maxlength: 15 },
    licences: { type: [licenceSchema], required: true, default: [] },
    documents: { type: [documentSchema], required: true, default: [] },
    status: {
      type: String,
      enum: ["UNVERIFIED", "PENDING", "NEEDS_RESUBMISSION", "REJECTED", "VERIFIED"],
      default: "UNVERIFIED",
      required: true,
    },
    reviewNote: { type: String, default: null, maxlength: 500 },
    submittedAt: { type: Date, default: null },
    reviewedAt: { type: Date, default: null },
    statusHistory: {
      type: [
        new Schema(
          {
            status: { type: String, required: true },
            at: { type: Date, required: true },
            note: { type: String, maxlength: 500 },
            actorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
            reviewVersion: { type: Number, default: 0, min: 0 },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    reviewVersion: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true, strict: "throw", versionKey: false, autoIndex: false, autoCreate: false },
);

export const RetailerVerification = model("RetailerVerification", schema);

const auditSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    event: {
      type: String,
      enum: [
        "RETAILER_VERIFICATION_SUBMITTED",
        "RETAILER_VERIFICATION_RESUBMITTED",
        "RETAILER_VERIFICATION_DOCUMENT_ACCESSED",
        "RETAILER_VERIFICATION_ACCESS_DENIED",
        "RETAILER_VERIFICATION_APPROVED",
        "RETAILER_VERIFICATION_REJECTED",
        "RETAILER_VERIFICATION_CORRECTIONS_REQUESTED",
        "RETAILER_VERIFICATION_DOCUMENT_PREVIEWED",
      ],
      required: true,
    },
    actorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    at: { type: Date, required: true, default: Date.now },
  },
  { strict: "throw", versionKey: false, autoIndex: false, autoCreate: false },
);
export const RetailerVerificationAudit = model("RetailerVerificationAudit", auditSchema);
