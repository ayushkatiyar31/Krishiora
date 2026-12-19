# Farm and land parcel API · Step 7.1

## Farm insights · Step 7.5

`GET /api/v1/farms/insights` uses the existing HttpOnly regular farmer session, completed-onboarding check and `farms:manage:self` permission. The server derives the owner from the session. Optional `farmId` must identify an ACTIVE farm owned by that farmer; optional `season` is KHARIF, RABI, ZAID or OTHER. Unknown keys and invalid values return 400; a foreign or archived farm filter returns 404. The response is private and `Cache-Control: no-store`.

The response contains active farm names for the filter, `totalFarms`, `totalParcels`, `area` (`byUnit`, verified-unit `hectares`, `complete`), counts of SOWN/GROWING and HARVESTED crops, actual harvest yield grouped by its recorded unit, upcoming and overdue planned activities, active soil-test and farmer-transcribed lab-report counts, count of active parcels with current irrigation details, crop distribution, season counts and the 12 most recent cycles for a timeline. A season filter applies to crop counts, yields, distribution and timeline; farm filters apply to every section. Archived farms, parcels, cycles and records are excluded. No bigha-to-hectare or yield-unit conversion is guessed. Missing values produce empty arrays or zero counts. Soil results are not independently verified.

The query uses owner-scoped parent reads followed by indexed child aggregation, with no per-farm or per-parcel database round trips. The browser page is at `/{locale}/farmer/insights`; its records remain in memory. See [architecture](ARCHITECTURE.md) and [progress](DEVELOPMENT_PROGRESS.md).

## Crop cycles · Step 7.3

Use `/api/v1/farms/crops` with the existing regular farmer session, farms:manage:self, Origin, CSRF header, 4 KiB JSON limit and shared farm write quota. The API derives ownership from the authenticated user. Active farm and parcel parents are required to write. Historical reads remain available after parent archival.

| Method | Path relative to crops | Behavior |
| --- | --- | --- |
| GET | / | Returns items, more, masters, farms and parcels. Ten cycles per page in descending sowing date then ID order. |
| GET | /?summary=1 | Counts planned, active (sown and growing) and harvested cycles, including historical harvested entries. Optional farmId and parcelId restrict the counts. |
| GET | /{cycleId} | One owned cycle including its edit version |
| POST | / | Register a cycle, returning 201 with id and version |
| PUT | /{cycleId} | Replace editable data or advance status, returning 200 with id and version |
| POST | /{cycleId}/archive | Logical deletion of a terminal entry using only version. Returns 200 with id and version. |

List filters include page (starting at 1), search (literal substring of either master name), farmId, parcelId, season, status and archived (0 by default, 1 for the archive). IDs use MongoDB ObjectId strings except for the stable master code. The picker includes farm and parcel names, status, parcel area and unit. No public master mutations are exposed.

Creation example with illustrative values

```json
{
  "requestId":"95c91c31-db52-452c-9eb3-c2628652451c",
  "parcelId":"0123456789abcdef01234567",
  "crop":"wheat",
  "season":"RABI",
  "status":"PLANNED",
  "area":1.5,
  "unit":"ACRE",
  "sowingDate":"2026-11-10",
  "expectedHarvest":"2027-04-01"
}
```

Use a fresh UUID v4 per registration. For PUT replace requestId and parcelId with the latest positive integer version. Variety is optional. Seasons are KHARIF, RABI, ZAID and OTHER. Dates use YYYY-MM-DD. Planned sowing may be future. Recorded sowing, actualHarvest and failureDate cannot be after today in India. End dates cannot precede sowing. Expected harvest is required for open cycles. HARVESTED requires actualHarvest and optionally a nonnegative actualYield paired with yieldUnit (kg, quintal or tonne). FAILED requires failureDate. Actual harvest and yield are accepted only for HARVESTED.

Registration allows all states except CANCELLED so previously cultivated crops can be entered directly. PLANNED can advance to SOWN or CANCELLED. SOWN can advance to GROWING, HARVESTED or FAILED. GROWING can advance to HARVESTED or FAILED. Open entries allow same-state edits. After sowing, crop identity and sowing date are fixed. Cancellation retains the prior plan. Terminal entries are read-only except for archival.

Use the parcel unit and the area allocated to this crop, including for mixed cropping. Overlapping shares cannot exceed the parcel on any occupied day. Expected harvest bounds a reservation until a recorded harvest or failure supersedes it. Farmers should update delayed estimates before registering further cycles. Archive a terminal entry to remove it from default results. Archival keeps its historical land use. Cancelled plans reserve no area.

