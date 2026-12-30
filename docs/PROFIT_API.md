# Krishi Profit financial records — Step 16.1

Step 16.4 consumes these unchanged contracts from the private bilingual financial dashboard. See [PROFIT_INTERFACE.md](PROFIT_INTERFACE.md) for client state, private downloads, retry/concurrency behavior, configuration and browser verification. No public financial endpoint was introduced.

Step 16.3 adds protected `/budgets` CRUD, recorded comparisons, immutable scenario history and budget audit endpoints under this prefix. See [budget assumptions, exact calculations and concurrency](BUDGET_PLANNING.md). These plans never create actual expense/revenue transactions automatically.

Step 16.2 adds protected GET `/api/v1/profit/analytics` for crop/cycle/farm/season/category/month comparisons. See [exact arithmetic, denominator, allocation and coverage contracts](PROFIT_ANALYTICS.md). Existing CRUD/audit/receipt contracts remain unchanged.

## Access and scope

Base: `/api/v1/profit`. All routes require a current regular, phone-verified ACTIVE/onboarded sole FARMER session and `profit:manage:self`. Pending/onboarding, retailer, mixed and privileged accounts have no grant. Every query includes authenticated ownership; clients cannot supply owner/verification/permissions/audit fields. Responses are no-store. The existing MongoDB persistent limiter permits 120 requests per authenticated owner/hour across this module. Existing origin/custom-header CSRF checks apply to every POST/PUT (`Origin` trusted frontend and `X-Krishiora-CSRF: 1`). JSON bodies only; metadata is bounded to 8 KiB and receipt requests to 3 MiB with compression disabled.

These are farmer-entered financial records, not invoices certified by third parties, payment processing, tax accounting, lending, financial advice or proof of a completed transaction. No frontend/dashboard or automatic farm/crop/yield mutation is added in this step.

## Endpoints

| Method / path | Contract |
| --- | --- |
| GET `/records` | Owner-only list; optional farmId, parcelId, cropCycleId, cropId, kind, category, from, to, literal notes search, archived=true/false, page, pageSize |
| POST `/records` | Create, with a v4 UUID requestId; returns 201 safe current record for identical replays |
| GET `/records/:id` | Read own active or archived record |
| PUT `/records/:id` | Replace editable business fields with expected numeric version |
| POST `/records/:id/archive` | `{ "version": 3 }`; soft archive and erase current receipt ciphertext |
| PUT `/records/:id/receipt` | `{ "version": 2, "receipt": "data:image/jpeg;base64,..." }` or receipt=null to remove |
| GET `/records/:id/receipt` | Own unarchived private JPEG attachment, never a public URL |
| GET `/records/:id/history?page=1` | Newest-first owner-only before/after revisions, 20 per page |

Pagination defaults page=1/pageSize=20, maximum pageSize=50 and four-digit page bounds. Sort is date descending then ID descending. Archived defaults false; archived records remain explicitly retrievable for historical accounting. Count/list queries are bounded reads, not a transactional multi-page snapshot. ID filters are validated ObjectIds, cropId bounded text, dates real ISO calendar days and search is escaped literal notes text. No untrusted MongoDB operators/updates are accepted. No DELETE/hard deletion or public audit mutation exists; archive implements safe removal from active lists.

## Create and edit schemas

Common creation: requestId, farmId, optional parcelId/cropCycleId/cropId; kind, category, date and optional notes (1,000 characters, no control characters). A cultivation cycle requires its matching parcel; all links must belong to the same current owned farm. The linked crop is derived from the cycle when omitted, or must match it. Standalone cropId must exist in the bilingual CropMaster. Parents must be active/unarchived for creation/edits/receipt replacement. Relationships and kind are immutable after creation: archive/recreate with a new requestId to correct a wrong association, preserving history.

Expense example:

```json
{
  "requestId": "00000000-0000-4000-8000-000000000001",
  "farmId": "<owned farm ObjectId>",
  "kind": "EXPENSE",
  "category": "SEEDS",
  "date": "2026-12-01",
  "amount": "250.50",
  "notes": "Seed purchase"
}
```

Expense categories: SEEDS, FERTILIZERS, LABOUR, IRRIGATION, MACHINERY, TRANSPORTATION, OTHER. Expense requires amount and forbids quantity/rate fields. Revenue kind REVENUE/category HARVEST_SALE requires quantity, quantityUnit (KG/QUINTAL/TONNE) and unitPrice; client-supplied amount is rejected because revenue is calculated. Crop-cycle status is not automatically changed and sales are not reconciled against recorded yield in this foundation.

```json
{
  "requestId": "00000000-0000-4000-8000-000000000002",
  "farmId": "<owned farm ObjectId>",
  "kind": "REVENUE",
  "category": "HARVEST_SALE",
  "date": "2026-12-02",
  "quantity": "12.345",
  "quantityUnit": "KG",
  "unitPrice": "25.01"
}
```

PUT business data has the same kind/category/date/notes and expense or revenue fields plus version. It forbids requestId/relationship changes. Dates cannot be future India-calendar dates. Values are explicitly reported, not fabricated or filled from market prices/forecasts. Quantity units and unit prices are matched as entered; no hidden conversions or inferred receipts occur.

