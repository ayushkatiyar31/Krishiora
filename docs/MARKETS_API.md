# Mandi market reports · Step 8.2

Step 15.4 exposes existing historical, analytics, experimental and planning contracts through private localized `/farmer/demand` pages. No API contract changed. See [Demand interface and authenticated verification](DEMAND_INTERFACE.md).

Step 15.3 adds protected GET `/forecast/capabilities`, `/forecast` and `/planning` under `/api/v1/markets`. See [experimental baseline, chronology, consent and production-disable contracts](MARKET_FORECASTING.md). Execution defaults off and cannot be enabled in production. No guaranteed price, demand, yield, profit or crop-suitability recommendation is returned.

Step 15.2 adds protected GET `/api/v1/markets/analytics`: dated series, observed-price changes, sample daily log-return volatility, calendar-month descriptions, matched-date year-over-year comparisons, same-date regional reference differences and reported arrival summaries. See [filters, calculation/coverage contracts and Redis/BullMQ reuse](MARKET_ANALYTICS.md). No demand claim or forecast is produced.

Step 15.1 adds protected GET `/api/v1/markets/history/trends`, `/comparisons`, `/regions` and `/seasonal` (each under the history prefix), internal historical ingestion and a persistent hourly provider schedule. See [historical API contracts and coverage limitations](MARKET_HISTORY.md). Existing daily-price response contracts remain unchanged. Later Redis/BullMQ work supersedes the original in-process-only cache description below.

## Source availability and limitations

The replaceable backend `MarketDataProvider` currently has a `DataGovMandiProvider` adapter for data.gov.in resource `9ef84268-d588-465a-a308-a864a43d0070`, **Current Daily Price of Various Commodities from Various Markets (Mandi)**, generated through AGMARKNET and published by the Ministry of Agriculture and Farmers Welfare. The catalog describes daily wholesale min/max/modal prices. Expected fields are state, district, market, commodity, variety, grade, arrival date, minimum price, maximum price and modal price. The source page identifies the Government Open Data License – India.

The official API details page currently says the API for this resource does not exist and provides a “Request API” action. Catalog/search pages still show a Data API entry, so portal metadata is inconsistent. No API key was supplied or used and live connectivity was not tested. Obtain an authorized key and confirm that the resource API has been enabled before depending on live results. The adapter calls only the documented official resource URL and fails closed on disabled resources, HTTP/network errors, timeouts or invalid payloads. No unofficial endpoint or scraping is used.

Official references checked 19 December 2026: [AGMARKNET daily price dataset catalog](https://data.gov.in/catalog/current-daily-price-various-commodities-various-markets-mandi), [data.gov.in API details for resource 9ef84268-d588-465a-a308-a864a43d0070](https://data.gov.in/apis/9ef84268-d588-465a-a308-a864a43d0070), [resource record](https://data.gov.in/resource/variety-wise-daily-market-prices-data-commodity), [data.gov.in API-key help](https://data.gov.in/help) and the [Government Open Data License – India](https://data.gov.in/Godl). The dataset catalog states AGMARKNET is the origin and records wholesale min/max/modal prices. The API detail page is the evidence for current resource API unavailability; catalog page fields and API state should be reconfirmed before production.

Confirm the current data.gov.in key instructions, resource availability and any applicable per-key request limits with the portal before deployment. Retain source attribution. Do not assume an unpublished request limit or availability SLA.

## Configuration

Add server-only settings to `backend/.env`:

```env
DATA_GOV_IN_API_KEY=
MARKET_REQUESTS_PER_HOUR=60
```

The key is not returned or logged. Authenticated market reads use the existing persistent MongoDB per-user limiter (default 60/hour, configurable up to 600). Provider calls have an eight-second timeout. Identical upstream queries are coalesced; successful batches are cached for ten minutes in-process with a bounded cache. API replicas do not share cache entries.

## Data storage and ingestion

`mandiprices` stores normalized official observations shared across users. Fields include commodity, variety, optional grade, state, district, mandi, min/max/modal prices, `INR/QUINTAL`, ISO reporting date, source and ingestion timestamp. A deterministic SHA-256 `_id` over case-insensitive source/market/commodity identity, grade, reporting date and unit makes repeated ingestion idempotent while allowing a correction to update the same source observation. Historical records are retained. Compound indexes cover location/commodity/date and commodity/variety/mandi/date. Startup creates indexes additively; it does not remove existing data or indexes.

Provider batches are capped at 1,000 rows. Every row is normalized and checked for required labels, valid dates, finite nonnegative values and min ≤ modal ≤ max. Invalid rows are discarded. No price conversions, interpolation or substitution are performed. The official resource's actual coverage/history depth is controlled by its response; complete national coverage is not claimed. Ingestion is on demand and durable in MongoDB.

Reports dated within the previous two India calendar days are labelled `LATEST`; older or future-dated observations are `OUTDATED`. This display rule does not mean a market is open or promise the actual price a farmer can receive. On provider failure, matching stored data may be returned with `stale=true`; with no stored matches, the API returns an unavailable error rather than invented prices.

## API

Base path: `/api/v1/markets`. Both endpoints require the existing regular, phone-verified, ACTIVE, onboarded sole-FARMER session and `farms:manage:self` permission. Server-side authorization is independent of UI routing. Responses are `Cache-Control: no-store`. Reads consume `MARKET_REQUESTS_PER_HOUR`. There are no public write or ingestion routes.

### `GET /`

Query parameters: `state`, `district`, `mandi`, `commodity`, `variety`, `search`, `dateFrom`, `dateTo`, `page`, `pageSize`. Text filters are exact case-insensitive matches. `search` is a literal substring over commodity, variety, mandi, district and state. Dates are inclusive ISO calendar dates; `dateFrom` cannot exceed `dateTo`. Page starts at 1 and page size is 1–50. Unknown, invalid, repeated or non-scalar parameters return 400 `VALIDATION_FAILED`.

With neither state nor district supplied, the caller's registered state and district are used as the default location. Records matching registered major crops or active crop-cycle names are sorted first and marked `matchesFarmerCrop`; this name match is not an availability claim. Response includes `items`, pagination, source status, refresh time, latest report date, `stale`, and the default location. Each item contains commodity, variety, optional grade, state, district, mandi, prices, unit, reporting date, source, `freshness` and crop-match flag. If no key is configured and no stored matches exist, return 503 `MARKET_PROVIDER_UNAVAILABLE`. If a configured provider fails and no stored matches exist, return 502 `MARKET_DATA_UNAVAILABLE`.

### `GET /summary`

Returns up to five stored/on-demand observations for the caller's registered state and district. It prefers the caller's registered crop names or active crop cycles. If none match, it may return local market records and labels the basis `LOCAL_MARKET`. Dashboard code treats unavailable results as unavailable and never supplies sample prices.

## UI

Localized routes are `/hi/farmer/mandi` and `/en/farmer/mandi`. The page offers state, district, mandi, commodity, variety, search and date filters; report-age labels; same-date mandi comparisons; and a historical modal-price chart only when multiple matching source observations exist. Reported change is calculated only from returned history; it is not a prediction or recommendation. The dashboard uses `/summary`. Routes are noindex and protected with the existing session guard.

## Verification

`backend/test/markets.test.ts` uses an isolated replica-set MongoDB and an injected provider fixture. It covers date/price normalization, invalid rows, official resource URL/filter construction, authorization, crop priority, idempotent history ingestion, caching, stale fallback, provider failure and query validation. This is simulated provider integration and does not verify live data.gov.in connectivity. Frontend translation consistency and authenticated responsive/accessibility suites cover the Hindi/English page when run.
