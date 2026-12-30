# Architecture

## Financial dashboard — Step 16.4

Localized private App Router pages compose `features/profit` transaction forms, recorded analytics/charts, budget/scenario forms and exact INR views. Credentialed reads and private receipt downloads reuse session restoration; writes preserve CSRF, versions and explicit idempotency without automatic replay. Identity/locale remounts fence private UI state. Public invitations and farmer navigation link to the authorized workspace. Backend financial models, ownership, limits and APIs remain unchanged. See [PROFIT_INTERFACE.md](PROFIT_INTERFACE.md).

## Budget planning — Step 16.3

profit/budget.model.ts, budget.validation.ts, budget.service.ts and budget.routes.ts separate owner-scoped plans, explicit fixed-decimal assumptions, transactionally saved comparisons/history and protected endpoints. Actuals reuse existing recorded profitability arithmetic; historical mandi context never supplies missing assumptions automatically. Existing profit permissions, CSRF, owner rate limits, eligibility/parent fences and version conflicts remain authoritative. No frontend, predictor activation, dependency or new financial transaction write path is introduced. See BUDGET_PLANNING.md.

## Recorded financial analytics — Step 16.2

profit/analytics.ts separates strict comparison filters, exact BigInt/rational financial calculations and snapshot-isolated owner/active-parent reads. Read-only analytics reuses profit authorization/rate limits; no private receipts/notes or audit mutations enter the calculation. Unknown units, unallocated expenses and zero/missing denominators remain explicit. See PROFIT_ANALYTICS.md.

## Financial management foundation — Step 16.1

modules/profit separates strict fixed-decimal validation, FinancialRecord/FinancialAudit models, transaction/ownership/serialization services and thin protected routes. Read/write APIs reuse normal FARMER sessions, a narrowly scoped profit permission, CSRF, persistent quotas and existing eligibility/parent transaction conventions. Existing bounded image normalization and owner/record-bound AES-GCM encrypt optional private receipts; receipt data stays out of audit snapshots and generic responses. There is no frontend, payment integration, advice or automatic farm/crop mutation. See PROFIT_API.md.

## Demand evaluation — Step 15.5

backend/test/demand-evaluation.ts separates versioned controlled observation/forecast gates and safe result/metric reporting; the opt-in eval:demand CLI runs existing actual isolated market/reliability suites and checks their exit/failure/skip summary. Production model/API gates are unchanged. The authenticated Demand harness additionally checks plotted source coordinates and numeric uncertainty bounds. See DEMAND_EVALUATION.md and DEMAND_EVALUATION_RESULTS.md; controlled software scores do not authorize live predictive release.

## Krishi Demand interface — Step 15.4

Localized private App Router pages compose features/demand's memory-only workspace, reusable date-spaced chart/data-table renderer, typed response views and shared discovery invitation. Existing session-coordinated market/farm reads preserve server auth and planning consent. services/market-contract.ts validates endpoint-specific list/capability/experimental/planning shapes without relaxing historical contracts. Request sequence fencing and identity/locale remounts prevent stale private-result display. No new backend API, provider, permission or production activation is added. See DEMAND_INTERFACE.md.

## Experimental price baselines — Step 15.3

markets/forecast.engine.ts provides fixed statistical baselines, chronological availability-fenced rolling-origin error metrics and explicitly uncalibrated residual ranges. forecast.service.ts separates strict selected-series queries, disabled capabilities and request-consented owner-scoped farm comparisons. config/market-forecast.ts rejects production enablement and is validated through existing auth configuration. Existing market analytics/ingestion supplies context; no causal arrival/soil coefficients, price guarantees, private shared cache or record mutations are introduced. See MARKET_FORECASTING.md for source-vintage and validation limitations.

## Regional descriptive analytics — Step 15.2

markets/analytics.service.ts separates strict bounded query parsing, a deterministic observation-only calculation engine and capped MongoDB reads with optional shared Redis caching/fallback. The existing hourly BullMQ ingestion/retry path supplies canonical records. Protected market routing reuses current FARMER/session/RBAC/quota boundaries. Source/date/variety/grade/unit comparisons, null insufficient-data states and explicit supply-versus-demand separation prevent fabricated completeness or forecasts. See MARKET_ANALYTICS.md.

## Historical market records — Step 15.1

markets/history.service.ts provides bounded recorded-data aggregation over canonical MandiPrice history, preserving comparable units/varieties/grades/source and exposing missing arrivals. Internal validated idempotent imports and the existing Redis/BullMQ infrastructure support a stable hourly provider schedule. No external arrivals source, price prediction or demand inference is enabled. See MARKET_HISTORY.md.

## Twin evaluation and integration verification — Step 14.5

`backend/test/twin-evaluation` provides a versioned controlled condition/simulation dataset, deterministic safe-result gates, arithmetic-corner checks, explicit null field-accuracy metrics and an opt-in CLI that executes the existing isolated Twin lifecycle/outbox/simulation suites. CLI arguments fail closed; subprocess exit/summary/skips are checked and reports are ignored artifacts, not public APIs. The authenticated dashboard harness now verifies real historical condition rendering, source chart values and rejected intervals before submission, with bilingual responsive/accessibility evidence. No runtime model, permission, provider, dependency or production predictive gate changes. See TWIN_EVALUATION.md and TWIN_EVALUATION_RESULTS.md for protocol, actual evidence and expert-release requirements.

## Krishi Twin farmer interface — Step 14.4

