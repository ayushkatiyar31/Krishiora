# Shop discovery verification — Step 10.4

## Reproduce

Install dependencies with `npm ci` in backend and frontend. Put `mongod` on PATH and install the configured Playwright browser (Edge by default on Windows). Build the frontend before running authenticated integration tests. Use disposable test infrastructure; these scripts do not read a developer MongoDB URI or production Redis.

From frontend:

```powershell
npm.cmd run build
npm.cmd run test:shops
npm.cmd run test:auth
npm.cmd run test:retailer-management
$env:TEST_PRODUCTION='1'
.\node_modules\.bin\playwright.cmd test --output "$env:TEMP\krishiora-shop-browser"
```

From backend: `npm.cmd test`, `npm.cmd run build`, and `npm.cmd run test:smoke`. Run lint and typecheck in both packages and `npm.cmd run check:translations` in frontend. Windows sandbox restrictions can prevent disposable Memurai startup or rewriting generated Next types; use the supported approval mechanism instead of disabling security.

## Authentication and browser boundaries

`frontend/scripts/shop-discovery.integration.test.mjs` starts production Next, real Express, a same-origin loopback proxy, and disposable replica-set MongoDB. It creates fresh signing/encryption keys and an injectable test SMS provider. OTPs remain inside the test process. Browser contexts establish HttpOnly sessions through real OTP verification endpoints; no injected access tokens or mocked internal APIs are used. Retailer/farmer profile setup and verification submission use real APIs. Administrator provisioning uses the existing private operator service with random credentials, followed by real password/TOTP sign-in and approval APIs. Browser actions then save location, publish the shop, select a registered farm, discover the shop and open bilingual details.

Onboarding completion does not upgrade the original limited session. The fixture logs out and verifies a new OTP before farmer discovery, preserving the existing authentication policy. Suspension is applied directly to the isolated account fixture, then both list and detail APIs are checked immediately. Re-verification is triggered through the existing sensitive shop-update API. Suspended/re-verification listings are absent from fresh searches and return 404 for details; an already-rendered browser document updates on reload, not via push notifications.

The authenticated browser checks Hindi/English, 320/768/1440px overflow, axe violations, denied geolocation, destination-only directions, and failed map tiles without sending account cookies. Tile failure/geolocation denial are controlled browser fixtures; the internal application requests use real sessions and MongoDB. Public browser regressions additionally exercise address search, pagination, filters and provider errors with API fixtures. Real geospatial filtering and pagination are tested separately against MongoDB.

## Geospatial checks

`backend/test/shop-performance.test.ts` inserts 300 isolated shops with known latitude spacing and eligible account/profile/verification records. It confirms a `location_2dsphere` query plan, approximate great-circle distances within the public 100m rounding tolerance, monotonic nearest-first results, nonoverlapping pages, category counts and six complete authenticated HTTP requests. This is a small local fixture, not a concurrent load test or deployment SLA.

## Live connectivity

The map providers were approved by the user in Step 10.3. From frontend:

```powershell
$env:VERIFY_LIVE_MAPS='1'
npm.cmd run test:maps-live
```

The opt-in probe sends one world tile request and one fixed public `Hisar` query, with no user location or account credentials. On 21 December 2026, OpenStreetMap returned HTTP 200 / PNG in 127ms; Photon returned HTTP 200 / JSON in 763ms. These results establish live HTTP connectivity from the development machine, not production browser CORS, mobile GPS accuracy, rural address completeness or ongoing provider availability. Directions URL construction is verified; navigating a real route in Google Maps is not automated.

## Confirmed fixes

- Retailer management submitted server-owned `businessVerificationStatus` in its update payload, causing publishing to fail with HTTP 400. The client now omits it; the strict backend allowlist stays intact.
- The saved-farm selector sent an unsupported `pageSize` parameter. It now uses the farm API's existing page-based contract, and the authenticated test selects a farm created through the real farm API.

No business permissions, commerce operations, database schema or public registration capabilities were added. Consult DEVELOPMENT_PROGRESS.md for final command results and remaining checks.

## Final results — 21 December 2026

| Check | Actual result |
| --- | --- |
| Full backend suite, isolated MongoDB and Redis | 76/76 passed, zero skips |
| New authenticated shop browser journey | 1/1 passed |
| Existing authenticated browser harness | 2/2 passed |
| Existing retailer management browser harness | 1/1 passed |
| Production Playwright regression | 31 passed; five development-only cases skipped |
| Development showcase Playwright | 6/6 passed, including the five production skips |
| Translation consistency | 12/12 passed |
| Backend compiled-server smoke | 1/1 passed |
| Both packages: lint, TypeScript, production build | Passed |
| Live OSM tile and Photon query | Both HTTP 200 |

The geospatial fixture measured 369ms maximum / 277ms mean when run alone and 645ms maximum / 398ms mean for six requests during the complete backend suite. Test timings include HTTP/authentication/aggregation and response reading. Redis and generated-type checks used approved elevated execution where Windows sandbox restrictions required it. No production database, Redis, SMS delivery, or live administrator credentials were used.
