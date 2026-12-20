import express, { type RequestHandler } from "express";
import mongoose, { Types } from "mongoose";
import type { AuthConfig } from "../../config/auth.ts";
import { AppError } from "../../utils/errors.ts";
import { requirePermission } from "../../middleware/authorization.ts";
import { permissions } from "../authorization/policy.ts";
import { browserRouter, requireAuth } from "../auth/auth.routes.ts";
import { limit } from "../auth/security.ts";
import { RetailerProfile } from "./retailer.model.ts";
import { RetailerShop, RetailerShopAudit } from "./retailer-shop.model.ts";
import { RetailerVerification } from "./retailer-verification.model.ts";
import { businesses, products, serviceCategories } from "./retailer.validation.ts";

const days = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const availabilities = ["AVAILABLE", "LIMITED", "UNAVAILABLE"];
const sensitiveKeys = ["shopName", "businessCategory", "contactNumber", "state", "district", "villageCity", "pinCode", "address", "productCategories", "registrationNumber", "licenceNumber"];

function invalid() { throw new AppError("INVALID_RETAILER_SHOP"); }
function text(value: unknown, max: number) {
  if (typeof value !== "string") invalid();
  const result = (value as string).normalize().trim();
  if (!result || result.length > max || !/^[\p{L}\p{M}\p{N} .,'’()&:#/-]+$/u.test(result)) invalid();
  return result;
}
function phone(value: unknown) {
  if (typeof value !== "string" || !/^\+91[6-9]\d{9}$/.test(value)) invalid();
  return value;
}
function optionalReference(value: unknown) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") invalid();
  const trimmed = (value as string).trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9 ./_-]{0,63}$/.test(trimmed)) invalid();
  return trimmed;
}

function parse(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body)) invalid();
  const p = body as Record<string, unknown>;
  const keys = ["shopName", "businessCategory", "contactNumber", "state", "district", "villageCity", "pinCode", "address", "productCategories", "registrationNumber", "licenceNumber", "openingHours", "serviceCategories", "availability", "publicVisible", "profileVersion", "shopVersion"];
  if (Object.keys(p).some((key) => !keys.includes(key))) invalid();
  if (!Number.isSafeInteger(p.profileVersion) || Number(p.profileVersion) < 1 || !Number.isSafeInteger(p.shopVersion) || Number(p.shopVersion) < 1) invalid();
  if (!Array.isArray(p.openingHours) || p.openingHours.length > 7) invalid();
  const openingInput = p.openingHours as unknown[];
  const seen = new Set<string>();
  const openingHours = openingInput.map((raw: unknown) => {
    if (!raw || typeof raw !== "object") invalid();
    const h = raw as Record<string, unknown>;
    if (Object.keys(h).some((key) => !["day", "open", "close", "closed"].includes(key))) invalid();
    const day = h.day;
    if (typeof day !== "string" || !days.includes(day)) invalid();
    const validDay = day as string;
    if (seen.has(validDay)) invalid();
    seen.add(validDay);
    if (typeof h.closed !== "boolean") invalid();
    if (h.closed) return { day: validDay, open: null, close: null, closed: true };
    const open = h.open;
    const close = h.close;
    if (typeof open !== "string" || typeof close !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(open) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(close) || close <= open) invalid();
    return { day: validDay, open, close, closed: false };
  });
  if (!Array.isArray(p.serviceCategories) || p.serviceCategories.length > serviceCategories.length || new Set(p.serviceCategories).size !== p.serviceCategories.length || p.serviceCategories.some((v) => typeof v !== "string" || !serviceCategories.includes(v as (typeof serviceCategories)[number]))) invalid();
  if (typeof p.availability !== "string" || !availabilities.includes(p.availability)) invalid();
  if (typeof p.publicVisible !== "boolean") invalid();
  if (typeof p.shopName !== "string" || typeof p.businessCategory !== "string" || typeof p.contactNumber !== "string" || typeof p.state !== "string" || typeof p.district !== "string" || typeof p.villageCity !== "string" || typeof p.pinCode !== "string" || typeof p.address !== "string" || !Array.isArray(p.productCategories)) invalid();
  if (!businesses.includes(p.businessCategory as (typeof businesses)[number])) invalid();
  if (typeof p.pinCode !== "string" || !/^[1-9]\d{5}$/.test(p.pinCode)) invalid();
  const categoryInput = p.productCategories as unknown[];
  if (categoryInput.length < 1 || categoryInput.length > products.length || new Set(categoryInput).size !== categoryInput.length || categoryInput.some((v) => typeof v !== "string" || !products.includes(v as (typeof products)[number]))) invalid();
  return {
    profile: {
      shopName: text(p.shopName, 120),
      businessCategory: p.businessCategory,
      contactNumber: phone(p.contactNumber),
      state: text(p.state, 80),
      district: text(p.district, 80),
      villageCity: text(p.villageCity, 80),
      pinCode: p.pinCode,
      address: text(p.address, 250),
      productCategories: p.productCategories,
      registrationNumber: optionalReference(p.registrationNumber),
      licenceNumber: optionalReference(p.licenceNumber),
    },
    shop: { openingHours, serviceCategories: p.serviceCategories as string[], availability: p.availability as string, publicVisible: p.publicVisible },
    profileVersion: Number(p.profileVersion),
    shopVersion: Number(p.shopVersion),
  };
}

