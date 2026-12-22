# Crop-health evaluation results — 22 December 2026

**Controlled workflow/safety results only. Real diagnostic accuracy is not measured. Live crop-health and guidance remain disabled.**

Protocol: [CROP_HEALTH_EVALUATION.md](CROP_HEALTH_EVALUATION.md). Snapshot generated at `2026-12-22T08:23:15.350Z` by `npm run eval:crop-health --prefix backend`, on Node v24.11.0 / Windows x64 with a real disposable replica-set MongoDB. Dataset `crop-health-controlled-evaluation-1`, fingerprint `f2d7c4e806b50b8a5d10b2691a18f4326fa29c3ad18a50307be571e72400715c`. The ignored machine report is `.local-checks/crop-health-evaluation/fixture-report.json`.

## Controlled results

| Measure | Actual result | Interpretation |
| --- | --- | --- |
| Complete bilingual workflows | 30/30 passed | 15 synthetic scenarios × Hindi/English |
| Security/failure gates | 36/36 passed | Actual denial/fallback behavior, not an exhaustive security proof |
| Scripted state/cause-code agreement | 30/30 each | Protocol/fixture consistency, **not disease accuracy** |
| HIGH uncertainty + null numeric confidence | 30/30 | Conservative communication contract, not calibrated uncertainty |
| Language agreement | 30/30 | Matching-language output and labels |
| Poor/non-crop/unsupported abstention | 8/8 | No possible causes or generated guidance |
| Positive-workflow retrieval | 22 attempts; precision 1.00, recall@6 1.00 | Deterministic vectors and synthetic crop/language/topic labels only |
| All retrieval attempts | 31 attempted, 30 completed, 1 expected embedding failure | Controlled failures remain counted separately |
| All-completed-attempt precision | 0.9667 | Includes the intentionally withdrawn/missing-knowledge case; not hidden from results |
| Citation validity | 44/44 emitted citations | Quotes and stored document/title/publisher/date/page/URL/revision match |
| Expert-reviewed real-image denominator | 0 | No scientifically valid diagnostic estimate |
| Definitive diagnostic accuracy / real differential coverage / false-healthy rate | Unmeasured/null | No confirmed real-image reference labels; the API offers possibilities, not diagnoses |
| Confidence calibration / live relevance / visual injection robustness | Unmeasured/null | Mock-provider behavior cannot establish these |

The image-with-instructions fixture tests safe transport/output constraints only. It does **not** show that a real multimodal model resists instructions embedded in pixels. Likewise, source-exact quotations do not establish agricultural factual adequacy or safe applicability to a specific plant.

## Local HTTP latency snapshot

Times include actual validation/database/API work and controlled faults. They exclude live model/embedding/network processing and are not a production benchmark or SLA.

| Operation | Requests | p50 ms | p95 ms | Maximum ms |
| --- | ---: | ---: | ---: | ---: |
| Upload | 41 | 47.74 | 73.47 | 216.09 |
| Assessment | 43 | 86.41 | 149.42 | 1264.21 |
| Guidance | 39 | 117.65 | 185.48 | 254.69 |
| Other API reads/deletes/probes | 129 | 15.99 | 31.05 | 53.81 |

The assessment maximum includes the deliberate 1.2-second timeout. These samples include successful and intentionally rejected requests, so they must not be advertised as normal real-provider response times. Repeated runs naturally vary.

## Scripted token accounting

| Provider | Calls | Known usage | Unknown usage | Reported tokens |
| --- | ---: | ---: | ---: | --- |
| Image assessment fixture | 37 | 34 | 3 | 3400 input / 1360 output |
| Guidance fixture | 28 | 27 | 1 | 2160 input / 810 output |
| Embedding fixture | 50 | 49 | 1 | 49 reported tokens |

These values are supplied by controlled fixtures, **not measured live token consumption or billing**. Unknown calls are not claimed to consume zero. Monetary cost is null. No live provider key, production service, real SMS or field image was used.

## Confirmed issue and fix

A newly added hazardous-source test initially failed because certain English/Hindi hazardous names could evade the lexical risk guard when framed as hygiene claims. The shared risk vocabulary was extended; new ingestion cannot label the tested claims GENERAL. Current safety is also rechecked during RAG citation confirmation and transactional commit. A simulated legacy GENERAL-tagged passage with newly unsafe appended content is rejected even when its previously benign exact quote/metadata remain valid. Read/commit guard probes pass. No source permission, authorization or agricultural safety restriction was relaxed; no production index/collection was changed. Live inference was disabled before and after this fix.

## Regression and browser verification

Final backend regressions passed **135/135**, with zero skips, against disposable local infrastructure. A subsequent positive-class metric-denominator refinement passed the focused evaluation suite **4/4**, and backend lint/type checks passed again. Compiled-server and compiled PDF-worker smoke tests each passed **1/1**. Backend and frontend lint, strict TypeScript and production builds passed; translation checks passed **14/14**. Production Playwright passed **48**, with five existing development-only showcase tests skipped. Real OTP-authenticated crop-health and Saathi browser integration harnesses each passed **1/1**, using isolated MongoDB, fresh credentials and controlled provider transports. The crop-health journey includes Hindi/English, 320/768/1440px layouts, accessibility checks, actual upload/retrieval/history/deletion and ownership denial. Other separate authentication/shop browser harnesses, physical devices and assistive-technology certification were not rerun or claimed verified. These final results supersede the earlier pre-hardening counts.

## Release decision

Software workflow and the controlled cases are testable; **agronomic diagnostic validation is blocked by the absence of a licensed, consented, independently expert-reviewed real-image benchmark and a validated provider release**. The empty expert manifest records that absence rather than inventing labels. Expert review must establish reference diagnoses/ambiguity, holdout independence, dangerous false-healthy outcomes, multilingual comprehension, source accuracy/applicability and release thresholds. Provider privacy/retention, deployed security/capacity, physical cameras, assistive technology and farmer field usability remain unverified. The protocol documents the required review. No performance claim or live enablement is authorized by these fixture results. Step 13 is not started.
