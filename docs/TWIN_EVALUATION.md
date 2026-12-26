# Krishi Twin evaluation protocol — Step 14.5

This protocol verifies software behaviour across Steps 14.1–14.4. Controlled scenario agreement, arithmetic enclosure and integration pass rates **do not measure agricultural accuracy**, calibrate uncertainty or authorize production predictions.

## Repeatable commands

```sh
npm run eval:twin --prefix backend
node --test backend/test/twin-evaluation.test.ts
npm run build --prefix frontend
npm run test:twin --prefix frontend
```

The first command is a versioned fixture evaluator plus the existing three isolated Twin integration suites. It takes **no arguments**: live mode, environment files, external URLs and database arguments are rejected before infrastructure actions. It does not read a developer `.env`. Its integration child runs test/twins.test.ts, test/twin-conditions.test.ts and test/twin-simulations.test.ts serially against fresh disposable loopback replica-set MongoDB and supported Redis through existing test helpers. Use installed local mongod and supported Redis 6.2+ test infrastructure; Windows may require approved execution for these processes/generated artifacts. Never point tests at shared/production infrastructure. This is not a new public evaluator endpoint.

The authenticated browser test separately starts production Next with an isolated Express/test backend, real OTP/onboarding/regular-session authentication, fresh secrets, injected test SMS and controlled weather/image evidence. Only that explicitly non-production backend opts into hypothetical arithmetic; production simulation execution is unchanged and hard-disabled. No live weather, vision, LLM or commercial SMS call is made. `npm run test:twin` is not silently counted as part of eval:twin; reports distinguish the executions.

Artifacts are ignored under `.local-checks/twin-evaluation/`: fixture-report.json, integration.tap and an empty field-review-manifest.json. The browser writes a separate success-only report/screenshots under `.local-checks/step145`. Exported summaries contain scenario/gate IDs and aggregate results, not credentials, cookies, farm IDs, audio/images or real farmer data. Integration logs contain existing test output from synthetic fixtures. Do not publish a raw log without inspection.

## Dataset and expected behaviour

The dataset version is twin-controlled-evaluation-1 with a fixed model clock of 2026-12-26T08:00:00Z. The report hashes the version, case definitions and baseline data/weather/hypotheses; an additional evaluator-source hash covers the scenario implementations and assertions. Fresh random test secrets/IDs never enter the deterministic fixture score. Outcome comparisons exclude explicitly nondeterministic timing/generation metadata.

| Group | Cases | Evaluation contract |
| --- | ---: | --- |
| Conditions | 14 | Missing records, reported growth, conflicting stage/cycle dates, old complete soil tests, disagreeing dated soil tests with incompatible nutrient units, unknown test date, planned/completed irrigation, fresh/stale/future/source-changed weather, failed-cycle exposure and conflicting image observations |
| Simulation arithmetic | 9 | Known closed-form values, all-zero inputs, complete rainfall loss, missing coefficients, missing temperature sensitivity, negative response domain, unresolved regional area, stale forecast and yield independence |
| Additional release/input guards | 2 | Production startup/service hard gate, default disabled configuration, invalid consent/owner injection/nonfinite/reversed/undefined-domain hypotheses |
| Interval enclosure | 1 gate, 216 corner checks | Twenty-seven bounded rain/variation/efficiency combinations, each with eight independent reference-ET/crop-coefficient/effective-rain corners |
| Existing isolated integration | Actual Node summary | Creation/sync/history, source modelling, ownership/session/CSRF, quotas, concurrency/CAS, audit/outbox rollback, expiry, consent changes/revocation, actual BullMQ attempts/exhaustion/recovery, expired dispatcher leases and shutdown |

Condition scenarios run Hindi and English, compare codes/states/evidence, require Hindi text and HIGH uncertainty/null confidence, and check deterministic replay. Conflict scenarios preserve evidence instead of fabricating a resolution: inconsistent stage dates produce an unknown stage; disagreeing soil tests retain both dated values/units and do not average or establish suitability; differing healthy-looking/yellowing image observations remain unvalidated, highly uncertain and non-diagnostic. This does not independently adjudicate field truth.

