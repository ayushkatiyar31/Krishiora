# Krishiora · कृषिओरा

Step 16.4 adds the private bilingual [Krishi Profit dashboard](docs/PROFIT_INTERFACE.md) at `/hi/farmer/profit` and `/en/farmer/profit`, using existing financial record, analytics and budget APIs. Run `npm run test:profit --prefix frontend` after a frontend production build for isolated authenticated financial browser verification. Private receipts still require the backend-only `PROFIT_STORAGE_KEY`; unavailable storage fails closed with localized help.


Intelligence for Every Acre.  
सही फसल। सही फैसला। बेहतर कमाई।

Krishiora is a Hindi-first agricultural platform for India. The public homepage includes a bilingual guide to planned services, topic filters and FAQs. Open [Hindi](http://localhost:3000/hi) or [English](http://localhost:3000/en) after starting the frontend. The root remembers your choice and defaults to Hindi. The API exposes probes, [browser authentication](docs/AUTHENTICATION.md) and a separate operator-provisioned [administrator MFA flow](docs/ADMIN_AUTHENTICATION.md). [Login and account pages](docs/FRONTEND_AUTHENTICATION.md) are available in both languages. Active onboarded farmers can view and edit their own profile at /hi/farmer/dashboard or /en/farmer/dashboard. Active onboarded retailers can manage their own shop profile at /hi/retailer/dashboard or /en/retailer/dashboard. Business verification and live SMS are pending. See [product context](docs/PROJECT_CONTEXT.md), [architecture](docs/ARCHITECTURE.md), [database design](docs/DATABASE_DESIGN.md), [internationalization](docs/INTERNATIONALIZATION.md) and [progress](docs/DEVELOPMENT_PROGRESS.md).

Step 16.1 adds [private expense/revenue APIs](docs/PROFIT_API.md) for eligible farmers. Receipts require an optional dedicated server-only `PROFIT_STORAGE_KEY`; without it, financial metadata still works and receipt upload/download fails closed. No financial UI, payments or tax/accounting certification is included.

## Local setup

Step 15.5 adds [repeatable Demand evaluation](docs/DEMAND_EVALUATION.md). Run `npm run eval:demand --prefix backend` for controlled gates plus actual disposable MongoDB/Redis/BullMQ integrations, and `npm run test:demand --prefix frontend` after a frontend production build for authenticated bilingual chart/accessibility verification. [Actual results](docs/DEMAND_EVALUATION_RESULTS.md) keep synthetic metric checks separate from unmeasured live market accuracy. Production forecasting remains disabled.

Step 14.5 adds [repeatable Twin software evaluation](docs/TWIN_EVALUATION.md). Run `npm run eval:twin --prefix backend` with disposable local MongoDB/Redis; it accepts no live/database arguments and exports private ignored reports. Run `npm run test:twin --prefix frontend` after a production frontend build for the separate authenticated bilingual dashboard evaluation. [Actual results](docs/TWIN_EVALUATION_RESULTS.md) distinguish fixture/calculation correctness from unmeasured agricultural accuracy. Production unvalidated simulations remain disabled.

Step 14.4 adds the bilingual [Krishi Twin dashboard](docs/TWIN_INTERFACE.md) at `/hi/farmer/twin` and `/en/farmer/twin`, with explicit permissions, snapshots, condition/source views and private what-if scenarios. Simulation controls remain visible when execution is disabled; no production predictive gate is enabled. After a production frontend build, run `npm run test:twin --prefix frontend` for the real OTP-authenticated disposable-MongoDB browser journey and screenshots.

Step 14.3 adds opt-in non-production [Krishi Twin what-if APIs](docs/TWIN_SIMULATIONS.md) with explicit hypotheses, interval arithmetic, private consented history and production execution hard-disabled. `TWIN_SIMULATIONS_ENABLED=false` is the default; no reviewed predictive model is enabled by credentials or flags. Run `node --test test/twin-simulations.test.ts` from `backend` with the disposable local test infrastructure. No new dependency, secret or frontend feature is required.

Step 14.2 adds [recorded crop stages, bilingual farm conditions and durable synchronization recovery](docs/TWIN_CONDITIONS.md). Use the existing Twin API, MongoDB replica set and Redis/BullMQ configuration. Recorded visual observations require explicit `twin-data-2` consent; legacy grants remain reference-only. Run `node --test --test-concurrency=1 test/twin-conditions.test.ts test/twins.test.ts` from `backend`. No new dependency, secret or live AI capability is enabled.

Step 14.1 adds the protected [Krishi Twin recorded-data APIs](docs/TWINS_API.md): consented farm snapshots, source freshness/missing-data indicators, history and versioned synchronization. Reuse the existing replica-set MongoDB and private Redis/BullMQ configuration; no new dependency or secret is required. From `backend`, run `node --test test/twins.test.ts` against the disposable local test infrastructure. No digital-twin frontend, boundary inference, simulation or prediction is enabled.

Step 12.5 adds [crop-health evaluation and expert-review gates](docs/CROP_HEALTH_EVALUATION.md). Run `npm run eval:crop-health --prefix backend` with disposable local MongoDB infrastructure. Controlled-fixture results are separate from diagnostic accuracy; live evaluation remains disabled. See [actual results](docs/CROP_HEALTH_EVALUATION_RESULTS.md).

Step 12.4 adds the bilingual [crop-health interface](docs/CROP_HEALTH_INTERFACE.md) at `/hi/farmer/crop-health` and `/en/farmer/crop-health`, with private photos, consent, assessment history and cited guidance. It remains discoverable while live AI is disabled. Run its real isolated authenticated browser test with `node --test scripts/crop-health.integration.test.mjs` from `frontend`; no production services or actual credentials are needed.

Step 12.3 adds the protected backend [plant-health guidance API](docs/PLANT_HEALTH_GUIDANCE.md), combining current assessments with permission-reviewed RAG excerpts. Five Hindi/English sections retain uncertainty, source citations and missing-knowledge fallbacks. Live generation remains disabled; there is no new dependency, environment variable or crop-health UI.

Step 7.1 adds [farm and land parcel management](docs/FARMS_API.md) at `/hi/farmer/farms` and `/en/farmer/farms` for ACTIVE, onboarded farmers. Create farms and parcels, edit with version protection, search/filter and archive records. Farm totals use parcel records; bigha stays separate until a verified regional conversion is available. Farm writes and snapshot detail reads require the same replica-set MongoDB infrastructure as onboarding. No new environment variables or dependencies are required.

Step 6.2 adds [farmer profile onboarding](docs/ONBOARDING.md). Profile writes require a MongoDB replica set for atomic activation. Follow the [local replica set instructions](docs/DATABASE_DESIGN.md#farmer-profiles--step-62) when configuring the database. Automated onboarding tests manage their own disposable replica sets.

Use Node.js 24.11+ on the 24.x line and npm 11. Run commands from the repository root. On Windows with PowerShell script restrictions, use `npm.cmd` in place of `npm`.

```sh
npm ci --prefix frontend
npm ci --prefix backend
```

For first-time setup in PowerShell, run `Copy-Item backend/.env.example backend/.env`. On macOS or Linux use `cp backend/.env.example backend/.env`. Keep existing local settings if already configured. The API reads these values from the process environment or backend/.env.

| Required backend variable | Local value | Meaning |
| --- | --- | --- |
| PORT | 4000 | Integer from 1 to 65535 |
| FRONTEND_ORIGIN | http://localhost:3000 | Single HTTP(S) origin without a trailing slash or path |
| MONGODB_URI | mongodb://127.0.0.1:27017/krishiora | MongoDB connection string including the application database name |
| REDIS_URL | redis://127.0.0.1:6379 | Redis 5+ URL for shared provider cache and background jobs; use `rediss://` with TLS in production |
| JWT_ACCESS_SECRET | Generate locally | Independent random 32-byte hex JWT signing key |
| OTP_HMAC_SECRET | Generate separately | Independent random 32-byte hex OTP protection key |
| OPENWEATHER_API_KEY | Optional; obtain from OpenWeather | Server-only One Call API v4 key; weather remains unavailable until configured |
| WEATHER_REQUESTS_PER_HOUR | 60 | Persistent authenticated weather reads per user per hour (1–600) |
| DATA_GOV_IN_API_KEY | Optional; obtain through data.gov.in | Server-only key for the official AGMARKNET daily market-price resource; live feed remains unavailable unless that resource API is enabled |
| MARKET_REQUESTS_PER_HOUR | 60 | Persistent authenticated mandi reads per farmer per hour (1–600) |

Generate each standard key independently with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` in a private terminal. Add both to backend/.env even on upgrades. Production also requires separate `ADMIN_JWT_ACCESS_SECRET` and `ADMIN_MFA_ENCRYPTION_KEY` values; configure these through the secret store and never reuse standard authentication keys. Keep SMS_PROVIDER=disabled. Tests inject mocks and use disposable MongoDB. The normal server refuses OTP delivery until a commercial adapter is added. Set NODE_ENV=production and an HTTPS FRONTEND_ORIGIN for deployment. See the [authentication contract](docs/auth.openapi.json) and [administrator API contract](docs/admin-auth.openapi.json).

Start MongoDB locally or configure an Atlas database and Redis 5+ before starting the API. See [database setup and index requirements](docs/DATABASE_DESIGN.md) and [reliability configuration](docs/RELIABILITY.md). If upgrading an existing backend/.env, add MONGODB_URI and REDIS_URL manually. The server checks MongoDB indexes and Redis/worker readiness before listening. The frontend still works independently.

The frontend runs locally without configuration. Before deployment, set `SITE_ORIGIN` to the actual public origin without a path or trailing slash for canonical, alternate and Open Graph URLs. See frontend/.env.example. Keep local environment files out of Git.

Weather requires an OpenWeather account/API key subscribed to One Call. Add `OPENWEATHER_API_KEY` only to the backend environment; never expose it through frontend variables. The three current/hourly/daily requests on a cache miss each count against the shared daily allowance. OpenWeather currently provides the first 1,000 One Call calls per day at no charge and bills additional calls at the published per-call rate; configure the account's daily cap to control spending. See the current [official API documentation](https://openweathermap.org/api/one-call-4) and [pricing](https://openweathermap.org/price). Farm weather is served at `/{locale}/farmer/weather`.

Mandi reports use the official data.gov.in AGMARKNET resource when enabled and configured with a server-only `DATA_GOV_IN_API_KEY`; see [Mandi API setup and source status](docs/MARKETS_API.md). The official API detail page currently says the resource API does not exist and offers an API request action, while catalog listings still show a Data API. Live connectivity was not verified, so the page displays stored provider data when available and otherwise shows the actual unavailable state. No sample API key or fabricated prices are used. The farmer view is `/{locale}/farmer/mandi`.

## Development

Start one command in each terminal.

```sh
npm run dev --prefix frontend
npm run dev --prefix backend
```

Visit [the page](http://localhost:3000) and [the health endpoint](http://localhost:4000/api/v1/health). Expect HTTP 200 and `{"status":"ok"}`. The [readiness endpoint](http://localhost:4000/api/v1/ready) returns HTTP 200 with `{"status":"ready"}` when MongoDB and its required index are available. It returns 503 if readiness is lost after startup.

### Login and account testing

Open [Hindi login](http://localhost:3000/hi/login) or [English login](http://localhost:3000/en/login). Development defaults to AUTH_API_ORIGIN=http://localhost:4000 and requires the API running with FRONTEND_ORIGIN=http://localhost:3000. Use the same hostname in both origins. Only supply a public origin to frontend configuration. In production leave AUTH_API_ORIGIN empty and route /api/v1 to Express on the same HTTPS origin.

Administrators use `/hi/admin/login` or `/en/admin/login`; there is no public account creation. On a replica-set MongoDB, an authorized operator provisions the initial account with `npm run admin:provision --prefix backend` from an interactive terminal. The one-time authenticator setup URI is shown only in that terminal. Keep it private. Add separate administrator signing and MFA-encryption keys to the backend environment first.

With SMS_PROVIDER=disabled the normal site displays the delivery-unavailable message. To verify successful login, install both projects and put mongod on PATH. Run `npm run build --prefix frontend` followed by `npm run test:auth --prefix frontend`. The harness uses a temporary database, an injected test provider and an isolated browser. No manual OTP or live provider is required.

## Checks and production

Read the [local security audit](docs/SECURITY_AUDIT.md) and [production authentication checklist](docs/PRODUCTION_AUTH_CHECKLIST.md). With mongod on PATH, run `npm run build --prefix backend` and then `npm run test:smoke --prefix backend` to test compiled startup and restart with generated test keys and isolated storage. Check for skips when mongod is unavailable.

See [authorization and protected routes](docs/AUTHORIZATION.md) and [onboarding](docs/ONBOARDING.md). Eligible verified accounts may choose Farmer or Retailer once. Both stay pending at selection. Completing the corresponding profile activates the account. Shops remain unverified. Both profile flows require a transaction-capable database.

Put `mongod` on PATH for the backend integration test. The suite starts its own temporary database on loopback, independent of MONGODB_URI. Without the executable it reports that test as skipped.

See the [design system guide](docs/DESIGN_SYSTEM.md) and [development-only preview](http://localhost:3000/design-system). Frontend tests use Playwright with installed Edge on Windows. On other platforms, run `npx playwright install chromium` from frontend first. Set BROWSER_CHANNEL to override the browser channel. Tests reuse the local development server on port 3000 or launch it automatically.

Step 8.3's deterministic farm alert rules and API are documented in [ALERTS_API.md](docs/ALERTS_API.md). Configure thresholds using the safe placeholders in `backend/.env.example`; alert notices use existing weather and mandi sources and are not official warnings or agricultural advice.

```sh
npm run lint --prefix frontend
npm run typecheck --prefix frontend
npm run check:translations --prefix frontend
npm test --prefix frontend
npm run lint --prefix backend
npm run typecheck --prefix backend
npm test --prefix backend
npm run build --prefix frontend
npm run build --prefix backend
```

After building, run the public page and locale tests against a temporary production server on port 3210. This includes checking that the development preview returns 404. In PowerShell run the following commands.

```powershell
$env:TEST_PRODUCTION = "1"
npm.cmd test --prefix frontend
Remove-Item Env:TEST_PRODUCTION
```

On POSIX shells use `TEST_PRODUCTION=1 npm test --prefix frontend`.

Stop development servers before using the same ports. Run each built application in a separate terminal.

```sh
npm start --prefix frontend
npm start --prefix backend
```

### Shop discovery verification

After building frontend, run `npm run test:shops --prefix frontend` for the real authenticated shop journey against disposable replica-set MongoDB and production Next. Run `node --test test/shop-performance.test.ts` from backend for the 300-shop geospatial fixture. Live map probes require the explicit `VERIFY_LIVE_MAPS=1` opt-in and `npm run test:maps-live --prefix frontend`. See [shop discovery verification](docs/SHOP_DISCOVERY_VERIFICATION.md) for infrastructure, privacy and interpretation of results.

### Krishi Saathi backend foundation

Saathi is disabled by default. See [Saathi API and deployment boundaries](docs/SAATHI_API.md) before enabling server-side OpenAI settings. Configure a dedicated random storage key, explicit external-processing enablement, provider key and compatible model in an ignored environment file or secret manager. Model and storage credentials must never be exposed to the frontend. No frontend assistant is included in Step 11.1.

From backend, run `node --test test/saathi.test.ts` for mock-provider unit tests and real disposable-MongoDB HTTP tests. These tests never contact a live LLM provider. Existing npm lint, typecheck, test and build commands remain the verification gates.

### Agricultural knowledge and RAG

Step 11.2 adds optional source-reviewed indexing and grounded excerpt retrieval. It is disabled by default; no publisher grants or production corpus are seeded. Configure server-only RAG settings and record reuse/AI-processing rights before ingesting documents. See [RAG.md](docs/RAG.md) for ICAR/university/government policy findings, administrator APIs, supported text/PDF formats, embedding/vector configuration and safety limits.

From backend, run `node --test test/rag.test.ts` for controlled fixtures with real disposable MongoDB. After building, run `npm run test:rag:smoke` to verify compiled PDF worker extraction. Atlas deployments additionally use the explicit additive `npm run rag:setup-index` command and must verify index readiness. Neither test command contacts a live embedding or LLM provider.

### Farm-aware Saathi

Step 11.3 adds read-only, consent-scoped record snapshots alongside RAG excerpts. See [FARM_AWARE_SAATHI.md](docs/FARM_AWARE_SAATHI.md) before integrating the context preview or FARM_CONTEXT message topic. Configure SAATHI_CONTEXT_MAX_TOKENS on the server (default 2000). No additional provider or dependency is required; existing Saathi/RAG/weather configuration remains server-only. Run `node --test test/saathi-context.test.ts` from backend for isolated integration tests.

### Krishi Saathi conversations

Saathi is discoverable from public Home/Services and the eligible farmer dashboard/sidebar/mobile navigation even when AI is off. See [visibility, actual-site tests and provider activation](docs/SAATHI_VISIBILITY.md). `npm run test:saathi:visibility --prefix frontend` runs the isolated real-auth discovery journey after frontend build; the optional running-site mode is documented there. No frontend provider-enable flag or client-side secret is required.

Eligible farmers can open /hi/farmer/saathi or /en/farmer/saathi from the dashboard. The interface uses existing server-side AI/RAG configuration and shows unavailable states when providers are disabled. Read [SAATHI_INTERFACE.md](docs/SAATHI_INTERFACE.md) for consent, privacy, Markdown/source controls and deployment limitations. After building the frontend, `npm run test:saathi` runs the isolated real-auth browser journey with mock AI/embedding/SMS providers; it does not call live models.

### Crop health image foundation

Step 12.1 adds protected private image upload/history and a configurable multimodal transport foundation. See [crop health configuration and safety gates](docs/CROP_HEALTH.md) and [API contracts](docs/CROP_HEALTH_API.md). Configure an independent server-only CROP_HEALTH_STORAGE_KEY to permit private uploads; unvalidated live analysis remains hard-disabled even with provider credentials. No image-analysis frontend is included. From backend, `node --test test/crop-health.test.ts` runs synthetic-provider tests with disposable MongoDB; full backend regressions include them.

### Private Saathi response speech

Step 13.5 adds repeatable [voice evaluation](docs/VOICE_EVALUATION.md) and [actual results](docs/VOICE_EVALUATION_RESULTS.md). From backend run `npm run eval:voice`; it uses disposable MongoDB/scripted providers, rejects live mode and exports ignored reports. Frontend `npm run test:voice` verifies actual OTP-authenticated capture/review/playback with synthetic microphone audio. Controlled results do not establish recognition accuracy or pronunciation.

Step 13.4 improves [voice accessibility](docs/VOICE_ACCESSIBILITY.md): discoverable microphone controls, short bilingual instructions, recording indicators, permission/connection guidance, keyboard focus and accessible playback progress. Existing provider/validation gates remain unchanged. `npm run test:voice` also covers interrupted/offline recording and controlled playback failure recovery.

Step 13.3 connects [voice conversations](docs/VOICE_CONVERSATIONS.md) to the existing bilingual Saathi page: bounded microphone capture, transcript correction/confirmation, ordinary explicit submission and eligible private playback. No provider is enabled by the UI. From frontend run `npm run test:voice` after the production build for the actual OTP-authenticated isolated browser journey; `npm test` includes worklet and translation checks. Existing STT/TTS deployment limitations remain.

Step 13.2 adds [protected generation/playback APIs](docs/TTS_API.md), Hindi/English policy speech, speed selection and encrypted short-lived private caching. Unvalidated AI/RAG/personalized responses remain excluded. [Azure provider configuration, consent and release limits](docs/TEXT_TO_SPEECH.md) are explicit; default TTS_PROVIDER=disabled makes no external calls. From backend run `node --test test/tts.test.ts` for controlled-audio/isolated-MongoDB tests. No speech player UI is added.

### Speech-to-text foundation

Step 13.1 adds the protected [speech API](docs/SPEECH_API.md), strict short PCM-WAV validation, temporary encrypted review drafts and explicit confirmation before voice-tagged Saathi submissions. See [configuration/privacy/limits](docs/SPEECH.md). Live recognition remains disabled; no recording UI or external provider is enabled. From backend run `node --test test/speech.test.ts` for controlled-provider/isolated-MongoDB verification.

### Saathi evaluation and safety

From backend, `npm run eval:saathi` runs the versioned Hindi/English evaluation with actual disposable MongoDB and controlled providers. It never loads `.env` or uses production infrastructure. The ignored JSON report includes retrieval/citation/grounding metrics, latency, known/unknown token usage and security case results. The backend regression suite includes this evaluation. See [protocol and expert-review gates](docs/SAATHI_EVALUATION.md) and [actual results](docs/SAATHI_EVALUATION_RESULTS.md). Optional live evaluation requires a separate explicit opt-in and supplied provider configuration; mock results do not establish real-world agronomic accuracy or production readiness.
Step 12.2 adds backend-only [crop symptom assessments](docs/CROP_SYMPTOM_IDENTIFICATION.md): 1–3 private photos, separately consented crop/soil/irrigation/weather context, bilingual structured possible causes, quality feedback, uncertainty, follow-up questions and encrypted history. See [API contracts](docs/CROP_HEALTH_API.md). Live analysis remains disabled; synthetic fixture tests do not demonstrate diagnostic accuracy. New optional bounds: `CROP_HEALTH_MAX_ASSESSMENTS=20`, `CROP_HEALTH_CONTEXT_MAX_TOKENS=1500`. Existing Step 12.1 storage/provider configuration and all authentication restrictions remain. No crop-health frontend is added.
