import { createHash } from "node:crypto";
import { AppError, databaseError } from "../../utils/errors.ts";
import type { RedisJsonCache } from "../../config/redis.ts";
import { MandiPrice } from "./market.model.ts";
import { marketFilters, mongoFilter } from "./market.service.ts";

export type Observation = {
  commodity: string; variety: string; grade?: string | null; unit: string; source: string;
  state: string; district: string; mandi: string; reportingDate: string;
  modalPrice: number; arrivalsTonnes?: number | null; ingestedAt: Date | string;
};
const day = 86400000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
export function analyticsFilters(input: Record<string, unknown>) {
  const q = marketFilters(input);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  if (!q.dateFrom || !q.dateTo || q.dateTo > today || (Date.parse(q.dateTo) - Date.parse(q.dateFrom)) / day > 1826) throw new AppError("VALIDATION_FAILED");
  return q;
}
function previousYear(date: string) {
  const target = `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`;
  return iso(Date.parse(target)) === target ? target : null;
}
const pct = (value: number, baseline: number) => baseline > 0 ? (value - baseline) / baseline * 100 : null;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const key = (r: Observation, market = true) => JSON.stringify([r.commodity.toLowerCase(), r.variety.toLowerCase(), r.grade?.toLowerCase() ?? null, r.unit, r.source, ...(market ? [r.state.toLowerCase(), r.district.toLowerCase(), r.mandi.toLowerCase()] : [])]);