`features/twin` separates the account/farm-scoped workspace, source-record views/charts, hypothetical-scenario controls/history, minimal view types/guards and reusable discovery invitation. Localized private App Router pages reuse the existing session store and dashboard layout. `authApi.twin` uses the protected twins API prefix; session-coordinated reads may restore a current authorized session, while consent/sync/scenario writes are not automatically replayed. All backend source, consent, version, expiry, RBAC and production-simulation gates remain authoritative.

The browser renders recorded facts/forecasts/hypothetical outcomes separately, preserves missing-data and safety notices, and never invents boundaries/measurements. State resets across identity/farm/locale/snapshot boundaries and is never persisted in browser storage. Homepage/service-guide/dashboard/sidebar/mobile discovery now lead to the actual Twin route, including honest disabled capability status. Shared mobile navigation scrolls horizontally with active-link focus visibility. See TWIN_INTERFACE.md for workflows, privacy and authenticated test evidence.

## What-if simulation foundation — Step 14.3

`twins/simulation.validation.ts`, `simulation.engine.ts` and `simulation.service.ts` separate strict bounded hypotheses, deterministic interval arithmetic and protected transactional scenario persistence. A selected owned snapshot supplies dated crop/stage/soil/irrigation context and eligible forecasts; missing values/coefficient assumptions remain unknown. No inferred agronomic coefficients, water-to-yield model, recommendations or record mutations are introduced. Production rejects enablement at startup and independently disables execution in the service. Non-production execution defaults off. Existing Twin RBAC/consent/CSRF, MongoDB quotas, source snapshots and background synchronization remain authoritative.

TwinScenario adds owner+request uniqueness, bounded private history/TTL and transactional creation/deletion audit. Source expiry and current Twin consent/account/farm eligibility gate history; consent change/revocation deletes scenarios. No external call, LLM, simulation queue, frontend page or dependency was added. See [equations, APIs, consent and release limitations](TWIN_SIMULATIONS.md).

## Crop lifecycle and farm conditions — Step 14.2

`twins/conditions.ts` is a deterministic bilingual record-review model with evidence references, explicit unknown/stale states, seasonal timelines, farmer-reported stage history, soil/irrigation records, partial provider weather samples and source change summaries. No crop stage is inferred from age and no forecast is counted as observed exposure. `TwinGrowthObservation` is an owned immutable source linked to existing cycles/parcels; rules and record relationships are validated transactionally. Live eligible crop-health codes are revalidated/rendered on demand, require explicit twin-data-2 consent and are never copied into snapshots. Existing reference-only twin-data-1 grants retain their scope.

`TwinSyncIntent` closes the Step 14.1 enqueue gap: head/snapshot/audit/successor intent commit together, while `twins/outbox.ts` leases/distributes due work to the existing BullMQ queue. Startup/15-second recovery backfills existing heads in indexed round-robin pages and retries unacknowledged/unconsumed deliveries with bounded delays/new job generations. Snapshot/version CAS and current consent protect at-least-once dispatch. Aggregate recovery metrics expose no personal payloads. Server shutdown stops recovery before infrastructure cleanup. See [condition rules, APIs, consent and recovery semantics](TWIN_CONDITIONS.md).

## Krishi Twin recorded-data foundation — Step 14.1

`modules/twins` separates strict consent/query validation, MongoDB head/snapshot/audit models, source collection/synchronization and thin protected routes. ACTIVE onboarded FARMER accounts alone receive twins:manage:self. Replica-set transactions reuse farmer eligibility serialization, snapshot reads, parent fencing and optimistic head versions; snapshots and audit events commit together. Latest/history access remains live-authorized with explicit measurement/source freshness, missing fields, unresolved regional units and absent surveyed boundaries. No predictions, recommendations or frontend feature is added.

Weather uses the existing provider/shared cache/breakers only with independent stored consent. Selected crop-health references reuse encrypted image association checks without copying images/results, and source deletion/expiry is checked even for historical reads. Redis stores no private twin snapshot. BullMQ twin.sync retains bounded retries/concurrency/shutdown and a 30-minute successor update after successful sync. Revocation fences pending work and deletes snapshots; configure/regrant requires a current version. Snapshot retention is 30 days, with live expiry checks and additive startup indexes. Step 14.2 replaces the original post-commit enqueue gap with the transactional intent/recovery model described above. See [contracts, privacy, retention and limitations](TWINS_API.md).

## Voice evaluation — Step 13.5

`backend/test/voice-evaluation` adds a versioned synthetic corpus, denominator-aware WER/latency helpers, real authenticated API/disposable-MongoDB runner and report CLI. It verifies transcript correction/confirmation, policy-only response playback, malicious inputs, ownership/consent/quotas and physical TTL removal with a monitor setting confined to disposable infrastructure. No runtime endpoint, provider, permission or dependency is added. The existing real OTP-authenticated browser journey exports minimal completion evidence and waits for actual PCM capture instead of fixed-delay timing. Real ASR/pronunciation/acoustic warning metrics remain null without independently reviewed real speech. See VOICE_EVALUATION.md and VOICE_EVALUATION_RESULTS.md.

## Voice interface accessibility — Step 13.4

The existing voice components add keyboard/focus navigation through voice-focus.ts, short localized instruction/help content, a non-live recording timer, accessible playback progress and explicit focus transitions. Online/offline state remains a client capability: it stops active capture/playback and blocks fresh voice requests without enabling background retries or persistence. Recorder track-ended handling releases partial recordings. The existing server consent/RBAC/provider/response-validation boundaries remain authoritative; no API, permission, provider or dependency is added. See VOICE_ACCESSIBILITY.md.

