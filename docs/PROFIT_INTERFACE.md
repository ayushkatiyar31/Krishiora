# Krishi Profit interface — Step 16.4

Private routes: `/hi/farmer/profit` and `/en/farmer/profit`. The public homepage and service guide, farmer dashboard and shared farmer navigation link to these routes. Public links require sign-in and expose no financial summaries.

## Architecture and privacy

`frontend/src/features/profit` separates the workspace, transaction form, budget/scenario forms, shared views and exact INR formatting. Existing DashboardLayout, translated controls, skeletons, errors, empty states and confirmation dialogs are reused. No dependency, collection, backend permission or API contract was added.

Access requires a regular ACTIVE/onboarded FARMER session and `profit:manage:self`. Existing credentialed no-store reads, coordinated session restoration, ownership, CSRF, rate limits and version checks remain authoritative. Private state is memory-only and remounted on identity/locale changes. Financial drafts and receipts are not stored in localStorage/sessionStorage. Changing farms/tabs discards unsaved forms.

Create requests retain a UUID and frozen payload after an uncertain response; explicit retry sends that same payload. Writes are never automatically replayed. Version conflicts require reload. Reloading or deliberately discarding an uncertain form loses its in-memory request identity: check existing records before creating a replacement. Offline financial draft synchronization is unavailable.

## Transactions and receipts

Select an owned active farm with pagination. Create categorized expenses or quantity/unit-price harvest revenue with optional owned parcel/crop/cycle associations. Cycle selection fills its parcel and crop. Search notes; filter dates, kind, category and active/archived state; paginate, edit, inspect audit revisions and confirm archival. Relationships and kind remain immutable; archive/recreate incorrect associations.

Private JPEG/PNG receipts are limited to 2 MB and use existing versioned upload/remove and authenticated download endpoints. Backend normalization and encryption remain authoritative. Blob URLs are revoked after use; no public receipt URLs or PDF/OCR processing exists. The dedicated server-only `PROFIT_STORAGE_KEY` must be configured, stable and backed up as documented in PROFIT_API.md. Without it storage fails closed and localized help is shown.

## Recorded analytics and explicit estimates

Recorded analytics show expenses, revenue, net profit/loss, margins, category comparisons, monthly trends and crop profitability with farm/date filters and pagination. Labelled bars duplicate exact amounts in text; scaled ratios determine geometry without floating-point monetary sums. Separately requested farm totals avoid pagination-truncated summaries. Missing or incompatible area/yield denominators remain unavailable; regional land conversions are never guessed.

Budgets accept explicit crop/season/date and category assumptions, optional assumed yield and price. Creation, editing and archival reuse versioned budget APIs. Details show planned-versus-recorded categories, unplanned actual costs, remaining estimates, break-even and dated historical market references when present. References never autofill assumed prices. Three explicitly entered hypothetical cases can be saved and compared in paginated immutable scenario history. Blank assumptions remain unknown. No future price/yield defaults, guaranteed returns, payment or financial advice is introduced.

INR uses integer/string formatting and Indian grouping, preserving paise and losses above JavaScript's safe integer range. Input remains decimal text for existing exact backend calculations.

## Verification

From `frontend`, run `npm run lint`, `npm run typecheck`, `npm run build`, then `npm run test:profit`. Run the existing production regressions with `$env:TEST_PRODUCTION='1'; npm test`.

`test:profit` starts a fresh disposable loopback MongoDB replica set, real Express and production Next with real HttpOnly-cookie browser sessions, fresh secrets and injected test SMS. It covers transactions, lost-response recovery, private receipts/unavailable storage, audit, analytics, budgets/scenarios, API failure/retry, foreign accounts, anonymous rejection, bilingual discovery and responsive axe checks. Network interruption and temporary API failure are controlled faults, not substitute financial API responses. It never uses a shared database, production credentials or live SMS.

Screenshots/results go to ignored `.local-checks/step164/`. DEVELOPMENT_PROGRESS.md records final counts. Automated checks/emulation do not certify manual screen-reader behavior, real phones, financial completeness or tax compliance. Existing 120 requests/owner/hour limits apply; there is no polling. No live market provider, production receipt key or later step was activated.
