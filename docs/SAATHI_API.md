# Krishi Saathi foundation — Step 11.1

Step 13.1 adds optional speechDraftId to question submission. Voice-integrated clients must explicitly confirm through the protected [speech API](SPEECH_API.md) and send exact confirmed text with that ID. Ownership/status/expiry/text are revalidated at access boundaries; deletion revokes later use. Recognition never submits automatically or bypasses Saathi refusal, conversation/provider/context consent or privileges. Typed questions retain their contract. See [foundation and live-provider limits](SPEECH.md).

Step 13.2 adds [private response playback](TTS_API.md) for exact saved server-owned policy messages only. Free-form AI, source excerpts and personalized responses remain ineligible for speech. Generation accepts response identifiers, selected language/speed and explicit consent, never client text; complete uncertainty/expert notices and synthetic-voice disclosure are mandatory. Parent consent, source, ownership and sessions are revalidated for generation and playback. [Configuration and limitations](TEXT_TO_SPEECH.md).

## Scope and trust boundary

For the current evaluation and production gates, see [Step 11.5 protocol](SAATHI_EVALUATION.md) and [actual results](SAATHI_EVALUATION_RESULTS.md). The foundation description below records Step 11.1; later sections document RAG, context and interface extensions. Step 11.5 adds no public endpoint or response field. All Unicode format controls in messages are now rejected with the existing validation error. Tested Hindi instruction overrides are refused; imperative cultivation instructions require expert review across input/output and corpus screening. The platform prompt policy is `saathi-foundation-2`.

Owner conversation deletion during retrieval now prevents a subsequent model dispatch through a fresh consent/version/lease check. Existing post-dispatch transaction fencing prevents saving a late answer or recreating the conversation. Already-sent provider requests cannot be recalled. Existing `SAATHI_CONVERSATION_NOT_FOUND`, `SAATHI_CONSENT_REQUIRED` and `SAATHI_REQUEST_CONFLICT` contracts apply. No new consent API, retry policy or privilege was introduced.

Saathi is a restricted informational service for platform help and general farm-record terminology. It is not an agricultural recommendation engine. Crop treatment, dosage, diagnosis, predictions, financial decisions and other high-risk questions receive a deterministic platform refusal or expert-required response. No expert-review workflow is available yet. No RAG, tools, web lookup, voice, images, automatic access to farm/profile/location records, or frontend assistant is implemented.

All endpoints require a real, regular session for an ACTIVE, phone-verified, onboarded sole FARMER account with `saathi:use:self`. Retailers, privileged/mixed roles, pending accounts, limited onboarding sessions and revoked sessions are excluded. Existing cookies, trusted origins, CSRF headers and database readiness checks apply. Responses use `Cache-Control: no-store`. No tokens, model keys, storage keys, raw upstream errors or internal prompts are returned. Account and session eligibility are rechecked before committing a generated reply, and account eligibility is checked again in the commit transaction.

## API

Base: `/api/v1/saathi`. Writes require `Origin: <configured frontend origin>`, `X-Krishiora-CSRF: 1` and JSON. The body limit is 8kb. Request schemas reject unknown keys, client roles, system messages and model choices.

| Method and path | Contract |
| --- | --- |
| GET `/capabilities` | Returns availability, provider name, external-processing flag, allowed topics, retention days, consent version and `expertAdviceAvailable:false`; no query parameters |
| POST `/conversations` | `{ "language":"hi", "storageConsent":true }`; language defaults to hi; 201 metadata only |
| GET `/conversations?page=1` | Owner-only metadata list, fixed 20 per page; positive page up to 9999 |
| GET `/conversations/:id` | Owner-only metadata and decrypted redacted messages/replies; missing, deleted, expired or another owner's records return the same 404 |
| POST `/conversations/:id/messages` | `{ "requestId":"<UUID v4>", "message":"...", "language":"hi", "topic":"RECORD_TERMS", "providerConsent":true }`; 200 structured result |
| POST `/conversations/:id/delete` | Empty JSON; 204, safely repeatable; immediately removes the owned conversation, including during generation |

