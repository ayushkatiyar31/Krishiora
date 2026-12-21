# Crop health image foundation - Step 12.1

Protected backend upload/storage/history and a replaceable multimodal transport foundation. No crop-image UI, diagnosis/treatment workflow, automatic record changes, voice, RAG ingestion or later-step capability is included. Unvalidated live analysis stays disabled.

## Architecture and privacy

`modules/crop-health` separates contracts/codes, validation, private Mongoose model, versioned prompt/output policy, optional OpenAI adapter, service and thin routes. `config/crop-health.ts` validates server configuration; imports establish no database/provider connection. Express accepts injected dependencies; startup wires the configured adapter independently from the application.

Reuse includes existing Sharp, Saathi AES-256-GCM helpers with owner/record/purpose-bound context, strict field/ID/language parsing, privacy/injection screening, known/null usage parsing, bounded cancellation, MongoDB atomic rate counters, ordinary cookie/CSRF/RBAC and sole-farmer transactional eligibility guard. No runtime dependency or microservice is added.

Only normalized JPEG bytes are retained/sent to a provider. A dedicated collection stores separately encrypted image, crop details and validated result; it exposes no public file path/URL. Lists project away image ciphertext and paginate metadata/results. Raw image bytes require a separate owner-authorized endpoint. Model JSON serialization strips private/internal fields as defense in depth. Images never enter logs, shared embeddings or conversation history, and original filenames/files are not stored.

Storage consent `crop-health-privacy-1` is recorded with server time at upload; processing consent/version/time is recorded per attempt. Default retention is 14 days. Logical expiry is enforced before reads/replay/analysis independently of delayed TTL cleanup. Owner deletion removes the whole record and its ciphertext/history together without file-orphan cleanup. Provider processing already sent and backup retention cannot be recalled.

A dedicated independent storage key must be kept in a secret manager/ignored environment file. It cannot equal JWT, OTP, Saathi or admin keys, including equivalent hex case. Preserve it securely; rotation without migration makes previous ciphertext unreadable. Encryption does not replace database authorization, TLS, key governance or encrypted backups. At most 20 unexpired records per owner are allowed by default; encrypted/base64 overhead is additional to JPEG bytes. Monitor storage and TTL cleanup. This is bounded private MongoDB storage, not an unlimited image archive or production-capacity certification.

Only cleaned image, language and constrained farmer-reported crop name enter the provider request. Owner IDs, phone, location/GPS, farm names, associations, other details and history are excluded. Sensitive information visible inside pixels cannot be reliably removed by EXIF stripping. Future clients must disclose that risk and request crop-only photos. Crop details are farmer-reported, not verified facts.

## Provider and safety gate

