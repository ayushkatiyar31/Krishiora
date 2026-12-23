# Speech-to-text foundation — Step 13.1

## Architecture and availability

`modules/speech` separates the provider contract, bounded PCM-WAV validation, short-lived encrypted draft model, service and protected routes. Existing Saathi FARMER permission, cookies/CSRF, persistent quotas, independent storage keys and fresh session checks apply. No live ASR transport has been selected, installed or validated. `SPEECH_PROVIDER=disabled` is the only supported environment value. A storage key alone cannot enable recognition. Injected controlled providers are forbidden in production; external injections also fail closed in this release. No provider credential, destination or recognition-accuracy claim is invented.

The provider receives canonical audio, requested hi/en/hi-en, measured duration and an abort signal, without identities, farm context, chat history, tools or executable instructions. Future adapters require reviewed processing destinations, server-only secrets, retention/training/privacy terms, Hindi/code-switch support, bounded responses, cancellation, usage limits/costs and an explicit configuration gate. No browser speech service or arbitrary upload URL is introduced.

## Audio validation and privacy

Only `data:audio/wav;base64,...` containing RIFF/WAVE, little-endian PCM16, mono, at 8/16/24/48kHz is supported. Maximum container size is 2MiB; duration is 0.25s to configured 30s (operator bound 1–60s). Higher sample rates may hit the byte limit first. Frame count, byte rate, block alignment, canonical Base64, chunk bounds and RIFF length are checked. Stereo, float/compressed WAV, MP3, WebM, Ogg, remote URLs and paths are rejected. JSON parsing is bounded to 2800kb with compression disabled. LIST/JUNK metadata is stripped; unknown chunks, duplicate fmt/data or truncated frames fail closed. No native decoder or dependency is added.

Audio exists only in temporary memory, never disk, MongoDB, Redis, logs or public storage. Decoded mutable buffers are zeroed after processing; JavaScript base64/JSON strings cannot be securely erased and remain subject to garbage collection. Consent/authentication/quota/admission checks precede processing. Already-dispatched audio cannot be recalled from a provider.

Near-silence returns NO_SPEECH without invoking a provider. Clipping downgrades a nonempty response to BACKGROUND_NOISE. Otherwise noise/unclear handling depends on provider quality codes; no noise-removal or acoustic speech-detection accuracy is claimed. UNCLEAR/NO_SPEECH require empty text and cannot be confirmed. All text, including CLEAR, has UNVERIFIED_TRANSCRIPTION uncertainty and null confidence. Numeric confidence, unexpected fields, language mismatch, markup, links, controls and oversized output are rejected. Spoken instructions are data, never executed; subsequent Saathi policy still applies.

## Consent, confirmation and Saathi

Each upload requires processingConsent=true and consentVersion=speech-processing-1, authorizing processing and short-lived encrypted review storage. This does not grant conversation storage, farm context or future external-provider consent. Future clients must explain capture of nearby voices and request consent before upload. This step adds no recording UI or microphone access.

The farmer reviews/corrects text and explicitly confirms it. A single atomic REVIEW→CONFIRMED transition prevents competing overwrites; confirmation never invokes an LLM, creates a conversation or submits a question. The future client then uses the normal explicit Saathi submit action with speechDraftId and exact confirmed text. Saathi output language remains hi/en; the recognition hint may be hi-en. Existing typed questions remain unchanged. Arbitrary typed text has no provable physical audio origin; clients integrating this voice workflow must not strip provenance to evade confirmation.

Saathi speech-tagged requests check owner, CONFIRMED status, logical expiry and exact text before processing and at existing access-confirmation boundaries around dispatch/completion. Foreign, deleted, unconfirmed, expired or mismatched drafts fail. Conversation/provider/context consent and agricultural refusal/expert-review restrictions remain. Deletion revokes subsequent draft checks but cannot recall dispatched processing, copied/delivered answers or saved conversations; conversation storage must be deleted separately.

## Storage and reliability

SpeechDraft contains owner, PROCESSING/REVIEW/CONFIRMED status, language, quality, encrypted text, timestamps and absolute expiresAt. No raw audio, public URLs, plain transcript, device metadata or credentials. Independent SPEECH_STORAGE_KEY reuses the established AES-GCM helper with owner+draft-ID binding. Ciphertext is excluded from normal projections. Indexes are TTL(expiresAt, expireAfterSeconds=0) and owner+expiresAt, created additively during managed startup without import-time connections or dropping indexes.

TTL defaults to five minutes, maximum ten, from creation; confirmation never extends it. Logical expiry is checked independently of asynchronous Mongo TTL deletion. Failures remove processing records. A crash may leave an inaccessible PROCESSING row until TTL; there is no recovery/list/history/download endpoint. Delete revokes the retained draft; clients discard local text and IDs on expiry/deletion.

Persistent owner quotas default to ten uploads/calendar hour and 120 speech accesses/hour, include failures and return Retry-After. Instances share counters. Confirm/delete do not consume transcription quota. Default per-process receiving/provider admission is two, not a global cross-process capacity guarantee. Timeout defaults to ten seconds. Disconnect/deletion cancels active work. A transport ignoring cancellation continues to hold provider admission until it settles, preventing unbounded zombie calls; a permanently hung transport needs operator recovery. No automatic retries or idempotency promise: deliberate resubmission after uncertain network failure may create a separate draft/call. Session/account eligibility is checked before dispatch and before persistence/return. HTTP logging includes method/status/duration only; errors never return raw upstream bodies.

## Configuration and verification

See backend/.env.example: SPEECH_PROVIDER=disabled, optional independent SPEECH_STORAGE_KEY, SPEECH_MAX_SECONDS, SPEECH_TIMEOUT_MS, SPEECH_REQUESTS_PER_HOUR, SPEECH_MAX_CONCURRENT and SPEECH_DRAFT_TTL_SECONDS. Generate a key privately with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`; never reuse auth/admin/Saathi/crop-health keys or commit it. No live activation/test-provider environment switch exists.

From backend run `node --test test/speech.test.ts`; full regressions include it. Original deterministic tone/silence/noise/clipping PCM fixtures exercise actual audio validation, authenticated HTTP, isolated replica-set MongoDB, confirmation and Saathi policy with injected providers. They are not recordings and cannot measure word error rate, accent/dialect robustness, agricultural vocabulary accuracy or field-noise quality. No actual environment files, production databases, live provider credentials or external network are used. DEVELOPMENT_PROGRESS.md records actual results.

Before live release, evaluate licensed/consented Hindi/English/code-switch agricultural speech, regional accents, noise, hallucinated speech, crop names, units/numbers and malicious spoken instructions; review privacy/retention and agricultural safety; verify live capacity, costs, timeouts and browser formats. Browser recording, WebM/Ogg conversion, voice UI, TTS and subsequent steps are not implemented here.
