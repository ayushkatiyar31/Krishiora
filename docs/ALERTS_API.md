# Farm alerts — Step 8.3

Farm alerts are deterministic platform notices generated on authenticated reads from existing farm, crop, activity, forecast and mandi records. They are informational signals, not agricultural instructions or official warnings. No AI, pesticide advice, external notification delivery or price prediction is part of this step.

## Access and data freshness

Base path: `/api/v1/alerts`. Both endpoints require the existing regular, phone-verified, ACTIVE, onboarded sole-FARMER session and `farms:manage:self`. The API independently enforces current account/session state. Results are owner-scoped, `Cache-Control: no-store`, and rate-limited persistently by `ALERT_REQUESTS_PER_HOUR` (default 60/hour). Browser writes require the configured exact Origin and `X-Krishiora-CSRF: 1`.

Generation is bounded to once per owner per five minutes per API process. Weather candidates are suppressed for unavailable, stale, future-dated or over-30-minute-old forecasts; rain notices additionally require both rainfall amount and probability. Market records must match registered farm state/district, crop/variety, unit and reporting date. Current reports must be no older than two calendar days and ingested within `ALERT_MARKET_FRESH_HOURS`; comparisons use the same commodity, variety, grade, unit and report date/market or a valid preceding report. Missing/incomparable/stale data produces no notice. Provider failures do not create notices.

## `GET /`

Optional scalar query filters:

| Parameter | Values |
| --- | --- |
| `category` | `WEATHER`, `MARKET` |
| `severity` | `INFO`, `WARNING`, `URGENT` |
| `unread` | `true`, `false` |

Unknown parameters or invalid/repeated values return `400 VALIDATION_FAILED`. Response: `{ items, unreadCount }`. Items are limited to 100, with urgent items ordered first. Each item contains its ID, owned farm ID, crop codes, related planned activity IDs, category, severity, stable rule code, safe rule data, source, `noticeType: PLATFORM_NOTICE`, observation/creation timestamps, expiry and nullable `readAt`. Owner IDs, authentication data and provider credentials are never returned. Expired notices are excluded immediately and asynchronously removed by MongoDB TTL.

## `PUT /:id/read`

Requires an authenticated browser request and CSRF header. The body must be empty. Atomically sets `readAt` only for an unexpired alert owned by the caller. Repeating the action returns the current read timestamp. Unknown, expired or foreign IDs return `404 ALERT_NOT_FOUND`; malformed IDs return `400 VALIDATION_FAILED`.

## Deterministic rules and configuration

All rules and thresholds are server-configurable through `backend/.env.example`. Defaults: heavy rain ≥50 mm and ≥70% probability (urgent ≥100 mm), high wind ≥15 m/s (urgent ≥20), high temperature ≥40 °C (urgent ≥45), low temperature ≤5 °C (urgent ≤0), reported mandi modal-price movement ≥15%, same-report-date mandi modal-price difference ≥20%, market ingestion freshness 24 hours. The server rejects threshold configurations whose escalation boundary is not stricter than its warning boundary. These are configurable notice thresholds, not official alert thresholds or advice. Weather notices are always labeled as platform-generated; the current weather provider does not supply official government warning status.

## Storage and operations

`farmeralerts` stores immutable owner/farm references, related crop/activity references, rule and category/severity, minimal generated data, provider/source label, notice type, observation time, expiry and nullable read time. Unique `dedupeKey` prevents re-ingestion of the same rule observation; owner/expiry/read-time and TTL indexes support list/cleanup. Startup creates indexes without dropping collections or existing indexes. Verify indexes in the deployment database before directing traffic. TTL deletion is not relied on for logical expiry.

Thresholds are intentionally simple and do not account for local microclimate, crop stage sensitivity, government warning zones or market quality/transport economics. Review them with agricultural experts before using notices to trigger operational decisions. Weather and mandi feeds remain subject to their existing Step 8.1/8.2 provider availability and freshness limitations.

## Frontend

`/{locale}/farmer/alerts` (`hi`, `en`) provides category, severity and unread filters, safe-source labels, expiry, unread counts, mark-as-read, and relevant weather/mandi links. The farmer dashboard displays the real unread count. Localized display strings map stable backend rule codes; no token or personal data is stored client-side.