`VisionProvider` returns unknown structured output and optional usage. The optional OpenAI Responses adapter uses inline `input_image`, a fixed server endpoint, `store:false`, no tools, strict JSON schema, bounded response reads and caller cancellation. No remote image URLs/provider file uploads are used. Model selection is explicit operator configuration, not a hardcoded model. Checked against official [images/vision documentation](https://developers.openai.com/api/docs/guides/images-vision) and [Responses reference](https://developers.openai.com/api/reference/resources/responses/methods/create) on 22 December 2026; this verifies transport shape, not crop accuracy. Images are billable input; model compatibility/pricing require review before any future activation.

**All external-kind providers are runtime-blocked in Step 12.1.** The live-enable variable must remain false; true fails configuration validation. Credentials/model/approval can configure the adapter but cannot authorize execution. Only controlled providers injected by tests work outside production, and production rejects test providers. No public mock mode, test credential or auth bypass exists. `liveAnalysisValidated` stays false.

The versioned prompt treats image text/crop names as untrusted data and permits no actions. Runtime output accepts only predefined appearance, quality and limitation codes. Server-owned Hindi/English text always marks uncertainty high, observations unvalidated, and advises qualified expert consultation. No symptoms does not mean healthy. Closed schema/output vocabulary prevents free-form chemical/diagnostic instructions; it does not establish correct perception or defeat all visual prompt injection. Live execution remains blocked precisely because no expert validation exists.

Future activation requires independently reviewed Indian crop/region/stage/image-quality evaluation, non-crop/unknown/visual-injection cases, false-positive/false-negative/calibration review, human escalation, source/provider/privacy approval, monitoring, cost/throughput limits and an explicit reviewed release. No expert-review workflow is claimed here.

## Server configuration

| Variable | Default / validation |
| --- | --- |
| CROP_HEALTH_STORAGE_KEY | Blank disables uploads/history; 32 independent random bytes, 64 hex characters |
| CROP_HEALTH_PROVIDER | disabled; openai requires storage/key/model/external-processing approval |
| CROP_HEALTH_OPENAI_API_KEY / CROP_HEALTH_MODEL | Blank; authorized server-side values only |
| CROP_HEALTH_EXTERNAL_PROCESSING_ENABLED | false; configuring transport does not permit live execution |
| CROP_HEALTH_LIVE_ANALYSIS_ENABLED | false; enabling is rejected in this release |
| CROP_HEALTH_RETENTION_DAYS | 14, range 1–30 |
| CROP_HEALTH_UPLOADS_PER_HOUR / CROP_HEALTH_ANALYSES_PER_HOUR | 5 each, range 1–100 |
| CROP_HEALTH_MAX_IMAGES | 20, range 1–50 |
| CROP_HEALTH_TIMEOUT_MS | 15000, range 100–30000 |
| CROP_HEALTH_MAX_CONCURRENT | 2, range 1–4 |

All settings are server-only and documented in backend/.env.example; no actual environment file is changed. Existing auth secrets, explicit origin/cookies and transaction-capable MongoDB are required. Startup adds indexes without dropping/syncing indexes or collections. No production database/provider should be used for destructive tests. Unconfigured storage fails closed with 503; the protected capability endpoint still describes the disabled state.

## Tests and remaining limits

From backend: `node --test test/crop-health.test.ts`, `node --test --test-concurrency=1 test/*.test.ts`, lint, typecheck, build, test:smoke and test:rag:smoke npm scripts. Fixtures use synthetic pictures, fresh keys and a real isolated MongoDB replica set, never repository .env or production endpoints. Provider HTTP is mocked; tests prove even an injected external-kind provider cannot execute through the service. Fixture symptom codes are not perception-accuracy results.

Coverage includes metadata/orientation removal, format/header/truncation/size/pixel validation, consent/mass assignment, CSRF/media/body limits, owner/role/reference isolation, encrypted serialization, unique/TTL indexes, logical expiry, concurrent upload idempotency/storage caps, analysis leases/replay, bounded attempt history, bilingual quality/uncertainty, known/null usage, unsafe output, provider timeouts/failures, deletion/suspension/session revocation and database outage. Exact results and initial failures are in DEVELOPMENT_PROGRESS.md.

Verification on 22 December 2026: the full backend regression rerun passed **108/108**, zero skips. Following final native-decoder admission hardening, the dedicated crop-health suite passed **18/18**, lint/strict TypeScript/build passed again, and the expanded compiled-server restart smoke passed **1/1**. The compiled smoke tests real private crop upload, download, metadata removal, restart persistence/upload replay, deletion and blocked external analysis using disposable replica-set MongoDB and loopback Redis. The existing compiled PDF-worker smoke passed **1/1**. Frontend lint/typecheck/build and catalog consistency **13/13** passed; production Playwright passed **39**, with five existing development-only showcase skips. The real OTP-authenticated Saathi/RAG/context browser regression passed **1/1** after the confirmed India-midnight soil freshness correction. Controlled providers/SMS are mocks, database and API operations are real isolated integrations; no live AI or production services were contacted.

Existing frontend pages are unchanged apart from the permission vocabulary. A crop-image client and its own accessibility/field usability review are outside this API foundation. Live connectivity, real crop perception/diagnostic accuracy, deployed privacy/retention, expert review and production throughput remain unverified. No later step is implemented.
# Step 12.2 extension

The existing single-image foundation is preserved. [Grouped symptom identification](CROP_SYMPTOM_IDENTIFICATION.md) adds up to three images, separately consented authorized crop/soil/irrigation/weather context, structured bilingual possible causes and follow-up questions, encrypted assessment history and distributed in-flight deduplication. [API contracts](CROP_HEALTH_API.md) describe the additive routes. Live analysis remains hard disabled and no diagnostic accuracy or expert approval is claimed. The original Step 12.1 description below records that earlier scope.