## Voice-enabled Saathi interface — Step 13.3

The existing Saathi workspace integrates typed and voice questions through `use-chat`, preserving explicit confirmation provenance in frozen message payloads and existing consent/history/citation recovery. `features/saathi/recorder.ts` plus a local bounded AudioWorklet produce mono PCM-WAV without a conversion dependency. `voice.tsx` separates recording/review from policy-only playback and shares capability reads/activity ownership. `services/voice` validates API results over the existing session coordinator; abortable writes are never automatically replayed, and audio uses bounded private downloads and revocable in-memory blob URLs. Recording/playback stop on cancellation/background/unmount, and expiry/selection/source restrictions remain authoritative server-side. No live provider gate, API permission or agricultural safety boundary is relaxed. See VOICE_CONVERSATIONS.md.

## Private response speech — Step 13.2

`modules/tts` separates exact canonical policy eligibility, provider-independent synthesis, the Azure REST adapter, encrypted owner-scoped MongoDB audio cache and protected playback/deletion. Unvalidated AI, RAG and personalized outputs remain ineligible; current server-owned policy messages retain complete uncertainty/expert notices and synthetic-voice disclosure. Language/speed selection never accepts client text or performs AI translation. Existing Saathi session/RBAC/CSRF and independent keys apply. Unique cache reservations, absolute TTL, transactional parent/source fencing, persistent limits and bounded cancellation protect privacy and failure recovery. Conversation deletion cascades cache cleanup; playback rechecks parent/source/session independently of cache lifetime. No live provider is enabled by default. See TEXT_TO_SPEECH.md and TTS_API.md.

## Speech-to-text foundation — Step 13.1

`modules/speech` separates the provider contract, bounded PCM-WAV validation, encrypted short-lived draft model, service and protected routes. Audio stays in temporary memory; MongoDB retains encrypted review text with owner/absolute TTL indexes. Existing Saathi FARMER permission, cookies/CSRF, persistent quotas, independent keys, timeouts/admission and fresh session checks apply. No live speech transport is enabled. Explicit atomic farmer confirmation is separate from assistant submission; optional Saathi speechDraftId provenance checks confirmation/owner/expiry/text at access boundaries while preserving typed questions, context permissions and refusal rules. See SPEECH.md and SPEECH_API.md. Browser voice UI is outside this foundation.

## Crop-health evaluation - Step 12.5

`backend/test/crop-health-evaluation` supplies versioned synthetic scenarios, generated image fixtures, honest denominator/citation/retrieval/latency metrics and an authenticated real-API/disposable-MongoDB runner. The CLI exports a minimal report and blank expert-image review manifest under ignored .local-checks; it rejects live execution. No public evaluator endpoint, production corpus, business model or permission is added. Diagnostic accuracy remains unmeasured without real independently reviewed images. The shared risk guard and RAG read/commit confirmation now recheck tested hazardous content, including legacy passages, while live crop-health/guidance remain disabled. See CROP_HEALTH_EVALUATION.md and CROP_HEALTH_EVALUATION_RESULTS.md.

## Crop-health farmer website - Step 12.4

`features/crop-health` separates the owner-scoped in-memory workspace, request/recovery hook, safe result/source rendering and discovery invitation. Localized App Router pages have private noindex metadata. `services/crop-health` validates API shapes and reuses the existing session coordinator with non-replayed writes; private JPEG reads use authenticated no-store downloads and short-lived blob previews. Explicit crop choice, coded farmer reports, separate consent scopes, history/deletion, source/freshness/uncertainty and disabled-provider statuses preserve the backend safety boundary. Shared components/design tokens, bilingual catalogs and farmer navigation are reused. Reported symptom codes extend the existing encrypted crop-details payload only; provider prompts/permissions/collections remain unchanged. See CROP_HEALTH_INTERFACE.md.

## Plant-health RAG guidance - Step 12.3

`crop-health/guidance.service.ts` links owned current assessments to the existing Saathi RagRuntime/provider seams; `guidance.policy.ts` owns versioned consent, strict extractive output, narrower safety filters and bilingual rendering. The additive guidance endpoint preserves the existing farmer, CSRF, session, source permission and ownership boundaries. Crop/symptom/cause/stage/category descriptors drive crop/topic/language-filtered retrieval; only explicitly authorized current facts reach the model and never embeddings/shared storage. Source citations and assessment eligibility are checked before dispatch and around transactional completion. Responses are ephemeral, bounded and educational rather than prescriptions. Live multimodal and guidance generation remain disabled. No new dependency, collection, index, frontend route or permission is introduced. See PLANT_HEALTH_GUIDANCE.md and CROP_HEALTH_API.md.

## Crop health images - Step 12.1

`modules/crop-health` adds private image upload/history and a replaceable multimodal transport. A separate independently keyed encrypted MongoDB collection stores normalized JPEGs, constrained crop details and accepted enum-only observations; no public file URL, shared embeddings or original uploads are retained. Existing cookie/CSRF/RBAC, farmer transactions, owner scopes, persistent quotas and bounded cancellation are reused. Sharp validates/rotates/re-encodes images and strips metadata. Startup adds indexes and configuration without import-time connections.

Live analysis is hard-disabled regardless of credentials; only injected non-production fixtures can exercise generation. Output permits visible-appearance, quality and limitation codes with deterministic bilingual uncertainty/expert-consultation text, never diagnoses/chemical instructions or record-writing tools. No new frontend page or dependency is included. See [configuration/limits](CROP_HEALTH.md) and [API](CROP_HEALTH_API.md).

