# Nearby verified shop discovery - Step 10.1

## Farmer endpoint

`GET /api/v1/shops/nearby?latitude=29.0&longitude=74.0&radiusKm=10&serviceCategory=SEEDS&page=1&pageSize=20`

Requires an authenticated, ACTIVE, phone-verified, onboarded sole FARMER account with `shops:discover:verified`. Ordinary retailer, administrator, mixed-role and onboarding sessions are denied. The API is read-only and returns `Cache-Control: no-store`. Existing CORS and browser cookie policy applies. Requests are rate-limited by the farmer's database-backed hourly counter; default 60 per hour (`NEARBY_SHOP_REQUESTS_PER_HOUR`, maximum 300).

| Query | Rules |
| --- | --- |
| `latitude` | Required finite decimal, -90 through 90 |
| `longitude` | Required finite decimal, -180 through 180 |
| `radiusKm` | Optional, default 10; 1 through 50 |
| `serviceCategory` | Optional one of SEEDS, FERTILISERS, CROP_PROTECTION, TOOLS, IRRIGATION, PLANTS, ANIMAL_FEED, OTHER, CONSULTATION, DELIVERY |
| `page` | Optional positive integer, default 1 |
| `pageSize` | Optional 1 through 50, default 20 |

Unknown keys, repeated parameters, arrays, invalid coordinates, and invalid categories return 400 `VALIDATION_FAILED`. Exceeding the persistent limit returns 429 `RATE_LIMIT_EXCEEDED` with `Retry-After`. Database failures use the centralized safe errors.

Response shape is `{ items, total, page, pageSize, radiusKm }`. Results sort by geospatial distance. Each item contains shop ID, shop name, business category, state, district, village/city, public address, service categories, availability, distance rounded to 100 metres and verified status. It excludes owner name, contact/login telephone, PIN as a separate field, registration/licence data, verification documents, account IDs and raw coordinates. Caller coordinates are rounded to three decimal places (roughly 100m latitude) before the query, and not logged or echoed. Minimum radius is one kilometre. Repeated queries can still infer approximate locations.

Only `RetailerShop.publicVisible=true`, `RetailerProfile.businessVerificationStatus=VERIFIED`, matching `RetailerVerification.status=VERIFIED`, and live ACTIVE, onboarded, phone-verified sole RETAILER accounts appear. Hidden shops, re-verification-pending businesses and suspended accounts are omitted. No paid ranking or regulated-product listings are used.

## Retailer coordinates

The owner-only `GET /api/v1/onboarding/retailer/shop` may return that owner's saved `{ latitude, longitude }`; public responses never contain coordinates. An eligible retailer can set a location with:

`PUT /api/v1/onboarding/retailer/shop/location`

Body: `{ "latitude": 29.0, "longitude": 74.0, "shopVersion": 2 }`. Coordinates must be finite and geographically bounded; the positive shop revision must match. Success returns the incremented version and sets `publicVisible=false`. The owner must explicitly republish with existing shop management before discovery exposes the changed location. Stale revisions return 409 `RETAILER_SHOP_CONFLICT`. This endpoint has a separate persistent 20-per-hour owner limit.

Coordinates are stored as GeoJSON `[longitude, latitude]`. They remain private until the retailer explicitly enables public visibility.

## Step 10.2 website integration

The localized farmer pages `/hi/farmer/shops` and `/en/farmer/shops` call the existing nearby endpoint from an authenticated FARMER session. The page requests browser geolocation only after the farmer presses **Use my current location**; denial and unavailable-device errors leave saved-farm and manual-coordinate choices available. The page can also use an active registered farm with saved coordinates. Manual latitude and longitude are checked for bounds before sending. Radius and service filters reset pagination. Results display only the endpoint's allowlisted public business fields, approximate distance, availability and service categories. Loading, empty and retryable error views are explicit. The browser does not save a device location in local storage or a user profile; search coordinates are sent to the API for the query and the API coarsens them before database lookup.

The localized retailer management page offers permission-based device location and manual coordinates. It submits `{ latitude, longitude, shopVersion }` to the existing owner-only location endpoint. The page explains that changing coordinates hides the listing until the retailer explicitly enables public visibility again. The saved coordinates are shown only to the owner in management, never in public discovery results. Discovery has no contact, inventory, order or commerce action.

