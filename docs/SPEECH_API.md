# Speech API — Step 13.1

Step 13.3 now consumes this contract in the [voice-enabled Saathi interface](VOICE_CONVERSATIONS.md), with local PCM capture, explicit transcript review/confirmation and a separate ordinary Saathi submit action. This adds no API/role/provider bypass; production recognition remains unconfigured/disabled as documented below.

Base `/api/v1/speech`. Requires existing regular ACTIVE/onboarded sole-FARMER session and saathi:use:self. Writes require JSON, configured trusted Origin and X-Krishiora-CSRF: 1, with existing HttpOnly access cookie. Responses are no-store. Missing auth 401, role/CSRF 403, database outage 503. Unknown fields/query parameters fail; no public audio endpoint.

| Method | Path | Result |
| --- | --- | --- |
| GET | /capabilities | 200 availability, languages/encoding/sample rates/limits/TTL/consent version/confirmation requirement; disabled by default |
| POST | /transcriptions | 201 unconfirmed review draft; 400 invalid consent/audio, 413 body size, 415 media type, 429 quota/admission, 502 invalid output, 503 unavailable/provider failure, 504 timeout |
| POST | /transcriptions/:id/confirm | 200 confirmed editable text; 400 missing confirmation/invalid text, 404 absent/foreign/expired/already-confirmed/insufficient draft |
| POST | /transcriptions/:id/delete | 204 revoke/delete owned draft; 404 absent/foreign/already-deleted ID |

IDs are ObjectId hex strings; invalid IDs return 400. No history/list/recovery/download endpoint. POST deletion follows existing conventions.

Upload body:

```json
{"audio":"data:audio/wav;base64,<canonical PCM16 mono WAV>","language":"hi-en","processingConsent":true,"consentVersion":"speech-processing-1"}
```

Language: hi, en or hi-en. See [audio limits/privacy](SPEECH.md). No client duration, prompts, owner/farm IDs, role flags or provider choices. Requests are not automatically retried/idempotent. Sample controlled response (not live recognition):

```json
{"id":"<ObjectId>","text":"मेरी wheat crop के records दिखाएँ","language":"hi-en","quality":"BACKGROUND_NOISE","confidence":null,"uncertainty":"UNVERIFIED_TRANSCRIPTION","requiresConfirmation":true,"expiresAt":"<ISO timestamp>"}
```

Quality: CLEAR, BACKGROUND_NOISE, UNCLEAR, NO_SPEECH. The last two have empty text and cannot be confirmed: offer recording retry or typing. All other results still require human correction/review. Future clients map stable codes/quality to Hindi/English messages rather than displaying raw provider errors. No frontend voice screen is included.

Confirm body: `{"confirmed":true,"text":"<reviewed/corrected question>"}`. Text is nonempty, ≤1500 characters, no links/markup/control characters. Only one concurrent confirmation succeeds; repeats return 404 rather than overwriting. Response: id, text, language, confirmed=true, submittedToSaathi=false and unchanged expiresAt. Lost confirmation responses require deliberate typing or a fresh recording; no automatic replay/recovery is promised.

After confirmation, normal Saathi POST `/api/v1/saathi/conversations/:id/messages` accepts optional speechDraftId with existing requestId/message/language/topic/providerConsent and independently authorized context/filters. Send exact confirmed text and hi/en response language. This endpoint checks owned current confirmation/text at access boundaries; SPEECH_CONFIRMATION_REQUIRED rejects missing/foreign/unconfirmed/deleted/expired/mismatched provenance. Typed questions without the optional field retain their existing behavior. Recognition does not invoke the assistant or bypass refusal, provider consent or farm-context policy. Integrated clients must retain provenance; the API cannot infer whether arbitrary typed text came from audio.

Delete body: `{}`. Ownership remains mandatory. Deletion revokes later checks; logical expiry is immediate while TTL physical cleanup is asynchronous. Already dispatched content or delivered/copied results cannot be recalled; delete conversation storage separately.

Speech error codes: SPEECH_UNAVAILABLE(503), SPEECH_CONSENT_REQUIRED(400), SPEECH_CONFIRMATION_REQUIRED(400), SPEECH_INVALID_AUDIO(400), SPEECH_INVALID_RESPONSE(502), SPEECH_PROVIDER_UNAVAILABLE(503), SPEECH_TIMEOUT(504), SPEECH_BUSY(429), SPEECH_NOT_FOUND(404), SPEECH_CANCELLED(409). Existing VALIDATION_FAILED, RATE_LIMIT_EXCEEDED, PAYLOAD_TOO_LARGE, UNSUPPORTED_MEDIA_TYPE and auth/database codes apply. Errors expose code/retryAfter only, not audio, raw provider output, secrets or stack traces.