export function retailerShopRoutes(origin: string, c: AuthConfig) {
  const router = browserRouter(origin, ["/retailer/shop", "/retailer/shop/location"], ["/retailer/shop"], ["/retailer/shop", "/retailer/shop/location"], true);
  router.use(express.json({ limit: "16kb", inflate: false }));
  const read: RequestHandler = async (req, res) => {
    const userId = new Types.ObjectId(req.identity!.id);
    const [profile, shop] = await Promise.all([
      RetailerProfile.findOne({ userId }).lean().exec(),
      RetailerShop.findOne({ userId }).lean().exec(),
    ]);
    if (!profile) throw new AppError("PROFILE_NOT_FOUND");
    res.json({
      profile: {
        shopName: profile.shopName,
        businessCategory: profile.businessCategory,
        contactNumber: profile.contactNumber,
        state: profile.state,
        district: profile.district,
        villageCity: profile.villageCity,
        pinCode: profile.pinCode,
        address: profile.address,
        productCategories: profile.productCategories,
        registrationNumber: profile.registrationNumber,
        licenceNumber: profile.licenceNumber,
        businessVerificationStatus: profile.businessVerificationStatus,
        profileVersion: profile.version,
      },
      shop: shop ? {
        openingHours: shop.openingHours,
        serviceCategories: shop.serviceCategories,
        availability: shop.availability,
        publicVisible: shop.publicVisible,
        location: shop.location ? { latitude: shop.location.coordinates[1], longitude: shop.location.coordinates[0] } : null,
        shopVersion: shop.version,
      } : { openingHours: [], serviceCategories: [], availability: "AVAILABLE", publicVisible: false, location: null, shopVersion: 1 },
    });
  };
  router.get("/retailer/shop", requireAuth(c), requirePermission(permissions.readRetailer), read);
  router.put("/retailer/shop", requireAuth(c), requirePermission(permissions.updateRetailer), async (req, res) => {
    const userId = req.identity!.id;
    await limit(c, "retailer-shop-management", userId, 30);
    const data = parse(req.body);
    const objectId = new Types.ObjectId(userId);
    const session = await mongoose.startSession();
    try {
      let status = "OK";
      await session.withTransaction(async () => {
        const profile = await RetailerProfile.findOne({ userId: objectId }).session(session).lean().exec();
        if (!profile) throw new AppError("PROFILE_NOT_FOUND");
        if (profile.version !== data.profileVersion) throw new AppError("RETAILER_SHOP_CONFLICT");
        let shop = await RetailerShop.findOne({ userId: objectId }).session(session).exec();
        if (!shop) {
          shop = new RetailerShop({ userId: objectId, version: 1 });
          await shop.save({ session });
        }
        if (shop.version !== data.shopVersion) throw new AppError("RETAILER_SHOP_CONFLICT");
        const sensitive = sensitiveKeys.some((key) => JSON.stringify((profile as Record<string, unknown>)[key] ?? null) !== JSON.stringify((data.profile as Record<string, unknown>)[key] ?? null));
        if (data.shop.publicVisible && profile.businessVerificationStatus !== "VERIFIED") throw new AppError("RETAILER_SHOP_VERIFICATION_REQUIRED");
        if (sensitive) {
          if (data.shop.publicVisible) throw new AppError("RETAILER_SHOP_VERIFICATION_REQUIRED");
          status = "REVERIFICATION";
        }
        const profileResult = await RetailerProfile.updateOne(
          { userId: objectId, version: data.profileVersion },
          { $set: { ...data.profile, businessVerificationStatus: sensitive ? "NEEDS_RESUBMISSION" : profile.businessVerificationStatus }, $inc: { version: 1 } },
          { session, runValidators: true },
        ).exec();
        if (profileResult.modifiedCount !== 1) throw new AppError("RETAILER_SHOP_CONFLICT");
        const shopResult = await RetailerShop.updateOne(
          { userId: objectId, version: data.shopVersion },
          { $set: { openingHours: data.shop.openingHours, serviceCategories: data.shop.serviceCategories, availability: data.shop.availability, publicVisible: sensitive ? false : data.shop.publicVisible }, $inc: { version: 1 } },
          { session, runValidators: true },
        ).exec();
        if (shopResult.modifiedCount !== 1) throw new AppError("RETAILER_SHOP_CONFLICT");
        if (sensitive) {
          const verification = await RetailerVerification.findOne({ userId: objectId }).session(session).exec();
          const now = new Date();
          if (verification) {
            verification.status = "NEEDS_RESUBMISSION";
            verification.reviewNote = "Verification-sensitive shop information changed.";
            verification.reviewedAt = now;
            verification.reviewVersion = 0;
            verification.statusHistory.push({ status: "NEEDS_RESUBMISSION", at: now, note: "Verification-sensitive shop information changed.", reviewVersion: 0 } as never);
            await verification.save({ session });
          } else {
            await RetailerVerification.create([{ userId: objectId, legalName: data.profile.shopName, status: "NEEDS_RESUBMISSION", reviewNote: "Verification-sensitive shop information changed.", reviewedAt: now, licences: [], documents: [], statusHistory: [{ status: "NEEDS_RESUBMISSION", at: now, note: "Verification-sensitive shop information changed.", reviewVersion: 0 }] }], { session });
          }
        }
        await RetailerShopAudit.create([{ userId: objectId, event: sensitive ? "RETAILER_SHOP_REVERIFICATION_TRIGGERED" : "RETAILER_SHOP_UPDATED" }], { session });
      });
      res.json({ status, reVerificationRequired: status === "REVERIFICATION" });
    } finally {
      await session.endSession();
    }
  });
  router.put("/retailer/shop/location", requireAuth(c), requirePermission(permissions.updateRetailer), async (req, res) => {
    const userId = new Types.ObjectId(req.identity!.id);
    await limit(c, "retailer-shop-location", String(userId), 20);
    const body = req.body as unknown;
    if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some((key) => !["latitude", "longitude", "shopVersion"].includes(key))) invalid();
    const value = body as Record<string, unknown>;
    if (!Number.isSafeInteger(value.shopVersion) || Number(value.shopVersion) < 1 || typeof value.latitude !== "number" || typeof value.longitude !== "number" || !Number.isFinite(value.latitude) || !Number.isFinite(value.longitude) || Math.abs(value.latitude) > 90 || Math.abs(value.longitude) > 180) invalid();
    const session = await mongoose.startSession();
    try {
      let version = 0;
      await session.withTransaction(async () => {
        let shop = await RetailerShop.findOne({ userId }).session(session).exec();
        if (!shop) {
          if (Number(value.shopVersion) !== 1) throw new AppError("RETAILER_SHOP_CONFLICT");
          shop = new RetailerShop({ userId, version: 1 });
          await shop.save({ session });
        } else if (shop.version !== Number(value.shopVersion)) throw new AppError("RETAILER_SHOP_CONFLICT");
        shop.location = { type: "Point", coordinates: [value.longitude as number, value.latitude as number] };
        shop.publicVisible = false;
        shop.version += 1;
        await shop.save({ session });
        version = shop.version;
        await RetailerShopAudit.create([{ userId, event: "RETAILER_LOCATION_UPDATED" }], { session });
      });
      res.json({ shopVersion: version, publicVisible: false });
    } finally { await session.endSession(); }
  });
  return router;
}
