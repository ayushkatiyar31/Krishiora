# Demand evaluation results — 28 December 2026

`npm run eval:demand --prefix backend` passed **1/1** CLI tests. The demand-controlled-1 report generated at **2026-12-28T17:02:47.567Z** passed **19/19** controlled gates and **21** model/horizon error/range references. Dataset SHA-256: `3444cc689f066d1b5610aaa55b0a6aaf01613925a58371c368a2ebb8f15f70c5`. Evaluator-source SHA-256: `ee015079d668ee7ebac76dd7d5c1354a581190e333d22e08270348f28d0efacc`.

Actual isolated MongoDB/Redis/BullMQ integration passed **16/16**, zero failures/skips, exit 0, with no timeout/output overflow/spawn failure, in **21,730.40ms** including infrastructure startup/cleanup. New evaluator repeatability/guard/parser checks passed **2/2**. Repeated fingerprints and synthetic metric values matched.

| Synthetic linear series baseline | MAE and RMSE for horizon h=1..7 | Scored origins |
| --- | --- | --- |
| Last observed | h | 53-h |
| Trailing seven-day mean | h+3 | 53-h |
| Trailing 28-day weekday mean | 17.5 | 53-h |

Known residual envelope endpoints matched all 21 model/horizon checks. Missing/unavailable/duplicate history and insufficient calibration preserved null values. Future-price poisoning did not change earlier-origin results; records ingested only at the last origin yielded no earlier backtest samples. Valid large outliers stayed visible and increased errors; uncertainty remained HIGH with null confidence and false guarantees. New ingestion did not make old reporting dates recent. Unit/grade/date mismatches did not create invalid regional comparisons. Arrivals never became inferred demand.

## Dashboard, regressions and builds

The actual OTP-authenticated production-Next/test-backend dashboard journey passed **1/1**, zero failures/skips, in **33,677.39ms** including startup/cleanup. Its success-only report at `2026-12-28T17:04:08.828Z` confirms both locales, 320/768/1440px, zero page errors, chart scales and range values checked, no live providers and no production forecast activation. All six axe scans/overflow checks passed; six screenshots were refreshed under ignored `.local-checks/step155/`. Source bars/dot counts, date/value coordinates and numeric ranges matched actual API fixture records. Consent, disabled controls, recovery and ownership/privacy assertions remained intact.

Full backend regressions passed **197/197**, zero failures/skips, in **312,571.83ms**. Full frontend production browser regressions passed **48**, with five existing development-only skips; translations **16/16** and worklet/market-contract checks **5/5** passed. Backend/frontend ESLint, strict TypeScript and production builds passed. Compiled-server/session-restoration and compiled PDF-worker smoke tests passed **2/2**, zero skips. Git whitespace checks passed. Logs remain ignored under `.local-checks/step155-*`. No runtime API/model/security/production gate changed, and no verification failure was suppressed.

## Accuracy limits

Independent live market cases: **0**. Live forecast MAE/RMSE and interval calibration: **null/unmeasured**. Production release approval: **false**. All values above are controlled software checks, not measured live market forecasting performance, regional representativeness, source completeness or demand evidence. Live source/SMS connectivity, real-world interval coverage and manual device/screen-reader certification were not verified. Production forecasting remains disabled; no Step 16 work started. See DEMAND_EVALUATION.md for protocol and required independent validation.
