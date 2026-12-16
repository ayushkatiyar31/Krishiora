import {
  normalizePhone,
  type RetailerInput,
  type Identity,
} from "@/services/auth";
import { retailerDraftKey } from "@/features/auth/session";

export const categories = [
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
export const places = ["state", "district", "villageCity"] as const;
export const references = ["registrationNumber", "licenceNumber"] as const;
export type Values = Required<Omit<RetailerInput, "productCategories">> & {
  productCategories: (typeof products)[number][];
};
const fields = [
  "ownerName",
  "contactNumber",
  "shopName",
  "businessCategory",
  ...places,
  "pinCode",
  "address",
] as const;
export const steps = [
  ["ownerName", "contactNumber"],
  ["shopName", "businessCategory", ...places, "pinCode", "address"],
  ["productCategories", ...references],
] as const;
export type Errors = Partial<
  Record<
    keyof Values,
    | "invalidText"
    | "INVALID_PHONE_NUMBER"
    | "chooseCategory"
    | "badPin"
    | "badAddress"
    | "badProducts"
    | "badReference"
  >
>;

export function shopValues(p: RetailerInput): Values {
  const {
    ownerName,
    shopName,
    businessCategory,
    state,
    district,
    villageCity,
    pinCode,
    address,
  } = p;
  return {
    ownerName,
    shopName,
    businessCategory,
    state,
    district,
    villageCity,
    pinCode,
    address,
    contactNumber: p.contactNumber.slice(-10),
    productCategories: products.filter((item) =>
      p.productCategories.includes(item),
    ),
    registrationNumber: p.registrationNumber ?? "",
    licenceNumber: p.licenceNumber ?? "",
  };
}
export function restore(user: Identity) {
  const values: Values = {
    ownerName: user.fullName ?? "",
    contactNumber: user.phoneNumber.slice(-10),
    shopName: "",
    businessCategory: "",
    state: "",
    district: "",
    villageCity: "",
    pinCode: "",
    address: "",
    productCategories: [],
    registrationNumber: "",
    licenceNumber: "",
  };
  try {
    const d = JSON.parse(sessionStorage.getItem(retailerDraftKey) ?? "null");
    const v = d?.values;
    if (
      d?.id === user.id &&
      d.until > Date.now() &&
      [0, 1, 2].includes(d.step) &&
      v &&
      fields.every((k) => typeof v[k] === "string") &&
      Array.isArray(v.productCategories) &&
      v.productCategories.every((p: (typeof products)[number]) =>
        products.includes(p),
      )
    ) {
      for (const k of fields) values[k] = v[k];
      values.productCategories = v.productCategories;
      return { values, step: Number(d.step), recovered: true };
    }
    sessionStorage.removeItem(retailerDraftKey);
  } catch {
    /* Storage is optional. */
  }
  return { values, step: 0, recovered: false };
}

export function saveDraft(id: string, values: Values, step: number) {
  // Return to the references step after a reload so omitted numbers can be re-entered.
  sessionStorage.setItem(
    retailerDraftKey,
    JSON.stringify({
      id,
      step: Math.min(step, 2),
      until: Date.now() + 1800000,
      values: {
        ...values,
        registrationNumber: undefined,
        licenceNumber: undefined,
      },
    }),
  );
}
export const digits = (s: string) =>
  s.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406));

export function validate(v: Values) {
  const errors: Errors = {};
  const contactNumber = normalizePhone(digits(v.contactNumber));
  if (!contactNumber) errors.contactNumber = "INVALID_PHONE_NUMBER";
  for (const k of ["ownerName", "shopName", ...places, "address"] as const) {
    const s = v[k].normalize().trim();
    if (
      !/^[\p{L}\p{M}\p{N}\p{Join_Control} .,'’()&:#/-]+$/u.test(s) ||
      !(k === "address" ? /[\p{L}\p{N}]/u : /\p{L}/u).test(s)
    )
      errors[k] = k === "address" ? "badAddress" : "invalidText";
  }
  if (!categories.some((c) => c === v.businessCategory))
    errors.businessCategory = "chooseCategory";
  const pinCode = digits(v.pinCode.trim());
  if (!/^[1-9]\d{5}$/.test(pinCode)) errors.pinCode = "badPin";
  if (!v.productCategories.length) errors.productCategories = "badProducts";
  for (const key of references)
    if (
      v[key].trim() &&
      !/^[A-Za-z0-9][A-Za-z0-9 ./_-]{0,63}$/.test(v[key].trim())
    )
      errors[key] = "badReference";
  const data: RetailerInput = {
    ...v,
    contactNumber,
    pinCode,
    registrationNumber: v.registrationNumber.trim() || undefined,
    licenceNumber: v.licenceNumber.trim() || undefined,
  };
  return { errors, data };
}