Invalid inputs return 400 INVALID_CYCLE or VALIDATION_FAILED. Unknown or foreign parents return 404 FARM_NOT_FOUND. A stale or foreign edit or duplicate registration returns 409 FARM_CONFLICT. Invalid transitions, capacity conflicts and open cycles blocking parent archival return 409 CYCLE_TRANSITION, CROP_AREA and CROP_PARENT_LOCKED respectively. Review conflicting data before retrying.

## Soil and irrigation · Step 7.2

Use the same authentication, farmer grant, Origin, CSRF header and write quota described below. The base for these operations is `/api/v1/farms/{farmId}/parcels/{parcelId}/records`. A regular session and an ACTIVE, onboarded sole FARMER account are required. The API checks the farm owner, parcel parent and record parent independently of the browser.

| Method | Relative path | Result |
| --- | --- | --- |
| GET | `/?page=1` | Snapshot with version, writable, tests, more and irrigation (object or null). Ten active tests per page, newest entry first. |
| POST | `/soil` or `/irrigation` | Add a test or the sole current irrigation profile |
| PUT | `/soil/{recordId}` or `/irrigation/{recordId}` | Replace the selected entry’s editable data. Omitted readings are cleared. |
| POST | `/soil/{recordId}/archive` or `/irrigation/{recordId}/archive` | Archive the entry and discard any card |
| GET | `/soil/{recordId}/card` | Private JSON with a JPEG data URL in `card`. No card bytes appear in list results. |

Use each returned record’s `_id` for recordId. Successful requests return 200. All writes include the last snapshot’s positive integer `version` and return the incremented version. Archive accepts only version. All other writes require a `data` object. A stale revision, duplicate active irrigation profile, wrong record or archived parent returns 409 FARM_CONFLICT. Reload before retrying. Missing or foreign parents and unavailable cards return 404 FARM_NOT_FOUND. Parent archives allow historical reading only.

Example soil submission

```json
{"version":1,"data":{"source":"LAB","ph":6.4,"nitrogen":{"value":21,"unit":"mg/kg"}}}
```

Soil requires source FARMER (observation) or LAB (report transcribed by the farmer, independently unverified). Supply at least one detail or a card. Optional fields include soilType, testDate (YYYY-MM-DD through today in India), ph (0–14) and measurements with numeric value and explicit unit. organicCarbon supports %, g/kg or mg/kg. nitrogen, phosphorus and potassium each support kg/ha, mg/kg or ppm. Values must be finite and nonnegative. No conversions or default values are applied. Add a new record for each test. Edit corrects the selected entry in place.

Irrigation accepts any nonempty subset of method, waterSource, availability and frequency. These and soilType are single-line strings of up to 100 characters. Frequency describes farmer practice and does not trigger scheduling.

Soil writes accept an optional top-level `card` containing a base64 JPEG or PNG data URL. Omission retains the attachment on edit. Null clears it. The JSON limit is 3 MiB for soil routes, including base64 overhead. Input and stored image limits are 2 MiB and input dimensions are capped at 16 million pixels. Invalid images return 400 INVALID_SOIL_CARD. Invalid details return 400 VALIDATION_FAILED. Oversized requests return 413. No PDF, SVG or remote URL input is supported. Downloads are sanitized copies. The API does not authenticate the report or perform malware scanning.

Base path: `/api/v1/farms`. These endpoints require the existing HttpOnly access cookie, a **regular** session and live `farms:manage:self` permission. Only phone-verified, ACTIVE, onboarded accounts with FARMER as their sole role receive this grant. Onboarding sessions remain limited after activation: the UI requests a fresh sign-in before farm management. No session scope is silently upgraded and no unrelated business permissions are granted. Suspended, pending, retailer and privileged accounts cannot access it.

All responses use `Cache-Control: no-store`. POST and PUT require the exact configured frontend Origin, `X-Krishiora-CSRF: 1` and JSON. Bodies are limited to 4 KB; writes are limited to 120 per authenticated user per hour with the existing persistent MongoDB limiter. No wildcard credentialed CORS. Never send owner IDs. The server resolves ownership from the authenticated identity on every request.

