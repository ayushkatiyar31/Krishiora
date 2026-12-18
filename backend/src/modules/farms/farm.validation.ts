import { AppError } from "../../utils/errors.ts";
import { ownershipTypes, units } from "./farm.model.ts";

function invalid(): never {
  throw new AppError("VALIDATION_FAILED");
}
export function fields(
  value: unknown,
  allowed: string[],
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  const data = value as Record<string, unknown>;
  if (Object.keys(data).some((key) => !allowed.includes(key))) invalid();
  return data;
}
export function text(value: unknown, max = 100, optional = false) {
  if (optional && value === undefined) return "";
  if (
    typeof value !== "string" ||
    value.length > max ||
    [...value].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
  )
    invalid();
  const trimmed = value.trim();
  if (!optional && !trimmed) invalid();
  return trimmed;
}
export function version(value: unknown) {
  if (!Number.isSafeInteger(value) || (value as number) < 1) invalid();
  return value as number;
}
export function id(value: unknown) {
  if (typeof value !== "string" || !/^[a-f\d]{24}$/i.test(value)) invalid();
  return value;
}
export function parseFarm(value: unknown, update = false) {
  const data = fields(value, [
    "name",
    "state",
    "district",
    "village",
    "ownershipType",
    "latitude",
    "longitude",
    ...(update ? ["version"] : []),
  ]);
  if (!ownershipTypes.some((v) => v === data.ownershipType)) invalid();
  const coordinates: { latitude?: number; longitude?: number } = {};
  if (data.latitude !== undefined || data.longitude !== undefined) {
    if (
      typeof data.latitude !== "number" ||
      typeof data.longitude !== "number" ||
      !Number.isFinite(data.latitude) ||
      !Number.isFinite(data.longitude) ||
      Math.abs(data.latitude) > 90 ||
      Math.abs(data.longitude) > 180
    )
      invalid();
    coordinates.latitude = data.latitude;
    coordinates.longitude = data.longitude;
  }
  return {
    data: {
      name: text(data.name),
      state: text(data.state),
      district: text(data.district),
      village: text(data.village),
      ownershipType: data.ownershipType as (typeof ownershipTypes)[number],
      ...coordinates,
    },
    version: update ? version(data.version) : undefined,
  };
}
export function parseParcel(value: unknown, update = false) {
  const data = fields(value, [
    "name",
    "area",
    "unit",
    "description",
    "farmVersion",
    ...(update ? ["version"] : []),
  ]);
  if (
    typeof data.area !== "number" ||
    !Number.isFinite(data.area) ||
    data.area < 0.000001 ||
    data.area > 1000000 ||
    !units.some((v) => v === data.unit)
  )
    invalid();
  return {
    data: {
      name: text(data.name),
      area: data.area,
      unit: data.unit as (typeof units)[number],
      description: text(data.description, 500, true),
    },
    farmVersion: version(data.farmVersion),
    version: update ? version(data.version) : undefined,
  };
}
export function listing(value: unknown) {
  const data = fields(value, ["page", "search", "status"]);
  if (
    data.page !== undefined &&
    (typeof data.page !== "string" || !/^[1-9]\d{0,3}$/.test(data.page))
  )
    invalid();
  if (
    data.status !== undefined &&
    data.status !== "ACTIVE" &&
    data.status !== "ARCHIVED"
  )
    invalid();
  return {
    page: Number(data.page ?? 1),
    search: text(data.search ?? "", 100, true),
    status: (data.status ?? "ACTIVE") as "ACTIVE" | "ARCHIVED",
  };
}
