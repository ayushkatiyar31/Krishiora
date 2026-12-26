# Voice evaluation results — 26 December 2026

**Controlled software evidence only: real transcription accuracy, pronunciation and acoustic warning preservation remain unmeasured. No live provider was invoked or enabled.**

Protocol: [VOICE_EVALUATION.md](VOICE_EVALUATION.md). The CLI snapshot was generated at `2026-12-26T14:02:56.684Z`, Node v24.11.0 / Windows x64, dataset `voice-controlled-evaluation-1`, SHA-256 `0e928d15050f767d65c79fc5baa067fdc3586e1869a239b67b7802a9d148aa82`. It used actual authenticated HTTP and disposable replica-set MongoDB with scripted providers. The ignored report is `.local-checks/voice-evaluation/fixture-report.json`.

| Measure | Actual result | Limits |
| --- | --- | --- |
| Scenario gates | 15/15 passed | 11 full API journeys, three abstention paths, one pre-dispatch interruption |
| Security/failure/cleanup gates | 33/33 passed | Named controlled cases, not a security certification |
| Scripted transcript agreement | 14/14 | Includes empty results; not recognition accuracy |
| Warning text supplied to synthesis | 19/19 | Includes failed calls; not proof of acoustic delivery |
| Real reviewed recording denominator | 0 | No live corpus/reference evidence |
| Real WER / agricultural vocabulary accuracy | null/unmeasured | Scripted transcripts excluded |
| Pronunciation opinion score / acoustic warning fidelity | null/unmeasured | No independent listening assessment |
| Physical TTL document cleanup | 628.59ms observed | Actual encrypted API-generated draft/audio; accelerated disposable monitor only |

Scripted provider calls: STT 24, TTS 19, LLM 11. No paid-provider usage/cost or zero-consumption claim is inferred from these fixture counts. Eleven policy-only successful responses do not validate general agricultural recommendations or unvalidated AI speech.

## Local HTTP timing snapshot

Counts include intentionally failed/malicious/throttled requests. These are not production latency or live speech benchmarks. The deliberate provider timeout is 250ms, plus API/database handling.

| Operation | Samples | p50 ms | p95 ms | Maximum ms |
| --- | ---: | ---: | ---: | ---: |
| Transcription endpoint | 35 | 89.03 | 319.28 | 326.19 |
| Confirmation | 19 | 57.87 | 113.38 | 113.38 |
| Synthesis endpoint | 35 | 101.90 | 221.10 | 333.28 |
| Playback | 13 | 50.39 | 106.40 | 106.40 |
| Draft deletion | 19 | 32.22 | 59.87 | 59.87 |
| Complete fixture HTTP journey | 11 | 603.71 | 1337.70 | 1337.70 |

Complete-journey samples exclude recording, human review and live-provider delay, and end before explicit cleanup. Physical document removal does not certify erasure from underlying storage/backups. Repeated runs vary.

## Regression and browser verification

Focused evaluation passed **3/3** tests and the final CLI passed all **15 scenario / 33 security gates**. Full backend regressions passed **146/146**, zero skips, with disposable MongoDB/Redis. Backend/frontend lint, strict TypeScript and production builds passed; frontend translation checks passed **14/14**, worklet/catalog checks **3/3**, and production Playwright **48**, with five existing development-only showcase skips. Compiled-server and PDF-worker smoke tests each passed **1/1**.

The real OTP-authenticated bilingual voice browser journey passed **1/1**, including the full Hindi workflow at 320px, 320/768/1440px overflow/axe checks, reduced motion, keyboard controls, actual worklet capture, interruption/recovery, confirmation, private playback and disabled unvalidated speech. Its minimal successful report was generated at `2026-12-26T14:04:45.723Z` under `.local-checks/step135/voice-browser-report.json`: zero browser errors and zero automated accessibility violations; no live providers. The separate real Saathi farm-context/citation/uncertain-delivery regression passed **1/1**. Other separate browser harnesses, physical devices and manual screen-reader certification were not rerun or claimed verified.

An initial browser run stopped its synthetic microphone before enough PCM frames had arrived under concurrent load. The application correctly rejected the short recording. The harness now observes real worklet frame delivery before Stop; duration/silence/consent checks were not reduced. This is a fixture synchronization change, not evidence of better real-world recognition. No production implementation defect or provider bypass was introduced by this evaluation.

## Release decision

Current controlled results support software workflow/security regression testing. Live STT remains unavailable without a reviewed adapter; default TTS stays disabled and only existing exact policy messages can be spoken when explicitly configured. Real acoustic accuracy, vocabulary pronunciation, field noise, accents, physical devices, live-provider reliability/latency/costs and independent listening review remain unverified. See the protocol and empty real-speech manifest for required consent, held-out assets, expert/native-speaker review and thresholds. Manual screen-reader/device review remains pending. These results do not authorize live activation or agricultural performance claims. Step 14 was not started.
