# Krishi Twin APIs — Steps 14.1–14.3

Step 14.4 provides the existing contracts through private `/hi/farmer/twin` and `/en/farmer/twin` pages. The client adds no API/permission and preserves server-side consent/version/simulation release checks. See TWIN_INTERFACE.md for the actual dashboard, private state lifecycle, capability handling and authenticated browser verification.

Step 14.3 adds protected simulation capabilities, creation, history/read and deletion under the existing Twin router. Execution defaults disabled and is hard-disabled for production; this is explicit hypothetical arithmetic, not a reliable crop prediction or action recommendation. See [TWIN_SIMULATIONS.md](TWIN_SIMULATIONS.md) for complete contracts, consent, input bounds, equations, storage and release restrictions. Existing Twin endpoints and background recovery remain unchanged.

This is a private recorded-data twin, not a simulation, yield forecast or recommendation engine. No new frontend page, polygon editor or external provider is introduced.

## Access and consent

All routes start with `/api/v1/twins`. Require a current HttpOnly `kr_access` cookie, regular session, verified phone, ACTIVE account, completed onboarding and the sole FARMER role with `twins:manage:self`. The server derives ownership; clients cannot supply an owner. An archived or foreign farm is 404. Reads recheck current account/farm eligibility and active twin consent. Responses are `Cache-Control: private, no-store`.

POST requires the configured exact `Origin`, `Content-Type: application/json`, and `X-Krishiora-CSRF: 1`. Bodies are limited to 4 KiB, reject unknown fields/query operators and do not accept measurements or generated predictions. Persistent MongoDB rate limits are 30 writes and 120 reads per farmer per hour, including failures after authentication; 429 includes Retry-After. Service calls from workers also transactionally recheck farmer eligibility.

## Contracts

| Method | Path | Body / query | Success |
| --- | --- | --- | --- |
| POST | `/` | Consent object below | 201: farmId, version=1, ACTIVE, synchronizationRequired=true |
| GET | `/:farmId` | No query | 200: current consent/version and up to one snapshot |
| GET | `/:farmId/consent` | No query | 200: consent metadata/current version, including after revocation; no snapshot data |
| GET | `/:farmId/snapshots` | Optional page=1..1000 | 200: descending historical snapshots, pageSize=10, total |
| GET | `/:farmId/conditions` | Optional lang=hi/en and snapshotVersion | 200: bilingual recorded-condition review, evidence and freshness |
| POST | `/:farmId/crops/:cropCycleId/stages` | version, UUID requestId, stage, observedOn | 201: owned farmer-reported stage observation |
| POST | `/:farmId/sync` | `{ "version": 1, "background": false }` | 200: version, capturedAt, backgroundScheduled |
| POST | `/:farmId/sync` | `{ "version": 1, "background": true }` | 202: durably queued=true, version, dispatched, delivery=DURABLE_OUTBOX |
| POST | `/:farmId/consent` | Consent object plus current version; farmId must match path | 200: ACTIVE, incremented version, synchronizationRequired=true |
| POST | `/:farmId/revoke` | `{ "version": 2 }` | 200: REVOKED and incremented version |

Consent object:

```json
{
  "farmId": "<owned active 24-character farm ID>",
  "consent": true,
  "consentVersion": "twin-data-1",
  "weatherConsent": false,
  "assessmentIds": []
}
```

Base consent permits server-side aggregation and 30-day private snapshots of this farm's records and coordinates. Weather consent separately permits location processing by the existing weather provider. assessmentIds explicitly selects at most ten unique owned, unexpired, completed crop-health assessments whose underlying images belong to this farm. Empty selection is valid. Existing encrypted image associations, current parent eligibility and source expiry are rechecked; only reference/status/provenance metadata is retained, never images, diagnoses, result text or chemical guidance. Existing crop-health endpoints remain the authority for assessment content and safety notices. Linking an assessment does not validate it.

Step 14.2 creation/configuration commits an immediate durable synchronization intent with consent; the recovery worker can create the initial snapshot automatically. Weather is requested only when separately consented. Explicit sync remains available. A synchronous sync commits its successor intent atomically and returns backgroundScheduled=true with delivery=DURABLE_OUTBOX; this means MongoDB accepted the future work, not that Redis has executed it. Background sync acknowledges durable acceptance even during queue failure; dispatched reports immediate queue acknowledgement. Read the head/snapshots to confirm completion. Clients must use the latest returned version. Parallel same-version commits produce one success and one TWIN_CONFLICT. Consent update/regrant clears all previous snapshots and sets fresh consent; previously delivered data cannot be recalled. Revocation atomically clears snapshots, stages and selected references, retires intents, disables weather and fences in-flight/queued commits. Repeat revocation with its latest returned version is safe. Owner-only consent metadata/revocation also work for archived farms; data reads remain blocked.

Legacy twin-data-1 consent retains reference-only crop-health semantics. Explicit twin-data-2 consent is required to show code-only recorded visual observations on the new conditions API. Observations are dynamically revalidated and never copied into snapshot history. Stage, condition, freshness and privacy contracts are detailed in [TWIN_CONDITIONS.md](TWIN_CONDITIONS.md).

## Snapshot data

Each item includes version, expiresAt, data and freshness. `data.schemaVersion` is `twin-records-1`; capturedAt identifies the database capture, not a soil measurement or forecast observation time. Data contains allowlisted farm/location/ownership/version fields, active parcels, area totals, non-archived crop cycles and activities, all non-archived soil-test history, current irrigation records, optional weather and selected assessment references. Source IDs, units, dates, statuses, versions/updatedAt are preserved. Excluded: owner/account identifiers, request IDs, photos, soil cards, private activity notes and encrypted/provider payloads.

