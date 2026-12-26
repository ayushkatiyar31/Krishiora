# Krishi Twin what-if scenarios — Step 14.3

This release implements a **non-production, unvalidated arithmetic scenario engine**, not a reliable predictive crop model. There is no reviewed relationship between this farm's soil, growth stage, water, temperature and yield. No prediction, irrigation schedule, fertilizer/pesticide recommendation, crop action, financial advice or automatic farm modification is enabled. A future scientifically validated model needs separate expert review and a new release; an environment flag cannot authorize it.

## Configuration and release gate

Defaults in backend/.env.example:

```env
TWIN_SIMULATIONS_ENABLED=false
TWIN_SIMULATION_MAX_DAYS=7
TWIN_SIMULATION_REQUESTS_PER_HOUR=10
TWIN_SIMULATION_MAX_HISTORY=50
TWIN_SIMULATION_RETENTION_DAYS=7
```

Only an explicitly opted-in local/staging/test backend can execute scenarios. `NODE_ENV=production` rejects `TWIN_SIMULATIONS_ENABLED=true` at startup; the service also checks the authoritative auth.production flag, including injected configuration. Disabled execution returns TWIN_SIMULATION_UNAVAILABLE (503). No default credentials, model coefficients, LLM calls, live provider requests or dependencies are added. maxDays is 1–7, hourly requests 1–30, retained scenarios per farm 1–100 and retention 1–30 days. Existing MongoDB replica-set infrastructure is required for transaction consistency; current BullMQ synchronization/outbox is reused unchanged for source Twin updates. Cheap, bounded arithmetic executes synchronously, with no external request or new simulation worker.

## Authentication, consent and APIs

Existing current regular session, phone verification, ACTIVE/onboarded sole FARMER role, twins:manage:self, ownership, Origin, CSRF, private no-store responses and strict parsing apply. No client-supplied owner, public scenario, commerce or administrative bypass exists. All Twin requests retain the existing 120 reads/30 writes per hour; execution also uses an atomic persistent MongoDB counter, default ten per farmer/hour. Retries/replays/failures after service admission consume quota. 429 includes Retry-After. JSON is limited to 4 KiB, disallows inflation and unknown fields.

| Method | URL | Contract |
| --- | --- | --- |
| GET | `/api/v1/twins/simulation-capabilities` | Protected enabled status, productionValidated=false, consent version, max days and disabled code |
| POST | `/api/v1/twins/:farmId/simulations` | Create a private scenario; 201 including id, input, result, source snapshot version, timestamps and replayed |
| GET | `/api/v1/twins/:farmId/simulations?page=1` | Ten metadata rows per candidate page, newest first; candidateTotal and capabilities |
| GET | `/api/v1/twins/:farmId/simulations/:scenarioId` | Historical original result, historical=true and liveFreshnessNotRecomputed=true |
| POST | `/api/v1/twins/:farmId/simulations/:scenarioId/delete` | Empty JSON object, 204, safely repeatable; deletes only the current owner's scenario |

All POSTs require exact configured Origin and X-Krishiora-CSRF: 1. Scenario execution requires a currently consented Twin and **separate per-request** `consent=true`, `consentVersion="twin-what-if-1"`. Existing Twin data/visual/weather consent remains independent. Scenario consent permits local calculation and private retention of the explicit hypothetical inputs, projected evidence and outputs, not external sharing or automatic actions. Source snapshots must be owned and logically unexpired. The selected parcel must exist in that snapshot and remain active in the farm; an optional crop cycle must belong to the same farmer/farm/parcel, be in the snapshot and remain unarchived.

Examples use placeholders for real owned IDs and a fresh request UUID:

```json
{
  "requestId": "<UUID v4>",
  "snapshotVersion": 2,
  "parcelId": "<owned 24-character parcel ID>",
  "cropCycleId": "<optional owned 24-character crop-cycle ID>",
  "language": "hi",
  "consent": true,
  "consentVersion": "twin-what-if-1",
  "days": 2,
  "rainfallChangePercent": { "min": -20, "max": 20 },
  "temperatureChangeC": { "min": 0, "max": 2 },
  "assumedRainfallMm": { "min": 0, "max": 10 },
  "irrigationMm": { "min": 0, "max": 5 },
  "referenceEtMmPerDay": { "min": 2, "max": 4 },
  "cropCoefficient": { "min": 0.5, "max": 1 },
  "temperatureSensitivityPerC": { "min": 0, "max": 0.02 },
  "effectiveRainFraction": { "min": 0.3, "max": 0.6 },
  "irrigationEfficiency": { "min": 0.5, "max": 0.8 },
  "hypotheticalYield": {
    "baseline": { "min": 100, "max": 200 },
    "multiplier": { "min": 0.8, "max": 1.2 },
    "unit": "kg"
  }
}
```

