import { AppError } from "../../utils/errors.ts";
import { normalizePhoneNumber } from "../users/user.validation.ts";

export const businesses = [
  "AGRI_INPUTS",
  "EQUIPMENT",
  "NURSERY",
  "MIXED",
  "OTHER",
] as const;
export const products = [
  "SEEDS",
  "FERTILISERS",
  "CROP_PROTECTION",
  "TOOLS",
  "IRRIGATION",
  "PLANTS",
  "ANIMAL_FEED",
  "OTHER",
] as const;
export const serviceCategories = ["SEEDS", "FERTILISERS", "CROP_PROTECTION", "TOOLS", "IRRIGATION", "PLANTS", "ANIMAL_FEED", "OTHER", "CONSULTATION", "DELIVERY"] as const;
function invalid(): never {
  throw new AppError("INVALID_RETAILER_PROFILE");
}
function text(value: unknown, max: number, address = false) {
  if (typeof value !== "string") invalid();
  const s = value.normalize().trim();
  if (
    !s ||
    s.length > max ||
    !/^[\p{L}\p{M}\p{N}\p{Join_Control} .,'’()&:#/-]+$/u.test(s) ||
    !(address ? /[\p{L}\p{N}]/u : /\p{L}/u).test(s)
  )
    invalid();
  return s;
}
function reference(value: unknown) {
  if (value === undefined) return null;
  if (
    typeof value !== "string" ||
    !/^[A-Za-z0-9][A-Za-z0-9 ./_-]{0,63}$/.test(value.trim())
  )
    invalid();
  return value.trim();
}
export function parseRetailer(body: unknown, update: boolean) {
  if (!body || typeof body !== "object" || Array.isArray(body)) invalid();
  const p = body as Record<string, unknown>;
  const keys = [
    "ownerName",
    "shopName",
    "businessCategory",
    "contactNumber",
    "state",
    "district",
    "villageCity",
    "pinCode",
    "address",
    "productCategories",
    "registrationNumber",
    "licenceNumber",
  ];
  if (update) keys.push("version");
  if (Object.keys(p).some((key) => !keys.includes(key))) invalid();
  if (
    update &&
    (typeof p.version !== "number" ||
      !Number.isSafeInteger(p.version) ||
      p.version < 1)
  )
    invalid();
  const businessCategory =
    businesses.find((b) => b === p.businessCategory) ?? invalid();
  const list = p.productCategories;
  if (
    !Array.isArray(list) ||
    !list.length ||
    list.length > products.length ||
    new Set(list).size !== list.length
  )
    invalid();
  const productCategories = list.map(
    (item) => products.find((v) => v === item) ?? invalid(),
  );
  if (typeof p.pinCode !== "string" || !/^[1-9]\d{5}$/.test(p.pinCode))
    invalid();
  return {
    version: update ? Number(p.version) : 0,
    data: {
      ownerName: text(p.ownerName, 120),
      shopName: text(p.shopName, 120),
      businessCategory,
      contactNumber: normalizePhoneNumber(p.contactNumber),
      state: text(p.state, 80),
      district: text(p.district, 80),
      villageCity: text(p.villageCity, 80),
      pinCode: p.pinCode,
      address: text(p.address, 250, true),
      productCategories,
      registrationNumber: reference(p.registrationNumber),
      licenceNumber: reference(p.licenceNumber),
    },
  };
}
