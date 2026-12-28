# Krishi Demand dashboard — Step 15.4

## Routes and discovery

`/hi/farmer/demand` and `/en/farmer/demand` are private, non-indexable App Router pages. RequireAccess, current regular-session FARMER permissions and backend authorization remain authoritative. Homepage and public service-guide invitations lead to the actual protected route. Eligible dashboard invitations and shared sidebar/mobile navigation make Demand discoverable; selected navigation uses the existing active/focus states. Branding, language switching, logout and existing routes are preserved.

## Recorded information

The workspace reuses the existing session-coordinated `store.markets` API client. Commodity, variety, state, district, market and date-range inputs query `/api/v1/markets/analytics`, with five-series pagination and an explicit selected comparable series. `/history/trends` supplies a supplemental historical count for windows up to 366 days; longer multi-year windows use analytics only because the history endpoint has a shorter bound. Backend limits/validation remain unchanged and users are prompted to narrow excessive queries.

Historical price, reported arrival, matched-date year-over-year and calendar-month charts preserve real date spacing and gaps. There is no line interpolating absent dates. Charts include date/value extents and keyboard-accessible data-table disclosures; users can reveal further records in batches. Negative values, recorded zero and unknown values remain distinct. Monthly tables expose independent recorded-year counts and insufficient multi-year summaries. Regional reference differences identify commodity/variety/grade/region/market/date and retain the backend's returned-page scope; they are not paid rankings, exhaustive best-price listings or consumer-demand estimates.

Coverage, unknown trading calendars, missing calendar days, reporting/ingestion dates, older/recent report status, sources, generation/cache time, observed price changes, daily log-return volatility, return-pair counts, partial arrival days, matched prior-year days and prior-period coverage caveats remain visible. Numeric values use locale formatting; source/commodity/market names are the recorded strings, not invented translations. Arrivals are labelled recorded supply only. No synthetic records or imputed dates are added.

## Experiments and consent

Protected capabilities remain visible even when forecasts cannot execute. Origin date, 1–7 day horizon and the three existing baseline controls remain discoverable, with explicit localized disabled/unavailable explanations and disabled execution buttons. Capabilities failures fail closed. The page cannot activate a provider or production model. Existing production hard gates are unchanged.

Explicit forecast execution calls `/forecast`. Experimental outcomes occupy a separate named section from historical observations. Dots/dashed residual ranges and an initially open numeric table show estimates and null uncalibrated bounds; chronological MAE/RMSE/sample counts and sources accompany the result. High uncertainty, unavailable vintage/contiguous data and non-guarantee notices remain visible. No confidence score, demand/yield/profit or crop-suitability claim is added.

Active owned farms are loaded on user action with pagination. `/planning` requires farm selection and explicit `market-planning-1` request consent, plus an optional second commodity. Consent is unchecked after every attempt, farm/filter/model/date change and relevant result reset. Responses show actual recorded parcel area/units, source-labelled soil/irrigation data and the current context-read time separately from the market origin. Lab-entered records are not presented as independently verified testing. Regional area units are not converted. Results are unranked hypothetical comparisons; no record is modified.

Selections and private results live in component memory only, never browser storage or shared cache. Identity/locale boundaries remount the workspace. Sequence fencing ignores late reads after context changes/unmount; failed attempts require explicit user retry and fresh planning consent. Farm context is not placed in browser history. Account tokens remain in the existing secure cookies/session coordinator.

## Client contracts and errors

The previous client required `items` for all market responses, which rejected valid capabilities/forecast/planning payloads. `services/market-contract.ts` now distinguishes these shapes. Historical list requirements remain; experimental results must retain HIGH uncertainty, null confidence and false guarantees, valid finite/nonnegative ranges and safe planning shapes. Invalid/false-certainty results fail closed through existing AuthError handling. No backend security or response contract was relaxed.

Loading uses shared skeletons; no-data, validation, quota, network/provider and missing evidence states use localized shared components. Users retry through the explicit filter/capability/forecast/planning actions. Inputs remain labelled, touch targets large, graphs have text equivalents, horizontal tables scroll within their containers and reduced-motion behavior follows the existing design system. No animation/chart dependency or external imagery/provider request was added.

## Verification

`npm run test:demand --prefix frontend` launches production Next with a separate explicitly test-mode backend, real OTP/onboarding/regular-session authentication, injected test SMS and disposable MongoDB. Synthetic retained-vintage price/arrival records allow actual API calculations and experimental mode without enabling production forecasting. The journey covers homepage/dashboard/navigation discovery, historical count and charts, multi-year patterns, regional differences, known estimates, request consent/no accidental planning submission, owned pH/bigha context, disabled controls, failure recovery, empty results, foreign/anonymous denial and absence of private browser storage.

Both locales at 320/768/1440px are checked for overflow, keyboard access, reduced motion, automated axe violations and page errors; screenshots and a success-only report are ignored under `.local-checks/step154`. Controlled tests are not live source or forecasting-accuracy validation. Manual screen-reader/device certification and live source completeness remain unverified. See DEVELOPMENT_PROGRESS.md for final results and actual initial failures.
