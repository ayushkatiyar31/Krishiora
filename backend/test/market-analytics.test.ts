import test from "node:test";
import assert from "node:assert/strict";
import { analyticsFilters, calculateMarketAnalytics, type Observation } from "../src/modules/markets/analytics.service.ts";

const row = (date: string, price: number, extra: Partial<Observation> = {}): Observation => ({ commodity: "Wheat", variety: "Common", grade: "FAQ", state: "UP", district: "Meerut", mandi: "A", unit: "INR/QUINTAL", source: "data.gov.in (AGMARKNET)", reportingDate: date, modalPrice: price, ingestedAt: "2026-12-20T12:00:00Z", ...extra });
const q = () => analyticsFilters({ dateFrom: "2026-12-01", dateTo: "2026-12-03" });

test("descriptive market calculations use matched dates, sample log returns and recorded arrivals", () => {
  const result = calculateMarketAnalytics([
    row("2026-12-01", 100, { arrivalsTonnes: 0 }), row("2026-12-02", 200, { arrivalsTonnes: 2 }), row("2026-12-03", 100),
    row("2025-12-01", 50), row("2025-12-02", 100), row("2025-12-03", 50),
    row("2026-11-28", 50), row("2026-11-29", 50), row("2026-11-30", 50),
  ], q());
  const s = result.items[0]!;
  assert.equal(s.priceChangePercent, 0);
  assert.ok(Math.abs(s.dailyLogReturnSampleStdDev! - Math.sqrt(2) * Math.log(2)) < 1e-12);
  assert.equal(s.yearOverYear.matchedMeanPriceChangePercent, 100);
  assert.equal(s.historicalComparison.coverageComparable, true);
  assert.equal(s.arrivals.recordedTonnes, 2);
  assert.equal(s.arrivals.status, "PARTIAL");
  assert.equal(s.arrivals.firstToLastChangePercent, null, "zero baseline is not infinity");
  assert.equal(result.demand, null);
  assert.equal(result.forecast, false);
});

test("gaps, insufficient evidence, malformed records and duplicate days do not invent statistics", () => {
  const result = calculateMarketAnalytics([row("2026-12-01", 0), row("2026-12-03", 20), row("2026-02-30", 3), row("2026-12-02", NaN)], q());
  const s = result.items[0]!;
  assert.equal(s.dailyLogReturnSampleStdDev, null);
  assert.equal(s.points[1]!.changeFromPreviousObservedPercent, null);
  assert.equal(s.coverage.missingCalendarDays, 1);
  assert.equal(s.arrivals.recordedTonnes, null);
  assert.equal(s.yearOverYear.matchedMeanPriceChangePercent, null);
  assert.equal(s.seasonality[11]!.meanOfYearMonthlyMeans, null);
  assert.equal(result.rejectedRecords, 2);
  const ambiguous = calculateMarketAnalytics([row("2026-12-01", 1), row("2026-12-01", 2), row("2026-12-03", 3)], q()).items[0]!;
  assert.equal(ambiguous.coverage.ambiguousDays, 1);
  assert.equal(ambiguous.status, "INSUFFICIENT_OBSERVATIONS");
  assert.equal(calculateMarketAnalytics([], q()).total, 0);
});

test("regional comparisons isolate variety, source, grade, unit and exact reporting dates", () => {
  const result = calculateMarketAnalytics([row("2026-12-01", 100), row("2026-12-01", 120, { mandi: "B" }), row("2026-12-02", 150, { mandi: "C" }), row("2026-12-01", 500, { variety: "Other" }), row("2026-12-01", 99, { unit: "UNKNOWN" })], q());
  assert.equal(result.regionalDifferences.length, 1);
  assert.equal(result.regionalDifferences[0]!.difference, 20);
  assert.equal(result.regionalDifferences[0]!.percentDifference, 20);
  assert.equal(result.rejectedRecords, 1);
  assert.equal(calculateMarketAnalytics([row("2026-12-01", 100, { grade: null }), row("2026-12-01", 120, { mandi: "B", grade: null })], q()).regionalDifferences.length, 0);
});

test("multi-year seasonal summaries need independent calendar years; leap-day matches remain missing", () => {
  const seasonal = calculateMarketAnalytics([row("2025-12-01", 100), row("2026-12-01", 200)], analyticsFilters({ dateFrom: "2025-01-01", dateTo: "2026-12-20" })).items[0]!;
  assert.equal(seasonal.seasonality[11]!.observedYears, 2);
  assert.equal(seasonal.seasonality[11]!.meanOfYearMonthlyMeans, 150);
  const leap = calculateMarketAnalytics([row("2024-02-29", 100)], analyticsFilters({ dateFrom: "2024-02-29", dateTo: "2024-02-29" })).items[0]!;
  assert.equal(leap.points[0]!.previousYearDate, null);
  for (const input of [{}, { dateFrom: "2000-01-01", dateTo: "2026-01-01" }, { dateFrom: "2026-01-01", dateTo: "2026-01-03", commodity: { $ne: null } }]) assert.throws(() => analyticsFilters(input));
});