Topics: `PLATFORM_HELP`, `RECORD_TERMS`. Message limit: 1–1500 characters after trimming, no control/hidden-direction characters. Language must be `hi` or `en` and match the conversation. IDs and request UUIDs are canonicalized. The frontend must show provider identity, external processing/retention disclosures, storage consent, unverified status and the localized safety disclaimer before using these endpoints. Boolean API consent is not a substitute for that UI or a reviewed privacy policy.

Example response:

```json
{
  "requestId": "8eecefab-7711-4352-95c1-533d641226b3",
  "response": {
    "language": "en",
    "status": "EDUCATIONAL",
    "explanation": "A parcel is a named section of a farm record.",
    "verification": "UNVERIFIED",
    "disclaimer": "AI-generated information is unverified. No agricultural recommendation or expert review is provided. Consult a qualified agricultural expert for crop decisions.",
    "promptVersion": "saathi-foundation-1"
  },
  "usage": { "inputTokens": 100, "outputTokens": 20 },
  "createdAt": "2026-12-21T00:00:00.000Z",
  "replayed": false
}
```

The response above is illustrative, not a live model result. Statuses are `EDUCATIONAL`, `CLARIFICATION`, `ABSTAIN`, `EXPERT_REQUIRED`, `REFUSED`. Deterministic platform responses use `PLATFORM_POLICY`; generated information always remains `UNVERIFIED`. No fabricated citations, confidence scores, expert approval, recommendations or calculated farm predictions are included. `usage:null` means token counts were not supplied/known; a platform-policy response makes no model call. Actual provider-reported input/output totals are stored, including rejected unsafe completions when known. Missing usage and timeout/network charges are never estimated as zero. Monetary billing is not calculated.

## Provider configuration

The service is disabled by default. `createApp` accepts an injected provider/configuration for testing, with no import-time connection. `server.ts` validates configuration and selects an adapter. The provider interface accepts the system prompt, bounded user/assistant context, requested language, output cap and AbortSignal; it returns unknown output plus optional token usage. `kind:"test"` providers cannot be used in production. There is no production mock/bypass endpoint or OTP-like debug response.

| Variable | Default / requirement |
| --- | --- |
| `SAATHI_PROVIDER` | `disabled`; optional `openai` |
| `SAATHI_STORAGE_KEY` | Empty; independent random 32-byte key encoded as 64 hex characters; required for conversation storage |
| `SAATHI_EXTERNAL_PROCESSING_ENABLED` | Must explicitly be `true` for OpenAI |
| `SAATHI_OPENAI_API_KEY` | Server-only key; required for OpenAI |
| `SAATHI_MODEL` | Explicit operator-selected Responses/structured-output-compatible model; no guessed default |
| `SAATHI_TIMEOUT_MS` | 12000; range 100–30000 |
| `SAATHI_MAX_OUTPUT_TOKENS` | 768; range 128–1500 |
| `SAATHI_REQUESTS_PER_HOUR` | 20 per farmer; range 1–100 |
| `SAATHI_RETENTION_DAYS` | Fixed expiry 30 days; range 1–90 |
| `SAATHI_MAX_TURNS` | 12; range 1–20 |
| `SAATHI_MAX_CONCURRENT` | 4 per process; range 1–16 |

