import { AppError } from "../../utils/errors.ts";
import { languages } from "../users/user.types.ts";

export const activities = [
  "CROPS",
  "HORTICULTURE",
  "DAIRY",
  "LIVESTOCK",
  "FISHERIES",
  "OTHER",
] as const;
export const units = ["ACRE", "HECTARE", "BIGHA", "GUNTHA", "CENT"] as const;
function invalid(): never {
  throw new AppError("INVALID_FARMER_PROFILE");
}
function label(value: unknown, max = 80) {
  if (typeof value !== "string") invalid();
  const text = value.trim().normalize("NFC");
  if (
    text.length > max ||
    !/\p{L}/u.test(text) ||
    !/^[\p{L}\p{M}\p{N}\p{Join_Control} .,'’()/-]+$/u.test(text)
  )
    invalid();
  return text;
}
function one<T extends string>(value: unknown, list: readonly T[]): T {
  return list.find((item) => item === value) ?? invalid();
}
function many<T extends string>(
  value: unknown,
  max: number,
  parse: (item: unknown) => T,
) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > max) invalid();
  const items = value.map(parse);
  if (new Set(items.map((v) => v.toLowerCase())).size !== items.length)
    invalid();
  return items;
}
export function parseProfile(body: unknown, update: boolean) {
  if (!body || typeof body !== "object" || Array.isArray(body)) invalid();
  const p = body as Record<string, unknown>;
  const allowed = [
    "fullName",
    "state",
    "district",
    "village",
    "preferredLanguage",
    "activities",
    "majorCrops",
    "landSize",
    "landUnit",
  ];
  if (update) allowed.push("version");
  if (Object.keys(p).some((key) => !allowed.includes(key))) invalid();
  if (
    update &&
    (typeof p.version !== "number" ||
      !Number.isSafeInteger(p.version) ||
      p.version < 1)
  )
    invalid();
  const size = p.landSize;
  if (
    size !== undefined &&
    (typeof size !== "number" ||
      !Number.isFinite(size) ||
      size <= 0 ||
      size > 1000000 ||
      !/^\d+(\.\d{1,4})?$/.test(String(size)))
  )
    invalid();
  if ((size === undefined) !== (p.landUnit === undefined)) invalid();
  return {
    version: update ? Number(p.version) : 0,
    data: {
      fullName: label(p.fullName, 120),
      state: label(p.state),
      district: label(p.district),
      village: label(p.village),
      preferredLanguage: one(p.preferredLanguage, languages),
      activities: many(p.activities, activities.length, (v) =>
        one(v, activities),
      ),
      majorCrops: many(p.majorCrops, 10, (v) => label(v, 40)),
      landSize: size ?? null,
      landUnit: size === undefined ? null : one(p.landUnit, units),
    },
  };
}
