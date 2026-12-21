# Krishi Saathi discovery and local configuration

## Entry points and access

Both `/hi/farmer/saathi` and `/en/farmer/saathi` remain protected by the existing regular-session, ACTIVE, verified, onboarded sole FARMER permission. Public homepages and Services now offer a direct localized entry with sign-in/configuration/safety disclosure. Saathi is no longer labeled upcoming on Services; the other eight module entries retain their upcoming status. Anonymous visitors follow the existing login flow; after login the farmer dashboard prominently offers Saathi. Retailer and privileged access restrictions are unchanged.

The farmer dashboard presents a reusable assistant card before the farm/weather/market summaries. It reads the authenticated `/api/v1/saathi/capabilities` endpoint and distinguishes checking, configured AI, record-only, disabled and status-fetch failure. Failure never removes the card or its link. Existing dashboard quick actions and module links remain functional.

The shared authenticated dashboard layout adds Saathi for eligible farmers across farm-related pages, without depending on an AI provider flag. On the main dashboard it replaces the Services anchor in the five-slot navigation; Services remain accessible in the dashboard section below. The same navigation becomes the desktop sidebar or mobile bottom bar. An existing Saathi entry is reused rather than duplicated, and the shared frame supplies active-route/focus behavior. Retailer navigation receives no farmer link.

When both AI and record storage are unavailable, chat initialization shows the localized disabled status without requesting the intentionally unavailable history endpoint. It does not create a conversation or enable generation. Record-only mode and live-provider errors retain existing consent, retry and security requirements. The capability flag describes server configuration, not an upstream health test or expert validation.

## Actual local environment findings

On 21 December 2026, `http://localhost:3000/hi` responded, while the default backend `http://localhost:4000/api/v1/health` was unreachable. No `frontend/.env` exists, so development defaults to that backend origin. A masked review of backend `.env` found `SAATHI_PROVIDER=disabled`, no storage key/model/LLM key, external processing disabled, RAG disabled and no embedding key. Credentials, database connection strings and secret values were not printed, used or changed.

Visibility is not controlled by a hidden frontend feature flag. Public invitations are unconditional; private navigation requires existing farmer eligibility; generation availability comes from the protected capability API. Starting a frontend alone cannot restore account/API connectivity. The normal configured backend was not started against repository database credentials. Tests temporarily used fresh isolated infrastructure and removed it afterward; the normal backend still needs an operator-reviewed development database and authentication configuration before ordinary account access will work.

## Activate real responses safely

1. Configure the existing backend against a reviewed, transaction-capable development/production MongoDB deployment and independent fresh authentication secrets, following [database setup](DATABASE_DESIGN.md) and [authentication](AUTHENTICATION.md). Verify `/api/v1/health` and `/api/v1/ready`. Use the existing authorized SMS mechanism; test SMS remains injectable only in tests and is not a production delivery provider.
2. In backend secret management or an ignored backend environment file, configure `SAATHI_STORAGE_KEY` with **32 independently generated random bytes encoded as 64 hex characters**. Keep it separate from JWT/OTP/admin keys. Preserve it securely for existing encrypted history; replacing it without a migration makes prior history unreadable.
3. For actual LLM responses set `SAATHI_PROVIDER=openai`, `SAATHI_OPENAI_API_KEY` to an authorized server-side credential, `SAATHI_MODEL` to an operator-selected compatible structured-output model, and `SAATHI_EXTERNAL_PROCESSING_ENABLED=true` only after provider/privacy approval. Defaults, key validation, timeouts, quotas and retention remain in `backend/.env.example` and [Saathi API](SAATHI_API.md). Restart the backend after configuration. No key belongs in a `NEXT_PUBLIC_*` variable or browser storage.
4. For citation-based RAG additionally configure `RAG_ENABLED=true`, `RAG_EMBEDDING_PROVIDER=openai`, the server-only embedding key/model, correct embedding dimensions, external-processing enablement and the existing supported vector provider. Approve source reuse/AI-processing rights and index expert-reviewed material through existing authorized workflows. An enabled embedding provider without a permitted corpus does not produce supported knowledge. See [RAG](RAG.md).
5. For local frontend development, `AUTH_API_ORIGIN=http://localhost:4000` and backend `FRONTEND_ORIGIN=http://localhost:3000` must match the actual origins. A production same-origin deployment should leave `AUTH_API_ORIGIN` empty and explicitly proxy `/api/v1/*` to Express; Next currently has no automatic API proxy. Cross-origin deployments need the explicit trusted frontend origin and credentialed cookie/CORS configuration. No wildcard origins or client-side credentials are introduced.
6. Start/restart the existing backend/frontend only after reviewing their configuration. Sign in as an eligible farmer and inspect the capability response and a consented request. Keep existing expert-review, source, privacy and deployment gates; visibility does not authorize safety-sensitive advice. Live LLM/embedding quality and real SMS delivery were not verified here.