## Saathi evaluation and safety verification - Step 11.5

`backend/test/saathi-evaluation` contains a versioned bilingual gold dataset, explicit metric calculations, authenticated HTTP runner and opt-in CLI. It reuses the existing Express/provider seams and disposable replica-set MongoDB; it adds no runtime dependency, collection, endpoint or business permission. Controlled providers are the default. Optional live evaluation requires separate explicit authorization plus validated provider configuration and uses synthetic data only. See [evaluation protocol](SAATHI_EVALUATION.md) and [actual results](SAATHI_EVALUATION_RESULTS.md).

Safety screening now also covers tested Hindi instruction overrides and imperative crop instructions across input, output and general corpus classification. Conversation consent/lease eligibility is rechecked before processing and before RAG model dispatch; completion fencing remains transactional. Known valid record dates are preserved without relaxing free-form privacy filtering. These controls reduce confirmed failures; they do not constitute an agricultural safety or prompt-injection certification. Existing restricted capabilities and disabled-by-default provider configuration remain unchanged.

## Farm overview and insights · Step 7.5

The farms router mounts `/insights` before its dynamic farm ID route. The existing regular farmer session, completed onboarding and farm permission guard apply. `modules/farms/insights.ts` validates only farm and season filters, selects owned active farm and parcel IDs, then runs bounded crop, activity and parcel-record aggregations. It does not load attachments or expose owner IDs. Regional areas and harvest units remain separate when no verified conversion is available. The localized Next.js insights page reuses the session store and dashboard layout. The farmer dashboard reads the same endpoint for a concise real-data summary.

## Weather intelligence · Step 8.1

The farms router exposes `GET /{farmId}/weather` behind the same regular-session, completed-onboarding and live farm-permission checks as farm records. Its handler validates the farm identifier and locale, enforces the persistent per-user weather read limit, and delegates ownership-scoped location lookup and forecast orchestration to `modules/farms/weather.ts`. A replaceable provider interface isolates the OpenWeather One Call v4 adapter. The API key is read only on the backend. Current, hourly and daily requests have seven-second abort timeouts; the service coalesces concurrent reads per rounded coordinate/language, caches successful responses for ten minutes, caches geocoding for one day, and can serve a previous response as explicitly stale after a provider outage. The cache is process-local. Farm GPS is preferred; otherwise only the owner's saved village/district/state is geocoded. No coordinates are accepted from the browser. Location accuracy, source, provider observation time and data freshness accompany returned data.

The localized `/{locale}/farmer/weather` client uses the authenticated farm client and shared dashboard shell. The dashboard shows a small forecast summary and a working weather link. Neither page derives or predicts weather. Missing fields remain unavailable. No weather collection or new dependency is introduced. See [Farm API weather contract](FARMS_API.md).

## Mandi market reports · Step 8.2

`modules/markets` separates the replaceable provider contract, official data.gov.in AGMARKNET adapter, normalized Mongoose persistence, query/filter service and authenticated routes. Startup provisions indexes additively. Existing regular-farmer authentication and permission guards protect reads; published market observations are globally shared, not user-owned. A deterministic source-record key makes ingestion idempotent. Batches ingest on demand; bounded process-local caching and in-flight deduplication reduce repeated upstream reads. Provider outages return stored records with an explicit stale flag or a stable error. There are no client ingestion/write routes.

The current official API detail page says this resource API does not exist and offers an API request action, despite catalog/search entries that still advertise a Data API. `DATA_GOV_IN_API_KEY` is optional, and the provider fails closed if unavailable. Live access requires operator verification. The localized `/{locale}/farmer/mandi` page uses the authenticated client, farmer location and registered crop names. See [market API and source limitations](MARKETS_API.md).

## Crop cycles · Step 7.3

The farms router registers crop routes before dynamic farm IDs and reuses the existing regular-session, farm permission, CSRF and transaction boundaries. Crop validation checks lifecycle, date and area rules. The farm repository checks the same capacity rules on parcel edits and prevents archiving active cultivation. The bilingual farmer crops page shares the dashboard shell, farm session client, reauthentication prompt and localized controls. Farm details and the farmer dashboard use scoped summary reads. See [API](FARMS_API.md) and [database design](DATABASE_DESIGN.md).

## Parcel soil and irrigation · Step 7.2

The farm router mounts parcel records behind its existing session, CSRF, owner and quota controls. It defers body parsing until after authentication so only soil writes receive the larger upload allowance. The records model, validation and transactional handlers live in the farms module. The bilingual parcel disclosure loads history and irrigation on demand through the session store. No card is loaded until requested. See [contracts](FARMS_API.md) and [storage](DATABASE_DESIGN.md).

## Farm and land parcels · Step 7.1

The farms module separates Mongoose models, strict request parsing, transactional persistence/area calculation, and thin browser API routes. User → Farm → LandParcel uses immutable references and owner-scoped queries. Collections share the managed connection; startup creates additive indexes before readiness. Replica-set transactions serialize account eligibility, versioned parent changes and parcel writes. Reads of farm details use a snapshot so the parent version, parcel list and totals agree. Archival preserves records and prevents edits. No regional area conversion is guessed.