| Method | Relative path | Purpose / result |
| --- | --- | --- |
| GET | `/` | Paginated owned farms; 200 |
| POST | `/` | Create a farm; 201 with safe farm representation |
| GET | `/{farmId}` | Farm, paginated parcels and totals of all ACTIVE parcels; 200 |
| PUT | `/{farmId}` | Replace editable farm fields using its current version; 200 |
| POST | `/{farmId}/archive` | Archive a farm using `{version}`; 200 |
| POST | `/{farmId}/parcels` | Create a parcel using `farmVersion`; 201 |
| PUT | `/{farmId}/parcels/{parcelId}` | Replace a parcel using `version` and `farmVersion`; 200 |
| POST | `/{farmId}/parcels/{parcelId}/archive` | Archive a parcel using `{version, farmVersion}`; 200 |
| GET | `/{farmId}/weather?lang=hi|en` | Current conditions and available hourly/seven-day forecasts for an owned active farm; 200 |

### Weather

Weather is provided by the replaceable `WeatherProvider` interface in `modules/farms/weather.ts`; the current adapter uses OpenWeather One Call API v4. The API requires a server-only `OPENWEATHER_API_KEY`. It returns 503 `WEATHER_PROVIDER_UNAVAILABLE` when no key is configured, 422 `WEATHER_LOCATION_UNAVAILABLE` when the saved address cannot be resolved, and 502 `WEATHER_UNAVAILABLE` when provider data cannot be retrieved. It never substitutes sample values. The authenticated user is limited to 60 reads per hour by the existing persistent MongoDB rate-limit store.

Provider selection was checked against OpenWeather's official [One Call v4 documentation](https://openweathermap.org/api/one-call-4), [geocoding documentation](https://openweathermap.org/api/geocoding-api) and [pricing/terms page](https://openweathermap.org/price) on 19 December 2026. One Call currently includes 1,000 calls/day at no charge and lists US$0.0015 per additional call; payment details support overage, and the account default daily cap is 2,000, which can be reduced to 1,000. The pricing page identifies commercial use as permitted with attribution under its listed ODbL license. This application links to OpenWeather attribution on the weather page. Recheck current pricing and applicable license terms before production launch.

Only `lang=hi` or `lang=en` is accepted; it controls provider condition descriptions, not authorization. The farm must belong to the caller and be active. Saved farm coordinates take precedence. Otherwise, the server geocodes the saved village, district and state as an Indian location. The response marks `FARM_COORDINATES` or `DISTRICT` accuracy, returns provider source, provider observation time, retrieval/freshness timestamps and a stale flag. Weather data is cached for ten minutes in-process, geocoding for one day, and identical in-flight forecast requests are coalesced. When a refresh fails, expired cached data may be returned with `stale=true`; without cached data the API fails with a stable error. Each miss currently requests current, hourly and daily data (three metered provider calls). The cache is process-local and is not shared across API replicas.

OpenWeather v4 hourly and daily endpoints return bounded records per response. The UI renders provider-returned rows only: up to 20 hourly records and up to seven daily records, which may be shorter if the provider omits data. Precipitation amount is null and shown as not reported when the provider has no measurement. Wind is metres/second and temperature is Celsius.

Archival is the deletion operation. No physical delete endpoint, cascading deletion or restoration endpoint exists. An archived farm retains its parcels and blocks further farm/parcel writes. Archived parcels are excluded from totals. Use the ARCHIVED filter to read retained records.

## Request contracts

Farm create: `name`, `state`, `district`, `village` (trimmed, nonempty strings, at most 100 characters); `ownershipType` (`OWNED`, `LEASED`, `SHARED`); optional numeric `latitude` (-90 through 90) and `longitude` (-180 through 180), both supplied together. Coordinates are not collected from the browser automatically. Creation also requires a client-generated UUID v4 `requestId`. Repeating the same owner's request ID returns the original farm; it never applies changed fields. Use PUT for changes. PUT requires positive integer `version`, rejects requestId, and clears coordinates when both are omitted.

Parcel: `name` (same string rules), numeric `area` (0.000001–1,000,000), `unit` (`ACRE`, `HECTARE`, `BIGHA`), optional `description` (at most 500 characters), and positive integer `farmVersion`. PUT also requires the parcel's positive integer `version`. Client conversion factors, status, user IDs and unexpected keys are rejected. IDs must be 24 hexadecimal characters. These limits describe stored user estimates, not surveyed or legally verified land ownership.

Both GET endpoints accept `page` (1–9999; default 1), `search` (literal case-insensitive name substring, at most 100 characters), and `status` (`ACTIVE`, default, or `ARCHIVED`). Page size is 12, ordering by descending ID. Search is regex-escaped. Lists return `{items, total, page, pageSize}`. Farm detail applies filters/pagination only to its parcel list; area totals always include all ACTIVE parcels, independent of filters and page.

