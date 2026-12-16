import type { Identity, FarmerProfile, FarmerInput } from "@/services/auth";
import { farmerDraftKey } from "@/features/auth/session";

export const fields = ["fullName", "state", "district", "village"] as const;
export const units = ["ACRE", "HECTARE", "BIGHA", "GUNTHA", "CENT"] as const;
export const activities = [
  "CROPS",
  "HORTICULTURE",
  "DAIRY",
  "LIVESTOCK",
  "FISHERIES",
  "OTHER",
] as const;
export const optional = {
  majorCrops: "",
  landSize: "",
  landUnit: "",
  activities: [] as (typeof activities)[number][],
};
export type Values = typeof optional &
  Record<(typeof fields)[number], string> & { preferredLanguage: "hi" | "en" };
export type Errors = Partial<
  Record<keyof Values, "invalidText" | "invalidCrops" | "invalidLand">
>;

export function fromProfile(profile: FarmerProfile): Values {
  const { fullName, state, district, village, preferredLanguage } = profile;
  return {
    fullName,
    state,
    district,
    village,
    preferredLanguage,
    activities: activities.filter((item) => profile.activities.includes(item)),
    majorCrops: profile.majorCrops.join(", "),
    landSize: profile.landSize?.toString() ?? "",
    landUnit: profile.landUnit ?? "",
  };
}
export function restore(user: Identity) {
  const blank: Values = {
    ...optional,
    fullName: user.fullName ?? "",
    state: "",
    district: "",
    village: "",
    preferredLanguage: user.preferredLanguage,
  };
  try {
    const d = JSON.parse(sessionStorage.getItem(farmerDraftKey) ?? "null");
    const v = d?.values;
    if (
      d?.id === user.id &&
      d.until > Date.now() &&
      [0, 1, 2].includes(d.step) &&
      v &&
      [...fields, "majorCrops", "landSize", "landUnit"].every(
        (k) => typeof v[k] === "string",
      ) &&
      ["en", "hi"].includes(v.preferredLanguage) &&
      (!v.landUnit || units.includes(v.landUnit)) &&
      Array.isArray(v.activities) &&
      v.activities.every((a: (typeof activities)[number]) =>
        activities.includes(a),
      )
    ) {
      return { values: v as Values, step: Number(d.step), recovered: true };
    }
    sessionStorage.removeItem(farmerDraftKey);
  } catch {
    /* The form can still be submitted with storage disabled. */
  }
  return { values: blank, step: 0, recovered: false };
}

function valid(value: string, max: number) {
  return (
    value.length <= max &&
    /\p{L}/u.test(value) &&
    /^[\p{L}\p{M}\p{N}\p{Join_Control} .,'’()/-]+$/u.test(value)
  );
}
export function validate(v: Values) {
  const errors: Errors = {};
  for (const key of fields)
    if (!valid(v[key].trim().normalize(), key === "fullName" ? 120 : 80))
      errors[key] = "invalidText";
  const majorCrops = v.majorCrops.trim()
    ? v.majorCrops.split(",").map((c) => c.trim().normalize())
    : [];
  if (
    majorCrops.length > 10 ||
    majorCrops.some((c) => !valid(c, 40)) ||
    new Set(majorCrops.map((c) => c.toLowerCase())).size !== majorCrops.length
  )
    errors.majorCrops = "invalidCrops";
  const land = v.landSize
    .trim()
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406));
  if (land || v.landUnit) {
    if (
      !/^\d+(\.\d{1,4})?$/.test(land) ||
      Number(land) <= 0 ||
      Number(land) > 1000000
    )
      errors.landSize = "invalidLand";
    else if (!v.landUnit) errors.landUnit = "invalidLand";
  }
  const data: FarmerInput = {
    fullName: v.fullName.trim(),
    state: v.state.trim(),
    district: v.district.trim(),
    village: v.village.trim(),
    preferredLanguage: v.preferredLanguage,
    activities: v.activities,
    majorCrops,
    ...(land ? { landSize: Number(land), landUnit: v.landUnit } : {}),
  };
  return { errors, data };
}