Frontend `features/farms` holds list/detail workflows, reusable farm/parcel forms, types and the live dashboard summary. Localized App Router pages reuse DashboardLayout and RequireAccess. The existing authenticated HTTP client/session coordinator owns credentialed requests; no token storage or new dependencies are introduced. Search/status/page are URL-backed. Data stays in memory, keyed by the current identity. The permission registry grants farm management only to ACTIVE, verified, onboarded sole FARMER accounts. APIs additionally require regular session scope; newly activated onboarding sessions must sign in again. The UI provides that action without silently upgrading sessions. See [Farm API contracts](FARMS_API.md).

## Administrator authentication and dashboard · Step 9.1

The localized administrator login and dashboard live at `/{locale}/admin/login` and `/{locale}/admin/dashboard`. The dashboard is rendered by the browser only after `GET /api/v1/admin-auth/me` validates a dedicated administrator JWT, live `AdminSession`, active sole-ADMIN account and enabled `AdminCredential`. It never reads ordinary SMS session state or accepts URL/header role hints. Management and analytics cards remain upcoming and contain no fabricated data.

Ordinary authentication remains in `modules/auth`. Privileged authentication is isolated in `modules/admin`: operator-only CLI provisioning, scrypt password hashes, encrypted TOTP seed, one-time 6-digit TOTP, its own JWT audience/signing key, host-only `kr_admin_access` and `kr_admin_refresh` cookies, fixed-expiry rotating sessions, account/IP limits and actor/IP-digest audit records. The admin access cookie cannot satisfy the standard `/auth` middleware; the normal SMS flow still excludes ADMIN and mixed roles.

The first account is created with `npm run admin:provision --prefix backend` from an interactive operator terminal and can be re-secured through `npm run admin:reset --prefix backend`. These commands require backend environment secrets and a transaction-capable MongoDB. They print an `otpauth://` setup URI once for secure handoff; no public registration, HTTP bootstrap secret or credentials in shell arguments exists. Read [administrator authentication](ADMIN_AUTHENTICATION.md), [authorization](AUTHORIZATION.md) and [admin API OpenAPI](admin-auth.openapi.json) before operating it.

The authenticated dashboard lists only the administrator's live privileged sessions, supports individual and all-session revocation, and permits password change with the current password and a fresh TOTP. Password change atomically updates the credential, consumes the TOTP step, revokes sessions and writes audit data. Admin UI catalogs are UTF-8 Hindi and English. Tests cover actual login, session cookies, MFA replay, refresh-token replay, revocation, role isolation and provisioning against disposable replica-set MongoDB; see the Step 9.1 verification entry.

## Retailer dashboard

The localized /{locale}/retailer/dashboard route uses the shared DashboardLayout, profile loading hook and session store. Public page metadata contains no shop data. Login and completed onboarding lead to the dashboard for a phone-verified ACTIVE account with completed onboarding, RETAILER as its sole role and retailer-profile:read:self. The existing onboarding session may use its live self-profile grants. No session upgrade or commerce grant occurs.

The browser loads GET /api/v1/onboarding/retailer after checking identity. Express independently authorizes the session and scopes the lookup to its owner. The ?edit=1 view requires retailer-profile:update:self and reuses the onboarding validator. The editor builds an allowlisted replacement from form fields and the original version. PUT uses the existing CSRF protection and transactional version check. Successful writes revalidate identity across tabs. See [onboarding](ONBOARDING.md) and [OpenAPI](auth.openapi.json).

## Farmer dashboard · Step 6.4

The localized Next.js page at `/{locale}/farmer/dashboard` supplies public labels and module descriptions. The private view mounts after the session store restores `GET /api/v1/auth/me`. The login and role flows share the destination resolver. Farmer activation rechecks the identity before redirecting. The account page remains available for session management.

The dashboard requires a verified ACTIVE identity with completed onboarding, FARMER as its only role and the self-read permission. A newly activated farmer may still hold an onboarding session. The API's live self-profile grants apply without expanding that session's business permissions. Express checks ownership and permissions independently of page navigation.

- `GET /api/v1/onboarding/farmer` supplies the current farmer's profile, optional farm summary and edit version. The UI shows retry or missing-profile feedback when the read fails. Profile data stays in component memory keyed by user ID.
- `?edit=1` reuses the farmer review form and requires the self-update permission. `PUT /api/v1/onboarding/farmer` sends a full versioned replacement with the existing CSRF header. Conflicts require reloading and reviewing the latest profile. Writes are never silently retried. See [OpenAPI](auth.openapi.json).
- The shared dashboard layout places section links in a desktop sidebar or mobile bottom bar. The existing public service registry feeds nine informational disclosures. Weather is available through Step 8.1; market prices and notifications still have no data feeds.

The responsive Next.js client and Express REST service have separate npm lockfiles and build independently. Keep business logic in a modular monolith within the API. Introduce modules as their development steps arrive. Public homepage content remains available independently of optional account checks.

## Frontend

Under frontend/src, app owns App Router layouts, metadata and pages. Public pages live under app/[locale]. The Next.js proxy redirects the root to the saved language or Hindi, accepts legacy language links and passes the explicit locale to next-intl. Public pages share the server-rendered components and route map under features/home. The locale root, /services, /farmers, /retailers and /about use explicit App Router pages. The (public) route group shares a header, footer, skip link and motion-aware template. PublicLink follows the current pathname and sets aria-current. Each page supplies localized metadata on the server. The homepage links three highlights to filtered service views. Only Services renders the full catalog. The two audience pages share a benefits and profile checklist component. About owns the workflow, principles and FAQ. Authentication, onboarding and dashboards remain outside the public layout. Prefetching is disabled on these links to conserve bandwidth. Native details elements handle FAQ disclosure and the mobile menu, with a small client component for dismissal.

