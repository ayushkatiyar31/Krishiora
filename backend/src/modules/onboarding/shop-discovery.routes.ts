import type { AuthConfig } from "../../config/auth.ts";
import { AppError } from "../../utils/errors.ts";
import { requirePermission } from "../../middleware/authorization.ts";
import { permissions } from "../authorization/policy.ts";
import { browserRouter, requireAuth } from "../auth/auth.routes.ts";
import { limit } from "../auth/security.ts";
import { RetailerProfile } from "./retailer.model.ts";
import { RetailerShop } from "./retailer-shop.model.ts";
import { RetailerVerification } from "./retailer-verification.model.ts";
import { UserModel } from "../users/user.model.ts";
import type { PipelineStage } from "mongoose";
import { Types } from "mongoose";
import { serviceCategories } from "./retailer.validation.ts";
type ShopResult = {
  _id: unknown;
  distanceMeters: number;
  publicProfile: { shopName: string; businessCategory: string; state: string; district: string; villageCity: string; address: string };
  serviceCategories: string[];
  availability: string;
};

function invalid(): never { throw new AppError("VALIDATION_FAILED"); }
function queryNumber(value: unknown, fallback: number, min: number, max: number) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^-?\d+(?:\.\d+)?$/.test(value)) invalid();
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) invalid();
  return parsed;
}

export function shopDiscoveryRoutes(origin: string, c: AuthConfig) {
  const router = browserRouter(origin, [], ["/shops/nearby", "/shops/:id"]);
  router.get("/shops/:id", requireAuth(c), requirePermission(permissions.discoverVerifiedShops), async (req, res, next) => {
    if (req.params.id === "nearby") return next();
    if (typeof req.params.id !== "string" || !/^[a-f0-9]{24}$/i.test(req.params.id) || Object.keys(req.query).length) invalid();
    await limit(c, "shop-details", req.identity!.id, c.nearbyShopRequests);
    const [shop] = await RetailerShop.aggregate([
      { $match: { _id: new Types.ObjectId(req.params.id), publicVisible: true } },
      { $lookup: { from: RetailerProfile.collection.name, localField: "userId", foreignField: "userId", pipeline: [{ $match: { businessVerificationStatus: "VERIFIED" } }], as: "profile" } },
      { $unwind: "$profile" },
      { $lookup: { from: RetailerVerification.collection.name, localField: "userId", foreignField: "userId", pipeline: [{ $match: { status: "VERIFIED" } }], as: "verification" } },
      { $lookup: { from: UserModel.collection.name, localField: "userId", foreignField: "_id", pipeline: [{ $match: { accountStatus: "ACTIVE", onboardingCompleted: true, roles: ["RETAILER"], phoneVerifiedAt: { $ne: null } } }], as: "account" } },
      { $match: { verification: { $ne: [] }, account: { $ne: [] } } },
      { $project: { _id: 0, id: { $toString: "$_id" }, shopName: "$profile.shopName", businessCategory: "$profile.businessCategory", state: "$profile.state", district: "$profile.district", villageCity: "$profile.villageCity", address: "$profile.address", serviceCategories: 1, availability: 1, openingHours: 1, location: { $ifNull: ["$location", null] }, businessVerificationStatus: { $literal: "VERIFIED" } } },
    ]).option({ maxTimeMS: 5000 }).exec();
    if (!shop) throw new AppError("SHOP_NOT_FOUND");
    res.json(shop);
  });
  router.get("/shops/nearby", requireAuth(c), requirePermission(permissions.discoverVerifiedShops), async (req, res) => {
    const q = req.query;
    const allowed = ["latitude", "longitude", "radiusKm", "serviceCategory", "page", "pageSize"];
    if (Object.keys(q).some((key) => !allowed.includes(key) || Array.isArray(q[key]) || typeof q[key] === "object")) invalid();
    const latitude = queryNumber(q.latitude, Number.NaN, -90, 90);
    const longitude = queryNumber(q.longitude, Number.NaN, -180, 180);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) invalid();
    const radiusKm = queryNumber(q.radiusKm, 10, 1, 50);
    const page = queryNumber(q.page, 1, 1, 10000);
    const pageSize = queryNumber(q.pageSize, 20, 1, 50);
    if (![page, pageSize].every(Number.isSafeInteger)) invalid();
    const serviceCategory = q.serviceCategory;
    if (serviceCategory !== undefined && (typeof serviceCategory !== "string" || !serviceCategories.includes(serviceCategory as (typeof serviceCategories)[number]))) invalid();
    await limit(c, "nearby-verified-shops", req.identity!.id, c.nearbyShopRequests);

    // Round caller location to roughly 100m; never log or echo their exact coordinates.
    const near = { type: "Point" as const, coordinates: [Number(longitude.toFixed(3)), Number(latitude.toFixed(3))] as [number, number] };
    const geoQuery: Record<string, unknown> = { publicVisible: true };
    if (serviceCategory) geoQuery.serviceCategories = serviceCategory;
    const pipeline: PipelineStage[] = [
      { $geoNear: { near, distanceField: "distanceMeters", maxDistance: radiusKm * 1000, spherical: true, key: "location", query: geoQuery } },
      { $lookup: { from: RetailerProfile.collection.name, localField: "userId", foreignField: "userId", pipeline: [{ $match: { businessVerificationStatus: "VERIFIED" } }, { $project: { shopName: 1, businessCategory: 1, state: 1, district: 1, villageCity: 1, address: 1 } }], as: "publicProfile" } },
      { $unwind: "$publicProfile" },
      { $lookup: { from: RetailerVerification.collection.name, localField: "userId", foreignField: "userId", pipeline: [{ $match: { status: "VERIFIED" } }, { $project: { _id: 1 } }], as: "verification" } },
      { $match: { verification: { $ne: [] } } },
      { $lookup: { from: UserModel.collection.name, localField: "userId", foreignField: "_id", pipeline: [{ $match: { accountStatus: "ACTIVE", onboardingCompleted: true, roles: ["RETAILER"], phoneVerifiedAt: { $ne: null } } }, { $project: { _id: 1 } }], as: "eligibleAccount" } },
      { $match: { eligibleAccount: { $ne: [] } } },
      { $facet: {
        items: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }, { $project: { _id: 1, distanceMeters: 1, publicProfile: 1, serviceCategories: 1, availability: 1 } }],
        metadata: [{ $count: "total" }],
      } },
    ];
    const [result] = await RetailerShop.aggregate<{ items: ShopResult[]; metadata: { total: number }[] }>(pipeline).option({ maxTimeMS: 5000 }).exec();
    const total = result?.metadata[0]?.total ?? 0;
    const items = (result?.items ?? []).map((shop) => {
      const profile = shop.publicProfile;
      return {
        id: String(shop._id), shopName: profile.shopName, businessCategory: profile.businessCategory,
        state: profile.state, district: profile.district, villageCity: profile.villageCity, address: profile.address,
        serviceCategories: shop.serviceCategories, availability: shop.availability,
        distanceMeters: Math.round(shop.distanceMeters / 100) * 100,
        businessVerificationStatus: "VERIFIED" as const,
      };
    });
    res.json({ items, total, page, pageSize, radiusKm });
  });
  return router;
}