/** Descriptive statistics only; gaps are never interpolated and arrivals never imply demand. */
export function calculateMarketAnalytics(rows: Observation[], q: ReturnType<typeof analyticsFilters>, now = Date.now()) {
  const from = q.dateFrom!, to = q.dateTo!, start = Date.parse(from), end = Date.parse(to);
  const days = Math.round((end - start) / day) + 1;
  const groups = new Map<string, Observation[]>();
  let rejectedRecords = 0;
  for (const r of rows) {
    if (!Number.isFinite(r.modalPrice) || r.modalPrice < 0 || r.unit !== "INR/QUINTAL"
      || !/^\d{4}-\d{2}-\d{2}$/.test(r.reportingDate) || !Number.isFinite(Date.parse(r.reportingDate))
      || iso(Date.parse(r.reportingDate)) !== r.reportingDate || !Number.isFinite(Date.parse(String(r.ingestedAt)))
      || [r.commodity, r.variety, r.state, r.district, r.mandi, r.source].some(v => typeof v !== "string" || !v.trim())) { rejectedRecords++; continue; }
    const group = groups.get(key(r)) ?? []; group.push(r); groups.set(key(r), group);
  }
  const series = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).flatMap(([id, group]) => {
    // Ambiguous duplicate source-day rows are suppressed, not added or averaged.
    const byDate = new Map<string, Observation[]>();
    for (const r of group) { const list = byDate.get(r.reportingDate) ?? []; list.push(r); byDate.set(r.reportingDate, list); }
    const valid = [...byDate.values()].filter(v => v.length === 1).map(v => v[0]!).sort((a, b) => a.reportingDate.localeCompare(b.reportingDate));
    const current = valid.filter(r => r.reportingDate >= from && r.reportingDate <= to);
    if (!current.length) return [];
    const prior = valid.filter(r => Date.parse(r.reportingDate) >= start - days * day && Date.parse(r.reportingDate) < start);
    const lookup = new Map(valid.map(r => [r.reportingDate, r]));
    const returns: number[] = [];
    const points = current.map((r, i) => {
      const previous = current[i - 1], yearDate = previousYear(r.reportingDate), year = yearDate ? lookup.get(yearDate) : undefined;
      const contiguous = previous && Date.parse(r.reportingDate) - Date.parse(previous.reportingDate) === day;
      if (contiguous && previous.modalPrice > 0 && r.modalPrice > 0) returns.push(Math.log(r.modalPrice / previous.modalPrice));
      return { date: r.reportingDate, price: r.modalPrice,
        arrivalsTonnes: typeof r.arrivalsTonnes === "number" && Number.isFinite(r.arrivalsTonnes) && r.arrivalsTonnes >= 0 ? r.arrivalsTonnes : null,
        changeFromPreviousObservedPercent: previous ? pct(r.modalPrice, previous.modalPrice) : null,
        daysSincePreviousObservation: previous ? (Date.parse(r.reportingDate) - Date.parse(previous.reportingDate)) / day : null,
        previousYearDate: yearDate, previousYearPrice: year?.modalPrice ?? null,
        yearOverYearPercent: year ? pct(r.modalPrice, year.modalPrice) : null,
      };
    });
    const monthly = new Map<string, typeof points>();
    for (const p of points) { const month = p.date.slice(0, 7); const list = monthly.get(month) ?? []; list.push(p); monthly.set(month, list); }
    const months = [...monthly].map(([month, ps]) => ({ month, meanPrice: mean(ps.map(p => p.price)), observedDays: ps.length,
      recordedArrivalsTonnes: ps.some(p => p.arrivalsTonnes !== null) ? ps.reduce((sum, p) => sum + (p.arrivalsTonnes ?? 0), 0) : null,
      arrivalsReportedDays: ps.filter(p => p.arrivalsTonnes !== null).length,
    }));
    const seasonality = Array.from({ length: 12 }, (_, i) => {
      const month = String(i + 1).padStart(2, "0"), observed = months.filter(m => m.month.endsWith(`-${month}`));
      return { month, observedYears: observed.length, meanOfYearMonthlyMeans: observed.length >= 2 ? mean(observed.map(m => m.meanPrice)) : null,
        status: observed.length >= 2 ? "DESCRIPTIVE_UNBALANCED_COVERAGE" : "INSUFFICIENT_YEARS" };
    });
    const first = current[0]!, last = current.at(-1)!;
    const avgReturn = returns.length ? mean(returns) : 0;
    const matched = points.filter(p => p.previousYearPrice !== null);
    const arrivalPoints = points.filter(p => p.arrivalsTonnes !== null);
    return [{ id, dimensions: { commodity: first.commodity, variety: first.variety, grade: first.grade ?? null, unit: first.unit, source: first.source, state: first.state, district: first.district, mandi: first.mandi },
      qualityLimitations: [!first.grade ? "GRADE_NOT_REPORTED" : null, first.variety.toLowerCase() === "not reported" ? "VARIETY_NOT_REPORTED" : null].filter((v): v is string => v !== null),
      points, monthly: months, seasonality,
      priceChangePercent: points.length >= 2 ? pct(last.modalPrice, first.modalPrice) : null,
      dailyLogReturnSampleStdDev: returns.length >= 2 ? Math.sqrt(returns.reduce((sum, v) => sum + (v - avgReturn) ** 2, 0) / (returns.length - 1)) : null,
      volatilityReturnPairs: returns.length,
      historicalComparison: { previousPeriodFrom: iso(start - days * day), previousPeriodTo: iso(start - day), currentObservedDays: current.length, previousObservedDays: prior.length,
        currentMean: mean(current.map(r => r.modalPrice)), previousMean: prior.length ? mean(prior.map(r => r.modalPrice)) : null,
        percentChange: prior.length ? pct(mean(current.map(r => r.modalPrice)), mean(prior.map(r => r.modalPrice))) : null, coverageComparable: current.length === days && prior.length === days },
      yearOverYear: { matchedDays: matched.length, unmatchedDays: points.length - matched.length,
        matchedMeanPriceChangePercent: matched.length ? pct(mean(matched.map(p => p.price)), mean(matched.map(p => p.previousYearPrice!))) : null },
      arrivals: { status: arrivalPoints.length === points.length ? "COMPLETE_RECORDED_DAYS" : arrivalPoints.length ? "PARTIAL" : "MISSING", reportedDays: arrivalPoints.length,
        recordedTonnes: arrivalPoints.length ? arrivalPoints.reduce((sum, p) => sum + p.arrivalsTonnes!, 0) : null,
        firstToLastChangePercent: arrivalPoints.length >= 2 ? pct(arrivalPoints.at(-1)!.arrivalsTonnes!, arrivalPoints[0]!.arrivalsTonnes!) : null },
      coverage: { observedDays: current.length, calendarDays: days, missingCalendarDays: days - current.length, expectedTradingDays: null, ambiguousDays: [...byDate.values()].filter(v => v.length > 1 && v[0]!.reportingDate >= from && v[0]!.reportingDate <= to).length },
      freshness: now - Date.parse(last.reportingDate) > 3 * day ? "HISTORICAL" : "RECENTLY_REPORTED",
      latestReportingDate: last.reportingDate, latestIngestedAt: new Date(Math.max(...current.map(r => new Date(r.ingestedAt).getTime()))).toISOString(),
      status: current.length >= 2 ? "DESCRIPTIVE_ONLY" : "INSUFFICIENT_OBSERVATIONS",
    }];
  });
  const page = series.slice((q.page - 1) * q.pageSize, q.page * q.pageSize);
  // Reference differences are restricted to the same source/date/variety/grade/unit.
  const references = new Map<string, { market: string; price: number }>();
  const regionalDifferences = page.flatMap(s => s.points.flatMap(p => {
    if (s.qualityLimitations.length) return [];
    const k = JSON.stringify([s.dimensions.commodity.toLowerCase(), s.dimensions.variety.toLowerCase(), s.dimensions.grade?.toLowerCase(), s.dimensions.unit, s.dimensions.source, p.date]);
    const reference = references.get(k);
    if (!reference) { references.set(k, { market: s.id, price: p.price }); return []; }
    return [{ date: p.date, market: s.id, referenceMarket: reference.market, difference: p.price - reference.price, percentDifference: pct(p.price, reference.price) }];
  }));
  return { items: page, total: series.length, page: q.page, pageSize: q.pageSize, more: q.page * q.pageSize < series.length,
    regionalDifferences, regionalComparisonScope: "RETURNED_PAGE_SAME_REPORTED_DATE", rejectedRecords,
    period: { from, to }, demand: null, demandStatus: "NO_RELIABLE_DEMAND_EVIDENCE", arrivalsInterpretation: "OBSERVED_SUPPLY_ONLY",
    missingDatesFilled: false, forecast: false, methodVersion: "market-descriptive-1", generatedAt: new Date(now).toISOString(),
    sourceReferences: [...new Set(page.map(s => s.dimensions.source))].map(source => ({ source,
      resourceId: source === "data.gov.in (AGMARKNET)" ? "9ef84268-d588-465a-a308-a864a43d0070" : null })),
  };
}

