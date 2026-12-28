# Krishi Demand evaluation and integration verification — Step 15.5

## Reproduction and isolation

Run `npm run eval:demand --prefix backend` for the versioned demand-controlled-1 matrix and actual isolated market/reliability suites. No CLI arguments are accepted: live providers, environment files and supplied database URLs cannot be selected. Existing helpers create disposable loopback MongoDB/Redis with fresh test secrets. The evaluator never reads a developer `.env` or connects to production services. No new runtime capability, dependency, API, provider, permission or predictive gate is introduced.

Ignored evidence is written under `.local-checks/demand-evaluation/`: report.json and integration.tap. Reports contain scenario IDs, safe pass/failure codes, fixture metrics, deterministic dataset/evaluator-source SHA-256 fingerprints and actual integration exit/test/failure/skip totals. No account identifiers, cookies, OTPs or farm context are exported. Raw test logs use existing synthetic fixtures; inspect before sharing. Per-gate durations are local assertion/fixture compute time, not production API latency.

The CLI caps output at 2 MiB and the integration child at 180 seconds (outer test 240 seconds). Nonzero exits, process errors, timeouts, overflow, missing/nonempty-count requirements, failures or skipped integrations cannot be counted as verified. The report is written before its final assertion, so a failed run remains visible. Browser execution is explicitly separate, never assumed by the backend command.

## Controlled scenarios and independent references

| Group | Contract |
| --- | --- |
| Missing data | Empty records produce no demand/forecast; calendar gaps remain absent, not filled |
| Duplicate records | Ambiguous source-days are excluded; real ingestion concurrency/deterministic unique identity is tested in reused integration |
| Units | Unsupported price units stay separate/rejected; explicit supported kg/quintal/tonne arithmetic retains units |
| Stale sources | New ingestion time does not turn an older reporting date into a recent report |
| Regional comparisons | Exact date/variety/grade/unit/source are required; mismatched dates/grades cannot create differences |
| Arrivals | Recorded zero remains zero, missing volume stays missing, partial coverage remains visible and no consumer-demand claim is inferred |
| Seasonality and years | At least two independent calendar years are needed; matched year-over-year dates give known ratios, single-year means stay insufficient |
| Outliers | Valid extreme observations remain recorded, not silently trimmed; invalid/nonfinite/out-of-bound forecast inputs are excluded; spikes affect measured residuals without lowering uncertainty |
| Forecast calculations | Three fixed baselines across seven horizons have independent closed-form expected errors and envelope endpoints |
| Chronology | Poisoning future target values cannot change earlier-origin forecasts/metrics; records available at the final origin still cannot enter earlier-origin training |
| Sparse history | Fewer than 28 unique contiguous available days suppress estimates; fewer than ten backtest errors suppress ranges |
| Release | Default configuration disables forecasts; production enablement is rejected and production service capabilities remain unavailable |

There are **19 controlled gates**, including **21 model/horizon reference checks**. For the synthetic sequence p(i)=100+i with 80 dated observations, one through seven day naive MAE and RMSE are h; trailing-seven-day mean errors are h+3; trailing-28-day weekday mean errors are 17.5. Each horizon has 53-h scored origins. The expected range is the baseline estimate plus/minus its known maximum absolute error, floored at zero. These are exact synthetic answers, not real market accuracy measurements or nominal probability bounds.

The report keeps independentLiveMarketCases=0, liveForecastMAE=null, liveForecastRMSE=null, rangeCalibration=null and productionReleaseApproved=false. Fixed-model rolling-origin testing uses both reporting date and ingestion availability at every training origin, never random splits or holdout tuning. Retained records are not immutable publication vintages. Late backfills/repeated ingestion may correctly make historical training ineligible; current retained target revisions do not establish as-published live accuracy. Independent vintage archives and multi-region/season held-out review remain necessary.

## Real infrastructure/security coverage

The CLI runs market-analytics, market-forecast, markets and reliability suites serially. They exercise actual MongoDB ingestion/aggregation, concurrent duplicate prevention, protected APIs and no-store responses; current regular FARMER/retailer/onboarding/anonymous boundaries; request consent, owned/foreign/archived farms; recorded pH and regional units; source/provider failures and stored fallback; real shared Redis cache reuse/correction visibility/disconnected fallback; cache expiry/circuit breakers; BullMQ retries, provider recovery, stable scheduler/job deduplication, concurrency, delayed scheduling and shutdown. Provider/SMS data is injected controlled data, not live delivery/connectivity verification. Existing full regressions additionally exercise wider authentication and outbox lifecycle/recovery; no new market outbox guarantee or exactly-once delivery is asserted.

Consent for planning is request scoped. Omitted/wrong consent is rejected; the interface resets consent and ignores late results on context changes. There is no standing planning grant or private shared planning cache/history to revoke. This does not promise recall of a dispatched response. All authorization remains independent of UI state.

## Authenticated dashboard verification

`npm run test:demand --prefix frontend` uses production Next plus a separate explicitly test-mode backend, real OTP/onboarding/regular-session cookies, injected test SMS and disposable MongoDB. Only that backend enables experimental fixture arithmetic; production forecasting remains disabled. Both Hindi and English are checked at 320/768/1440px with axe scans, overflow assertions, keyboard access, reduced motion and six screenshots.

The strengthened journey verifies 60 actual historical bars, first/last date-axis coordinates and source-price vertical scaling; seven forecast dots, their scale and numeric residual endpoints. Existing checks retain multi-year summaries, same-date regional comparisons, coverage/source metadata, explicit consent/no accidental planning request, recorded context, disabled controls, source failures/empty recovery, foreign/anonymous denial and no private browser storage. Artifacts and a success-only report are ignored under `.local-checks/step155/`. No API is mocked in the browser. Controlled source records/SMS and backend availability failure injection are explicitly test fixtures.

## Remaining validation requirements

- Verify authorized live historical/arrival source availability, permissions, units, completeness and correction/vintage provenance. The existing daily-price resource does not establish a complete historical or arrivals archive.
- Archive independently consented/provenanced as-published data before real chronological holdouts; define independent evaluation windows and release thresholds before tuning.
- Evaluate per market/commodity/variety/grade, calendar coverage, nonstationarity and outliers with independent statistical/economic review. Sparse observed prices and supply records do not establish consumer demand or market-clearing prices.
- Measure real out-of-sample errors, baseline comparisons, horizon-wise interval coverage/calibration, drift and subgroup limitations; do not substitute software pass rates for economic validity.
- Complete deployment/provider reliability and manual device/screen-reader/native-language comprehension review. Automated accessibility scans are not certification.

Keep unvalidated production forecasts disabled. No price, demand, yield, profit, crop suitability or agricultural recommendation is validated by these controlled checks. Actual run evidence is recorded in DEMAND_EVALUATION_RESULTS.md and DEVELOPMENT_PROGRESS.md. No Step 16 work is included.
