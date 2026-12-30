import { validMarketResponse } from "./market-contract";
import type { Locale } from "@/i18n/locales";

export type Challenge = {
  challengeId: string;
  expiresAt: string;
  resendAt: string;
};
export type Identity = {
  id: string;
  fullName?: string;
  phoneNumber: string;
  roles: ("FARMER" | "RETAILER")[];
  permissions: (
    | "farms:manage:self"
    | "twins:manage:self"
    | "account:read:self"
    | "profit:manage:self"
    | "sessions:revoke:self"
    | "onboarding:select-role:self"
    | "farmer-profile:create:self"
    | "farmer-profile:read:self"
    | "farmer-profile:update:self"
    | "retailer-profile:create:self"
    | "retailer-profile:read:self"
    | "retailer-profile:update:self"
    | "shops:discover:verified"
    | "saathi:use:self"
    | "crop-health:use:self"
  )[];
  preferredLanguage: Locale;
  accountStatus: "PENDING" | "ACTIVE";
  businessVerificationStatus?: "UNVERIFIED" | "PENDING" | "NEEDS_RESUBMISSION" | "REJECTED" | "VERIFIED";
  phoneVerified: boolean;
  onboardingCompleted: boolean;
  requiresOnboarding: boolean;
  scope: "onboarding" | "regular";
};
export class AuthError extends Error {
  status: number;
  retry: number;
  constructor(code: string, status = 0, retry = 0) {
    super(code);
    this.status = status;
    this.retry = retry;
  }
}
export function normalizePhone(value: string) {
  const trimmed = value.trim();
  if (value.length > 40 || !/^(?:\+91[ -]?)?[6-9](?:[ -]?\d){9}$/.test(trimmed))
    return "";
  return "+91" + trimmed.replace(/[ -]/g, "").slice(-10);
}
export const mask = (phone: string) => "+91 •••••• " + phone.slice(-4);

