# Historical market data foundation — Step 15.1

## Storage and ingestion

The existing MandiPrice collection remains canonical. Deterministic case-insensitive IDs include source/region/market/commodity/variety/grade/reporting date/unit. Corrected observations update the same identity; no TTL removes history. Text is trimmed, NFC/whitespace normalized. The internal `ingestHistoricalPrices` accepts at most 10,000 reviewed-source rows, allowlists fields, rejects invalid/future dates and requires finite nonnegative min <= modal <= max. It is not a public import endpoint. Bulk writes may partially commit on infrastructure failure; replay is idempotent. The unique `_id` enforces concurrent deduplication.

Source and ingestion timestamps are retained. Nullable arrivalsTonnes is distinct from price. `standardizeMarketUnit` supports explicit KG/QUINTAL/TONNE conversions to tonnes and INR/quintal; adapters must verify source units. Bags, crates and unknown units have no guessed conversion. An additive reportingDate/state/commodity index supports history scans.

The configured AGMARKNET price adapter has no documented volume field. Arrival_date and record counts are never treated as volume or consumer demand. No unauthorized source or scraping was added. A separately authorized historical/arrival source adapter and coverage verification are required for live arrival datasets and exhaustive backfill. This foundation supports internal reviewed dated imports but does not claim the current daily feed supplies a complete national archive.

## API contracts

GET `/api/v1/markets/history/trends`, `/comparisons`, `/regions`, `/seasonal` reuse existing regular ACTIVE/onboarded FARMER authentication/permission checks, trusted browser origins, no-store responses and persistent market quota. Anonymous, retailer, pending and privileged SMS accounts remain ineligible. No private farmer data is returned.

Required ISO dateFrom/dateTo must be ordered, at most 366 days apart, with no future end. Existing state/district/mandi/commodity/variety/search/page/pageSize filters apply; pageSize <= 50. Invalid or unknown/operator input returns 400; existing 401/403/429/database errors apply. Aggregations use a five-second timeout, no disk spill and paginated groups.

Trends group by reporting day; comparisons group over the requested period; regional statistics group by state/district; seasonal datasets group by calendar year-month. Commodity, variety, grade, unit and source remain separate in every view; market stays separate except regional statistics. No Kharif/Rabi classification is inferred from months.

Items contain dimensions, counts, first/last reporting date, ingestion timestamp, min/max and unweighted mean of reported modal prices (not volume-weighted prices). Arrival sums have COMPLETE/PARTIAL/MISSING record coverage; absent values remain null. Partial sums represent reported volume only. Old records remain HISTORICAL after re-ingestion. Coverage is OBSERVED_RECORDS_ONLY: missing trading days are not filled, expected calendars and full coverage are unknown. No price prediction or demand inference is provided.

## Reliability and configuration

Existing Redis cache/coalescing/circuit breakers protect provider fetches. Historical aggregates read MongoDB directly to reflect corrections. When a provider is configured, startup upserts a stable hourly BullMQ market.refresh scheduler. Multiple replicas/restarts preserve one scheduler. Existing four-attempt exponential retries, worker limits, retained failures, queue metrics and graceful shutdown apply. Redis persistence/HA remains a deployment responsibility; delivery is not exactly once. The bounded 1,000-row daily feed is accumulated over time, not an exhaustive historical download.

Reuse DATA_GOV_IN_API_KEY, MARKET_REQUESTS_PER_HOUR and REDIS_URL. No new credentials or environment secrets. See MARKETS_API.md for previously documented source availability/licensing limitations. Live connectivity and source coverage were not reverified here; fixture tests do not establish upstream availability. Controlled tests cover protected APIs, validation, aggregation, missing arrivals, unit conversions, concurrent deduplication and real Redis/BullMQ scheduling/recovery. Actual results are recorded in DEVELOPMENT_PROGRESS.md.