Simulation scenarios use explicit assumed coefficients and independent numerical answers. Missing values remain null, recorded facts/forecasts/hypothetical outcomes remain distinct, regional bigha is not converted, negative-domain response is suppressed and hypothetical yield remains independent of weather/water. Interval checks test **arithmetic enclosure**, not statistical coverage of real outcomes. The protocol does not invent agronomic coefficients or make a crop-response model valid through tests.

The evaluator records every gate, including failures, with safe failure codes and local execution duration. allPassed requires all controlled gates and a successful nonempty integration summary with zero failures/skips. A nonzero subprocess exit, missing summary, skip, timeout or process-start error cannot be reported as verified. The CLI fails nonzero after writing available evidence when gates fail. It bounds the integration child to 210 seconds, the outer test to 240 seconds and captured output to 2 MiB; a limit is a failed/unverified run, never a pass. Existing infrastructure cleanup remains owned by the disposable suites.

## Dashboard evaluation

The actual authenticated browser journey verifies homepage/dashboard/shared-navigation entry points; explicit base/weather/selected-image consent; synchronization; current and historical snapshot selection; recorded stage history and sowing/expected-harvest dates; chart text and bar scales against saved 1/2-hectare parcel areas and pH; all main what-if controls; rejection of reversed intervals before any scenario is created; expected independent yield arithmetic; original history/view/delete; production-unavailable status; failure/retry; consent withdrawal; foreign/anonymous isolation and absence of private browser storage.

Both Hindi and English are checked at 320/768/1440px with reduced motion, keyboard active navigation, overflow assertions, axe scans and screenshots. Historical-state checks wait for the older condition data to render rather than passing on an empty loading list. Charts expose real text equivalents; no surveyed boundary, maturity estimate, water volume or other missing measurement is drawn as a known value. Captured image observations are synthetic encrypted fixtures, not a live diagnosis bypass. Manual screen-reader/device/field review remains separate.

## Metrics and honest denominators

The report publishes condition, simulation and additional-guard passed/total ratios, corner-check count and exact Node integration pass/fail/skip totals. These are software assertion outcomes. Repeated deterministic fixtures are not independent field samples. Compute durations include fixture preparation, bilingual model calls, validation and assertions; p50/p95/max are evaluator-gate timing, **not API latency, provider latency, farm-scale performance or production SLA**. The integration duration is whole child-process elapsed time, including infrastructure startup/cleanup.

Independently reviewed field cases currently number zero. yieldPredictionAccuracy, waterDemandAccuracy and intervalCalibration must stay null; agronomicSafetyCertification and productionPredictiveReleaseApproved stay false. Do not turn an empty denominator into 0% error or 100% accuracy. No field prediction model is implemented by this evaluation, and no aggregate software pass rate substitutes for scientific validation.

## Independent validation required before predictive release

- Document farmer consent, collection rights, privacy/retention and geographic/crop/season provenance for real observations.
- Have qualified agronomists review stage definitions, soil test methods/units, irrigation water measurements, forecast validity and supported crop/region domains. Explicitly document missing/contradictory evidence and sensor/lab uncertainty.
- Use independently held-out farm/season/location data with dated measured outcomes. Preserve input/forecast issue times to prevent future-data leakage. Hypothetical yield multipliers are not valid yield forecasts and cannot be scored as such.
- Define the actual reviewed crop/water model, calibrated parameters, error metrics, baseline comparators, abstention rules, subgroup performance, interval coverage/calibration and release thresholds before testing. Do not retrofit thresholds to fixture outcomes.
- Review Hindi/English labels, uncertainty comprehension, consent/withdrawal workflows and unintended use as action advice with native speakers and agricultural experts. Keep chemical/financial/automated-action capabilities outside this release.
- Complete independent security, deployment, manual assistive-technology/device and operational resilience review. Confirm the production hard gate stays closed until a separately authorized validated release.

The empty manifest is a checklist, not approval. Controlled software evaluation can support continuing development; it cannot justify farmer-facing performance claims, reliable predictive operation or agricultural recommendations. Stop before Step 15.
