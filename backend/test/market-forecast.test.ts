import test from "node:test";
import assert from "node:assert/strict";
import { experimentalForecast, type PricePoint } from "../src/modules/markets/forecast.engine.ts";
import { forecastCapabilities, forecastInput } from "../src/modules/markets/forecast.service.ts";
import { readMarketForecastConfig } from "../src/config/market-forecast.ts";

const rows = (n = 80): PricePoint[] => Array.from({ length: n }, (_, i) => { const date = new Date(Date.parse("2026-08-01") + i * 86400000).toISOString().slice(0, 10); return { date, price: 100 + i, availableAt: `${date}T12:00:00Z` }; });

test("known naive walk-forward MAE/RMSE and horizon ranges use training-only evidence", () => {
  const data = rows(), result = experimentalForecast(data, data.at(-1)!.date, 7, "LAST_OBSERVED");
  for (const e of result.backtest.evaluation) {
    assert.equal(e.mae, e.horizonDays); assert.equal(e.rmse, e.horizonDays);
    assert.equal(e.maxAbsoluteBacktestError, e.horizonDays);
    assert.equal(result.points[e.horizonDays - 1]!.estimate, 179);
    assert.equal(result.points[e.horizonDays - 1]!.lower, 179 - e.horizonDays);
  }
  assert.equal(result.confidenceLevel, null);
  assert.equal(result.profit, null);
});
test("moving mean and weekday baselines are deterministic with chronological training", () => {
  const data = rows();
  assert.equal(experimentalForecast(data, data.at(-1)!.date, 1, "MEAN_7").points[0]!.estimate, 176);
  const seasonal = data.map((r, i) => ({ ...r, price: i % 7 }));
  assert.equal(experimentalForecast(seasonal, seasonal.at(-1)!.date, 1, "WEEKDAY_28").points[0]!.estimate, 80 % 7);
});
test("future prices and unavailable historical records cannot leak into forecast or backtest training", () => {
  const data = rows(), cutoff = data[49]!.date;
  const baseline = experimentalForecast(data.slice(0, 50), cutoff, 2, "LAST_OBSERVED");
  const poisoned = experimentalForecast([...data.slice(0, 50), ...data.slice(50).map(r => ({ ...r, price: 999999 }))], cutoff, 2, "LAST_OBSERVED");
  assert.deepEqual(poisoned.points, baseline.points);
  assert.deepEqual(poisoned.backtest, baseline.backtest);
  const backfilled = data.map(r => ({ ...r, availableAt: "2026-12-01T12:00:00Z" }));
  assert.equal(experimentalForecast(backfilled, cutoff, 1, "LAST_OBSERVED").points[0]!.estimate, null);
  const lateButAvailableAtFinalOrigin = data.map(r => ({ ...r, availableAt: `${data.at(-1)!.date}T12:00:00Z` }));
  const fenced = experimentalForecast(lateButAvailableAtFinalOrigin, data.at(-1)!.date, 1, "LAST_OBSERVED");
  assert.equal(fenced.points[0]!.estimate, 179);
  assert.equal(fenced.backtest.evaluation[0]!.samples, 0, "available at final origin does not mean available at earlier backtest origins");
});
test("gaps, duplicates, zero prices and insufficient calibration preserve safe fallbacks", () => {
  const data = rows(28), end = data.at(-1)!.date;
  const onlyTraining = experimentalForecast(data, end, 1, "LAST_OBSERVED");
  assert.equal(onlyTraining.points[0]!.estimate, 127); assert.equal(onlyTraining.points[0]!.lower, null);
  assert.equal(experimentalForecast(data.slice(1), end, 1, "MEAN_7").points[0]!.estimate, null);
  assert.equal(experimentalForecast([...data, data[0]!], end, 1, "MEAN_7").coverage.ambiguousDates, 1);
  assert.equal(experimentalForecast(rows().map(r => ({ ...r, price: 0 })), rows().at(-1)!.date, 1, "MEAN_7").points[0]!.lower, 0);
});
test("production cannot enable forecasts and strict query parsing rejects injection and invalid horizons", () => {
  assert.throws(() => readMarketForecastConfig({ NODE_ENV: "production", MARKET_FORECASTS_ENABLED: "true" }));
  assert.equal(forecastCapabilities({ enabled: true, production: true }).available, false);
  assert.equal(readMarketForecastConfig({}).enabled, false);
  const input = { commodity: "Wheat", variety: "Common", state: "UP", district: "Meerut", mandi: "A", asOf: "2026-12-01" };
  assert.equal(forecastInput(input).horizon, 7);
  for (const extra of [{ horizon: "8" }, { model: "AI" }, { state: { $ne: null } }, { dateFrom: "2026-01-01" }, { asOf: "2026-02-30" }]) assert.throws(() => forecastInput({ ...input, ...extra }));
});
