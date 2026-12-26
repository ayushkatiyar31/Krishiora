# Regional market and seasonal analytics — Step 15.2

## Scope and API

GET `/api/v1/markets/analytics` reads existing normalized MandiPrice observations. It requires the existing regular, ACTIVE, onboarded FARMER session/permission and passes through trusted-browser, no-store and persistent market quota middleware. It never retrieves private farmer/farm data. No write, forecast, recommendation or demand-estimation endpoint is added.

Required `dateFrom`/`dateTo` are valid ISO calendar dates, ordered, no future India-calendar end, at most 1,826 days apart. Optional filters reuse state, district, mandi, commodity, variety, search, page and pageSize (maximum 50 series). Unknown keys, operator objects, invalid windows and excessive source-row volume return VALIDATION_FAILED/400. Existing 401/403/429/database error conventions apply.

The query loads at most 10,001 records over the requested period plus prior-period/prior-year evidence. More than 10,000 requires narrower filters; statistics are never silently computed from truncated rows. Reads have a five-second MongoDB timeout. Existing history indexes are reused. Comparisons may be unavailable even when the current-period query fits, because the bound includes comparison evidence.

Response `items` are stable paginated market series with dimensions commodity, variety, grade, unit, source, state, district and mandi. Points are sorted date/price/arrival values suitable for charts; no gaps are filled. They include previous observed change, elapsed days, exact previous-year calendar date/price and matched percentage change. Invalid leap-day matches remain null, rather than substituting February 28 or March 1.

## Calculation contracts

- Price change: first-to-last **observed** price, not an inferred trend regression. Percentages require a positive baseline; zero baseline yields null.
- Volatility: sample standard deviation of natural-log price ratios for strictly consecutive recorded calendar days, with at least two valid positive-price pairs. Gaps are not one-day returns. The result is dimensionless, not annualized and not a forecast. Pair counts are exposed.
- Previous-period comparison: immediately preceding equally long calendar window. Means are unweighted observed modal prices; counts and `coverageComparable` explicitly expose incomplete/unequal coverage. Percentage change is descriptive observed-mean change, not a demand or mix-adjusted causal estimate.
- Year-over-year: only same-market/variety/grade/unit/source observations on exact matched prior-year calendar dates. Percent change uses the current and previous means of the **matched subset**. Matched/unmatched days are exposed; missing prior years stay null.
- Monthly points: calendar year-month mean recorded price and reported arrivals total/count. Partial months are not filled. Seasonal summaries require at least two distinct recorded years for that calendar month and average year-month means, labelled DESCRIPTIVE_UNBALANCED_COVERAGE. Two years do not establish a reliable recurring/predictive pattern, crop season or demand cycle.
- Regional differences: same-date/source/commodity/variety/grade/unit differences relative to the first stably ordered market on the returned page. Missing grade or unreported variety suppresses regional comparisons. This is a reference comparison, not best-price ranking or exhaustive all-pairs analysis. `regionalComparisonScope` states its page scope; reference and market series IDs map to the returned dimensions.
- Arrivals: observed tonnes only, with reported-day counts, COMPLETE_RECORDED_DAYS/PARTIAL/MISSING status and first-to-last **reported** volume change. Unknown volume stays null, recorded zero stays zero. Even complete recorded-day coverage does not establish all trading-day coverage. Arrival volume reflects reported supply, never confirmed consumer demand.

Series report observed/missing calendar days, unknown expected trading days, ambiguous duplicate days, quality limitations, first/last reporting evidence and latest ingestion time. Duplicate source-days are suppressed instead of summed/averaged. Invalid prices/dates/units/source labels are rejected from calculations with a rejected-record count. Freshness depends on source reporting date, never re-ingestion/cache age. Source references identify the original provider/resource; see MARKET_HISTORY.md and MARKETS_API.md for upstream availability and historical/arrival coverage limitations. Existing normalized observations may be corrected by ingestion, so results are not immutable snapshots.

Top-level demand is always null with NO_RELIABLE_DEMAND_EVIDENCE. Forecast is false. Units remain INR/QUINTAL and arrivals tonnes. Method version is market-descriptive-1. Sparse evidence, unreported grade/variety, incomplete trading calendars, variable participating markets, non-volume-weighted prices and unbalanced historical coverage limit interpretation. No causal demand, agricultural advice or price prediction is supported by this service.

## Reliability and privacy

After authentication/authorization, Redis getOrLoad coalesces/cache-shares a SHA-256 keyed query for at most 60 seconds. Cache contains only market observations/aggregates, no account/location identifiers. Cache policy and generation timestamp are explicit. A Redis error falls back to bounded MongoDB calculations; a database failure still fails through centralized error handling. Price corrections can take up to the cache TTL to appear. No HTTP public caching is permitted.

The existing hourly BullMQ market.refresh schedule, bounded provider retries, shared fetch cache, breakers, deduplication and recovery feed the canonical source records. Analytics does not duplicate ingestion jobs or introduce a separate queue/database. Running workers, authorized provider configuration and durable Redis remain deployment prerequisites. No new credentials, dependency, live source or environment variable is added.

## Verification

Controlled calculation tests cover known log-volatility answers, percentage/zero boundaries, matched versus missing years, leap days, multi-year monthly means, missing/partial/zero arrivals, gaps, invalid units/dates, duplicate observations and comparable regional differences. Authenticated HTTP tests cover current/anonymous/retailer/onboarding sessions, validation and no-store. Real disposable MongoDB/Redis verifies shared cache reuse, correction visibility on direct reads and disconnected-cache fallback. Existing BullMQ scheduling/retry tests and full regression/build results are recorded in DEVELOPMENT_PROGRESS.md. Controlled fixtures are not live coverage/accuracy measurements.