export async function readMarketAnalytics(q: ReturnType<typeof analyticsFilters>, cache?: RedisJsonCache) {
  const load = async () => {
    const from = q.dateFrom!, to = q.dateTo!, days = (Date.parse(to) - Date.parse(from)) / day + 1;
    const previousPeriod = iso(Date.parse(from) - days * day);
    const previousYearFrom = previousYear(from) ?? `${Number(from.slice(0, 4)) - 1}-02-28`;
    const filter = mongoFilter({ ...q, dateFrom: previousPeriod < previousYearFrom ? previousPeriod : previousYearFrom });
    try {
      const rows = await MandiPrice.find(filter, "-_id commodity variety grade unit source state district mandi reportingDate modalPrice arrivalsTonnes ingestedAt")
        .sort({ reportingDate: 1, _id: 1 }).limit(10001).maxTimeMS(5000).lean();
      if (rows.length > 10000) throw new AppError("VALIDATION_FAILED"); // Narrow filters; never silently truncate statistics.
      return calculateMarketAnalytics(rows, q);
    } catch (error) { throw databaseError(error); }
  };
  if (cache) {
    const key = `krishiora:market:analytics:v1:${createHash("sha256").update(JSON.stringify(q)).digest("hex")}`;
    try { return { ...await cache.getOrLoad(key, 60, load), cachePolicy: "SHARED_MAX_60_SECONDS" }; }
    catch { /* Redis outage must not prevent authorized recorded-data reads. */ }
  }
  return { ...await load(), cachePolicy: "DATABASE_READ" };
}
