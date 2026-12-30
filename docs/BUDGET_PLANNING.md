# Crop and seasonal budget planning — Step 16.3

## Protected contracts

All endpoints are under `/api/v1/profit` and reuse regular ACTIVE/onboarded phone-verified sole FARMER authorization, profit:manage:self, owner predicates, no-store, persistent owner quotas and trusted-origin/custom-header CSRF for writes. No retailer/admin/public access, payment service, financial recommendation or frontend is added.

| Method / path | Behavior |
| --- | --- |
| GET/POST `/budgets` | List/create owned plans; list filters page/farmId/cropId/season/archived |
| GET `/budgets/:id` | Budget, hypothetical baseline, recorded actual comparison, profitability and dated local mandi reference rows |
| PUT `/budgets/:id` | Replace title/from/to/assumptions with expected version |
| POST `/budgets/:id/archive` | Versioned soft archive, retaining audit/scenario history |
| GET `/budgets/:id/history` | Owner-only before/after mutation history, newest-first paginated |
| POST `/budgets/:id/scenarios` | Save explicit WORST/BASELINE/BEST inputs and current recorded-actual snapshot atomically |
| GET `/budgets/:id/scenarios` | Immutable saved comparisons, newest-first paginated |

Creation requires v4 requestId, owned active farmId, existing cropId, season KHARIF/RABI/ZAID/OTHER, title, ISO from/to and assumptions. Optional cropCycleId must match owner/farm/crop/season. Links and season are immutable after creation; wrong associations are archived/recreated. Plans may cover future dates, but ordered periods are capped at 1,096 days. Pagination is 20 entries with four-digit page bounds. Metadata/scenario bodies are capped at 16 KiB; unknown/mass-assignment fields and malformed units/IDs/dates/versions are rejected. Existing VALIDATION_FAILED, PROFIT_NOT_FOUND/CONFLICT, auth/CSRF/rate/database errors apply.

```json
{
  "requestId": "00000000-0000-4000-8000-000000000001",
  "farmId": "<owned ObjectId>",
  "cropId": "wheat",
  "season": "RABI",
  "title": "Rabi plan",
  "from": "2026-12-01",
  "to": "2027-04-30",
  "assumptions": {
    "expenses": [{ "category": "SEEDS", "amount": "100.00" }],
    "expectedYield": { "quantity": "10.000", "unit": "KG" },
    "assumedPrice": { "amount": "25.00", "unit": "KG" }
  }
}
```

Expenses use the seven existing coded categories, at most one entry each. Missing categories are reported, never filled. An empty expenses list means unknown estimated cost, not free production; explicitly entered zero remains zero. Expected yield and price are optional and remain missing independently. Both must use the same explicit KG/QUINTAL/TONNE unit when present. No implicit regional/quantity conversion or matching to quoted mandi units occurs. Decimal strings use existing bounded integer paise and quantity-thousandths validation; no financial float sums are introduced.

## Calculations and actuals

Hypothetical revenue = user-entered yield × user-entered selling price, with the existing one half-up rounding to paise. Estimated net = hypothetical revenue minus listed estimated costs. Unknown inputs propagate null. Explicit zero expected yield gives zero revenue only when price is supplied and yields no break-even division. Break-even is exact expense/yield with numerator/denominator retained in paise per selected yield unit and priceINR display rounded upward to paise per selected unit. Stored assumption fields are canonical amountPaise/yieldMilli/pricePaise plus explicit units; they are not measured farm yield or observed market prices. All outcomes are marked USER_DEFINED_ASSUMPTIONS, completeness uncertified, guaranteed=false and advice=false.

Actual comparisons use only unarchived owned financial rows within budget financial dates and matching active parcel/crop-cycle/farm/crop/season scope. Crop-cycle-free farm costs are not guessed into a season; an unallocated farm-record count is exposed. Planned-versus-actual categories show recorded spending, remaining estimates and separately listed unplanned actual categories. Remaining budget subtracts all included recorded expenses from the listed planned subtotal; a negative value means recorded overspend, not a credit/loan balance. No expense assumption is auto-written as an actual transaction. Missing allocations, undeclared costs and future periods prevent any completeness claim.

Existing pure profitability calculations are reused over the same recorded snapshot, retaining exact area/yield denominator/missing-data rules. This does not infer crop suitability, actual yield, financeable profit or future returns. Historical local mandi references use the selected crop master's English commodity label and owned farm state/district, returning at most five latest nonfuture reported rows with variety, grade, market, date, price unit, source and ingestion time. Aliases/location spellings may not match; absent records remain MISSING. Differing variety/grade/market/units remain visible and no historical price automatically sets a selling-price assumption. No live provider or disabled forecasting engine is invoked.

## Saved scenarios, concurrency and privacy

POST scenarios requires version, a v4 requestId and cases with all three WORST/BASELINE/BEST keys, each following the assumptions schema. Inputs are explicit: cases are not generated by fixed percentage multipliers. Labels are user-defined, not model rankings, calibrated probabilities or advice. No ordering/profit guarantee is inferred between them.

Each scenario captures its budget/version, normalized inputs, exact hypothetical outcomes and actual/profitability snapshot at save time. Later budget or source changes do not rewrite history. Budget version increments on scenario saves as well as edits/archive, making competing stale writes conflict. Identical request replay returns the same saved result even after budget changes; differing reuse conflicts. Unique request and budget/version indexes, existing farmer eligibility transactions and owner parent fences serialize writes. Budget changes, scenario inserts and audit events commit together; audit failure rolls everything back. At most 50 scenarios per budget are retained; capacity fails closed instead of silently dropping history.

Archives hide plans from active lists but preserve owner-readable scenario/audit history. No public history, private shared cache, automatic farm/crop mutation or secret/document copying is added. MongoDB replica-set transactions are required. No connection occurs during module import; indexes are added at normal startup without dropping existing data. Lists/history are bounded, and source reads use capped result sets. Encryption-at-rest, operational retention/backups and legal/accounting review remain deployment responsibilities; audit is not WORM/tamper-proof certification.

## Verification

Controlled tests verify exact hypothetical arithmetic, losses, break-even rounding, missing assumptions and incompatible units. Disposable replica-set HTTP tests cover protected CRUD, owner/retailer/CSRF denial, idempotent requests, recorded remaining budgets, stale versions, audit rollback, concurrent scenario replay, immutable snapshots and archival. Full regression/build and smoke results are recorded in DEVELOPMENT_PROGRESS.md. No real future price, demand, yield, profit or investment validity is claimed. No Step 16.4 work is included.
