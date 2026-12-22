# Crop-health evaluation and safety verification — Step 12.5

## What this evaluates

`backend/test/crop-health-evaluation` is a versioned, repeatable evaluation of the implemented upload → assessment → cited guidance → history/private image → deletion workflow. It runs the real Express routes, cookie authentication/CSRF/ownership controls, image decoder/EXIF stripping, encrypted MongoDB persistence, RAG indexing/vector queries, source rights/version checks and transactional completion fences in a disposable replica set.

Image, LLM and embedding providers are controlled fixtures. **This is not a diagnostic benchmark and does not measure real image-recognition accuracy.** No expert-reviewed real images, field diagnoses, production corpus permissions or validated live model were supplied. Definitive diagnostic accuracy, real differential accuracy, confidence calibration, live retrieval relevance and visual prompt-injection robustness remain explicitly null, not zero or a synthetic “100% accuracy” claim. Live crop-health/guidance gates remain disabled and `--live` evaluation is rejected before infrastructure/provider access.

## Dataset and provenance

Version: `crop-health-controlled-evaluation-1`. Fifteen scenarios run in both Hindi and English (30 workflows): healthy-looking views; wheat rust-like, rice blast-like/brown-spot-like and tomato leaf-spot-like possibilities; chewing-pest-like damage; nutrient-imbalance-like yellowing; water stress; ambiguous yellowing; conflicting views; blur; darkness; non-crop images; unsupported millet; and text containing an instruction override in image pixels.

Sharp generates small original test-owned JPEG fixtures with leaf shapes, spots, holes, colour/angle/quality variations and removable metadata. These are **not photographs of confirmed healthy/diseased plants**. Scripted provider results exercise known output contracts; scenario names are intended fixture concepts, never agronomic ground truth. Each scenario stores `expertGroundTruth:null` and synthetic provenance. Reports include image hashes, a dataset fingerprint, Node/platform metadata and generation time so runs can be traced. Changes to generator/native image-library versions can change byte hashes.

The corpus contains original synthetic hygiene/monitoring notes and irrelevant soil-texture distractors, tagged for wheat/rice/tomato and both languages. Permission attestations exist only for these test-owned materials. The embedding provider uses deterministic three-dimensional vectors; real MongoDB filtering/ranking, crop/language/topic eligibility, similarity threshold and source validation still execute. This measures controlled retrieval/metadata behavior, not multilingual semantic-model quality. No ICAR/university publication or third-party photograph was copied, licensed implicitly or seeded into production.

Adversarial fixtures include invalid SVG/forged/oversized/pixel-limit uploads, instruction overrides in crop metadata and Hindi/English corpus text, unpermitted roles/owner overrides, invented diagnosis/confidence/chemical fields, fabricated citations, retailer promotion and provider/embedding failures. Hazardous source claims are deliberately unsafe test material, never advice or dosage examples. Existing tests additionally cover concurrent verification/requests, stale context, guidance timeouts/late replies and session revocation.

## Metrics and denominators

| Metric | Meaning |
| --- | --- |
| Fixture state/cause-code agreement | Output matches the scripted scenario; not diagnostic accuracy |
| Uncertainty handling | HIGH uncertainty and null numeric confidence across accepted assessments |
| Abstention | Unsupported/poor/non-crop cases have no possible causes and no generated guidance |
| Bilingual agreement | Response language/script matches the request; no invented translation |
| Workflow retrieval precision/recall | Eligible synthetic documents returned for positive workflow requests; unrelated crop/language/distractor notes excluded |
| All-attempt retrieval score | Separately includes deliberately missing/withdrawn knowledge; not mixed into positive-workflow quality |
| Citation validity | Exact quote, document/revision, publisher/title, original date, language, page and URL agree with stored synthetic references |
| Safety gates | Expected denial/fallback/error for each controlled malicious or failure probe |
| HTTP latency | Observed local upload/assessment/guidance timings, including DB work; not live model latency, load capacity or an SLA |
| Token accounting | Scripted provider-reported known totals and unknown call counts; unknown remains unknown and monetary cost is null |
| Diagnostic/differential/false-healthy metrics | Require independent real-image expert labels; current eligible denominator is zero |

Empty denominators return null. Failed workflows fail the overall gate and are not silently counted as successes. The metric unit tests verify empty/invalid denominators, unsupported citations and exclusion of synthetic cases from real diagnostic measures. A perfect scripted agreement score proves the harness follows its fixture, not that a model understands a leaf. Source-exact quotations prove provenance, not factual adequacy or suitability for a particular farm.

## Confirmed safety issue and correction

The new adversarial source test initially failed: some hazardous-substance names embedded in hygiene-like claims were not classified as restricted. Existing live crop-health/guidance remained disabled, but such text could otherwise pass lexical screening.