Fontsource serves variable fonts locally. CSS unicode ranges let browsers request the scripts they need. styles/globals.css and styles/system.css define Tailwind theme variables and base accessibility rules. Use semantic tokens in components.

config/messages.ts assembles UTF-8 catalogs from frontend/messages. The root layout gets the document language from the next-intl request configuration. See [internationalization](INTERNATIONALIZATION.md) for navigation helpers, cookie handling, metadata, formatters and future service boundaries.

Keep reusable controls in components/ui and domain-specific components in features. Reserve hooks for shared React hooks, lib for framework-independent helpers, services for REST clients and types for shared contracts. Git omits empty directories. Create them on first use in a new clone.

### Shared UI

Follow [the design system](DESIGN_SYSTEM.md) for all future pages. The original SVG mark lives in components/brand.tsx. Product layouts use components/shared.tsx and compose the controls in components/ui. components.json configures shadcn/ui for Tailwind 4. The locally adapted button uses class-variance-authority and the shared cn helper. Radix handles complex focus and keyboard behavior. Native controls cover basic input. Keep client interactivity in small boundaries and avoid importing the showcase into public pages.

The design-system route checks the server environment and calls notFound outside development. Examples are local, independent of the API and isolated from the root page. Playwright checks both preview behavior and production exclusion.

### Browser authentication · Step 5.3

The root layout validates the public API origin and supplies a per-document session store. Localized login and account pages compose existing controls in features/auth. The client in services/auth owns the credentialed API requests. Web Locks serialize refresh, verification and logout across tabs. Only the backend determines current identity and eligibility. See [frontend authentication](FRONTEND_AUTHENTICATION.md).

## Backend

### Krishi Saathi foundation — Step 11.1

`modules/saathi` separates strict request validation, provider-neutral types, centralized versioned prompts, bilingual safety policy, encrypted persistence, transactional repository operations, generation orchestration and thin protected routes. `config/saathi.ts` validates optional server-only provider/storage settings. `server.ts` selects an optional OpenAI Responses adapter and injects it into `createApp`; no model or database call occurs on import. Test providers/transports are injectable and production rejects providers marked as tests. The default is disabled, with no hardcoded model or key. No LLM SDK, RAG framework, voice/image library or extra runtime dependency is introduced.

The narrow `saathi:use:self` grant applies only to eligible farmers; regular session scope and live authorization are independently enforced by the router. Service calls additionally recheck the session before committing and transactionally recheck account eligibility. Conversations are owner-scoped, TTL-limited and text-encrypted using a dedicated AES-256-GCM key. Unique owner/request IDs provide idempotency; per-conversation leases and fencing serialize concurrent writes without holding a database transaction across an external request. Reply storage and successful token-accounting status commit together. Owner deletion fences in-flight replies. Provider-reported token counts remain separate from unknown usage after network/timeouts; there is no inferred billing.

The service sends only explicitly consented, redacted message/history text and policy prompts, never account/farm/location records or tools. Its restricted educational scope, bilingual deterministic safety responses, strict model schema, independent output rejection and unverified labels support the project's expert-review boundary. These controls are defense in depth and do not prove factual truth or complete prompt-injection resistance. High-risk recommendations remain unavailable. No Saathi frontend is introduced. See [SAATHI_API.md](SAATHI_API.md) for contracts, deployment gates, privacy, retention, provider documentation and limitations.

The existing shop router now mounts specifically at `/api/v1/shops` rather than applying its middleware to all `/api/v1` traffic. Existing shop URLs are unchanged. This prevents its 4kb parser from rejecting valid Hindi Saathi messages before the Saathi router's authenticated 8kb parser runs.

Under backend/src, server.ts validates configuration via config/env.ts and opens the single managed Mongoose connection before listening. config/database.ts creates or checks the unique phone index, monitors connectivity and bounds readiness probes. SIGINT and SIGTERM stop new connections, allow ten seconds for active HTTP requests and disconnect MongoDB. app.ts exposes a factory with an injectable readiness probe. Imports do not initiate database connections. Node runs erasable TypeScript in development and tests. TypeScript rewrites relative imports to JavaScript for production.

middleware logs method, status and elapsed time only. CORS specifies one browser origin. It provides no authentication. JSON bodies are limited to 100 KB. routes mounts versioned liveness and readiness checks, followed by JSON 404 and error handlers. Health indicates process availability only. Readiness also requires a live database and the unique index.

The internal users module exposes pending creation and lookup by phone or ID through a service. Validation accepts only allowed fields and scalar lookup values. The repository checks readiness and maps storage errors to stable codes. The Mongoose schema defaults to an unverified pending account with no roles. No user routes exist. See [database design](DATABASE_DESIGN.md).

Keep business capabilities in modules with explicit interfaces. Reserve utils for domain-neutral helpers and types for shared API types. Keep infrastructure access inside backend adapters.

### Authentication · Step 5.2

Server startup validates auth configuration and provisions auth indexes through the shared connection. The auth router restricts POST origins and headers, sets no-store, limits JSON to 4 KB and requires database readiness. Credentialed CORS covers the configured frontend origin. Express trusts only explicitly configured proxy addresses.

Under modules/auth, routes adapt HTTP and cookies, validation delegates phone normalization to users, and OTP and session services coordinate their respective repositories. Security helpers handle tokens, counters and audit events. The SMS interface permits explicit test injection only. The users repository guards verification metadata updates against concurrent changes. Protected handlers read the live account and session before using the typed request identity. See [authentication](AUTHENTICATION.md) for scope, rotation, failure handling and the client contract.

