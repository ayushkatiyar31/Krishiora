import { AppError } from "../../utils/errors.ts";

export type MarketQuery = {
  state?: string; district?: string; mandi?: string; commodity?: string;
  variety?: string; dateFrom?: string; dateTo?: string; search?: string;
};
export type ProviderPrice = {
  commodity: string; variety: string; grade?: string; state: string; district: string;
  mandi: string; minimumPrice: number; maximumPrice: number; modalPrice: number;
  unit: "INR/QUINTAL"; reportingDate: string; source: "data.gov.in (AGMARKNET)";
  arrivalsTonnes?: number;
};
export type ProviderBatch = { records: ProviderPrice[]; retrievedAt: string };
export interface MarketDataProvider {
  readonly name: string;
  fetch(query: Pick<MarketQuery, "state" | "district" | "mandi" | "commodity" | "variety">): Promise<ProviderBatch>;
}

const number = (value: unknown) => {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !/^\d+(?:\.\d+)?$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1_000_000_000 ? parsed : null;
};
const text = (value: unknown, max: number) => typeof value === "string" && value.trim().length > 0 && value.trim().length <= max ? value.trim() : null;
function reportingDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const dayFirst = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value.trim()) ? value.trim() : null;
  const result = iso ?? (dayFirst ? `${dayFirst[3] ?? ""}-${(dayFirst[2] ?? "").padStart(2, "0")}-${(dayFirst[1] ?? "").padStart(2, "0")}` : null);
  if (!result) return null;
  const date = new Date(`${result}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === result ? result : null;
}

export function normalizeDataGovRecord(input: unknown): ProviderPrice | null {
  if (!input || typeof input !== "object") return null;
  const r = input as Record<string, unknown>;
  const commodity = text(r.commodity, 120), variety = text(r.variety, 120) ?? "Not reported";
  const state = text(r.state, 100), district = text(r.district, 100), mandi = text(r.market, 120);
  const minimumPrice = number(r.min_price), maximumPrice = number(r.max_price), modalPrice = number(r.modal_price);
  const date = reportingDate(r.arrival_date);
  if (!commodity || !state || !district || !mandi || minimumPrice === null || maximumPrice === null || modalPrice === null || !date || minimumPrice > maximumPrice || modalPrice < minimumPrice || modalPrice > maximumPrice) return null;
  const grade = text(r.grade, 80) ?? undefined;
  // This price resource has no documented arrival-volume field. Never infer volume
  // from arrival_date, row counts or unreviewed extra provider fields.
  return { commodity, variety, ...(grade ? { grade } : {}), state, district, mandi, minimumPrice, maximumPrice, modalPrice, unit: "INR/QUINTAL", reportingDate: date, source: "data.gov.in (AGMARKNET)" };
}

export class DataGovMandiProvider implements MarketDataProvider {
  readonly name = "data.gov.in (AGMARKNET)";
  private readonly key: string;
  private readonly fetcher: typeof fetch;
  constructor(key: string, fetcher: typeof fetch = fetch) { this.key = key; this.fetcher = fetcher; }
  async fetch(query: Pick<MarketQuery, "state" | "district" | "mandi" | "commodity" | "variety">): Promise<ProviderBatch> {
    const url = new URL("https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070");
    url.searchParams.set("api-key", this.key);
    url.searchParams.set("format", "json");
    url.searchParams.set("limit", "1000");
    url.searchParams.set("offset", "0");
    url.searchParams.set("sort[arrival_date]", "desc");
    for (const [key, field] of [["state", "state"], ["district", "district"], ["mandi", "market"], ["commodity", "commodity"], ["variety", "variety"]] as const)
      if (query[key]) url.searchParams.set(`filters[${field}]`, query[key]!);
    let response: Response;
    try { response = await this.fetcher(url, { signal: AbortSignal.timeout(8000), headers: { accept: "application/json" } }); }
    catch { throw new AppError("MARKET_DATA_UNAVAILABLE"); }
    if (!response.ok) throw new AppError("MARKET_DATA_UNAVAILABLE");
    let payload: unknown;
    try { payload = await response.json(); } catch { throw new AppError("MARKET_DATA_UNAVAILABLE"); }
    if (!payload || typeof payload !== "object" || !Array.isArray((payload as { records?: unknown }).records)) throw new AppError("MARKET_DATA_UNAVAILABLE");
    const records = (payload as { records: unknown[] }).records.map(normalizeDataGovRecord).filter((r): r is ProviderPrice => r !== null);
    return { records, retrievedAt: new Date().toISOString() };
  }
}

