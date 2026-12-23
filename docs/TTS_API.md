# Private Saathi playback API — Step 13.2

Step 13.3 adds the [Saathi voice interface](VOICE_CONVERSATIONS.md) consuming these APIs with explicit consent, no autoplay, protected playback/replay checks, pause/stop and private blob cleanup. Existing policy-only eligibility and disabled-provider configuration remain unchanged.

Base `/api/v1/tts`. Requires existing regular ACTIVE/onboarded sole-FARMER session with saathi:use:self. Writes require trusted Origin, X-Krishiora-CSRF: 1, JSON and existing HttpOnly access cookie. All responses are no-store; credentials are never returned. Unknown fields/queries are rejected. Audio IDs are ObjectIds; turn request IDs are existing UUIDv4 IDs, not client claims of validation.

| Method | Path | Response |
| --- | --- | --- |
| GET | /capabilities | 200 availability, languages, speeds, consent version, limits, eligible validation class and synthetic-voice disclosure |
| POST | /audio | 201 owned generated/cached audio metadata; cached=true means no new provider call |
| GET/HEAD | /audio/:id | 200 private audio/wav after current parent/source/session authorization; full-file playback, Accept-Ranges: none |
| POST | /audio/:id/delete | 204 owned cache deletion/revocation; missing/foreign/already-deleted ID 404 |

Generation body (no text, voice, endpoint, model, SSML, warning override or URL):

```json
{"conversationId":"<owned ObjectId>","requestId":"<existing response UUIDv4>","language":"hi","speed":1,"processingConsent":true,"consentVersion":"saathi-playback-1"}
```

Language: hi/en; speed: 0.75, 1 or 1.25. The server authorizes the saved response and reconstructs its exact safe policy in the requested language. Initially only canonical PLATFORM_POLICY REFUSED/EXPERT_REQUIRED/ABSTAIN/INSUFFICIENT_KNOWLEDGE messages are eligible. UNVERIFIED AI, RAG excerpts, personalized records and altered policy messages fail closed. No arbitrary AI translation or text-to-audio path is available. The complete synthetic-voice notice, uncertainty and expert disclaimer are always included and cannot be truncated by the client. [Eligibility, provider configuration and limits](TEXT_TO_SPEECH.md).

Response includes id, language, speed, audioType=audio/wav, durationSeconds, absolute expiresAt, cached, aiGeneratedVoice=true and safetyNoticesIncluded=true. These indicate the constructed utterance contract, not an assertion that a live voice was acoustically validated by automated tests. Metadata does not include plaintext speech, audio bytes, cache digest, provider credentials or private user data. Retrieve using the protected audio route; there is no public URL or list/history endpoint.

Generation consent is required even for a cache hit. Requests count toward the default ten owner generation attempts/calendar hour; all endpoints also share a 120/hour access limit. Persistent counters and unique cache reservations work across instances. Concurrent duplicate generation returns TTS_BUSY/Retry-After rather than dispatching a second call. Hits preserve the absolute five-minute default expiry, bounded by the conversation expiry; no sliding renewal. Playback/deletion use their own authenticated access checks without consuming synthesis quota. No automatic retries: uncertain failures can require deliberate resubmission.

Playback rechecks owner, current canonical source and conversation consent/version/expiry, session/account state and audio expiry. Unconfigured/disabled providers block playback as well as generation. Old/policy-changed/revoked/deleted source audio is never served merely because bytes remain cached. User deletion body is `{}`. Conversation deletion cascades its cached audio; TTL is a fallback cleanup. Server-side revocation cannot recall copied/downloaded or already-delivered audio. Future clients must disclose synthetic speech, request consent, avoid autoplay and use short-lived private blob URLs with explicit controls; do not store files in browser persistence or public service-worker/CDN caches.

Stable errors: TTS_UNAVAILABLE(503), TTS_CONSENT_REQUIRED(400), TTS_RESPONSE_NOT_VALIDATED(409), TTS_SOURCE_CHANGED(409), TTS_TEXT_TOO_LONG(413), TTS_INVALID_AUDIO(502), TTS_PROVIDER_UNAVAILABLE(503), TTS_PROVIDER_RATE_LIMITED(429), TTS_TIMEOUT(504), TTS_BUSY(429), TTS_NOT_FOUND(404), TTS_CANCELLED(409). Existing VALIDATION_FAILED, RATE_LIMIT_EXCEEDED, auth/CSRF/database/media/body errors apply. Errors expose only code/retryAfter, never raw text, audio, credentials or upstream bodies. Future UI maps codes to Hindi/English copy.