export function authApi(origin: string) {
  async function request<T = void>(
    path: string,
    body?: object,
    method = body ? "POST" : "GET",
    signal?: AbortSignal,
  ): Promise<T> {
    const controller = new AbortController();
    const abort = () => controller.abort(); signal?.addEventListener("abort", abort, { once: true }); if (signal?.aborted) controller.abort();
    const privateService = /^(saathi|crop-health|speech|tts|twins|profit)(?:\/|$)/.test(path);
    const timeout = setTimeout(() => controller.abort(), privateService ? 45000 : 15000);
    try {
      const prefix = privateService ? "/api/v1/" : path.startsWith("shops")
        ? "/api/v1/"
        : path.startsWith("farms")
        ? "/api/v1/"
        : path.startsWith("markets")
          ? "/api/v1/"
          : path.startsWith("alerts")
            ? "/api/v1/"
          : path === "select-role" ||
              path === "farmer" ||
              path === "retailer" ||
              path === "retailer/verification" ||
              path === "retailer/shop" ||
              path === "retailer/shop/location"
            ? "/api/v1/onboarding/"
            : "/api/v1/auth/";
      const response = await fetch(origin + prefix + path, {
        method,
        credentials: "include",
        cache: "no-store",
        redirect: "error",
        headers: body
          ? { "Content-Type": "application/json", "X-Krishiora-CSRF": "1" }
          : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      const data =
        response.status === 204
          ? undefined
          : await response.json().catch(() => null);
      if (!response.ok)
        throw new AuthError(
          typeof data?.code === "string" ? data.code : "UNAVAILABLE",
          response.status,
          Math.max(
            0,
            Number(response.headers.get("Retry-After") || data?.retryAfter) ||
              0,
          ),
        );
      if (
        privateService ? response.status !== 204 && (!data || typeof data !== "object")
        : path.startsWith("shops/") && !path.startsWith("shops/nearby")
          ? response.status !== 200 || typeof data?.id !== "string" || data?.businessVerificationStatus !== "VERIFIED"
        : path.startsWith("shops")
          ? response.status !== 200 || !Array.isArray(data?.items) || !Number.isSafeInteger(data?.total)
        : path === "retailer/shop/location"
          ? response.status !== 200 || !Number.isSafeInteger(data?.shopVersion) || data?.publicVisible !== false
        : path.startsWith("farms")
          ? !data || typeof data !== "object"
          : path.startsWith("alerts")
            ? response.status !== 200 || !data || typeof data !== "object"
          : path.startsWith("markets")
            ? response.status !== 200 || !validMarketResponse(path, data)
            : path === "request-otp"
              ? response.status !== 200 ||
                !/^[-_a-zA-Z0-9]{43}$/.test(data?.challengeId) ||
                !Number.isFinite(Date.parse(data?.resendAt)) ||
                !Number.isFinite(Date.parse(data?.expiresAt))
            : path === "retailer" && method === "GET"
              ? response.status !== 200 ||
                !Number.isSafeInteger(data?.version) ||
                data.version < 1 ||
                ![
                  "UNVERIFIED",
                  "PENDING",
                  "NEEDS_RESUBMISSION",
                  "REJECTED",
                  "VERIFIED",
                ].includes(data.businessVerificationStatus) ||
                ![
                  data.ownerName,
                  data.shopName,
                  data.businessCategory,
                  data.contactNumber,
                  data.state,
                  data.district,
                  data.villageCity,
                  data.address,
                  data.pinCode,
                ].every((v) => typeof v === "string" && v.trim()) ||
                ![data.registrationNumber, data.licenceNumber].every(
                  (v) => v === undefined || typeof v === "string",
                ) ||
                !Array.isArray(data.productCategories) ||
                !data.productCategories.length ||
                !data.productCategories.every(
                  (v: unknown) => typeof v === "string",
                )
              : path === "farmer" && method === "GET"
                ? response.status !== 200 ||
                  !Number.isSafeInteger(data?.version) ||
                  data.version < 1 ||
                  ![
                    data.fullName,
                    data.state,
                    data.village,
                    data.district,
                  ].every((v) => typeof v === "string" && v.trim()) ||
                  !["hi", "en"].includes(data.preferredLanguage) ||
                  ![data.majorCrops, data.activities].every(
                    (a) =>
                      Array.isArray(a) && a.every((v) => typeof v === "string"),
                  )
                : path === "retailer/shop" && method === "GET"
                  ? response.status !== 200 ||
                    !data?.profile ||
                    !data?.shop ||
                    !Number.isSafeInteger(data.profile.profileVersion) ||
                    !Number.isSafeInteger(data.shop.shopVersion)
                : path === "retailer/shop"
                  ? response.status !== 200 ||
                    typeof data?.status !== "string" ||
                    typeof data?.reVerificationRequired !== "boolean"
                : path === "me"
                  ? response.status !== 200 ||
                    !data?.id ||
                    !Array.isArray(data?.roles) ||
                    !Array.isArray(data?.permissions) ||
                    typeof data.phoneNumber !== "string" ||
                    typeof data.requiresOnboarding !== "boolean"
                  : response.status !== 204
      )
        throw new AuthError("UNAVAILABLE");
      return data as T;
    } catch (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError(signal?.aborted ? "CANCELLED" : controller.signal.aborted ? "TIMEOUT" : "NETWORK");
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", abort);
    }
  }
  return {
    voice: <T>(kind: "speech" | "tts", path: string, body?: object, signal?: AbortSignal) => request<T>(kind + path, body, undefined, signal),
    async voiceAudio(id: string, signal?: AbortSignal) {
      const response = await fetch(origin + "/api/v1/tts/audio/" + encodeURIComponent(id), { credentials: "include", cache: "no-store", redirect: "error", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000) });
      if (!response.ok) { const data = await response.json().catch(() => null); throw new AuthError(typeof data?.code === "string" ? data.code : "TTS_UNAVAILABLE", response.status); }
      if (!response.headers.get("content-type")?.startsWith("audio/wav") || !response.body) throw new AuthError("INVALID_RESPONSE");
      const reader = response.body.getReader(), chunks: Uint8Array[] = []; let bytes = 0;
      try { while (true) { const part = await reader.read(); if (part.done) break; bytes += part.value.length; if (bytes > 2097152) { await reader.cancel(); throw new AuthError("INVALID_RESPONSE"); } chunks.push(part.value); } }
      finally { reader.releaseLock(); }
      const buffer = new Uint8Array(bytes); let offset = 0; for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.length; }
      if (bytes < 44 || new TextDecoder().decode(buffer.subarray(0, 4)) !== "RIFF" || new TextDecoder().decode(buffer.subarray(8, 12)) !== "WAVE") throw new AuthError("INVALID_RESPONSE");
      return new Blob([buffer], { type: "audio/wav" });
    },
    cropHealth: <T>(path = "", body?: object) => request<T>("crop-health" + path, body),
    async cropHealthImage(id: string) {
      const response = await fetch(origin + "/api/v1/crop-health/images/" + encodeURIComponent(id) + "/image", { credentials: "include", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new AuthError("CROP_HEALTH_NOT_FOUND", response.status);
      const blob = await response.blob();
      if (blob.type !== "image/jpeg" || blob.size > 2097152) throw new AuthError("INVALID_RESPONSE");
      return blob;
    },
    twin: <T>(path = "", body?: object) => request<T>("twins" + path, body),
    saathi: <T>(path = "", body?: object, method?: string) => request<T>("saathi" + path, body, method),
    farms: <T>(path = "", body?: object, method?: string) =>
      request<T>("farms" + path, body, method),
    markets: <T>(path = "") => request<T>("markets" + path),
    profit: <T>(path = "", body?:object, method?:string) => request<T>("profit"+path,body,method),
    profitReceipt: async (id:string) => { const r=await fetch(origin+"/api/v1/profit/records/"+encodeURIComponent(id)+"/receipt",{credentials:"include",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});if(!r.ok)throw new AuthError("PROFIT_RECEIPTS_UNAVAILABLE",r.status);if(!r.headers.get("content-type")?.startsWith("image/jpeg"))throw new AuthError("INVALID_RESPONSE");const bytes=await r.arrayBuffer();if(bytes.byteLength>2097152)throw new AuthError("INVALID_RESPONSE");return new Blob([bytes],{type:"image/jpeg"}); },
    shops: <T>(path = "") => request<T>("shops" + path),
    updateShopLocation: (data: { latitude: number; longitude: number; shopVersion: number }) => request<{ shopVersion: number; publicVisible: false }>("retailer/shop/location", data, "PUT"),
    alerts: <T>(path = "", body?: object, method?: string) => request<T>("alerts" + path, body, method),
    send: (phoneNumber: string, preferredLanguage: Locale) =>
      request<Challenge>("request-otp", { phoneNumber, preferredLanguage }),
    verify: (phoneNumber: string, challengeId: string, otp: string) =>
      request("verify-otp", { phoneNumber, challengeId, otp }),
    me: () => request<Identity>("me"),
    farmer: () => request<FarmerProfile>("farmer"),
    updateFarmer: (data: FarmerProfile) => request("farmer", data, "PUT"),
    createFarmer: (data: FarmerInput) => request("farmer", data),
    retailer: () => request<RetailerProfile>("retailer"),
    retailerShop: (method = "GET", body?: object) => request<RetailerShop>("retailer/shop", body, method),
    retailerVerification: () => request<RetailerVerification>("retailer/verification"),
    submitRetailerVerification: (data: RetailerVerificationInput) =>
      request("retailer/verification", data),
    updateRetailer: (data: RetailerInput, version: number) =>
      request("retailer", { ...data, version }, "PUT"),
    createRetailer: (data: RetailerInput) => request("retailer", data),
    selectRole: (role: Identity["roles"][number]) =>
      request("select-role", { role }),
    refresh: () => request("refresh", {}),
    logout: (all: boolean) => request(all ? "logout-all" : "logout", {}),
  };
}

export type RetailerProfile = RetailerInput & {
  version: number;
  businessVerificationStatus:
    | "UNVERIFIED"
    | "PENDING"
    | "NEEDS_RESUBMISSION"
    | "REJECTED"
    | "VERIFIED";
};
export type RetailerInput = {
  ownerName: string;
  shopName: string;
  contactNumber: string;
  businessCategory: string;
  state: string;
  district: string;
  villageCity: string;
  pinCode: string;
  address: string;
  productCategories: string[];
  registrationNumber?: string;
  licenceNumber?: string;
};
export type RetailerShop = {
  profile: {
    shopName: string;
    businessCategory: string;
    contactNumber: string;
    state: string;
    district: string;
    villageCity: string;
    pinCode: string;
    address: string;
    productCategories: string[];
    registrationNumber?: string | null;
    licenceNumber?: string | null;
    businessVerificationStatus: RetailerProfile["businessVerificationStatus"];
    profileVersion: number;
  };
  shop: {
    openingHours: { day: string; open: string | null; close: string | null; closed: boolean }[];
    serviceCategories: string[];
    availability: "AVAILABLE" | "LIMITED" | "UNAVAILABLE";
    publicVisible: boolean;
    location?: { latitude: number; longitude: number } | null;
    shopVersion: number;
  };
};
export type RetailerVerification = {
  status:
    | "UNVERIFIED"
    | "PENDING"
    | "NEEDS_RESUBMISSION"
    | "REJECTED"
    | "VERIFIED";
  legalName?: string;
  registrationNumber?: string | null;
  gstNumber?: string | null;
  licences: RetailerLicence[];
  documents: {
    id: string;
    kind: string;
    filename: string;
    mimeType: string;
    size: number;
  }[];
  reviewNote?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  statusHistory?: { status: string; at: string; note?: string }[];
};
export type RetailerLicence = {
  type: "PESTICIDE" | "FERTILIZER" | "SEEDS" | "GENERAL" | "OTHER";
  number: string;
  authority: string;
  state: string;
  expiry: string;
};
export type RetailerVerificationInput = {
  legalName: string;
  registrationNumber?: string;
  gstNumber?: string;
  licences: RetailerLicence[];
  documents: {
    kind: "BUSINESS_REGISTRATION" | "LICENCE" | "GST_CERTIFICATE" | "OTHER";
    filename: string;
    mimeType: "application/pdf" | "image/jpeg" | "image/png";
    data: string;
  }[];
};
export type FarmerProfile = FarmerInput & { version: number };
export type FarmerInput = {
  fullName: string;
  preferredLanguage: Locale;
  state: string;
  district: string;
  village: string;
  activities: string[];
  majorCrops: string[];
  landSize?: number;
  landUnit?: string;
};
