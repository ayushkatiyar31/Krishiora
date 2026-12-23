# Voice-enabled Saathi — Step 13.3

Step 13.4 refines the same workflow with prominent microphone discovery, shorter instructions, recording/playback indicators, permission and connection help, focus/keyboard improvements and interrupted/offline recovery. See [accessibility implementation and verification](VOICE_ACCESSIBILITY.md). Existing consent and disabled-provider restrictions below remain unchanged.

## Farmer workflow

The existing `/hi/farmer/saathi` and `/en/farmer/saathi` pages now integrate Step 13.1 transcription and Step 13.2 private policy playback. Existing typed chat, conversation history, response-language rules, farm/context/weather consent, citations, uncertainty and expert guidance remain. No provider, role permission or backend business API is added or enabled.

1. Check localized service availability. Disabled recognition/playback stays visible with text fallback; failed capability reads can be retried without blocking typed chat.
2. Select the spoken-question hint: Hindi, English or mixed Hindi-English, independently of the conversation's fixed hi/en response language. Consent explains microphone capture, nearby voices, processing and temporary encrypted review storage.
3. Start recording only after consent and a user gesture. Microphone permission is requested then, never on page load. Stop sends the bounded recording to the protected transcription API; no question or AI request is submitted. A device/provider limit automatically ends recording. Permission denial, unsupported browsers, short/unclear audio, noise, provider failure and temporary limits have localized explanations.
4. Review and correct the transcript in the existing Question field. Noise is flagged. UNCLEAR/NO_SPEECH cannot be confirmed. Explicit confirmation locks the reviewed text; it never invokes Saathi. To change confirmed wording, discard the voice input and start again or type from a cleared field.
5. Give the normal per-question provider consent and any selected farm-context/weather consent, plus conversation-storage consent for a new chat. Press Send as a separate action. The frozen payload includes speechDraftId and exact confirmed text. Backend ownership/confirmation/expiry checks remain authoritative. Context preview and citations use existing code, not a parallel voice pipeline.
6. Read the reply. Only Step 13.2's exact server-owned PLATFORM_POLICY messages are eligible for synthesis. UNVERIFIED AI, RAG SOURCE_EXCERPT and personalized RECORD_SNAPSHOT replies remain text-only with a clear explanation. Client eligibility is advisory; the backend rejects ineligible or changed responses even if a client submits identifiers directly.
7. For an eligible reply, choose Hindi/English and 0.75/1/1.25 speed, explicitly consent to synthesis/private caching, then prepare audio. Preparation never autoplays. Use Play/resume, Pause, Replay or Stop/remove. Synthetic-voice disclosure and mandatory uncertainty/expert notices remain in the utterance and UI. A fresh protected GET reauthorizes each play/resume/replay, including cache hits; speed/language changes require preparing again with fresh consent.

## Browser capture and interface

`features/saathi/recorder.ts` uses getUserMedia, AudioContext and an original bounded `/audio/pcm-recorder.js` AudioWorklet. It mixes microphone channels, performs simple sample-rate conversion to mono 16kHz PCM16 and creates a canonical WAV in memory. No deprecated ScriptProcessor, Web Speech browser/cloud recognition, MediaRecorder WebM conversion, remote microphone library, external worklet code or new dependency is used. Browser echo/noise constraints are best-effort, not a noise-removal guarantee. Worklet frame limits and main-thread bounds cap recording at the server-advertised limit (at most 60s/960000 frames); the server independently validates bytes/duration. Unsupported APIs, insecure non-loopback origins or input sample rates below 16kHz fall back to typing.

Existing global buttons, forms, tokens, typography and dashboard composition are reused. Voice status and failures are announced through status/alert regions. Controls have labels, keyboard access, large targets and wrapping mobile layouts; no decorative motion or autoplay. Audio uses explicit accessible buttons around a hidden media element. The speech services are fetched once per workspace rather than once per history turn. Recording and playback share an activity owner to prevent simultaneous feedback. Backgrounding/page exit stops recording and playback. Slow/denied microphone grants are fenced so late results are cancelled rather than adopted after the interaction ends. Physical-device/browser compatibility and assistive-technology certification still require manual review.

