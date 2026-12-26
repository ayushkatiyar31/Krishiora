import { AppError, databaseError } from "../../utils/errors.ts";
import { MandiPrice } from "./market.model.ts";
import { marketFilters, mongoFilter } from "./market.service.ts";

export type HistoryView = "trends" | "comparisons" | "regions" | "seasonal";
/** Explicit supported mass units only. No bag/crate/regional-unit guesses. */
export function standardizeMarketUnit(value: number, unit: "KG" | "QUINTAL" | "TONNE", kind: "ARRIVALS" | "PRICE") {
  if (!Number.isFinite(value) || value < 0 || !["KG", "QUINTAL", "TONNE"].includes(unit)) throw new AppError("VALIDATION_FAILED");
  const kg = unit === "KG" ? 1 : unit === "QUINTAL" ? 100 : 1000;
  return kind === "ARRIVALS" ? value * kg / 1000 : value * 100 / kg;
}
export function historicalFilters(input: Record<string, unknown>) {
  const q = marketFilters(input);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  if (!q.dateFrom || !q.dateTo || q.dateTo > today
    || (Date.parse(q.dateTo) - Date.parse(q.dateFrom)) / 86400000 > 366) throw new AppError("VALIDATION_FAILED");
  return q;
}

/** Recorded market statistics only. Never interpolate absent dates or combine varieties/grades. */
export async function historicalMarkets(view: HistoryView, query: ReturnType<typeof historicalFilters>) {
  const dimensions = {
    state: "$state", district: "$district", commodity: "$commodity", variety: "$variety",
    grade: { $ifNull: ["$grade", null] }, unit: "$unit", source: "$source",
    ...(view === "regions" ? {} : { mandi: "$mandi" }),
    ...(view === "trends" ? { reportingDate: "$reportingDate" } : {}),
    ...(view === "seasonal" ? { yearMonth: { $substrBytes: ["$reportingDate", 0, 7] } } : {}),
  };
  try {
    const [result] = await MandiPrice.aggregate<{
      items: Record<string, unknown>[]; count: { total: number }[];
    }>([
      { $match: mongoFilter(query) },
      { $group: {
        _id: dimensions, records: { $sum: 1 }, firstReportingDate: { $min: "$reportingDate" },
        lastReportingDate: { $max: "$reportingDate" }, ingestedAt: { $max: "$ingestedAt" },
        meanRecordedModalPrice: { $avg: "$modalPrice" }, minimumPrice: { $min: "$minimumPrice" },
        maximumPrice: { $max: "$maximumPrice" },
        arrivalsReportedRecords: { $sum: { $cond: [{ $isNumber: "$arrivalsTonnes" }, 1, 0] } },
        recordedArrivalsTonnes: { $sum: "$arrivalsTonnes" },
      } },
      { $sort: { "_id.state": 1, "_id.district": 1, "_id.commodity": 1, "_id.variety": 1, "_id.grade": 1, "_id.mandi": 1, "_id.reportingDate": 1, "_id.yearMonth": 1, "_id.source": 1, "_id.unit": 1 } },
      { $facet: { items: [{ $skip: (query.page - 1) * query.pageSize }, { $limit: query.pageSize }], count: [{ $count: "total" }] } },
    ]).option({ maxTimeMS: 5000, allowDiskUse: false });
    const total = result?.count[0]?.total ?? 0;
    return {
      items: (result?.items ?? []).map(({ _id, ...row }) => ({ dimensions: _id, ...row,
        recordedArrivalsTonnes: Number(row.arrivalsReportedRecords) ? row.recordedArrivalsTonnes : null,
        arrivalsCoverage: Number(row.arrivalsReportedRecords) === Number(row.records) ? "COMPLETE" : Number(row.arrivalsReportedRecords) ? "PARTIAL" : "MISSING",
        freshness: Date.now() - Date.parse(String(row.lastReportingDate)) > 3 * 86400000 ? "HISTORICAL" : "RECENTLY_REPORTED",
      })),
      total, page: query.page, pageSize: query.pageSize, more: query.page * query.pageSize < total,
      period: { from: query.dateFrom, to: query.dateTo },
      coverage: "OBSERVED_RECORDS_ONLY", missingDatesFilled: false, demandInferred: false,
      priceMethod: "UNWEIGHTED_MEAN_OF_RECORDED_MODAL_PRICES", arrivalsUnit: "TONNE",
      seasonalMethod: "CALENDAR_MONTH_NOT_INFERRED_CROP_SEASON", generatedAt: new Date().toISOString(),
    };
  } catch (error) { throw databaseError(error); }
}