## Safe responses and area totals

Farm: `id`, name/location/ownership/optional coordinates, `status`, `version`. Parcel: `id`, name/area/unit/description, `status`, `version`. Internal owner IDs, request IDs, database revision keys and session data are omitted. Farm details include `parcels` (list envelope) and `totals: {byUnit, hectares, complete}`. Parcel mutation responses contain the parcel; reload details to obtain the new parent version.

`byUnit` holds sums in original units. Standard acres convert to hectares using 0.40468564224; hectares are unchanged. This is the international acre conversion in [NIST Handbook 44, Appendix C](https://nvlpubs.nist.gov/nistpubs/hb/2026/NIST.HB.44-2026.pdf). No verified regional conversion table is configured: BIGHA is retained, excluded from hectares, and sets `complete=false`. The UI labels such normalized totals as partial. Do not supply a guessed regional factor. Floating-point estimates are displayed with up to six decimal places and are not legal survey measurements.

## Consistency and errors

Transactions require a MongoDB replica set or compatible sharded cluster, as with onboarding. Each write checks current account eligibility transactionally. Parcel writes also compare/increment the owning ACTIVE farm's version, serializing parcel changes, farm edits and archival. Parcel edits additionally compare/increment their own version. A stale, foreign, missing or archived mutation target produces the same 409 `FARM_CONFLICT`. A missing or foreign farm read produces 404 `FARM_NOT_FOUND`. Reload and review before retrying; the browser never silently replays writes. Farm creation's unique `(userId, requestId)` index plus transactional owner serialization prevents duplicate retry creation. Equal names remain allowed for distinct farms/parcels.

Other stable errors: 400 `VALIDATION_FAILED`; existing 401 session codes; 403 permission/account/CSRF codes; 405 `METHOD_NOT_ALLOWED`; 415 `UNSUPPORTED_MEDIA_TYPE`; 429 `RATE_LIMIT_EXCEEDED` with Retry-After; 503 `DATABASE_UNAVAILABLE` or `TRANSACTIONS_UNAVAILABLE`; 500 `DATABASE_OPERATION_FAILED`. No raw database errors are returned. Hindi/English views map validation and conflict errors to local guidance, with the existing session store handling refresh and access loss.

## UI and verification

Routes: `/{locale}/farmer/farms`, `/new`, `/{farmId}`, `/{farmId}/edit`. These routes are noindex and use the shared protected dashboard frame, language/logout controls and form/dialog components. The farmer dashboard shows the actual active farm count and links to management. Private records stay in memory, never localStorage. The existing Web Locks session coordinator handles read retries after access expiry; mutation failures remain visible for explicit recovery.

Run `node --test backend/test/farms.test.ts` for isolated replica-set API/security/concurrency tests. Run `npm run test:auth --prefix frontend` after building for real OTP test-provider/browser journeys, farm/parcel editing and archival, responsive and axe checks. Existing disposable MongoDB helpers never use MONGODB_URI or a shared database. See DEVELOPMENT_PROGRESS.md for actual results.
# Step 7.4 activity records

`/api/v1/farms/activities` uses the existing credentialed, CSRF-protected, regular-session farmer guard. `GET /` accepts page (20 records), farmId, parcelId, cropCycleId, crop master code, activityType, scheduled `from`/`to` dates, PLANNED/COMPLETED/CANCELLED/derived OVERDUE status and archived=0/1. `GET /?summary=1` returns three genuine upcoming, overdue and recently completed records per group. `GET /:activity` returns one owner record; `GET /:activity/photos` returns private, owner-only normalized JPEG data URLs. `POST /`, `PUT /:activity` and `POST /:activity/archive` write with the existing transaction guard. Create needs a UUID requestId and matching active farmId/parcelId. Update and archive need the current version. An optional cropCycleId must belong to that same farm, parcel and owner. A type code must exist in the seeded bilingual activity catalog. Planned records may be edited, completed or cancelled; completed/cancelled records are retained for history and can be archived. Overdue is derived only for uncompleted planned work scheduled before today's Indian date. Completion requires a nonfuture completedDate. Supporting photos are optional, at most three validated JPEG/PNG files, each normalized by the existing private image pipeline. No public file URL is created. Standard FARM_CONFLICT, FARM_NOT_FOUND and VALIDATION_FAILED errors apply.