Generate a local storage key with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` in a private terminal and place it in an ignored backend environment file or production secret manager. Never reuse authentication keys. Storage-key changes currently require a coordinated history migration/purge; no key rotation ring or recovery endpoint is implemented.

The OpenAI adapter uses only the fixed HTTPS `/v1/responses` URL, with `store:false`, strict JSON schema, bounded output and redirects disabled. No tools, browser credentials, account identifiers, location metadata or third-party model endpoints are accepted from clients. Official references: [Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create), [structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs), [provider data controls](https://developers.openai.com/api/docs/guides/your-data). The structured-output and data-control guides were reviewed; the standalone REST reference page could not be fetched in this environment. The adapter contract is verified with mocked HTTP responses, not a live provider. Structured output does not establish factual correctness. `store:false` does not eliminate provider abuse-monitoring retention; verify provider contracts, model compatibility, data-region/retention settings, pricing and capacity before enabling production traffic. No live LLM credentials or calls were used for this step.

## Safety and privacy layers

- Server-controlled, versioned prompts; untrusted text/history can never set a system role, tool, provider, model or authorization grant.
- Conservative English/Hindi input screening returns deterministic refusals/expert-required responses without calling the model. Blocked raw input is not stored; only a placeholder is retained.
- Basic email, phone/long-number, link, credential-pattern and coordinate redaction before storing or sending user text. Only up to three prior redacted turns are sent; input context is capped at 24,000 UTF-8 bytes.
- Strict response parsing, language/script checks and independent output checks reject advice patterns, numeric claims, links, markup, credentials, asserted verification/research and high-risk topics. Model abstentions are replaced by platform-controlled text. Rejected model text is neither stored nor returned.
- Text is AES-256-GCM encrypted at rest with random nonces and owner/conversation authenticated context. API reads are allowlisted and scoped by owner. Token/operation metadata contains no prompts or response text. Standard HTTP logging records only method, status and duration.
- Explicit fixed expiry is checked before reads/writes, independently of eventual TTL cleanup. Owner deletion removes all conversation text immediately and fences late provider writes. Content-free usage records retain their configured expiry. Backups/provider retention require deployment-specific policies.

Prompt screening is defense in depth, not a proof against every injection, encoding, language variation, hallucination or disclosure. Redaction cannot identify all names, addresses or sensitive prose. A hostile user can phrase risky intent in ways lexical checks miss. The restricted model instructions, no-tool boundary, output rejection and disabled-by-default deployment reduce risk but do not constitute expert validation or a production safety certification. Unverified educational definitions can still be incorrect. Keep high-risk recommendations unavailable and perform a dedicated multilingual adversarial/expert/privacy review before wider release.

## Reliability, concurrency and errors

Persistent MongoDB counters enforce 120 total API requests/hour, 10 conversation creations/hour and the configured generation quota per farmer. The same quota applies to blocked/failed generation requests; retries do not reset it. No IP quota alone blocks shared rural networks. Model output/history limits bound each call; there is no monetary budget or global distributed token budget in this foundation.

One leased generation per conversation is acquired atomically across replicas; a fencing identifier and version check reject stale contexts. Maximum in-flight calls per process is separately bounded. A UUID is unique per owner across conversations. Repeating the same successful request returns the stored safe reply without another model call. A different payload with that UUID, concurrent replay, or replay of a failed/indeterminate request returns a stable conflict. There are no automatic model retries. After timeout/restart, the lease expires; a new UUID may retry, with possible provider billing for the old request. A late completion cannot overwrite a newer lease or recreate deleted/expired data.

Reply append and successful usage status commit in a MongoDB transaction with a live account-eligibility write; replica-set MongoDB is required. Database failure does not return a successful answer. Usage can remain `PROCESSING` after an abrupt process crash or unavailable database: it is indeterminate, not proof of success or zero cost. The original UUID is not automatically retried, and retained metadata eventually expires. Readiness remains application/database/Redis readiness; optional LLM availability is reported by capabilities and call errors, not by global liveness.

Stable codes include existing authentication/CSRF/validation/database errors plus:

| Status | Codes |
| --- | --- |
| 400 | `SAATHI_CONSENT_REQUIRED` |
| 404 | `SAATHI_CONVERSATION_NOT_FOUND` |
| 409 | `SAATHI_CONVERSATION_FULL`, `SAATHI_REQUEST_CONFLICT`, `SAATHI_REQUEST_IN_PROGRESS`, `SAATHI_REQUEST_FAILED` |
| 413 | `SAATHI_CONTEXT_LIMIT`, existing body-size errors |
| 429 | `RATE_LIMIT_EXCEEDED`, `SAATHI_BUSY`, `SAATHI_PROVIDER_RATE_LIMITED` (Retry-After where applicable) |
| 502 | `SAATHI_INVALID_RESPONSE`, `SAATHI_UNSAFE_RESPONSE` |
| 503 | `SAATHI_UNAVAILABLE`, `SAATHI_STORAGE_UNAVAILABLE`, `SAATHI_PROVIDER_UNAVAILABLE` |
| 504 | `SAATHI_TIMEOUT` |

Frontend integration must map codes to Hindi/English; code names do not depend on message text. There is no frontend Saathi interface in Step 11.1.

## Verification

Run `node --test test/saathi.test.ts` from backend. Unit tests use injected transports/providers; HTTP integration uses real disposable replica-set MongoDB and real cookie sessions. Tests cover configuration, unsafe secrets, production mock rejection, strict requests, bilingual safety, redaction/encryption and AAD ownership, provider schema/usage/error bounds, CSRF/RBAC, consent, owner isolation, idempotency, concurrency, failures/timeouts, late replies/deletion, explicit expiry, persistent quotas and in-flight session revocation. No production database, external provider or user credentials are used. See DEVELOPMENT_PROGRESS.md for actual final command results and limitations.

## Step 11.2 extension: grounded agricultural excerpts

The foundation modes and their restrictions remain unchanged. An optional server-configured RAG runtime advertises AGRICULTURAL_KNOWLEDGE in capabilities and adds POST /knowledge/search. Messages in that topic may include validated metadata filters and use the same owner/provider/storage consent, idempotency, quotas, safety gate and session checks. Source-backed replies can return GROUNDED / SOURCE_EXCERPT with exact quotations and server-resolved citations, or localized INSUFFICIENT_KNOWLEDGE when matching-language evidence is absent. These new statuses do not imply expert review or factual certification. Sources cannot override the high-risk safety gate.

Only current permitted source versions enter context. Ordinary prompts exclude prior RAG excerpts; stale grounded replays fail, and conversation reads hide unavailable source excerpts. Provider keys and farm/account data are never added to corpus or retrieval requests. Corpus management requires the separate administrator MFA boundary. See [RAG.md](RAG.md) for complete indexing/query APIs, permissions evidence, supported formats, configuration, model/Atlas verification limits and source-retention responsibilities.

## Step 11.3 extension: farm-aware context

Capabilities now advertise FARM_CONTEXT and versioned personalization consent. POST /api/v1/saathi/context/preview provides a protected, unpersisted dated fact selection. Existing conversation messages accept topic FARM_CONTEXT plus explicit personalization consent/categories and optional owned farm/parcel IDs; weather requires a separate consent flag. Replies separate server-rendered recorded facts/freshness/uncertainty from validated public RAG quotations. No private corpus ingestion or automatic record mutation is available. Stale/changed snapshots cannot replay and are hidden on history reads. See [FARM_AWARE_SAATHI.md](FARM_AWARE_SAATHI.md) for full schemas, permissions, errors, limits and deployment constraints.

## Conversational UI - Step 11.4

The implemented /hi/farmer/saathi and /en/farmer/saathi pages consume these contracts through the existing cookie/session client. They display provider/storage/context disclosures, obtain separate per-question processing and farm/location consent, show citations/freshness/uncertainty and never persist transcripts in browser storage. The interface handles unavailable providers and lost replies without automatically creating new paid requests. See [SAATHI_INTERFACE.md](SAATHI_INTERFACE.md) for exact retry, rendering, privacy and test boundaries. The foundation scope statements above describe Step 11.1; RAG, farm context and the UI were added by the later step sections.
