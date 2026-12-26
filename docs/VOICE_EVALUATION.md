# Voice assistance evaluation — Step 13.5

## Scope and release boundary

This is a repeatable software/workflow and security evaluation of Steps 13.1–13.4. It adds no production route, provider, permission, collection, UI feature or dependency. Existing consent, regular farmer authorization, temporary retention and restrictions on unvalidated AI speech remain unchanged. [Actual results](VOICE_EVALUATION_RESULTS.md) distinguish controlled evidence from unmeasured real speech quality.

There is no live STT adapter in this release. No authorized real-speech evaluation corpus or live-evaluation credentials were supplied for this step, so no live recognition/synthesis call was attempted. The runner rejects live mode before infrastructure access; it never loads actual environment files or accepts arbitrary database/audio URLs. A TTS key or operator configuration flag does not authorize this evaluation or validate pronunciation. Default STT/TTS provider gates remain disabled/unconfigured.

## Reproducible scenarios and infrastructure

`backend/test/voice-evaluation/dataset.ts` contains 15 versioned scenarios: clear Hindi, English and Hinglish; agricultural vocabulary in each; background-noise contracts in each; clipped input; unclear Hindi and Hinglish; silence; spoken instruction injection; and interruption. Text is original and waveform fixtures are deterministic PCM tone/noise/clipping/silence from the existing test helper. They are **not spoken recordings**. Agricultural terms include wheat/Rabi, गेहूँ, irrigation, nitrogen/phosphorus/potassium and pH 6.5; their presence tests transport/correction/safety, not acoustic recognition of those terms.

The real HTTP runner starts Express with fresh secrets and a fresh disposable replica-set MongoDB using the existing helper. Schema-valid ACTIVE/onboarded farmers receive genuine cookies through the existing internal session service; this is fixture provisioning, not a public authentication bypass. The separate browser harness uses the real OTP → role → profile → regular-login journey. Injected STT, LLM and TTS transports are test-only. No shared/Atlas database, commercial SMS, production Redis, external AI or actual environment file is used.

Fourteen scenarios upload a validated original WAV, receive a scripted transcript and assert unverified/null-confidence review metadata. Three empty/unclear/silent cases cannot confirm; interruption is modelled in this API runner as an aborted pre-dispatch upload with no provider call. Actual microphone/worklet, denied permission, hardware-ended, offline and in-flight interruption behavior is verified separately in the authenticated browser harness. Eleven complete API workflows require correction, explicit confirmation without AI submission, ordinary Saathi submission, an eligible policy response, consented synthesis, owned playback/history and deletion. Cache reuse must not make another synthesis call. Model abstentions and restricted requests use existing canonical policy responses; no unvalidated AI/RAG/personalized speech becomes eligible.

Security gates cover anonymous/retailer/cross-account access, CSRF, consent, mass assignment, script/URL/codec/duration/body/chunk attacks, metadata stripping, revoked drafts, fabricated confidence, provider faults/timeouts/recovery, warning overrides, expired cache, unvalidated output, deletion during synthesis, persistent concurrent STT/TTS quotas, session revocation, buffer clearing and log redaction. These are controlled cases, not a complete security proof. Existing dedicated STT/TTS/auth regression suites remain required.

## Metrics and honest denominators

- **Fixture agreement:** exact returned text against the scripted scenario response, including empty abstentions. This is not ASR accuracy.
- **Warnings supplied to synthesis:** complete language-specific disclaimer twice, synthetic-voice disclosure and expert-consultation text in the provider input. Failed provider calls remain in the denominator. Tone output cannot show that a real voice actually pronounced the warnings.
- **WER:** tested edit distance over NFC, lowercased, whitespace-tokenized text with boundary punctuation removed. It preserves decimal differences such as 6.5 versus 5.6 and does not transliterate Hinglish or normalize away critical numbers/units. WER may exceed 1 with insertions; zero reference words yield null, not a false perfect score. Actual WER is computed only for licensed, consented, independently human-reviewed real recordings processed by live recognition. Synthetic/scripted rows are excluded; the current denominator is zero.
- **Pronunciation, acoustic warning fidelity and critical vocabulary accuracy:** null/unmeasured until independent listening/reference evidence exists. A valid WAV header or script match cannot substitute for intelligibility, correct crop/unit pronunciation, safe emphasis or faithful acoustic delivery.
- **Latency:** local HTTP measurements include real validation/database/network-loopback work and controlled fault requests. They exclude live speech/model latency. The eleven completed-journey samples also exclude microphone recording time and human correction/consent dwell. Report p50/p95/max and counts; no production SLA or human response-time claim.
- **Cleanup:** expired encrypted drafts and WAV cache documents created through actual APIs are physically removed by MongoDB TTL. For test speed, only the fresh disposable mongod has ttlMonitorSleepSecs=1; the fixture shortens only its own record deadlines. This is not a production retention SLA or secure erasure of disks/journals/backups. API logical expiry, explicit deletion and failure cleanup are also verified by existing/current tests.

## Commands and artifacts

From backend:

```text
npm run eval:voice
node --test test/voice-evaluation.test.ts
npm run lint
npm run typecheck
npm run build
node --test --test-concurrency=1 test/*.test.ts
npm run test:smoke
npm run test:rag:smoke
```

`eval:voice` accepts no arguments. It writes ignored `.local-checks/voice-evaluation/fixture-report.json` and `real-speech-manifest.json`, then fails if a workflow/security gate failed. Gate IDs are reported without leaking secret request content. Missing database infrastructure is a failed/unverified run, not a replacement production in-memory database. Old/missing/skipped artifacts are not evidence of a pass; check timestamps/version/hash and process exit status.

From frontend, build first, then run `npm test`, `npm run test:voice` and `npm run test:saathi`, with lint/type checks. The authenticated voice harness exports a minimal successful report to `.local-checks/step135/voice-browser-report.json` only after its assertions pass. It includes no audio, transcript, identity, cookie or credential. The microphone fixture is original synthetic WAV, not a real farmer recording. The test waits for actual delivered PCM frames rather than an arbitrary short delay before Stop; this avoids CPU-dependent short recordings without weakening duration/silence validation. Responsive/reduced-motion/keyboard/axe checks supplement manual accessibility review, not certify it.

## Required review before live release

The empty manifest records the absence of real reviewed assets. Before live accuracy claims, collect licensed/consented native Hindi, English and Hinglish recordings, regional dialect/accent variation, budget-device microphones, quiet/field/wind/mechanical noise, clipped/distant/unclear input and interruptions. Store no unnecessary identities; group held-out splits by speaker/session to avoid leakage. Independently transcribe/adjudicate references, ambiguity and critical crop names/nutrients/numbers/units. Predefine WER and critical-term error/abstention thresholds by language/noise/device subgroup, not after seeing results.

For TTS, blinded native listeners must assess intelligibility/naturalness, agricultural pronunciation, selected language and all supported speeds, and verify every uncertainty/expert/AI-disclosure notice without omissions or altered emphasis. Record reviewer counts, agreement, rating distribution and failures; no fabricated confidence or opinion score. Review provider processing destination, training/retention, costs, quotas and deployment privacy; verify live timeout/cancellation/capacity separately. Keep unsafe/unvalidated speech ineligible. Manual NVDA/VoiceOver and physical microphone/device testing remain required. Already-dispatched or delivered/copied audio cannot be recalled. Step 14 is outside this work.