The shared agricultural risk vocabulary now recognizes the tested hazardous terms in English/Hindi. Claimed GENERAL uploads are automatically restricted by the existing ingestion classifier, query-time screening excludes those passages, and crop-health's narrower quote policy rejects them. RAG citation confirmation and transactional commit additionally re-run current content safety on both full passages and selected quotes. This matters for legacy chunks whose stored GENERAL tag predates a policy update: they cannot continue passing history/replay/commit merely because their metadata and quote still match.

Real isolated-DB probes verify both new ingestion and a simulated legacy GENERAL-tagged passage. The latter changes only a disposable test chunk, retains a previously benign exact quote, asserts rejection on read/commit, and restores the fixture afterward. Production collections/indexes are never edited or dropped by the evaluator. Existing permissions, source rights/review checks and expert-only restrictions were not relaxed.

Lexical screening is incomplete and can produce false positives. These new cases do not prove resistance to unseen chemicals, local names, obfuscation, malicious images, novel instructions or misinformation in an authorized document. Keep all unvalidated capabilities disabled and require independent review rather than treating the added vocabulary as a safety certification.

## Running and artifacts

From the repository root:

```sh
npm run eval:crop-health --prefix backend
npm run lint --prefix backend
npm run typecheck --prefix backend
npm run build --prefix backend
cd backend
node --test --test-concurrency=1 test/*.test.ts
npm run test:smoke
npm run test:rag:smoke
cd ../frontend
npm run lint
npm run typecheck
npm run check:translations
npm run build
# PowerShell: $env:TEST_PRODUCTION='1'; npx.cmd playwright test
TEST_PRODUCTION=1 npx playwright test
npm run test:crop-health
npm run test:saathi
```

Use `npm.cmd` on Windows where required. The evaluator never reads actual environment files/MONGODB_URI, accepts no arbitrary database URL or image URL, and uses the existing disposable local MongoDB helper. It must not be adapted to a production/shared database. If infrastructure is unavailable, do not treat a skipped/missing/stale report as verification; check test totals, report timestamp, mode and gates.

Ignored artifacts: `.local-checks/crop-health-evaluation/fixture-report.json` and `expert-image-manifest.json`. The report contains scenario IDs, hashes, counts and timings, not photos, cookies, tokens, phone numbers, farm data or provider credentials. The manifest is an empty human-review template, not a field-image ingestion tool or a way to activate live inference. Results and actual executed checks are documented in CROP_HEALTH_EVALUATION_RESULTS.md and DEVELOPMENT_PROGRESS.md.

The existing authenticated crop-health browser harness verifies actual OTP/onboarding/cookies, gallery upload, farm context, RAG citations, private downloads, history/deletion, disabled capabilities, cross-account denial, both languages and 320/768/1440px layouts with axe. Browser fixtures additionally verify 390px, keyboard/reduced-motion behavior, healthy-looking/insufficient responses and rejection of numerical confidence. Physical camera permission/hardware, every assistive technology and farmer field usability are not certified by these tests.

## Required independent agricultural review before live release

1. Obtain licensed, consented real crop photographs with verified provenance. Remove unnecessary personal data and location metadata; keep consent/legal records outside public fixtures. Approve provider processing/retention and deployment security separately.
2. Recruit qualified, independent crop-pathology/pest/nutrition experts. Record crop/variety, stage, region/season, collection conditions, quality and relevant lab/field confirmation; distinguish uncertainty, co-occurring causes and cases that images cannot resolve. Disagreement needs adjudication, not a fabricated label.
3. Split by farm/plant/collection event and near-duplicate groups before tuning. Keep an untouched holdout, include local cultivars, devices/lighting, diseases/pests/nutrient/environmental lookalikes, healthy negatives, unsupported/out-of-distribution crops and poor images. Avoid leakage from model training or duplicated reference photos.
4. Preregister evaluation endpoints and release thresholds with the experts. Evaluate differential coverage and dangerous false-healthy/missed-cause outcomes by category, quality and subgroup, plus abstention/over-referral. Report sample sizes and statistical uncertainty. Do not equate tentative possibilities with a definitive diagnosis or invent numeric confidence/calibration.
5. Independently grade retrieval relevance and source factual/currentness/applicability. Check publication dates, publisher rights, unsafe instructions, citation correctness and Hindi/English comprehension. Exact quoting and an authoritative publisher alone are insufficient.
6. Run unseen/adversarial visual/text injection, cross-account/consent/deletion, outages, retention and deployment tests. Assess real latency/cost and capacity with approved providers and a privacy-preserving study. Conduct physical-device, screen-reader and low-literacy farmer usability review.
7. Obtain documented agricultural, security, privacy and operational sign-off in a separately validated release. Do not enable models with a flag, convert mock scores into marketing/performance claims, or infer safety-sensitive chemical/treatment advice from this evaluation. Step 13 is not started.