## Session, privacy and retry boundaries

`services/voice` validates response metadata, consent versions, null confidence, unverified transcription, protected audio identifiers, expiry and mandatory speech notices. `authApi`/the existing session coordinator provide credentialed no-store reads, CSRF-protected writes, abort signals and bounded audio downloads. Safe reads can restore an existing session; writes are never automatically replayed after refresh. No token, transcript, recording, audio URL or consent is placed in localStorage/sessionStorage, URL parameters or a public cache. Responses and sources remain in the existing protected encrypted conversation history, not an extra frontend audio history.

Tracks, worklet nodes, contexts, timers and mutable PCM buffers are released on stop/cancel/error/unmount; pending requests have cancellation/epoch fences. Cancelled recording is not uploaded. Transcript changes invalidate the context preview and reset provider/context/weather consent. Review drafts are deleted when discarded, replaced, expired, submitted successfully or the workspace unmounts; deletion is best-effort if connectivity/session is already lost, with backend absolute TTL as fallback. Confirmed text is read-only until discard, and expired voice input cannot be newly submitted. Existing uncertain-delivery recovery first reads the conversation by original request ID, preserving speech provenance in the pending payload rather than silently converting it into typed input.

Private audio is downloaded only through the authenticated playback API, bounded to 2MiB and WAV framing, and played from an in-memory blob URL. Only one activity is owned at a time. URLs are revoked and audio paused/removed on stop, unmount, expiry, backgrounding or selection changes; best-effort owned cache deletion follows. Server checks are repeated for playback/replay; retaining a prepared ID cannot bypass current authorization. Lost/cancelled synthesis/transcription results are not automatically retried; deliberate recording/preparation retries require fresh consent and may incur another provider call. Lost confirmation has no recovery API: discard and record/type again. Stable backend codes map to localized messages; raw provider errors are never displayed.

Cancellation cannot recall requests already dispatched to a provider, copied/delivered audio/text or a saved conversation. JavaScript strings/transport copies rely on garbage collection. Conversation deletion independently removes its text/history and cascades server audio caches. Local stop/delete is not a permanent prohibition on a later deliberately consented request. Default provider and agricultural safety gates remain unchanged.

## Configuration and verification

No new environment variables. See [STT foundation](SPEECH.md), [TTS configuration](TEXT_TO_SPEECH.md), [speech API](SPEECH_API.md) and [playback API](TTS_API.md). **This release still ships no live STT adapter; SPEECH_PROVIDER supports disabled only.** Recording controls therefore remain disabled on the default real deployment. Controlled providers are injected only by isolated tests and rejected in production. TTS remains disabled unless an operator configures the existing reviewed Azure transport. No browser microphone or synthesis path bypasses those gates. General AI/RAG/personalized speech remains ineligible.

Run from frontend:

```text
npm run lint
npm run typecheck
npm run build
npm test
npm run test:voice
npm run test:saathi
```

The default frontend test command now includes deterministic worklet tests and a real-Devanagari catalog check. `test:voice` starts production Next/Express with fresh disposable replica-set MongoDB, fresh secrets, controlled SMS/STT/TTS/LLM transports and browser-generated synthetic microphone audio. Authentication uses actual OTP, role selection, onboarding and a new regular session, never a login bypass. It tests capture, review/edit, confirmation before sending, private playback/pause/replay, disabled unvalidated speech, permission denial, unclear/provider failure, cancellation/track shutdown, storage privacy, ownership, 320/768/1440px overflow and automated accessibility. Synthetic tones/scripted transcripts are not an acoustic accuracy/naturalness benchmark. Existing Saathi browser tests separately cover farm context, citations, deletion, consent and uncertain-delivery recovery. Captures are ignored under `.local-checks/step133`; actual results/limitations are recorded in DEVELOPMENT_PROGRESS.md.

Live recognition/synthesis, pronunciation and acoustic warning completeness, field noise, network/device diversity, physical microphones and human accessibility review remain unverified. No external provider was called or enabled for these tests. This step does not add voice-only navigation, wake words, continuous conversation, background listening, automatic AI submission or subsequent features.