**Every numeric example above is a hypothetical input for testing the API, not an agricultural coefficient, expected measurement or recommendation.** Optional assumptions can be omitted; dependent results then remain null with missing-data codes. `cropCycleId` may be omitted entirely; do not send the placeholder literally. Hindi and English warnings use the requested language. Stable codes, units, model version and equations remain language-independent.

Required: UUID, snapshotVersion, parcelId, language hi/en, consent fields, integer days, rainfallChangePercent and temperatureChangeC. All ranges require finite numeric min<=max, including an explicitly supplied zero; strings, NaN/infinity, query objects, reversed ranges and unknown keys are rejected.

| Hypothesis | Allowed input interval bounds | Meaning |
| --- | --- | --- |
| Rainfall change | -100 to +300 percent | Variation around supplied rainfall baseline or usable provider forecast |
| Temperature change | -15 to +15 °C | Additive temperature-envelope variation, never inferred crop response |
| assumedRainfallMm | 0–2,000 mm | Total assumed rainfall over the horizon; overrides forecast baseline explicitly |
| irrigationMm | 0–2,000 mm | Proposed total applied depth, not logged volume or a schedule |
| referenceEtMmPerDay | 0–30 mm/day | Explicit hypothetical reference ET; not derived from temperature alone |
| cropCoefficient | 0–3 | Explicit assumed multiplier, never selected from crop name/stage |
| temperatureSensitivityPerC | 0–0.1 per °C | Optional hypothetical linear ET sensitivity, not a validated physiological parameter |
| effectiveRainFraction | 0–1 | Explicit fraction of rain treated as usable; soil storage/runoff not inferred |
| irrigationEfficiency | 0.01–1 | Explicit assumed fraction; cannot be zero to avoid undefined division |
| Yield baseline | 0–1,000,000,000 | Assumed **total** yield for the scenario, not a per-area figure |
| Yield multiplier | 0–5 | Independent hypothesis; no water/temperature/soil-to-yield function |
| Yield unit | kg, quintal or tonne | Kept as supplied, never silently converted |

These are computational admission bounds, not safe agronomic limits. If an assumed negative temperature response would create a negative ET factor, ET and dependent results are null with TEMPERATURE_RESPONSE_OUTSIDE_MODEL_DOMAIN. A shifted temperature envelope outside -90..70 °C is suppressed with an explicit domain code. A nonzero temperature change without an explicit sensitivity leaves demand unknown, rather than inventing a response coefficient.

## Transparent calculations and evidence

Results expose `recordedFacts`, `forecasts` and `simulatedOutcomes` separately, along with `assumptions`, `equations`, `missing`, `freshness`, uncertainty=HIGH, confidenceScore=null and probabilities=null. The model version is twin-what-if-envelope-1, and verification is UNVALIDATED_NOT_FOR_AGRICULTURAL_DECISIONS. Ranges are conservative arithmetic envelopes over supplied interval corners, **not statistical confidence intervals, probabilities or measured error bounds**. Outward rounding to six decimal places avoids narrowing the arithmetic envelope and is not a claim of scientific precision.

Core equations (all ET/rain/irrigation depths in mm):

- rain = baselineRain × (1 + rainfallChangePercent/100)
- ET = assumedReferenceET × assumedCropCoefficient × days × (1 + temperatureDelta × assumedSensitivity)
- effectiveRain = rain × assumedEffectiveRainFraction
- netDemand = max(0, ET − effectiveRain)
- grossDemand = netDemand / assumedIrrigationEfficiency
- remainingDeficit = max(0, netDemand − assumedIrrigationDepth × assumedIrrigationEfficiency)
- volume m³ = depth mm × verified hectares × 10
- hypothetical total yield = assumed baseline total yield × assumed multiplier

The zero-temperature-change factor is algebraically one; all other needed coefficients require explicit hypotheses. Missing inputs do not default to zero. grossDemand describes a hypothetical requirement **before** subtracting proposed irrigation; remainingDeficit describes the chosen scenario after it. Neither is an irrigation recommendation. Actual root-zone water, runoff, drainage, capillary rise and initial soil-water storage are unmodelled, so these equations do not constitute a validated farm water balance.