### Authorization · Step 5.4

modules/authorization/policy.ts defines the static registry, SMS eligibility and role grants. middleware/authorization.ts composes verified account, lifecycle, role, permission and resource checks after requireAuth. The API returns effective self permissions to the frontend guard without disclosing internal policies. See [authorization](AUTHORIZATION.md) for the integration sequence and trust boundaries.

## Onboarding

The onboarding router reuses the auth browser transport, database readiness gate and session middleware. The authorization registry supplies the temporary selection grant. The service delegates the conditional role write to the existing users repository. The localized role picker consumes the shared session store. See [onboarding](ONBOARDING.md) for the transition and API.

The profile repositories share a transaction helper to synchronize User with either FarmerProfile or RetailerProfile. The latter owns the independent business verification status. Each profile has a unique owner and a version for concurrent updates. The localized picker and profile forms share a layout, identity refresh and cross-tab notifications. Profile completion updates account state without widening the current session scope.

## Future boundaries

### Shared reliability services · Step 8.4

`config/redis.ts` owns the startup-only Redis connection, shared JSON cache, queue and worker lifecycle. `config/circuit-breaker.ts` coordinates weather and mandi provider breaker state through Redis scripts. Weather, market and alert services accept these dependencies for independent tests; no process connects merely by importing `app.ts`. BullMQ retries market refresh recovery and alert refresh jobs with bounded attempts and stable IDs. The server readiness probe includes Redis and queue health while `/api/v1/health` remains a process liveness probe. MongoDB continues to own durable domain data and authentication quotas. See [RELIABILITY.md](RELIABILITY.md).

Step 7.4 keeps farming activities in the farms module. The activity router shares regular farmer authentication, authorization, write limits and transactions. Type labels live in a seeded bilingual catalog; photos use the existing private image validation. The localized activity workspace and dashboard summary use the existing credentialed farm client and shared dashboard shell.

The [Step 5.5 review](SECURITY_AUDIT.md) covers transport, session coordination and release checks. Next.js and Express both set framing, content-type and referrer policies. Next.js restricts frame ancestors, base URLs and object content without changing script loading. The JSON API disallows resource loading. Configure HTTPS, HSTS and trusted forwarding at the production ingress and verify final headers there.

- Keep persistence behind module repositories. Atlas Vector Search remains a future retrieval integration. Step 8.4 adds Redis for shared external-data caches and BullMQ for provider refresh/recovery jobs; see [reliability](RELIABILITY.md).
- Isolate LangChain and LangGraph on the server. Require expert review for high-risk advice before delivery.
- Keep storage credentials on the server for Cloudinary or S3-compatible storage.
- Add TanStack Query for server data, Zustand for shared client state and Leaflet with OpenStreetMap for maps only when needed.
- Require authorization and appropriate session scope before private workflows. Privileged authentication and commercial SMS remain separate work.

### Farm alerts Â· Step 8.3

`modules/alerts` contains a deterministic rules layer, persistence model, scoped generation/query service and authenticated routes. It consumes the existing farm, crop, activity, weather and mandi modules; it does not own or fabricate source observations. Existing farmer `farms:manage:self` permission, regular session, completed onboarding and database readiness guards apply. Forecast and mandi freshness gates suppress low-confidence notices. Unique stable dedupe keys plus the MongoDB unique index make repeated generation idempotent; read state is a single owner-filtered atomic update. See [alert API](ALERTS_API.md) for rules, freshness and limits.

The localized alert centre lives in `features/alerts`; it uses the existing dashboard shell and auth session client. Server rule codes remain independent from `alerts` Hindi/English catalog strings. Platform notices are always labeled as non-official. The dashboard unread indicator is sourced from the protected API.

## Nearby verified shop discovery - Step 10.1

`modules/onboarding/shop-discovery.routes.ts` exposes a farmer-only read route using the existing live auth identity and a narrowly registered discovery permission. A bounded `$geoNear` query on `RetailerShop.location` filters public visibility and optional service category, then requires VERIFIED retailer profile and verification workflow records plus an ACTIVE, onboarded, phone-verified sole RETAILER account. It projects allowlisted business fields and uses a facet for pagination/count. Caller coordinates and returned distances are coarsened, and raw retailer coordinates and private/personal information are excluded from discovery responses. Persistent per-farmer rate limits reuse the existing MongoDB auth counter.

The owner-only shop API supports validated GeoJSON coordinates with version checks. Changing coordinates hides the shop until its owner explicitly republishes through existing visibility controls. Startup creates the additive 2dsphere index. No geocoder, external API or commerce operation is introduced. See [SHOP_DISCOVERY_API.md](SHOP_DISCOVERY_API.md).

## Nearby shop website - Step 10.2

`features/shops` renders the localized farmer discovery page within the shared dashboard shell. The existing session service calls the farmer-only nearby API with credentialed cookies and no token exposure to JavaScript. A farmer can select an active registered farm with coordinates, grant browser geolocation on demand, or enter bounded coordinates manually. Search radius, service category and page are client state; each query is authorized and rate-limited by the backend. Public cards render only the discovery API's allowlisted fields. The retailer management page uses the existing owner-only, versioned shop-location API and explains that a location change hides the listing until publication is enabled again. Hindi and English strings live in the shops catalog; the existing translation checker validates key and ICU parity.

## Shop details and mapping - Step 10.3