## Exact INR arithmetic

Monetary inputs are canonical nonnegative decimal **strings** with at most two fractional digits; JSON numbers, exponent notation, commas, signs and excess precision are rejected. Amounts/unit prices are stored as exact integer paise, at most 1,000,000,000,000 paise (INR 10,000,000,000). Integer values are below JavaScript/MongoDB double's exact-integer limit; no binary fractional rupees are stored.

Quantities allow up to three decimal digits in their selected unit, stored as integer thousandths (maximum 1,000,000 units). Revenue computes `(quantityMilli * unitPricePaise + 500) / 1000` using BigInt integer division: one nonnegative half-up rounding step to paise. Result overflow beyond the monetary cap is rejected. For 12.345 kg at INR 25.01/kg, stored total is 30,875 paise = INR 308.75. Zero explicitly entered expenses/rates remain zero; positive quantity is required. No totals or profit analytics are added.

Safe responses include record/link IDs, kind/category, date/notes, currency INR, amount as a two-decimal string and amountPaise integer, quantity as a three-decimal string/null, matched quantityUnit, unitPrice string/null, receipt flag, version, archival and timestamps. Owner IDs, request fingerprints, raw database fields and ciphertext are excluded.

## Transactions, concurrency and audit

MongoDB replica-set transactions reuse the existing account-eligibility write fence. Owned farm/parcel/cycle checks and parent write fences serialize against archival; record version CAS and unique owner/request UUID prevent lost updates/duplicate creates. Exact normalized request replay returns the current record and never restores an archived record; conflicting reuse returns PROFIT_CONFLICT. The metadata change and one unique record/version audit row commit together. A failed audit write rolls everything back, including receipt writes and parent touches.

Audit rows retain owner-only before/after safe metadata and an event time/action/version. Receipt bytes/ciphertext and encryption secrets are never copied into audit history. Audit APIs are append-only, but this is not cryptographically tamper-proof/WORM storage and does not prevent privileged database operators from changing data. No financial/audit TTL silently erases history. Retention, legal/accounting requirements, backups and future personal-data deletion/export workflows need deployment review; regulatory compliance is not asserted.

Existing records remain readable if a parent is archived. New edits are blocked when associated parents are archived; own records can still be archived, removing receipt bytes. This is a strict foundation policy, not a financial reversal/double-entry ledger. No payment settlement or reconciliation is performed.

## Private receipts and configuration

Optional `PROFIT_STORAGE_KEY` must be a dedicated high-entropy 32-byte hex key, distinct from JWT/OTP secrets. Generate locally using Node crypto (`randomBytes(32).toString("hex")`), store in the deployment secret manager/server-only local environment and never commit/log it. Empty key disables uploads/downloads while metadata APIs and receipt removal/archival remain usable. Actual environment files are not changed. Back up the key with protected operational controls: blind key rotation/loss makes retained receipts unreadable; no key migration workflow is provided here.

Only canonical base64 JPEG/PNG images <=2 MiB and <=16 million decoded pixels are accepted. Existing reviewed image validation checks signatures, actual decoded format, single-page content and parser warnings; rotate/resize/re-encode to JPEG strips metadata/EXIF and embedded nonpixel material. PDF/SVG/HTML/animated content and arbitrary URLs are unsupported. This is bounded image validation, not a general malware scanning service.

Normalized private bytes are encrypted with existing AES-256-GCM utility and owner+record-bound context, stored in MongoDB with select:false. Only the authenticated owner can retrieve an unarchived receipt, with no-store, nosniff, same-origin resource policy and an attachment filename. Foreign/missing receipt reads return PROFIT_NOT_FOUND; missing/wrong keys fail closed without returning crypto errors. Removal/replacement and archive use version checks and audit transactions; historical audits retain only the receipt flag. Production TLS, database encryption at rest, least-privilege DB access, backup/key management and storage capacity monitoring remain required.

## Errors and verification

Stable errors include VALIDATION_FAILED (400), PROFIT_INVALID_RECEIPT (400), AUTHENTICATION_REQUIRED (401), existing eligibility/CSRF denial (403), PROFIT_NOT_FOUND (404), PROFIT_CONFLICT (409), existing rate limit (429), PROFIT_RECEIPTS_UNAVAILABLE (503), database and transaction availability codes. Existing centralized handling sanitizes unexpected/database errors. No receipt data, notes, authentication secrets or request bodies are added to ordinary logs.

`node --test test/profit.test.ts` from backend covers exact decimal/rounding limits, revenue calculations, mass-assignment/operator rejection, real HTTP authorization and CSRF, actual replica-set concurrent creation/updates, relationships, audit rollback, secure serialization, image validation/EXIF removal, encrypted storage, missing-key denial, private ownership, archived parent behavior and receipt removal. Uses disposable MongoDB and fresh test credentials; no production services or actual secrets. See DEVELOPMENT_PROGRESS.md for actual results and remaining limitations. Step 16.2 is not implemented.
