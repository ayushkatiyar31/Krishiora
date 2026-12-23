# Voice interface and accessibility — Step 13.4

## Interface

The existing Hindi/English Saathi routes retain the same provider, authentication, consent, history and safety contracts. A prominent header microphone shortcut now moves keyboard focus to the voice controls; it does not request permission or start recording. This works when voice providers are disabled, so localized availability and help remain discoverable. The recording action is a large, labelled global button, not an unlabeled floating icon.

The voice panel presents three short steps: choose a language and speak, check/correct/confirm the words, then separately confirm normal consent and Send. Hindi, English and mixed-language question selection stays independent of the conversation's response language. Full recording privacy information remains available in a native details/summary element before the consent control. Consent requirements and server gates are not reduced by shorter introductory instructions.

Recording has a static microphone-on indicator and elapsed/maximum seconds, plus a large Stop button. The timer has role=timer and aria-live=off to avoid a screen reader announcing every tick. The separate status region announces phase changes atomically. No flashing waveform, pulse, gradient or new animation dependency was added. Stop, microphone disconnection, cancellation, backgrounding and network interruption continue to release tracks/contexts/nodes. No cancelled recording is queued for later upload.

## Keyboard and assistive technology

- Header shortcut targets the focusable voice fieldset, with a visible focus indicator.
- Native selects, checkboxes and details/summary controls retain their keyboard semantics and labels. Voice buttons have at least 48px height; the primary microphone action is larger and wraps long Hindi text.
- Recording moves focus to Stop. Processing uses the status region. A usable transcript moves focus to the existing Question field for editing; it is described by the review/confirmation status. Confirmation still locks the reviewed wording and never submits automatically.
- Escape inside active voice controls cancels and returns to the Question field. Typed text that existed before a new recording is preserved; discarding an actual voice draft removes that draft rather than silently submitting it as typed input.
- Eligible audio has a visible heading, labelled language/speed controls, explicit preparation consent, large Play/Pause/Replay/Stop controls and an accessible progress element with elapsed/total speech time. Preparation focuses Play, playback focuses Pause, pause returns to Play and explicit Stop returns focus to the playback heading.
- Live status announcements describe preparation/playback states; progress time does not use a live region. Audio never autoplays, and a fresh protected read authorizes each playback/replay.
- Programmatic navigation honors prefers-reduced-motion: reduce using immediate scrolling. Recording indicators are static for all users. Existing shared focus/contrast/design tokens remain unchanged.

These semantics and automated tests support screen-reader use but are not a claim of full assistive-technology certification. Manual NVDA/Edge and VoiceOver/Safari review, Hindi speech pronunciation/comprehension and physical touch-device testing remain required before a production accessibility claim.

## Permission and low-bandwidth recovery

Permission is requested only after explicit consent and Record. Localized help explains site permissions beside the browser address, reconnecting/checking the microphone and the keyboard alternative. Denial opens the help text; no browser-security setting is changed by the application. Unsupported browsers remain on the existing typed path.

Offline state disables new transcription, confirmation, synthesis and playback requests without automatically resuming them when the network returns. Already typed text remains editable in memory. An active recording is stopped and its partial local audio discarded; the user can reconnect and deliberately record again with fresh consent, or type. Hardware track-ended events have the same interruption handling. Pending operations are aborted/epoch-fenced so late transcripts cannot replace the question after cancellation. Recognition/synthesis failures require deliberate retries, not background queues or silent resends. Short recordings are recommended, and permission/connection guidance stays visible even if the service is unconfigured.

Prepared audio downloads only on explicit Play/resume/replay. A failed protected download removes the local playback state and offers fresh consent/preparation; it never falls back to an unauthenticated URL or unvalidated speech. Existing absolute TTL and best-effort cache deletion remain. Already-dispatched provider requests and copied/delivered material cannot be recalled; immutable strings and transport copies still depend on garbage collection. No offline audio persistence, service worker, new backend endpoint, provider configuration or dependency is added.

## Verification

The existing real OTP-authenticated voice harness now checks header keyboard discovery, transcript focus, keyboard-only Play/Pause, progress labels, focus after Stop, microphone denial, delayed setup cancellation, hardware interruption, offline preservation of typed drafts, Escape cancellation, in-flight cancellation, controlled synthesis failure/retry and playback-download failure/recovery. It retains real isolated MongoDB/Express/Next APIs with controlled SMS/STT/TTS/LLM transports and original WAV fixtures; no login bypass or live provider is used. Hindi/English layouts are checked at 320, 768 and 1440px with reduced motion, overflow checks and axe accessibility checks. Disabled-provider browser cases verify that the controls and help remain discoverable.

Run frontend lint, typecheck, production build, `npm test`, `npm run test:voice` and `npm run test:saathi`, plus backend regressions/build and compiled smoke tests. Actual results are recorded in DEVELOPMENT_PROGRESS.md. Captures for this step are ignored under `.local-checks/step134`. Controlled tones prove workflow/transport behavior, not recognition accuracy, naturalness or acoustic completeness of notices. Live STT remains unconfigured without an adapter and TTS remains disabled by default; unvalidated AI/RAG/personalized responses are still excluded from speech.