Browser geolocation requires a secure context (HTTPS or localhost). There is no geocoder or map picker, so users without a registered farm location or device location must know or obtain coordinates. The saved-farm selector reads the farmer's paginated farm list and offers only active farms with coordinates. A failed farm-list read leaves manual and device-location choices available.

## Indexes, errors and scope

Startup creates indexes additively and never drops data. `retailershops.location` has a 2dsphere index; public visibility and service category have a supporting index. Verification/profile/account eligibility is checked in the aggregation. The geospatial aggregation has a 5-second execution bound. Verify deployed indexes with `db.retailershops.getIndexes()`. Coordinates are neither backfilled nor geocoded; shops without saved coordinates are not discoverable.

Stable errors include `VALIDATION_FAILED`, `RATE_LIMIT_EXCEEDED`, existing authentication/permission errors, `RETAILER_SHOP_CONFLICT`, `DATABASE_UNAVAILABLE` and `DATABASE_OPERATION_FAILED`. No public shop CRUD, ratings, paid placement, contact data, inventory, prices, regulated products, orders or commerce operations are added.

## Step 10.3 details and maps

GET /api/v1/shops/:id requires the same live farmer permission as discovery. A 24-hex shop ID is required; query parameters are rejected. Each read checks public visibility, VERIFIED profile/workflow and ACTIVE onboarded verified-phone sole RETAILER ownership. Hidden/ineligible/nonexistent shops return 404 SHOP_NOT_FOUND. Reads have a separate persistent quota using NEARBY_SHOP_REQUESTS_PER_HOUR and no-store responses. Responses allowlist shop name, business category, public address, services, availability, opening hours and published shop coordinates. They exclude account IDs, owner/contact details, documents and licence information. Publication now permits coordinates in authenticated detail responses for map/directions; nearby list responses still exclude coordinates. Farmer location is not required by detail reads.

Routes /hi/farmer/shops/:id and /en/farmer/shops/:id show approved details and opening hours in India time. Missing hours/coordinates remain explicitly unavailable. Retailer management retains versioned owner-only location writes and hides a listing after changing coordinates.

### Map provider configuration and privacy

Leaflet 1.9.4 is loaded on demand. NEXT_PUBLIC_MAP_TILE_URL defaults to https://tile.openstreetmap.org/{z}/{x}/{y}.png; NEXT_PUBLIC_GEOCODER_URL defaults to https://photon.komoot.io/api/. These are public endpoint settings, not secrets. Use HTTPS providers with appropriate CORS support; changing provider also requires reviewing attribution, limits and privacy copy. No API credentials are used. OpenStreetMap attribution remains visible, tile requests use browser caching and an origin-only cross-origin Referer, and there is no bulk download/prefetch. Official tile policy: https://operations.osmfoundation.org/policies/tiles/.

Photon is queried only on Search address, with minimum three characters, maximum 200 characters, five results, an eight-second timeout and a 1.5-second per-component cooldown. It receives the entered address and browser network information, without authentication cookies or GPS bias. The public service has fair-use throttling, no numeric quota or uptime guarantee: https://photon.komoot.io/ and https://github.com/komoot/photon. OSM standard tiles similarly have no SLA and may block heavy usage. Arrange a hosted/self-hosted service before large-scale deployment; these community services have no purchased capacity or guaranteed pricing tier.

Maps load only after an explicit button press. Farmer GPS is never used as a map centre or sent to Photon. The farmer map picker begins at an India-wide view. Retailer maps may show the owner's chosen shop point. Map areas and IP information are visible to the tile provider. Tile failures/slow loads show an unavailable message and leave manual coordinates usable. Address results and manual coordinates provide keyboard alternatives to map clicking. Google Maps directions open only on an explicit external link, with destination coordinates and no farmer origin, tokens or referrer. The user chooses their origin there.

Live provider tile/geocoding connectivity and physical-device geolocation are not verified; provider response/failure behavior is tested with browser fixtures. Official provider documentation was reviewed.

## Step 10.4 integration verification

See [SHOP_DISCOVERY_VERIFICATION.md](SHOP_DISCOVERY_VERIFICATION.md) for reproducible authenticated browser tests, disposable infrastructure, known-coordinate geospatial checks, live provider probes and their limitations. Publishing excludes read-only verification status from the client payload. The saved-farm picker uses the existing farm API page contract. Fresh list/detail requests exclude suspended and re-verification-pending shops immediately; rendered pages are not updated by push notification.
