# Farm and land parcel API · Step 7.1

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