There is no surveyed boundary model in the existing repository: boundary=null and SURVEYED_BOUNDARY_UNAVAILABLE explicitly describe that gap. GPS is an optional point, never an inferred parcel boundary. `area.byUnit` preserves bigha; `area.hectares` sums only recorded acres/hectares using the existing verified conversion, with complete=false when regional units remain unresolved. No measurement is replaced by an average, zero or prediction. Aggregate empty totals are counts/sums, not fabricated individual measurements.

`missing` contains stable codes for unavailable coordinates, parcels, crops, activities, weather, assessment selection and each parcel's missing soil/irrigation field. Missing numeric measurements remain absent, including pH and nutrients. Soil source FARMER/LAB is retained as recorded, not independently verified.

`freshness` is reevaluated on read: ageMs, synchronizationStale, sourcesChanged, weatherStale, per-test testDate/stale and irrigation recordedAt/stale. Synchronization is stale after 30 minutes or a recorded source change since capture. Soil older than 365 days and irrigation last updated over 30 days ago are marked stale; unknown soil test dates yield null, not a claim of freshness. These are display policies, not agronomic validity standards. Weather keeps source/fetchedAt/freshUntil/stale and the original current observation/forecast times. Weather failures store null plus WEATHER_UNAVAILABLE; stale provider data remains labelled stale. Farm version changes during a weather fetch suppress that forecast. Crop-health references are live-revalidated on every history/latest read and suppressed after deletion/expiry with ASSESSMENT_REFERENCE_REVOKED_OR_EXPIRED.

Historical agricultural records intentionally remain as captured after subsequent edits/archival; they are labelled historical by version/capturedAt, not presented as current state. Farm archival blocks all twin reads and synchronization. Source changes made through existing APIs are detected by versions/updatedAt; out-of-band hard deletion without timestamps is unsupported. Physical snapshot TTL deletion is asynchronous, so APIs independently exclude expired rows. History can be empty after expiry; synchronizationRequired then indicates recovery is needed.

## Storage, concurrency and jobs

The existing replica-set farmer transaction serializes account eligibility and all twin writes. Farm head, source reads, snapshot and audit event commit together; audit failure rolls back the snapshot/head. Source reads use snapshot isolation and projections, maxTimeMS and a 2,000-record limit per collection; excess returns TWIN_CAPACITY_LIMIT rather than truncation. No network request occurs inside this transaction. Weather is acquired between preflight and commit, with live consent/farm-version fencing at commit.

MongoDB is authoritative. Private twin contents are not cached in Redis. The existing shared geographic weather/geocode cache, provider breakers and stale policy are reused only with weather consent. BullMQ twin.sync uses owner/farm/version payloads and intent-ID/delivery-generation job IDs. The durable TwinSyncIntent replaces the previous immediate/scheduled enqueue keys. Successful synchronization commits the next intent due in 30 minutes. The existing queue supplies four attempts, exponential backoff, concurrency=4, bounded retention and shutdown. Replayed/stale-version, revoked, archived or ineligible jobs are safe no-ops. Failed jobs remain visible in existing operational queue metrics/logs, without payloads.

Enqueue acknowledgement is bounded to two seconds. A late enqueue cannot bypass consent/version fencing. Step 14.2 resolves the post-commit gap with a transactional outbox: creation/configuration/snapshot/audit and successor intent commit together; startup/15-second recovery redispatches durable work after crashed leases, queue failure/loss or exhausted jobs. New delivery generations avoid retained failed-job deduplication blocking recovery. Dispatch is at least once, while the current head CAS prevents duplicate snapshot commits. MongoDB acceptance and Redis delivery are not a distributed transaction. See TWIN_CONDITIONS.md for retry windows, backfill, metrics and shutdown; retain private TLS Redis/persistence/readiness configuration from RELIABILITY.md. No new secret or external service was added.

## Errors and retention

Stable additions: TWIN_NOT_FOUND=404, TWIN_CONFLICT=409, TWIN_STAGE_CONFLICT=409, TWIN_CONSENT_REQUIRED=400, TWIN_INVALID_REFERENCE=400, TWIN_CAPACITY_LIMIT=413. Existing authentication, permission, validation, rate-limit and transaction/database codes remain. Redis delivery failure no longer loses an accepted synchronization intent; the acknowledgement explicitly describes durable acceptance rather than completed queue execution. No raw database messages, credentials or provider responses are returned.

FarmTwin has a unique owner+farm index. TwinSnapshot has unique owner+farm+version and absolute expiresAt TTL indexes, retained for 30 days. TwinEvent holds only owner/farm/event/version/timestamps, indexed by owner/farm/creation time and TTL using AUTH_AUDIT_DAYS. Consent grant, synchronization and revocation are audited transactionally. Indexes are provisioned additively before readiness; no index/collection is dropped. Private snapshots/coordinates require deployment access controls and encryption at rest; they are not application-encrypted or sent to AI. Revocation deletes application snapshots, not prior downloads/backups or legally retained minimal audit records.

## Verification

`node --test test/twins.test.ts` from backend uses fresh credentials, a disposable loopback replica-set MongoDB and Redis 6.2+ via the existing harness. It exercises actual authenticated APIs, role/owner/CSRF/consent guards, source integration, missing fields, historical consistency, regional units, concurrent creation/sync, audit rollback, real BullMQ retry/deduplication, consent changes during a provider request, assessment deletion, archived parents, TTL visibility and quotas. Weather is a deterministic injected fixture; no live weather or crop-health generation is claimed. Full regression/build results are recorded in DEVELOPMENT_PROGRESS.md.