Recorded context includes parcel/cycle, lifecycle status, soil measurements and test provenance/units/dates, farmer stage references, irrigation profiles and completed irrigation records with source freshness. Soil/irrigation/stage values are **context, not automatic coefficients**. Soil nutrient/pH values do not establish water storage or suitability, and activities have no measured water volume. Area comes from the selected crop's cultivation area, or the parcel when no crop is selected. Only acres/hectares use the existing verified conversion; bigha remains unresolved and m³ is null. No missing measurement is reconstructed.

Provider forecasts are used only from a current, unchanged, <=30-minute-old Twin snapshot and unexpired/non-stale weather source. Exact India calendar dates from today through days−1 must each appear once. Missing/duplicate days, unknown precipitation, future retrieval or stale data cannot produce a fabricated rainfall total. Today is a provider daily bucket, potentially including elapsed hours, not a rolling next-24-hour observation. Temperature is a daily min/max envelope, not average crop temperature. Forecast source, location accuracy, retrieval/expiry and dates are retained. No provider call occurs during simulation; existing weather consent and background Twin synchronization govern collection. When forecast use is unavailable, an explicitly supplied assumedRainfallMm may still support a clearly labelled hypothetical calculation; missing forecast data remains indicated.

Hypothetical yield is deliberately independent of rainfall, irrigation and temperature. It cannot establish what a crop will yield. Registered actual yields are never reused as an assumed baseline silently. There is no disease/chemical/risk/financial output, optimization or ranked action. The engine does not read image assessment text or pass farm data to AI.

## Privacy, history and concurrency

TwinScenario is separate from source farm records. It stores owner/farm, source snapshot reference/version, Twin consent timestamp, UUID, scenario consent version/time, strict canonical input, deterministic result and absolute expiresAt. Unique owner+requestId prevents duplicate concurrent submissions. Requests with the same ID but a different canonical payload/farm return TWIN_SIMULATION_CONFLICT; exact replay returns the original scenario/result and consumes rate quota. No source record, crop status, Twin version, outbox intent or provider state is modified by calculations.

Existing farmer transactions serialize account eligibility and scenario writes. Creation and SIMULATION_CREATED audit commit together; audit failure rolls the scenario back. Deletes similarly commit SIMULATION_DELETED only when a record was removed. The default per-farm history cap is 50 live scenario rows, with expiry no later than the selected snapshot and at most seven days by default. TTL cleanup is asynchronous; all APIs independently check logical expiry and current Twin/account/farm eligibility. No scenario is public or placed in Redis. No tokens, account phone numbers, owner IDs, private activity notes, photographs, cards or assessment text appear in the API serialization. Storage requires deployment encryption at rest and access controls, as with Twin snapshots; scenario fields are not application-encrypted.

Consent configuration/regrant and revocation transactionally delete scenario history. A scenario whose original source snapshot is expired/removed is hidden, even if its own TTL has not fired. Metadata pagination reports candidateTotal because filtered expired-source rows may reduce a page; no private payload is returned for those candidates. A previously calculated result is historical: `liveFreshnessNotRecomputed=true` makes clear that its original inputs/timing are not current predictions. It is never silently recalculated during history reads. Deletion remains possible when execution is disabled or the owned farm is archived; source/history reads remain blocked for archived farms. Previously delivered/copied outputs and deployment backups cannot be recalled.

Stable additions: TWIN_SIMULATION_UNAVAILABLE=503, TWIN_SIMULATION_CONSENT_REQUIRED=400, TWIN_SIMULATION_NOT_FOUND=404, TWIN_SIMULATION_SOURCE_UNAVAILABLE=409, TWIN_SIMULATION_CONFLICT=409, TWIN_SIMULATION_CAPACITY_LIMIT=409. Existing validation, authentication, ownership, quota and safe database errors remain. No raw database/provider details or scenario inputs are logged.

## Verification and limits

Run `node --test test/twin-simulations.test.ts` from backend. Tests use controlled weather data, known arithmetic answers and fresh disposable replica-set MongoDB, never actual developer database configuration. Coverage includes interval corners, zero/full rainfall, efficiency bounds, temperature-domain refusal, missing/stale/partial forecasts, regional units, bilingual warnings, production and default disablement, actual protected APIs, concurrent replay, ownership/CSRF/consent, persistent concurrent quotas, audit rollback, history capacity/expiry/deletion, archived cleanup and concurrent consent revocation. No crop prediction accuracy or live-provider performance is measured. See DEVELOPMENT_PROGRESS.md for actual complete regression/build results and limitations.

No simulation UI or new business functionality is included. Future predictive activation requires a reviewed crop/location/stage model, calibrated independent field data, uncertainty validation, expert safety review, deployment/privacy controls and a separately approved release. Stop at Step 14.3.