## Verification and screenshots

`npm run test:saathi:visibility` from frontend runs a fresh production Next server, actual Express endpoints, disposable replica-set MongoDB, fresh secrets and real OTP/session/onboarding flows using an injected test SMS provider. It verifies disabled, record-only and configured controlled-provider modes in both languages. No auth endpoint, response token or OTP bypass is introduced; there are no internal API response mocks in this journey. The test model is an in-process fixture, never a live-provider claim.

To test the already running local development site, use PowerShell:

```powershell
$env:VERIFY_RUNNING_SAATHI = '1'
npm.cmd run test:saathi:visibility
Remove-Item Env:VERIFY_RUNNING_SAATHI
```

This mode requires the existing frontend on localhost:3000 and refuses to replace an already responding backend on localhost:4000. It temporarily starts only a loopback test backend at that unused port and removes it and its disposable database afterward. It never reads repository `.env`, production MongoDB/Redis URLs, real provider keys or existing browser profiles. Do not use this test while a normal backend occupies port 4000.

Actual results: running-site visibility journey **1/1 passed**; fresh production visibility journey **1/1 passed**. Both exercised real API authentication, dashboard card/sidebar/mobile links, public entry points, disabled and record-only status, explicit storage/processing consent and bilingual controlled replies. Running-site checks used 320/1440px layouts and axe on dashboards/disabled chat, with zero page runtime exceptions. A separate actual-site public capture confirmed one direct homepage Saathi link in each locale. Initial selector failures came from the phone field's existing announced `+91` suffix; the harness now uses the complete accessible-name match without changing login behavior. Earlier public regressions found a Latin “AI” in new Hindi copy and outdated all-nine-upcoming expectations; Hindi now uses “एआई” and tests explicitly preserve eight upcoming modules plus the real Saathi entry.

Frontend lint, strict TypeScript/Next type generation, production build and translation consistency **13/13** passed. Full production Playwright **39 passed**, with five intentional development-only showcase skips. Relevant backend Saathi/context/RAG/evaluation suites **14/14 passed** on isolated MongoDB. The existing complete authenticated Saathi/RAG/context/history/privacy/recovery/deletion browser journey also passed **1/1**. No backend contract or security setting was changed in this follow-up. This is automated browser/axe evidence, not a physical-device or manual assistive-technology certification.

Screenshots are ignored artifacts under `.local-checks/saathi-visibility/running` and `production`: `dashboard-{en|hi}-{320|1440}.png`, `saathi-disabled-{en|hi}-{320|1440}.png`, `saathi-records-{en|hi}.png`, `saathi-ready-{en|hi}.png` and `homepage-{en|hi}-{320|1440}.png`. English desktop dashboard, Hindi mobile dashboard and disabled English chat were visually reviewed. Screenshots contain only disposable fixture accounts. Normal backend connectivity, live providers, deployment HTTPS/privacy and expert agricultural validation remain operational gates. Step 12 was not started.
