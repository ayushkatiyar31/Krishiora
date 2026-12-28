# Experimental market baselines and crop-planning comparisons — Step 15.3

## Release boundary

MARKET_FORECASTS_ENABLED defaults false. Only explicitly opted-in non-production deployments may execute. Production configuration rejects true and the service independently requires non-production configuration; no environment flag constitutes model validation. Capabilities stay visible to authorized farmers when disabled. This backend step adds no forecasting UI, new provider, dependency, database, job type or record mutation. Existing Redis/BullMQ ingestion remains the source pipeline; private planning context is never placed in shared caches.

No reliable future price, demand, yield, suitability or profit is asserted. Unit/known-answer tests measure software correctness only. Real out-of-sample market accuracy, vintage completeness and interval calibration have not been established. Keep production disabled pending independent methodology, data rights/coverage, multi-region/season holdout evaluation and release review.

## Protected API contracts

All GET endpoints are under `/api/v1/markets`. Existing regular ACTIVE/onboarded FARMER session/permission, trusted browser origin rules, no-store responses and persistent market quota apply. There are no public forecasting or provisioning APIs.

| Endpoint | Inputs and result |
| --- | --- |
| `/forecast/capabilities` | No query; availability, model list, max horizon, planning consent version and productionValidated=false |
| `/forecast` | Required commodity, variety, state, district, mandi, asOf; optional horizon=1..7 and model=LAST_OBSERVED/MEAN_7/WEEKDAY_28. Returns forecast/backtest/context or explicit disabled/insufficient states |
| `/planning` | Forecast inputs plus owned active farmId, consent=market-planning-1 and optional compareCommodity. Returns at most two unranked hypothetical market comparisons with current recorded parcel/soil/irrigation context |

asOf must be a valid nonfuture Indian calendar date. All labels use existing bounded scalar validation. Date-window, pagination/search override, operator inputs, unknown fields/models and horizons outside 1..7 are rejected. Existing 400/401/403/404/429/database errors apply. Missing/foreign/archived farms return the same FARM_NOT_FOUND response; request-scoped consent is required even in disabled mode. Source bounds or heterogeneous grades produce insufficient comparable-data states rather than combining prices.

Forecasting returns DISABLED_UNVALIDATED without querying prices when execution is unavailable. Planning checks farm ownership before returning disabled status and never emits farm context in that mode. No registration, role assignment, AI recommendation or privileged authentication behavior changes.

## Models and chronological evaluation

The models are fixed **univariate statistical baselines**, not validated economic or agronomic models:

- LAST_OBSERVED: repeat the price at the forecast origin.
- MEAN_7: mean of the seven immediately preceding/origin calendar-day prices.
- WEEKDAY_28: mean of the four same-weekday observations in the trailing 28 calendar days, using each target weekday.

All models require a complete unique trailing 28-day price window. Missing trading days are not interpolated or treated as zero. This deliberately conservative eligibility rule may make ordinary sparse mandi series ineligible. Comparisons require one normalized commodity/variety/market/grade/unit series; more than one grade is rejected. Missing reported grade is exposed explicitly and does not imply quality comparability. Duplicate days are excluded; invalid/unavailable/future observations are rejected with counts. Zero recorded prices remain zero.

Source reads are bounded to 366 days, at most 1,000 comparable observations, with a five-second database timeout. Regional context omits the selected mandi constraint but retains the requested state/district/commodity/variety, date and availability limits. More than 1,000 regional records yields an insufficient-coverage context rather than truncated statistics. Existing analytics supplies descriptive seasonal/regional/arrival evidence and coverage; those variables **do not drive fitted price/yield/soil-response coefficients**. No causal relationship is invented for missing arrivals or farm measurements.

Evaluation uses chronological expanding available evidence and fixed-model rolling origins separately for each horizon. Every origin requires reportingDate <= origin **and ingestedAt <= India-calendar origin end**. Future target prices are used only for scoring after prediction. No random split, future input, holdout-based parameter/model selection, automatic winner ranking or retrospective interpolation occurs. MAE is mean absolute error; RMSE is root mean squared error. Sample counts are returned per horizon and empty evaluations return null metrics.

The store does not retain immutable revision vintages. Latest ingestion timestamps are a conservative availability fence, not proof of historical publication. Backfills ingested later are unavailable to earlier origins and may leave backtests entirely insufficient. Current retained target values are used for retrospective scoring; no live-vintage accuracy claim is made. Re-ingestion/corrections can change eligibility/results. Deployments must archive actual as-published vintages before credible historical/live validation. Current farm context never enters backtest training.

Forecast ranges use each horizon's maximum absolute available rolling-origin error, symmetrically around the baseline estimate, floored at zero. At least ten backtest errors are required; otherwise range endpoints stay null. These are **uncalibrated exploratory residual envelopes**, not statistical confidence intervals or guaranteed price bounds. Confidence level stays null, uncertainty HIGH. All assumptions and sample/coverage indicators remain visible. Future dates are hypothetical horizon dates, not confirmed trading days.

## Farm privacy and interpretation

Planning queries active Farm by current authenticated owner, then active child parcels and allowlisted unarchived soil/irrigation fields. Parent ownership/status/version is rechecked before returning results. Parcel and record volumes are capped; no file/card bytes, coordinates, user IDs, credentials, private documents or free-form sensitive notes enter the output. Farm/parcel area units are retained, with no assumed bigha conversion. Missing pH/test dates/irrigation remain null. Measurements include recorded provenance/test dates/update timestamps.

Farm context is a current bounded read, timestamped separately from market asOf; it is not a transactional historical farm snapshot and is explicitly excluded from model training. A test date/update timestamp does not certify present soil quality. Market location is explicitly user selected, not assumed identical to farm location. The optional comparison uses the same supplied variety for the second commodity; missing corresponding records produce insufficient data, never substituted varieties. No crop choice, soil suitability, yield, revenue, profit or demand ranking is inferred.

Consent is request scoped and not persisted: omission or changing the version rejects the next request; there is no background farm personalization or standing grant to revoke. No private planning history/cache exists. A dispatched response cannot be recalled after consent changes. Current authorization applies independently on each API request. Existing source licensing/live-availability and arrival-backfill limitations remain in MARKET_HISTORY.md and MARKETS_API.md.

## Verification and operational limits

Controlled tests check exact naive MAE/RMSE/horizon envelopes, moving/weekday means, future-price poisoning, late backfill exclusion, duplicate/gap/zero/sample boundaries, strict queries, production disablement, enabled/disabled protected HTTP, current/foreign/retailer access, archived farms, request consent, recorded pH/bigha preservation and missing comparison records. Disposable MongoDB and test sessions are used; no production database or external provider is accessed. Full results are recorded in DEVELOPMENT_PROGRESS.md. This step establishes no live forecasting accuracy, calibrated coverage, demand model, agronomic validation or deployment performance guarantee.
