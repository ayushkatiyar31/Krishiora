# Crop lifecycle and farm condition modelling — Step 14.2

Krishi Twin now reviews recorded farm conditions using deterministic, inspectable rules. It does not infer biological growth from crop age, diagnose disease, score farm health, estimate yield, predict damage or recommend treatments. The model is `twin-conditions-1`; existing source measurements remain authoritative.

## Protected APIs

All existing Twin session, ACTIVE/onboarded FARMER, ownership, CSRF, consent, quota, validation and no-store boundaries apply. No additional business permission or public endpoint was introduced.

| Method | Path | Contract |
| --- | --- | --- |
| GET | `/api/v1/twins/:farmId/conditions?lang=hi` | Current retained snapshot reviewed in Hindi (default) or English |
| GET | `/api/v1/twins/:farmId/conditions?lang=en&snapshotVersion=2` | Explicit retained historical snapshot; current freshness and source eligibility still apply |
| POST | `/api/v1/twins/:farmId/crops/:cropCycleId/stages` | Append an explicitly farmer-reported stage observation |

Stage body:

```json
{
  "version": 2,
  "requestId": "<fresh UUID v4>",
  "stage": "VEGETATIVE",
  "observedOn": "2026-12-20"
}
```

The head version must be current. UUID replay returns the same owned observation only when farm, cycle, stage and date agree; conflicting reuse returns TWIN_STAGE_CONFLICT (409). Successful requests return 201 with id, replayed and synchronizationRequired. A stage append and its audit event/immediate synchronization intent are transactional. The head version advances only on synchronization/configuration/revocation, not on stage append.

Stage codes are SEEDLING, VEGETATIVE, FLOWERING, FRUITING and MATURING. Observations must be in chronological, non-decreasing stage order within one cultivation cycle; repeats and skipped stages are allowed. A farm/cycle/active-parcel relationship is required. PLANNED/CANCELLED cycles cannot receive stage observations. Dates must be real calendar dates, no later than today in India, within recorded sowing and actual harvest/failure dates. No observations are created by AI, elapsed-day calculations or background jobs. Missing stages remain null. The generic labels are farmer reports, not species-specific physiological validation. Corrections/regrowth modelling beyond appending valid reports are outside this release. A later crop-date edit that makes an observation incompatible is surfaced as GROWTH_OUTSIDE_CYCLE, without silently modifying history. At most 2,000 observations per farm are accepted; revocation deletes them.

Conditions return farmId, snapshot/current versions, freshness, change summary, synchronizationRequired, recordedHealthConsentRequired and conditions. No retained snapshot yields state=INSUFFICIENT_DATA, conditions=null and synchronizationRequired=true, including an unavailable requested historical version. Foreign/archived farms and inactive consent cannot reveal condition data. Owner-only consent metadata and revocation remain available for archived farms so privacy cleanup is possible.

## Transparent rules and evidence

Every finding contains a stable code, category, state, localized text, source references/asOf, scope ID, stale indicator and HIGH uncertainty. confidenceScore is null. The overall state prioritizes recorded items for review, then insufficient data, stale data and information-only; it is not a crop-health classification. Full warnings remain in both languages.

| Area | Model behaviour | Explicit limits |
| --- | --- | --- |
| Growth | Farmer-reported stage/date/history, recorded lifecycle status, season and sowing/expected/actual harvest/failure timelines | No estimated growth stage, maturity date or automatic status transition. A passed expected date is a recorded-date review notice only. |
| Soil | Latest dated test plus history, source, pH/nutrients and original units; missing-field and age indicators | No unit guessing, nutrient sufficiency score, crop suitability claim or fertilizer calculation. FARMER/LAB is recorded provenance, not independent verification. |
| Irrigation | Current profile plus completed irrigation activity history and last recorded completion | Planned/cancelled activities are not watering. No inferred water volume, soil moisture, drought, scheduling or water balance. |
| Weather | Deduplicated provider-reported current samples within the recorded cycle dates, with source/time/location accuracy | At most 200 preceding snapshots for the same farm version plus current data. Coverage is partial, not continuous or measured by a farm sensor. No cumulative rainfall is calculated. Forecasts are separately labelled FORECAST_NOT_OBSERVED_EXPOSURE. |
| Crop health | Eligible, consented, code-only image observations with source references, quality and uncertainty | Unvalidated observations never establish disease, nutrient deficiency, health or causal effects of weather/soil/water. No image bytes, possible-cause prose, farm-context facts or prescriptions enter the condition output. |

Display freshness rules are explicit in rulePolicy: stage and irrigation completion age 30 days, soil test age 365 days, current-weather observation age 60 minutes and Twin capture age 30 minutes. Calendar-day freshness uses India dates, including midnight boundaries. Unknown dates remain unknown. Historical soil/irrigation values retain their measurement dates and units rather than becoming current merely because the Twin synchronized. Source edits after capture mark the projection stale. These thresholds are review/display policies, not validated agronomic limits.

Only fresh, consented current weather can cross the existing configured ALERT_HIGH_TEMPERATURE_C / ALERT_LOW_TEMPERATURE_C / ALERT_HIGH_WIND_MS display thresholds. Missing, future, stale or source-changed projections suppress this finding. It is not an official warning or a conclusion that crop damage occurred. Daily forecasts are never counted as past exposure. Duplicate source/time samples are counted once, preferring the newest retained snapshot version (or the fresh current response). Farm-version changes conservatively start a separate sample window; the data does not establish whole-cycle exposure.