The existing shop discovery router also serves an allowlisted detail response after checking the same live publication, business verification and account eligibility boundaries. Details expose published shop coordinates only to authorized farmers, without requesting farmer location. The localized detail route and reusable LocationMap component use the existing session client and dashboard shell. Leaflet is imported on explicit map activation; Photon address search is submitted explicitly without credentials or GPS bias. Retailer point selection uses the existing versioned owner location write and publication reset. Provider URLs are configurable frontend public settings; no keys are required. See SHOP_DISCOVERY_API.md for policies, fallback behavior and privacy boundaries.

## Agricultural knowledge base and RAG - Step 11.2

modules/rag separates source/document validation, bounded extraction, a PDF worker, versioned MongoDB persistence, indexing, embeddings, vector adapters, query/ranking/context construction and administrator routes. config/rag.ts keeps embeddings and vector-search settings server-side; disabled is the default. The existing startup connection creates additive source/head/version/chunk indexes. A single new runtime dependency, PDF.js, parses text/PDF uploads; it runs in a worker with time, page/text and heap limits. Raw files are not retained. No crawler or OCR is introduced.

The existing separately authenticated administrator boundary owns source permission reviews and document ingestion; ordinary farmers cannot mutate the corpus. Source reviews and individual documents record rights attestations, authority, review expiry and original publication dates or explicit unknown values. Content, file and metadata hashes prevent repeated current indexing. Per-document leases fence concurrent indexers, and transactions publish complete immutable versions through an active head. Retained historical/staged chunks are never sufficient for retrieval: head, version, source approval/version, safety and expiry all have to match. Source renewal requires reindexing.

EmbeddingProvider supports bounded, cancellable multilingual embedding batches. MongoExactVectors provides a real small-corpus implementation on the existing MongoDB with a capacity guard; AtlasVectors supplies optional native vectorSearch and metadata filters. Every adapter is followed by the same rights/version revalidation. Ranking combines semantic relevance with modest lexical/authority boosts. The model sees only bounded source passages as untrusted data, cannot select tools or fabricate metadata, and can return only exact excerpt selections or abstain. Citations are resolved by the server. The grounded reply and source/head eligibility guards share the existing Saathi message transaction. Withdrawn/stale citations cannot be replayed or forwarded as ordinary chat history; conversation reads hide unavailable excerpts. This is provenance validation, not expert approval or proof of factual adequacy.

Saathi adds the AGRICULTURAL_KNOWLEDGE topic and protected /knowledge/search while preserving its existing informational modes, ownership, cookie/session controls, limits, encrypted history and provider interface. All high-risk recommendations remain unavailable. Search can retrieve across Hindi/English through the selected embedding model, but final excerpts require source material in the requested language; translation is not invented. Source licensing, live provider quality and production Atlas behavior require deployment verification. See [RAG.md](RAG.md) for contracts, source-policy evidence, configuration and actual verification limits.

## Farm-aware Saathi - Step 11.3

modules/saathi/context adds purpose-scoped, consent-versioned selection across existing profile, farm/parcel, crop, soil, irrigation, activity, weather, mandi and alert sources. The owner/session/RBAC boundary remains the existing sole regular FARMER permission. Explicit scope IDs traverse ownership; ambiguous farms require selection. Query-time projections, row caps, age limits and source-expiry checks bound context. Farm data is never added to shared knowledge embeddings. The LLM receives minimized fact text with public RAG passages only to select validated source excerpts; server rendering supplies the recorded facts and uncertainty. Snapshot revisions/ownership are rechecked on completion, replay and history reads, without business-record writes. No new dependency, collection, permission or UI is introduced. See FARM_AWARE_SAATHI.md for request contracts, privacy/consent, configured byte/token bounds, freshness policy and snapshot limitations.

## Conversational Saathi website - Step 11.4

features/saathi supplies the localized farmer chat workspace, an in-memory request/consent state controller and safe response/source rendering. services/saathi validates API results and reuses the credentialed auth client/session store; reads can restore sessions while writes never automatically replay after refresh. Conversation language is immutable, scope consent is per question, and pending request UUIDs support safe lost-response recovery. Transcript state is not persisted in browser storage. The dashboard links to the protected page; existing RBAC and all backend contracts remain unchanged. Markdown allows inert formatting while sources are separate HTTPS citations. See SAATHI_INTERFACE.md for accessibility, privacy, retries and verification.
# Crop symptom assessment extension — Step 12.2

`modules/crop-health/assessment.*` adds strict request contracts, a separate encrypted assessment collection, code-based safety policy/server bilingual rendering, a replaceable multimodal provider and orchestration. Existing private image, authorization, rate-limiting, transaction and encryption modules are reused. The native adapter uses the shared bounded response parser; actual external dispatch remains disabled. Only injected nonproduction fixtures generate findings. Existing single-image APIs are preserved.

The read-only Saathi context selector supplies only explicitly consented, scoped CROPS/SOIL/IRRIGATION/WEATHER facts within a separate budget. Ownership, active parents/cycle compatibility, original units/dates, gaps and five-minute-or-shorter snapshot expiry remain authoritative. Farm/parcel scope is required for relevant selection rather than attaching unrelated farm-wide records. No shared knowledge embedding or private-data indexing occurs. Session/source/context checks before dispatch, commit and replay plus unique request/in-flight evidence indexes and owner transactions fence concurrent/revoked results. Source deletion cascades derived findings; models never mutate farm records. No UI route, dependency, permission or automatic retry was introduced. See CROP_SYMPTOM_IDENTIFICATION.md for release gates and CROP_HEALTH_API.md for contracts.
