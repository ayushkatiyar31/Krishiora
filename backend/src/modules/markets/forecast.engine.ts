export type Model = "LAST_OBSERVED" | "MEAN_7" | "WEEKDAY_28";
export type PricePoint = { date: string; price: number; availableAt: string };
const day = 86400000;
const date = (time: number) => new Date(time).toISOString().slice(0, 10);
const close = (d: string) => Date.parse(`${d}T18:29:59.999Z`); // India calendar end
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

function estimate(rows: PricePoint[], origin: string, horizon: number, model: Model) {
  const eligible = rows.filter(p => p.date <= origin && Date.parse(p.availableAt) <= close(origin));
  const map = new Map(eligible.map(p => [p.date, p.price]));
  const start = Date.parse(origin);
  const trailing = Array.from({ length: 28 }, (_, i) => map.get(date(start - i * day)));
  if (trailing.some(v => v === undefined)) return null;
  if (model === "LAST_OBSERVED") return trailing[0]!;
  if (model === "MEAN_7") return mean(trailing.slice(0, 7) as number[]);
  const targetWeekday = new Date(start + horizon * day).getUTCDay();
  return mean(trailing.filter((_, i) => new Date(start - i * day).getUTCDay() === targetWeekday) as number[]);
}

/** Fixed chronological rolling-origin evaluation. No model/parameter selection on holdout errors. */
export function experimentalForecast(input: PricePoint[], asOf: string, horizon: number, model: Model) {
  const duplicates = new Map<string, number>();
  let rejected = 0;
  const valid = input.filter(p => {
    const time = Date.parse(p.date);
    const okay = /^\d{4}-\d{2}-\d{2}$/.test(p.date) && Number.isFinite(time) && date(time) === p.date
      && Number.isFinite(p.price) && p.price >= 0 && p.price <= 1e9 && Number.isFinite(Date.parse(p.availableAt)) && p.date <= asOf && Date.parse(p.availableAt) <= close(asOf);
    if (!okay) rejected++; else duplicates.set(p.date, (duplicates.get(p.date) ?? 0) + 1);
    return okay;
  }).filter(p => duplicates.get(p.date) === 1).sort((a, b) => a.date.localeCompare(b.date));
  const evaluation = Array.from({ length: horizon }, (_, i) => {
    const h = i + 1;
    const errors: number[] = [];
    for (const target of valid) {
      const origin = date(Date.parse(target.date) - h * day);
      const prediction = estimate(valid, origin, h, model);
      if (prediction !== null) errors.push(target.price - prediction);
    }
    return { horizonDays: h, samples: errors.length, mae: errors.length ? mean(errors.map(Math.abs)) : null,
      rmse: errors.length ? Math.sqrt(mean(errors.map(e => e ** 2))) : null,
      // Exploratory residual envelope; not a calibrated confidence interval.
      maxAbsoluteBacktestError: errors.length >= 10 ? Math.max(...errors.map(Math.abs)) : null,
    };
  });
  const points = evaluation.map(e => {
    const value = estimate(valid, asOf, e.horizonDays, model), width = e.maxAbsoluteBacktestError;
    return { date: date(Date.parse(asOf) + e.horizonDays * day), horizonDays: e.horizonDays, estimate: value,
      lower: value !== null && width !== null ? Math.max(0, value - width) : null,
      upper: value !== null && width !== null ? value + width : null,
      status: value === null ? "INSUFFICIENT_CONTIGUOUS_VINTAGE_DATA" : width === null ? "INSUFFICIENT_RANGE_EVIDENCE" : "EXPERIMENTAL_UNVALIDATED" };
  });
  return { model, asOf, points, backtest: { method: "EXPANDING_ROLLING_ORIGIN_FIXED_MODEL", evaluation, tuningOnHoldout: false,
    availabilityRule: "REPORT_DATE_AND_INGESTION_TIME_AT_ORIGIN", targetVintages: "CURRENT_RETAINED_VALUES_NOT_IMMUTABLE_VINTAGES" },
    coverage: { eligibleObservations: valid.length, rejectedRecords: rejected, ambiguousDates: [...duplicates.values()].filter(n => n > 1).length },
    uncertainty: "HIGH", rangeMethod: "UNCALIBRATED_MAX_ABSOLUTE_BACKTEST_ERROR", confidenceLevel: null,
    guarantees: false, demand: null, yield: null, profit: null,
    assumptions: ["28_CONTIGUOUS_DAYS_REQUIRED", "NO_FUTURE_PRICE_OR_INGESTION_IN_TRAINING", "NO_LIVE_VINTAGE_ACCURACY_CLAIM", "REGIONAL_AND_ARRIVAL_CONTEXT_NOT_CAUSAL_PREDICTORS"],
  };
}