Condition snapshots preserve the model version, rulePolicy, capture-time review and a source change summary. Added/edited/removed parcel, crop, soil, irrigation, activity and stage record IDs/field names are compared against the previous retained snapshot. Initial/consent-reset captures are a baseline; expired history is not reconstructed. REMOVED means a source left the eligible projection, not evidence that an agricultural problem resolved. Condition reads reevaluate freshness/localization under current rules; the captured model remains available in the original snapshot for audit. No risk/health score is retained or inferred.

## Consent and private image evidence

`twin-data-1` grants retain their Step 14.1 reference-only semantics. They do not authorize rendering image-observation codes. An owner must explicitly create/regrant consent with `consentVersion: "twin-data-2"`, consent=true and the selected assessment IDs through the existing consent API to include recorded visual observations. Both versions remain valid for the base Twin. Consent updates invalidate old snapshots and outbox work, requiring a new snapshot; weather consent remains independent.

The internal crop-health adapter decrypts only owned, current, completed assessment results; rechecks image relationships, expiry and original context evidence; validates symptom/quality/limitation codes; and returns only those codes. Text is rendered from existing reviewed Hindi/English labels. It does not call a vision/LLM provider or activate live analysis. Unsafe/unavailable/withdrawn evidence is omitted, yielding insufficient information. Captured observations are never copied into MongoDB Twin history, Redis or shared embeddings. Live source deletion, consent downgrade/revocation and expiration suppress subsequent reads, including historical projections. Previously delivered responses cannot be recalled. Image capture time is not independently verified.

## Durable synchronization and recovery

Step 14.1's post-commit enqueue gap is replaced by TwinSyncIntent:

1. Creation/configuration commits an immediate intent with the head and consent audit event. A successful synchronization atomically finishes old intents and commits its snapshot, audit event, next head and a successor intent due in 30 minutes. A stage append commits an immediate pending intent. Audit/outbox failure rolls back the entire transaction.
2. A startup/15-second recovery loop leases due intents for 15 seconds using atomic MongoDB updates. An indexed, round-robin 100-head page also backfills pre-existing heads; it wraps rather than permanently truncating later records. Up to 50 due deliveries are attempted per pass. There is no public dispatch endpoint.
3. The dispatcher rechecks owner eligibility, active farm, current version and consent before enqueue. Queue acknowledgement is bounded to two seconds. Pending enqueue failures remain durable with 1–30 minute exponential retry delays. Suspended/ineligible accounts are deferred without provider calls. Revoked, archived and superseded work is finished without execution.
4. An acknowledged delivery remains DISPATCHED, not DONE. If no snapshot consumes it within ten minutes, a new job generation may be delivered. This recovers lost Redis jobs, crashes after enqueue and exhausted BullMQ retries even while failed jobs remain retained. Expired dispatcher leases likewise recover after restart.
5. Existing BullMQ jobs retain four attempts, exponential backoff, concurrency=4 and bounded retention. Delivery is **at least once**. Duplicate/late jobs are harmless because the current-consent/version check and snapshot commit CAS remain authoritative; exactly-once enqueue is not claimed. A snapshot commit, rather than queue acknowledgement, retires its intent.

`POST .../sync` with background=true returns 202 after durable MongoDB acceptance even if Redis cannot acknowledge immediately. queued=true is not completion; dispatched reports that immediate dispatch succeeded and delivery=DURABLE_OUTBOX clarifies semantics. A synchronous sync's backgroundScheduled=true means its successor intent committed, not that Redis has already run it. Redis is not the source of truth. Source changes are reflected by the next periodic/explicit sync; stage observations advance pending work to now. Normal cadence is not a real-time guarantee under outages/backlog.

The server starts recovery after database/index/worker setup and stops the dispatcher before closing Redis/MongoDB. Local timer work is coalesced. Existing readiness, provider breakers, queue metrics and shutdown controls remain. Aggregate due/queue-failure intent counts are logged at most once per minute without IDs, coordinates or payloads. Monitor these plus failed/active queues in deployment. Pending/leased/dispatched intents do not expire; only DONE rows have a 30-day TTL. Revocation transactionally retires work, deletes snapshots/stages and fences in-flight results. No MongoDB/Redis distributed transaction, always-on infrastructure or recall of already dispatched provider requests is claimed. The Twin wait for weather is bounded to 15 seconds; a provider/cache task that ignores cancellation may settle later, but cannot commit through revoked consent/version fencing.

## Verification and release limits

`node --test --test-concurrency=1 test/twin-conditions.test.ts test/twins.test.ts` uses fresh isolated replica-set MongoDB, supported loopback Redis and controlled image/weather fixtures. Tests cover stages/dates, absence of inferred stages/harvest/watering, units, missing/stale data, forecast separation, bilingual rules, image-code injection rejection, legacy consent versus explicit renewal, source deletion, snapshot changes, ownership/CSRF, audit/outbox rollback, backfill/restart, dispatcher concurrency, expired leases, actual four-attempt BullMQ exhaustion/redelivery, archival privacy cleanup and shutdown. No real crop diagnosis or crop-performance accuracy is measured. Tests advance an injected dispatcher clock for long recovery windows; they do not wait ten/thirty real minutes or contact production infrastructure.

See DEVELOPMENT_PROGRESS.md for actual suite/build results. Live weather/vision/LLM calls, field accuracy and expert validation are not established by deterministic fixtures. No new provider, dependency, secret, frontend page, recommendation, simulation or prediction was introduced. Stop at Step 14.2.
